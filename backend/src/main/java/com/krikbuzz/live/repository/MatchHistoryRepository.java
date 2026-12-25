package com.krikbuzz.live.repository;

import com.krikbuzz.live.model.MatchHistory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MatchHistoryRepository extends JpaRepository<MatchHistory, Long> {
    List<MatchHistory> findTop20ByOrderByFinishedAtDesc();
}
