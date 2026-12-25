package com.krikbuzz.live.service;

import com.krikbuzz.live.model.Ball;
import com.krikbuzz.live.model.Match;
import com.krikbuzz.live.model.Prediction;
import com.krikbuzz.live.repository.BallRepository;
import com.krikbuzz.live.repository.MatchRepository;
import com.krikbuzz.live.repository.PredictionRepository;
import com.krikbuzz.live.ws.MatchWebSocketHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class PredictionService {

    private static final Set<String> VALID_BUCKETS = Set.of("0-5", "6-10", "11+");

    private final PredictionRepository predictionRepository;
    private final MatchRepository matchRepository;
    private final BallRepository ballRepository;
    private final MatchWebSocketHandler webSocketHandler;

    public record LeaderboardEntry(Long userId, String name, long totalPoints, long predictionsCount) {}

    @Transactional
    public Prediction submitPrediction(String matchId, Long userId, int innings, int over, String bucket) {
        if (!VALID_BUCKETS.contains(bucket)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Bucket must be 0-5, 6-10, or 11+");
        }
        Match match = matchRepository.findById(matchId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Match not found"));

        if (innings < match.getCurrentInnings() || over < 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Over is already locked");
        }

        boolean overStarted = ballRepository.findByMatchIdOrderBySeqAsc(matchId).stream()
                .anyMatch(b -> b.getInnings() == innings && b.getOverNum() >= over);
        if (overStarted) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Over " + over + " has already started");
        }

        if (predictionRepository.existsByMatchIdAndUserIdAndInningsAndOverNum(matchId, userId, innings, over)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Already predicted for this over");
        }

        return predictionRepository.save(Prediction.builder()
                .matchId(matchId)
                .userId(userId)
                .innings(innings)
                .overNum(over)
                .bucket(bucket)
                .build());
    }

    @Transactional
    public void scoreOverIfCompleted(Ball lastBall) {
        if (!Boolean.TRUE.equals(lastBall.getIsLegal()) || lastBall.getBallInOver() != 6) {
            return;
        }

        List<Ball> overBalls = ballRepository.findByMatchIdOrderBySeqAsc(lastBall.getMatchId()).stream()
                .filter(b -> b.getInnings().equals(lastBall.getInnings())
                        && b.getOverNum().equals(lastBall.getOverNum()))
                .toList();

        int overRuns = overBalls.stream().mapToInt(b -> b.getRuns() + b.getExtras()).sum();
        String actualBucket = toBucket(overRuns);

        List<Prediction> pending = predictionRepository.findByMatchIdAndInningsAndOverNumAndScoredFalse(
                lastBall.getMatchId(), lastBall.getInnings(), lastBall.getOverNum());

        if (pending.isEmpty()) {
            return;
        }

        for (Prediction p : pending) {
            p.setPoints(calculatePoints(p.getBucket(), actualBucket));
            p.setScored(true);
        }
        predictionRepository.saveAll(pending);

        webSocketHandler.broadcastEvent(lastBall.getMatchId(), Map.of(
                "type", "leaderboard",
                "matchId", lastBall.getMatchId(),
                "leaderboard", getLeaderboard(lastBall.getMatchId())
        ));
    }

    public List<LeaderboardEntry> getLeaderboard(String matchId) {
        return predictionRepository.findLeaderboardRows(matchId).stream()
                .map(row -> new LeaderboardEntry(
                        ((Number) row[0]).longValue(),
                        (String) row[1],
                        ((Number) row[2]).longValue(),
                        ((Number) row[3]).longValue()
                ))
                .toList();
    }

    public List<Prediction> getUserPredictions(String matchId, Long userId) {
        return predictionRepository.findByMatchIdAndUserIdOrderByInningsDescOverNumDesc(matchId, userId);
    }

    private String toBucket(int runs) {
        if (runs <= 5) return "0-5";
        if (runs <= 10) return "6-10";
        return "11+";
    }

    private int calculatePoints(String predicted, String actual) {
        if (predicted.equals(actual)) return 10;
        if ((predicted.equals("0-5") && actual.equals("6-10"))
                || (predicted.equals("6-10") && (actual.equals("0-5") || actual.equals("11+")))
                || (predicted.equals("11+") && actual.equals("6-10"))) {
            return 3;
        }
        return 0;
    }
}
