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

## 7. UI Design System (**Midnight Graphite + Cricbuzz Orange**)
- **Palette:** `#0B0C0F` canvas, `#14161C` elevated cards, `#F97316` / `#EA580C` live accents, `#F43F5E` wickets/alerts, `#10B981` live connection status, plus full Light Mode (`#F8FAFC` / `#FFFFFF`).
- **Layout:** Responsive 3-column desktop / mobile-first workspace with collapsible `Hide Menu` sidebar, live match banner with 3D waving team flags & captain avatars, Match History, and dual-team Batting/Bowling Analytics.

---

## 8. Security, Deployment & Walkthrough Q&A
- **Security:** Stateless JWT (HMAC-SHA256), BCrypt password hashing, server-enforced `ROLE_FAN` / `ROLE_ADMIN`, Redis + in-memory rate limiting, AI + regex chat moderation.
- **Deployment (₹0 target):** Frontend on **Vercel**, Backend + Postgres + Redis + Nginx + Let's Encrypt SSL on **Oracle Cloud Always Free** (or Docker Compose).
- **Walkthrough Key Answers:**
  1. **Zero-gap reconnect:** `MatchWebSocketHandler` places new sessions into `replaying = true` with a per-session `ConcurrentLinkedQueue` buffer, queries DB for `seq > since`, then drains the buffer skipping `seq <= lastSentSeq` before switching to live delivery.
  2. **Preventing AI hallucinations:** `AiMatchService.askMatch` aggregates deterministic stats from PostgreSQL into JSON and instructs Gemini to answer strictly from that JSON or refuse (`"I cannot answer that from the available match data."`), with a deterministic local fallback.
  3. **What breaks first at 100,000 fans:** Single-node WebSocket file descriptors / JVM heap & Redis Pub/Sub fan-out saturation, plus DB reconnect storms (`seq > since`). Mitigated by horizontal WS gateway pods behind Nginx, Redis Cluster/Kafka sharded by `matchId`, and a Redis/in-memory ring buffer for recent balls.

---

## 9. Local Run, Test Logins & Expected Behaviour

### Environment Setup
Copy `.env.example` to `.env` (or export the variables in your shell):
```bash
cp .env.example .env
```

### Test Logins
- **Admin (`ROLE_ADMIN`):** `admin@krikbuzz.live` / `admin12345` *(auto-seeded on startup by `AdminSeeder.java`; can call `POST /api/matches/:id/simulate`)*
- **Fan (`ROLE_FAN`):** Sign up any new account via UI or `POST /api/auth/signup` *(receives `403 Forbidden` on `/simulate`)*

### Expected Behaviour
- **Live Feed (`M2` / `M3`):** `demo` match automatically simulates one ball every ~2.8s, persists to PostgreSQL before broadcasting on `/ws?matchId=demo&since=<seq>`, and loops infinitely across innings and matches (archiving completed matches to `match_history`).
- **Reconnect Replay (`M3`):** Reconnecting with `since=<lastSeq>` replays missed balls in strict ascending `seq` order with zero duplicates before resuming live events.
- **Predictions (`M4`):** Fans submit `0-5`, `6-10`, or `11+` before an over starts (locked once ball 1 of that over is bowled; `409` on duplicate/locked). Scored automatically on the 6th legal ball (`10` exact, `3` adjacent, `0` miss).
- **Fan Chat (`M5`):** Broadcasts safe messages in real time; rejects >5 messages / 10s with `429` and abusive text with `422`.
- **Grounded AI (`M6` / `G2`):** Async ball commentary + 3-bullet innings summary never block live balls; `POST /api/matches/:id/ask` answers strictly from PostgreSQL-computed stats and refuses unanswerable questions.

### Commands
```powershell
# 1. Start PostgreSQL + Redis
docker compose up -d

# 2. Start Backend (port 8081)
cd backend
.\mvnw.cmd spring-boot:run

# 3. Start Frontend (port 5173)
cd frontend
npm run dev

# 4. Run Backend Unit & Contract Tests
cd backend
.\mvnw.cmd test "-Dtest=ScorecardServiceTest,PredictionServiceTest,AiMatchServiceTest,ContractMvcTest,MatchWebSocketHandlerTest"

# 5. Run k6 50-Client WebSocket Load Test
k6 run loadtest/ws-50-clients.js
```

---

## 10. AI Usage Log
- **Tools Used:** Antigravity AI coding assistant for scaffolding Spring Boot / React boilerplate, Flyway SQL migrations, Mermaid architecture docs, and UI polish.
- **Human Verification & Guardrails:**
  - Verified all REST/WebSocket contracts, JWT role enforcement (`FAN` vs `ADMIN`), prediction locking/scoring concurrency, and zero-gap reconnect replay logic via JUnit/MockMvc tests and live browser testing.
  - Enforced deterministic Java/PostgreSQL stat aggregation in `ScorecardService` so the LLM never computes or hallucinates match numbers.

---

## 11. Screenshots

### Live Match Centre & Ball-by-Ball Commentary
![Live Match Centre](docs/screenshots/home-live-match-centre.png)

### Analytics & Full Batting/Bowling Scorecard
![Analytics & Scorecard](docs/screenshots/analytics-scorecard.png)

### Grounded AI Assistant ("Ask the Match")
![AI Assistant](docs/screenshots/ai-assistant-ask-match.png)

### Next-Over Predictions
![Next-Over Predictions](docs/screenshots/predictions.png)

### Live Matches & Upcoming Fixtures
![Live Matches & Fixtures](docs/screenshots/live-matches-fixtures.png)

### Completed Matches History
![Match History](docs/screenshots/match-history.png)

### Profile & Preferences
![Profile & Preferences](docs/screenshots/profile-preferences.png)
