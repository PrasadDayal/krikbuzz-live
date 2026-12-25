package com.krikbuzz.live.service;

import com.krikbuzz.live.model.Ball;
import com.krikbuzz.live.model.Match;
import com.krikbuzz.live.repository.BallRepository;
import com.krikbuzz.live.repository.MatchRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.*;

@Service
@RequiredArgsConstructor
public class ScorecardService {

    private final MatchRepository matchRepository;
    private final BallRepository ballRepository;

    public record BatterStat(String name, int runs, int balls, int fours, int sixes, boolean out) {}

    public record BowlerStat(String name, String overs, int runsConceded, int wickets) {}

    public record ScorecardDto(
            String matchId,
            int innings,
            int runs,
            int wickets,
            String overs,
            double runRate,
            int legalBalls,
            int lastSeq,
            Integer target,
            String result,
            List<BatterStat> battingStats,
            List<BowlerStat> bowlingStats) {}

    public ScorecardDto computeScorecard(String matchId) {
        Match match = matchRepository.findById(matchId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Match not found"));

        List<Ball> allBalls = ballRepository.findByMatchIdOrderBySeqAsc(matchId);
        int innings = match.getCurrentInnings();

        int firstInningsRuns = 0;
        int runs = 0;
        int wickets = 0;
        int legalBalls = 0;
        int lastSeq = 0;

        Map<String, int[]> batterMap = new LinkedHashMap<>(); // [runs, balls, fours, sixes, out]
        Map<String, int[]> bowlerMap = new LinkedHashMap<>(); // [legalBalls, runsConceded, wickets]

        for (Ball b : allBalls) {
            if (b.getSeq() > lastSeq) {
                lastSeq = b.getSeq();
            }
            if (b.getInnings() == 1) {
                firstInningsRuns += b.getRuns() + b.getExtras();
            }
            if (b.getInnings() == innings) {
                runs += b.getRuns() + b.getExtras();
                if (Boolean.TRUE.equals(b.getIsWicket())) {
                    wickets++;
                }
                if (Boolean.TRUE.equals(b.getIsLegal())) {
                    legalBalls++;
                }

                int[] bat = batterMap.computeIfAbsent(b.getBatsman(), k -> new int[5]);
                bat[0] += b.getRuns();
                if (Boolean.TRUE.equals(b.getIsLegal())) bat[1] += 1;
                if (b.getRuns() == 4) bat[2] += 1;
                if (b.getRuns() == 6) bat[3] += 1;
                if (Boolean.TRUE.equals(b.getIsWicket())) bat[4] = 1;

                int[] bowl = bowlerMap.computeIfAbsent(b.getBowler(), k -> new int[3]);
                if (Boolean.TRUE.equals(b.getIsLegal())) bowl[0] += 1;
                bowl[1] += b.getRuns() + b.getExtras();
                if (Boolean.TRUE.equals(b.getIsWicket())) bowl[2] += 1;
            }
        }

        String overs = (legalBalls / 6) + "." + (legalBalls % 6);
        double runRate = legalBalls == 0 ? 0.0 : Math.round((runs * 6.0 / legalBalls) * 100.0) / 100.0;
        Integer target = innings == 2 ? firstInningsRuns + 1 : null;

        String result = null;
        if (innings == 2 && target != null) {
            if (runs >= target) {
                result = match.getTeamB() + " won by " + (10 - wickets) + " wicket(s)";
            } else if (legalBalls >= 120 || wickets >= 10) {
                if (runs == firstInningsRuns) {
                    result = "Match tied";
                } else {
                    result = match.getTeamA() + " won by " + (firstInningsRuns - runs) + " run(s)";
                }
            }
        }

        List<BatterStat> battingStats = batterMap.entrySet().stream()
                .map(e -> new BatterStat(e.getKey(), e.getValue()[0], e.getValue()[1],
                        e.getValue()[2], e.getValue()[3], e.getValue()[4] == 1))
                .toList();

        List<BowlerStat> bowlingStats = bowlerMap.entrySet().stream()
                .map(e -> new BowlerStat(e.getKey(),
                        (e.getValue()[0] / 6) + "." + (e.getValue()[0] % 6),
                        e.getValue()[1], e.getValue()[2]))
                .toList();

        return new ScorecardDto(matchId, innings, runs, wickets, overs, runRate, legalBalls, lastSeq,
                target, result, battingStats, bowlingStats);
    }
}
