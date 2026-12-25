package com.krikbuzz.live.repository;

import com.krikbuzz.live.model.Prediction;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface PredictionRepository extends JpaRepository<Prediction, Long> {

    boolean existsByMatchIdAndUserIdAndInningsAndOverNum(
            String matchId, Long userId, Integer innings, Integer overNum);

    List<Prediction> findByMatchIdAndInningsAndOverNumAndScoredFalse(
            String matchId, Integer innings, Integer overNum);

    List<Prediction> findByMatchIdAndUserIdOrderByInningsDescOverNumDesc(
            String matchId, Long userId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM Prediction p WHERE p.matchId = :matchId")
    void deleteByMatchId(@Param("matchId") String matchId);

    @Query("""
            SELECT p.userId, u.name, COALESCE(SUM(p.points), 0), COUNT(p)
            FROM Prediction p
            JOIN User u ON u.id = p.userId
            WHERE p.matchId = :matchId
            GROUP BY p.userId, u.name
            ORDER BY COALESCE(SUM(p.points), 0) DESC, COUNT(p) ASC
            """)
    List<Object[]> findLeaderboardRows(@Param("matchId") String matchId);
}
