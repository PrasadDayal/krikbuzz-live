# Krikbuzz Live — Real-Time AI Cricket Match Centre

> Mobile-first live cricket match centre with sub-second WebSocket fan-out, zero-gap reconnect replay, over predictions & live leaderboard, AI-moderated fan chat, and grounded AI commentary & Q&A.

---

## 1. Requirement Analysis & Evaluation Mapping

| Req | Feature | Implementation | Status |
|---|---|---|---|
| **M1** | Auth & Roles (`FAN`, `ADMIN`) | `AuthController`, `JwtService`, `JwtAuthFilter`, `SecurityConfig` | Done |
| **M2** | Sequenced Ball Feed & Scorecard | `Ball`, `ScorecardService`, `GET /api/matches`, `GET /api/matches/:id/balls?since=` | Done |
| **M3** | Realtime WS + Reconnect Replay | `MatchWebSocketHandler` (`/ws?matchId=&since=`), 2.8s `BallSimulatorService` | Done |
| **M4** | Over Predictions & Leaderboard | `PredictionService`, `PredictionController` (lock on over start, 10/3/0 pts) | Done |
| **M5** | Fan Chat, Rate Limit & Moderation | `ChatService` (Redis 5 msgs / 10s -> `429`, AI moderation -> `422`) | Done |
| **M6** | AI Commentary & Grounded Ask | `AiMatchService` (`@Async` commentary, strict JSON-grounded Q&A + refusal) | Done |
| **M7** | Mobile-First UI & A11y | React + Tailwind (`MatchPrime`), `aria-live`, loading/empty/error states | Done |
| **G1** | 2-Instance WS Scaling | `RedisPubSubConfig` (`krikbuzz:match:events`) | Done |
| **G2** | AI Innings Summary | `AiMatchService.generateInningsSummaryAsync` (3 highlights) | Done |
| **Bonus** | PWA, Wicket Push, Voice Ask | `sw.js`, `localStorage` offline cache, Web Notifications, `SpeechRecognition` | Done |

---

## 2. System Architecture

```mermaid
flowchart LR
    Client["React + Vite PWA (MatchPrime UI)"]
    API["Spring Boot Modular Monolith (:8081)"]
    WS["Native WebSocket Hub (/ws)"]
    Sim["BallSimulatorService (@Scheduled 2.8s)"]
    DB[(PostgreSQL 16 + Flyway)]
    Redis[(Redis 7: Rate Limit & Pub/Sub)]
    AI["Gemini API (Async Commentary, Moderation, Ask)"]

    Client <-->|REST + Bearer JWT| API
    Client <-->|WS /ws?matchId=&since=| WS
    Sim -->|Save Ball| DB
    Sim -->|Broadcast| Redis
    Redis -->|Fan-out| WS
    API <--> DB
    API <--> Redis
    API -->|Grounded JSON| AI
    Sim -.->|@Async Non-blocking| AI
```

---

## 3. Database ER Diagram

Schema managed by Flyway in [V1__init.sql](backend/src/main/resources/db/migration/V1__init.sql).

```mermaid
erDiagram
    USERS ||--o{ PREDICTIONS : places
    USERS ||--o{ CHAT_MESSAGES : sends
    MATCHES ||--o{ BALLS : records
    MATCHES ||--o{ PREDICTIONS : scopes
    MATCHES ||--o{ CHAT_MESSAGES : hosts

    USERS {
        bigserial id PK
        varchar email UK
        varchar password_hash
        varchar name
        varchar role
        timestamptz created_at
    }
    MATCHES {
        varchar id PK
        varchar title
        varchar team_a
        varchar team_b
        varchar status
        int current_innings
    }
    BALLS {
        bigserial id PK
        varchar match_id FK
        int seq
        int innings
        int over_num
        int ball_in_over
        boolean is_legal
        int runs
        int extras
        varchar extra_type
        boolean is_wicket
        varchar wicket_type
        varchar batsman
        varchar bowler
        text commentary
    }
    PREDICTIONS {
        bigserial id PK
        varchar match_id FK
        bigint user_id FK
        int innings
        int over_num
        varchar bucket
        int points
        boolean scored
    }
    CHAT_MESSAGES {
        bigserial id PK
        varchar match_id FK
        bigint user_id FK
        varchar user_name
        text text
        timestamptz created_at
    }
```

---

## 4. Folder Structure

```text
krikbuzz-live/
├── backend/
│   ├── pom.xml
│   └── src/main/java/com/krikbuzz/live/
│       ├── controller/   # Health, Auth, Match, Prediction, Chat, Ask, GlobalExceptionHandler
│       ├── model/        # User, Match, Ball, Prediction, ChatMessage
│       ├── repository/   # Spring Data JPA repositories
│       ├── security/     # JwtService, JwtAuthFilter, SecurityConfig
│       ├── service/      # ScorecardService, BallSimulatorService, PredictionService, ChatService, AiMatchService
│       └── ws/           # MatchWebSocketHandler, WebSocketConfig, RedisPubSubConfig
├── frontend/
│   ├── public/           # manifest.json, sw.js (PWA offline support)
│   └── src/
│       ├── api/          # Axios client + JWT interceptor
│       ├── hooks/        # useMatchSocket (reconnect + seq tracking)
│       ├── store/        # Zustand store + offline scorecard cache
│       └── App.tsx       # MatchPrime mobile-first UI
├── loadtest/             # k6 50-client WebSocket load test
└── docker-compose.yml    # PostgreSQL 16 + Redis 7
```

---

## 5. API & WebSocket Contracts

### REST Endpoints
- `GET /api/health` -> `{"status": "ok"}`
- `POST /api/auth/signup` `{email, password, name}` -> `201` `{"token", "user"}`
- `POST /api/auth/login` `{email, password}` -> `200` `{"token", "user"}`
- `GET /api/matches` -> list of matches + live scorecards
- `GET /api/matches/:id/balls?since=<seq>` -> `{"balls": [...]}`
- `POST /api/matches/:id/predictions` `{innings, over, bucket}` (`0-5`, `6-10`, `11+`) -> `201` (or `409` if locked / duplicate)
- `GET /api/matches/:id/leaderboard` -> `{"leaderboard": [...]}`
- `POST /api/matches/:id/chat` `{text}` -> `201` (`429` if >5 msgs/10s, `422` if abusive)
- `POST /api/matches/:id/ask` `{question}` -> `{"answer": "..."}`
- `POST /api/matches/:id/simulate` -> **Admin only** (`403` for `FAN`, `200` for `ADMIN`)

### WebSocket `/ws?matchId=<id>&since=<seq>`
- `{"type": "ball", "seq": 12, "over": 1, "ballInOver": 6, "runs": 4, "scorecard": {...}}`
- `{"type": "commentary", "seq": 12, "text": "..."}`
- `{"type": "chat", "id": 5, "userName": "...", "text": "..."}`
- `{"type": "leaderboard", "leaderboard": [...]}`
- `{"type": "innings_summary", "innings": 1, "highlights": [...]}`

---

## 6. Cricket Simulation & Prediction Rules
- **Simulator:** Generates a delivery every **2.8s** for `demo`. Legal deliveries advance `ball_in_over` (`1..6`) and `over_num`; wides/no-balls (`WD`/`NB`) add `1` extra run without advancing legal ball count.
- **Looping:** Switches innings at `120` legal balls (20 overs) or `10` wickets; resets cleanly after innings 2 so `demo` runs forever.
- **Predictions:** Locked as soon as the first ball of `(innings, over)` is bowled. Scored on the 6th legal ball: **10 pts** exact bucket, **3 pts** adjacent bucket, **0 pts** miss.

---

## 7. UI Design System (**MatchPrime — Emerald Elite**)
- **Palette:** Slate-950 (`#020617`) canvas, Emerald-500 (`#10b981`) live accents, Rose-500 (`#f43f5e`) wickets/alerts, Amber-400 leaderboard highlights.
- **Layout:** Sticky live scorecard header + 4-tab mobile-first bottom navigation (`Live`, `Predict`, `Chat`, `Ask AI`).

---

## 8. Security, Deployment & Walkthrough Q&A
- **Security:** Stateless JWT (HMAC-SHA256), BCrypt password hashing, server-enforced `ROLE_FAN` / `ROLE_ADMIN`, Redis + in-memory rate limiting, AI + regex chat moderation.
- **Deployment (₹0 target):** Frontend on **Vercel**, Backend + Postgres + Redis + Nginx + Let's Encrypt SSL on **Oracle Cloud Always Free** (or Docker Compose).
- **Walkthrough Key Answers:**
  1. **Zero-gap reconnect:** `MatchWebSocketHandler` places new sessions into `replaying = true` with a per-session `ConcurrentLinkedQueue` buffer, queries DB for `seq > since`, then drains the buffer skipping `seq <= lastSentSeq` before switching to live delivery.
  2. **Preventing AI hallucinations:** `AiMatchService.askMatch` aggregates deterministic stats from PostgreSQL into JSON and instructs Gemini to answer strictly from that JSON or refuse (`"I cannot answer that from the available match data."`), with a deterministic local fallback.
  3. **What breaks first at 100,000 fans:** Single-node WebSocket file descriptors / JVM heap & Redis Pub/Sub fan-out saturation, plus DB reconnect storms (`seq > since`). Mitigated by horizontal WS gateway pods behind Nginx, Redis Cluster/Kafka sharded by `matchId`, and a Redis/in-memory ring buffer for recent balls.

---

## 9. Local Run & Verification

```powershell
# 1. Start Backend (port 8081)
cd backend
mvn spring-boot:run

# 2. Start Frontend (port 5173)
cd frontend
npm run dev

# 3. Run Backend Unit & Contract Tests (10/10 passing)
cd backend
.\mvnw.cmd test "-Dtest=ScorecardServiceTest,PredictionServiceTest,AiMatchServiceTest,ContractMvcTest"

# 4. Run k6 50-Client WebSocket Load Test
k6 run loadtest/ws-50-clients.js
```
