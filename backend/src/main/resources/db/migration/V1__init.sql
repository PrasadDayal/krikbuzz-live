CREATE TABLE users (
    id BIGSERIAL PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(100) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'FAN',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE matches (
    id VARCHAR(64) PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    team_a VARCHAR(50) NOT NULL,
    team_b VARCHAR(50) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'LIVE',
    current_innings INT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE balls (
    id BIGSERIAL PRIMARY KEY,
    match_id VARCHAR(64) NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    seq INT NOT NULL,
    innings INT NOT NULL,
    over_num INT NOT NULL,
    ball_in_over INT NOT NULL,
    is_legal BOOLEAN NOT NULL DEFAULT TRUE,
    runs INT NOT NULL DEFAULT 0,
    extras INT NOT NULL DEFAULT 0,
    extra_type VARCHAR(16),
    is_wicket BOOLEAN NOT NULL DEFAULT FALSE,
    wicket_type VARCHAR(32),
    batsman VARCHAR(100) NOT NULL,
    bowler VARCHAR(100) NOT NULL,
    commentary TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (match_id, seq)
);

CREATE INDEX idx_balls_match_seq ON balls (match_id, seq);

CREATE TABLE predictions (
    id BIGSERIAL PRIMARY KEY,
    match_id VARCHAR(64) NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    innings INT NOT NULL,
    over_num INT NOT NULL,
    bucket VARCHAR(10) NOT NULL,
    points INT,
    scored BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (match_id, user_id, innings, over_num)
);

CREATE TABLE chat_messages (
    id BIGSERIAL PRIMARY KEY,
    match_id VARCHAR(64) NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_name VARCHAR(100) NOT NULL,
    text TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_chat_match_created ON chat_messages (match_id, created_at DESC);

INSERT INTO matches (id, title, team_a, team_b, status, current_innings)
VALUES ('demo', 'IND vs AUS — Live T20', 'IND', 'AUS', 'LIVE', 1)
ON CONFLICT (id) DO NOTHING;