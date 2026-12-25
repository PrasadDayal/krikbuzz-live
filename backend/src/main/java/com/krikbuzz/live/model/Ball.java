package com.krikbuzz.live.model;

import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;

@Entity
@Table(name = "balls")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Ball {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "match_id", nullable = false)
    private String matchId;

    @Column(nullable = false)
    private Integer seq;

    @Column(nullable = false)
    private Integer innings;

    @Column(name = "over_num", nullable = false)
    private Integer overNum;

    @Column(name = "ball_in_over", nullable = false)
    private Integer ballInOver;

    @Column(name = "is_legal", nullable = false)
    @Builder.Default
    private Boolean isLegal = true;

    @Column(nullable = false)
    @Builder.Default
    private Integer runs = 0;

    @Column(nullable = false)
    @Builder.Default
    private Integer extras = 0;

    @Column(name = "extra_type")
    private String extraType;

    @Column(name = "is_wicket", nullable = false)
    @Builder.Default
    private Boolean isWicket = false;

    @Column(name = "wicket_type")
    private String wicketType;

    @Column(nullable = false)
    private String batsman;

    @Column(nullable = false)
    private String bowler;

    @Column(columnDefinition = "TEXT")
    private String commentary;

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();
}
