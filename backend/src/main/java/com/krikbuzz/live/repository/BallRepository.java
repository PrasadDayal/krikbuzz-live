package com.krikbuzz.live.repository;

import com.krikbuzz.live.model.Ball;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface BallRepository extends JpaRepository<Ball, Long> {

    List<Ball> findByMatchIdAndSeqGreaterThanOrderBySeqAsc(String matchId, Integer seq);

    List<Ball> findByMatchIdOrderBySeqAsc(String matchId);

    Optional<Ball> findTopByMatchIdOrderBySeqDesc(String matchId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM Ball b WHERE b.matchId = :matchId")
    void deleteByMatchId(@Param("matchId") String matchId);

}
