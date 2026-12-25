# Krikbuzz Live — System Architecture

> Real-time AI Cricket Match Centre engineered for sub-second WebSocket fan-out, zero-gap reconnect replay, transactional over predictions, rate-limited & moderated fan chat, and grounded AI commentary/Q&A.

---

## 1. High-Level System Architecture

```mermaid
flowchart LR
    Client["React 19 + Vite PWA<br/>(Zustand + Offline Cache + WS Client)"]
    Nginx["Reverse Proxy / LB<br/>(HTTPS + WS Upgrade)"]

    subgraph Backend["Spring Boot 4.2 Modular Monolith (:8081)"]
        API["REST Controllers<br/>(Auth, Matches, Predictions, Chat, Ask)"]
        Sim["BallSimulatorService<br/>(@Scheduled 2.8s + TransactionTemplate)"]
        WS["MatchWebSocketHandler<br/>(/ws?matchId=...&since=...)"]
        Score["ScorecardService<br/>(Deterministic Stats Engine)"]
        AI["AiMatchService<br/>(@Async Commentary + Grounded Q&A + Moderation)"]
    end

    DB[("PostgreSQL 16<br/>+ Flyway Migrations")]
    Redis[("Redis 7<br/>(Pub/Sub Fan-out + Chat Rate Limit)")]
    LLM["Gemini API<br/>(Optional External LLM w/ Local Fallback)"]

    Client <-->|"REST + Bearer JWT"| Nginx
    Client <-->|"Native WebSocket"| Nginx
    Nginx <--> API
    Nginx <--> WS

    Sim -->|"1. Persist Ball (seq)"| DB
    Sim -->|"2. Publish Event"| Redis
    Sim -.->|"3. @Async Commentary"| AI
    Redis -->|"Fan-out to Instances"| WS

    API <--> DB
    API <--> Redis
    API --> Score
    Score --> DB
    AI -->|"Grounded JSON Context"| LLM
```

---

## 2. Real-Time Delivery & Zero-Gap Reconnect Protocol

When a fan loses mobile connectivity at `seq = 102` and reconnects at `/ws?matchId=demo&since=102`, the server guarantees **ordered, lossless, duplicate-free** delivery without pausing live broadcasts for other fans.

```mermaid
sequenceDiagram
    participant Sim as BallSimulatorService
    participant DB as PostgreSQL (balls)
    participant Hub as MatchWebSocketHandler
    participant Fan as Reconnecting Client

    Fan->>Hub: Connect /ws?matchId=demo&since=102
    Note over Hub: Mark session replaying=true<br/>Create per-session ConcurrentLinkedQueue
    Sim->>DB: Persist seq=105
    Sim->>Hub: Broadcast seq=105
    Hub-->>Hub: Buffer seq=105 in session queue (replaying=true)

    Hub->>DB: SELECT * FROM balls WHERE match_id='demo' AND seq > 102 ORDER BY seq
    DB-->>Hub: [103, 104, 105]
    Hub->>Fan: Send 103, 104, 105 (track lastSentSeq=105)

    Note over Hub: Drain queue; skip seq <= 105<br/>Set replaying=false
    Sim->>Hub: Broadcast seq=106
    Hub->>Fan: Send 106 (live)
```

### Slow-Client Protection
Each WebSocket session is wrapped with `ConcurrentWebSocketSessionDecorator` (bounded send time and buffer size) so a stalled mobile client cannot block the broadcast thread for the other 49+ connected fans.

---

## 3. Data Model

Database schema is version-controlled via Flyway (`V1__init.sql`, `V2__match_history.sql`, `V3__seed_match_history.sql`).

```mermaid
erDiagram
    USERS ||--o{ PREDICTIONS : places
    USERS ||--o{ CHAT_MESSAGES : sends
    MATCHES ||--o{ BALLS : records
    MATCHES ||--o{ PREDICTIONS : hosts
    MATCHES ||--o{ CHAT_MESSAGES : hosts

    USERS {
        bigserial id PK
        varchar email UK "Unique login email"
        varchar password_hash "BCrypt hash"
        varchar name
        varchar role "FAN or ADMIN"
        timestamptz created_at
    }

    MATCHES {
        varchar id PK "e.g. demo"
        varchar title
        varchar team_a
        varchar team_b
        varchar status "LIVE / COMPLETED"
        int current_innings "1 or 2"
        timestamptz created_at
    }

    BALLS {
        bigserial id PK
        varchar match_id FK
        int seq "Monotonic per match"
        int innings "1 or 2"
        int over_num "0-indexed over"
        int ball_in_over "1..6"
        boolean is_legal "false for WD/NB"
        int runs
        int extras
        varchar extra_type "WD / NB / null"
        boolean is_wicket
        varchar wicket_type
        varchar batsman
        varchar bowler
        text commentary "Updated async by AI"
        timestamptz created_at
    }

    PREDICTIONS {
        bigserial id PK
        varchar match_id FK
        bigint user_id FK
        int innings
        int over_num
        varchar bucket "0-5 | 6-10 | 11+"
        int points "10, 3, or 0"
        boolean scored "Idempotency flag"
        timestamptz created_at
    }

    CHAT_MESSAGES {
        bigserial id PK
        varchar match_id FK
        bigint user_id FK
        varchar user_name
        text text
        timestamptz created_at
    }

    MATCH_HISTORY {
        bigserial id PK
        varchar match_id
        varchar title
        varchar team_a
        varchar team_b
        varchar team_a_score
        varchar team_b_score
        varchar result
        timestamptz finished_at
    }
```

### Key Constraints & Indexes
- `balls`: `UNIQUE (match_id, seq)` + index `idx_balls_match_seq (match_id, seq)` for fast replay queries (`seq > since`).
- `predictions`: `UNIQUE (match_id, user_id, innings, over_num)` prevents duplicate predictions per user per over even under concurrent requests.
- `chat_messages`: index `idx_chat_match_created (match_id, created_at DESC)` for fast room history loading.

---

## 4. Grounded AI Architecture

```mermaid
flowchart TD
    Q["User Question:<br/>'Who is the top scorer?'"] --> S["ScorecardService<br/>(Compute exact stats from PostgreSQL)"]
    S --> JSON["Verified Match Snapshot JSON<br/>(Batsmen, Bowlers, Overs, Run Rate, Result)"]
    JSON --> Prompt["Prompt to Gemini API:<br/>'Answer ONLY from this JSON.<br/>If missing, refuse.'"]
    Prompt --> Check{"API Available<br/>& Valid?"}
    Check -->|Yes| Resp["Grounded Answer"]
    Check -->|No / Timeout| Fallback["Deterministic Java Fallback<br/>(Zero-hallucination local responder)"]
```

- **Zero Hallucination:** The LLM never computes totals, averages, or run rates. All arithmetic runs in Java/PostgreSQL (`ScorecardService`), and off-topic/unanswerable questions are explicitly refused.
- **Non-Blocking Live Feed:** `AiMatchService` generates ball commentary and innings highlights (`G2`) asynchronously (`@Async`) after the ball is already persisted and pushed over WebSocket.

---

## 5. Engineering Trade-Offs

| Decision | Chosen Approach | Alternative Considered | Rationale & Trade-Off |
|---|---|---|---|
| **Service Topology** | Modular Monolith (Spring Boot) | Microservices (Auth, Match, WS, AI) | Faster iteration, zero inter-service network hops during 2.8s ball ticks, and simpler deployment. Trade-off: all modules scale together unless split behind Redis Pub/Sub. |
| **WebSocket Protocol** | Native WebSocket (`/ws?matchId=&since=`) | STOMP over SockJS / Socket.IO | Matches the required contract directly with minimal framing overhead and full control over `ConcurrentLinkedQueue` replay buffering. |
| **Delivery Ordering** | Persist-to-DB before Broadcast | Broadcast first, async DB write | Guarantees a reconnecting fan querying `since=<seq>` will never miss a ball that another fan already saw live. Adds ~2–5ms DB write latency before fan-out. |
| **Cross-Node Fan-Out** | Redis Pub/Sub (`krikbuzz:match:events`) | Apache Kafka | Sub-millisecond fan-out for ephemeral live events with minimal ops footprint (single Redis instance also handles 5/10s chat rate limiting). Trade-off: Pub/Sub is fire-and-forget, which is safely covered by PostgreSQL `since` replay. |
| **Prediction Locking** | Server-side over check + DB `UNIQUE` constraint | Distributed Redis lock only | Database constraint guarantees "one prediction per fan per over" even across concurrent requests or multiple app nodes, without extra lock-TTL failure modes. |
| **AI Resilience** | `@Async` commentary + deterministic local fallback | Synchronous LLM calls on ball tick | Keeps ball broadcast latency under 1s regardless of Gemini API latency, rate limits, or quota exhaustion. |

---

## 6. What Breaks First at 100,000 Concurrent Fans?

1. **Single-Node WebSocket Connections & Fan-Out CPU:**
   - **Bottleneck:** One JVM / OS instance hits ephemeral socket / file descriptor limits (`ulimit -n`), heap pressure from 100K session buffers, and CPU saturation serializing JSON 100K times per ball.
   - **Fix:** Horizontally scale stateless WebSocket gateway pods behind Nginx/ALB, serialize each ball payload **once** before iterating sessions, and fan out across pods via Redis Pub/Sub (or Kafka sharded by `matchId`).
2. **PostgreSQL Reconnect Storm (`seq > since`):**
   - **Bottleneck:** If a match drops mobile connectivity for 50K fans simultaneously, 50K `SELECT ... WHERE seq > ?` queries hit PostgreSQL at once.
   - **Fix:** Cache the latest 200 balls per match in a **Redis ring buffer / in-memory list** so 99% of short-disconnect replays never touch PostgreSQL, combined with client-side exponential backoff + jitter.
3. **Single Redis Pub/Sub Channel Saturation:**
   - **Bottleneck:** Broadcasting chat, predictions, and balls for mega-matches on one Redis channel creates a single-core bottleneck.
   - **Fix:** Partition Pub/Sub channels by `matchId` and use Redis Cluster (or Kafka) for high-volume matches.
