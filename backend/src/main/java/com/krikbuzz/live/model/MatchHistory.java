package com.krikbuzz.live.model;

import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;

@Entity
@Table(name = "match_history")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class MatchHistory {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "match_id", nullable = false)
    private String matchId;

    @Column(nullable = false)
    private String title;

    @Column(name = "team_a", nullable = false)
    private String teamA;

    @Column(name = "team_b", nullable = false)
    private String teamB;

    @Column(name = "team_a_score", nullable = false)
    private String teamAScore;

    @Column(name = "team_b_score", nullable = false)
    private String teamBScore;

    @Column(nullable = false)
    private String result;

    @Column(name = "finished_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant finishedAt = Instant.now();
}
