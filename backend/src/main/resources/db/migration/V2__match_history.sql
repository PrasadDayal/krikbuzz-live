CREATE TABLE match_history (
    id BIGSERIAL PRIMARY KEY,
    match_id VARCHAR(64) NOT NULL,
    title VARCHAR(200) NOT NULL,
    team_a VARCHAR(50) NOT NULL,
    team_b VARCHAR(50) NOT NULL,
    team_a_score VARCHAR(40) NOT NULL,
    team_b_score VARCHAR(40) NOT NULL,
    result VARCHAR(200) NOT NULL,
    finished_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
