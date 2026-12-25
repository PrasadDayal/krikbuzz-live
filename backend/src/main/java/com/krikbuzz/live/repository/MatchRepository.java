package com.krikbuzz.live.repository;

import com.krikbuzz.live.model.Match;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MatchRepository extends JpaRepository<Match, String> {
}
