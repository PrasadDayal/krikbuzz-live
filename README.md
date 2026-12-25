# Krikbuzz Live — Real-Time AI Cricket Match Centre

> Mobile-first live cricket match centre delivering sub-second WebSocket ball updates, zero-gap reconnect replay, over predictions with a live leaderboard, rate-limited & AI-moderated fan chat, and grounded AI commentary & Q&A.

📐 **System Design, ER Data Model & Scaling Trade-offs:** See [ARCHITECTURE.md](ARCHITECTURE.md).

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Zustand, Lucide Icons, PWA (`sw.js`, `manifest.json`)
- **Backend:** Java 21, Spring Boot 4.2, Spring Security (JWT + BCrypt), Native WebSockets, Flyway
- **Data & Messaging:** PostgreSQL 16, Redis 7 (Pub/Sub fan-out + 5/10s chat rate limiting)
- **AI:** Gemini API (`@Async` ball commentary, innings summary, chat moderation, grounded Q&A with deterministic local fallback)

---

## Feature Coverage

| Area | Implemented |
|---|---|
| **M1 — Auth & Roles** | `POST /api/auth/signup`, `POST /api/auth/login`, stateless JWT, BCrypt, server-enforced `FAN` & `ADMIN` roles |
| **M2 — Live Feed & Scorecard** | Always-live `demo` match (~2.8s ball simulator), monotonic `seq`, legal/extra/wicket rules, `GET /api/matches`, `GET /api/matches/:id/balls?since=` |
| **M3 — Real-Time WebSockets** | `/ws?matchId=&since=`, zero-gap `ConcurrentLinkedQueue` replay deduplication, heartbeat, slow-client protection |
| **M4 — Predictions & Leaderboard** | `0-5`, `6-10`, `11+` next-over predictions, auto-lock on first ball of over, unique-per-user constraint, `10/3/0` scoring, live leaderboard |
| **M5 — Fan Chat & Moderation** | Match chat room, Redis rate limit (`5 msgs / 10s` -> `429`), AI + regex abuse filter (`422`) |
| **M6 — Grounded AI** | Non-blocking `@Async` ball commentary; `POST /api/matches/:id/ask` grounded strictly in PostgreSQL-computed stats |
| **M7 — Product Quality** | Dark/Light themes, responsive layout, skeleton/empty/error states, accessibility attributes |
| **G1 / G2 & Bonus** | Redis Pub/Sub multi-instance WS scaling, 3-highlight AI innings summary, wicket push alerts, offline PWA scorecard, Voice Ask |

---

## Quick Start

### 1. Environment Configuration
Copy `.env.example` to `.env` (or export the variables in your shell):
```bash
cp .env.example .env
```

### 2. Start PostgreSQL & Redis
```bash
docker compose up -d
```

### 3. Start Backend (`http://localhost:8081`)
```bash
cd backend
./mvnw spring-boot:run
```
*(On Windows PowerShell use `.\mvnw.cmd spring-boot:run`.)*

### 4. Start Frontend (`http://localhost:5173`)
```bash
cd frontend
npm install
npm run dev
```

---

## Test Logins & Expected Behaviour

### Test Logins
- **Admin (`ADMIN`):** `admin@krikbuzz.live` / `admin12345` *(auto-seeded via `AdminSeeder`; unlocks the Admin panel & `POST /api/matches/:id/simulate`)*
- **Fan (`FAN`):** Register any new account from the **Sign In / Create Account** modal or `POST /api/auth/signup` *(receives `403 Forbidden` on `/simulate`)*

### Expected Behaviour
- **Live Simulation:** `demo` continuously generates deliveries every ~2.8s, persists each ball before broadcasting, loops across innings/matches, and archives finished games to `match_history`.
- **Zero-Gap Reconnect:** Reconnecting to `/ws?matchId=demo&since=<lastSeq>` delivers every missed ball in strict ascending `seq` order with zero duplicates before resuming live events.
- **Predictions:** Predictions lock automatically once ball 1 of the target over is bowled (`409` on duplicate or locked submissions) and score on the 6th legal ball (`10` exact, `3` adjacent, `0` miss).
- **Chat Guardrails:** Safe messages broadcast immediately; >5 messages in 10s return `429`; abusive text returns `422`.
- **Grounded Q&A:** Questions like `"Who is the top scorer?"` return verified database stats; unanswerable/off-topic questions are refused.

---

## API & WebSocket Contract

| Method | Endpoint | Access | Notes |
|---|---|---|---|
| `GET` | `/api/health` | Public | Returns `{"status": "ok"}` |
| `POST` | `/api/auth/signup` | Public | `{email, password, name}` -> `{"token", "user"}` |
| `POST` | `/api/auth/login` | Public | `{email, password}` -> `{"token", "user"}` |
| `GET` | `/api/matches` | Public | Active matches + live scorecards |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | Ordered balls with `seq > since` |
| `POST` | `/api/matches/:id/predictions` | Authenticated | `{innings, over, bucket}` (`0-5`, `6-10`, `11+`) |
| `GET` | `/api/matches/:id/leaderboard` | Public | Live match leaderboard |
| `POST` | `/api/matches/:id/chat` | Authenticated | `{text}` (`429` rate limit, `422` moderation) |
| `POST` | `/api/matches/:id/ask` | Public | `{question}` -> `{"answer": "..."}` |
| `POST` | `/api/matches/:id/simulate` | **Admin only** | Manually triggers next delivery |
| `WS` | `/ws?matchId=<id>&since=<seq>` | Public | Streams `ball`, `commentary`, `chat`, `leaderboard`, `innings_summary` |

---

## Project Structure

```text
krikbuzz-live/
├── ARCHITECTURE.md          # System diagrams, ER data model, trade-offs & 100K scale plan
├── .env.example             # Environment variable template
├── docker-compose.yml       # PostgreSQL 16 + Redis 7
├── backend/                 # Spring Boot API, simulator, WebSocket hub, AI & Flyway migrations
├── frontend/                # React + TypeScript + Vite PWA
└── loadtest/                # k6 50-client WebSocket load test (ws-50-clients.js)
```

---

## Verification & Load Testing

```bash
# Backend unit & contract tests
cd backend
./mvnw test "-Dtest=ScorecardServiceTest,PredictionServiceTest,AiMatchServiceTest,ContractMvcTest,MatchWebSocketHandlerTest"

# 50-client WebSocket fan-out load test (requires k6 + running backend)
k6 run loadtest/ws-50-clients.js
```

---

## AI Usage Log

- **Tools Used:** AI coding assistant used for Spring Boot / React scaffolding, Flyway SQL migrations, documentation structure, and UI iteration.
- **Human Verification:** All REST/WebSocket contracts, JWT role enforcement, prediction concurrency/locking, and zero-gap reconnect replay were verified with JUnit/MockMvc tests, a 50-client WebSocket load test, and live browser testing. Numerical cricket stats are computed deterministically in Java/PostgreSQL (`ScorecardService`) so the LLM never invents numbers.

---

## Screenshots

### Live Match Centre & Ball-by-Ball Commentary
![Live Match Centre](docs/screenshots/home-live-match-centre.png)

### Analytics & Full Batting/Bowling Scorecard
![Analytics & Scorecard](docs/screenshots/analytics-scorecard.png)

### Grounded AI Assistant ("Ask the Match")
![AI Assistant](docs/screenshots/ai-assistant-ask-match.png)

### Next-Over Predictions & Live Matches
![Next-Over Predictions](docs/screenshots/predictions.png)
![Live Matches & Fixtures](docs/screenshots/live-matches-fixtures.png)

### Completed Matches History & Profile
![Match History](docs/screenshots/match-history.png)
![Profile & Preferences](docs/screenshots/profile-preferences.png)
