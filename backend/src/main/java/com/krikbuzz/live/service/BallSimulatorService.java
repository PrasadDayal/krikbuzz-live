package com.krikbuzz.live.service;

import com.krikbuzz.live.model.Ball;
import com.krikbuzz.live.model.Match;
import com.krikbuzz.live.model.MatchHistory;
import com.krikbuzz.live.repository.BallRepository;
import com.krikbuzz.live.repository.MatchHistoryRepository;
import com.krikbuzz.live.repository.MatchRepository;
import com.krikbuzz.live.repository.PredictionRepository;
import com.krikbuzz.live.ws.MatchWebSocketHandler;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Random;

@Slf4j
@Service
@RequiredArgsConstructor
public class BallSimulatorService {

    private final MatchRepository matchRepository;
    private final BallRepository ballRepository;
    private final PredictionRepository predictionRepository;
    private final MatchHistoryRepository matchHistoryRepository;
    private final ScorecardService scorecardService;
    private final MatchWebSocketHandler webSocketHandler;
    private final PredictionService predictionService;
    private final AiMatchService aiMatchService;
    private final TransactionTemplate transactionTemplate;

    private final Random random = new Random();

    private record MatchFixture(String teamA, String teamB, String title) {}

    private static final List<MatchFixture> MATCH_ROTATION = List.of(
            new MatchFixture("IND", "AUS", "IND vs AUS — Live T20"),
            new MatchFixture("ENG", "SA", "ENG vs SA — 2nd T20I"),
            new MatchFixture("IND", "NZ", "IND vs NZ — T20 Series"),
            new MatchFixture("PAK", "AUS", "PAK vs AUS — Night T20"),
            new MatchFixture("SA", "IND", "SA vs IND — T20 Clash"),
            new MatchFixture("NZ", "ENG", "NZ vs ENG — Super T20")
    );

    private static final java.util.Map<String, List<String>> TEAM_BATTERS = java.util.Map.of(
            "IND", List.of("R. Sharma", "Y. Jaiswal", "V. Kohli", "S. Yadav", "H. Pandya",
                    "R. Pant", "R. Jadeja", "A. Patel", "K. Yadav", "J. Bumrah", "A. Singh"),
            "AUS", List.of("T. Head", "M. Marsh", "S. Smith", "G. Maxwell", "M. Stoinis",
                    "T. David", "J. Inglis", "P. Cummins", "M. Starc", "A. Zampa", "J. Hazlewood"),
            "ENG", List.of("P. Salt", "J. Buttler", "W. Jacks", "J. Bairstow", "H. Brook",
                    "L. Livingstone", "M. Ali", "S. Curran", "J. Archer", "A. Rashid", "M. Wood"),
            "SA", List.of("Q. de Kock", "R. Hendricks", "A. Markram", "H. Klaasen", "D. Miller",
                    "T. Stubbs", "M. Jansen", "K. Maharaj", "K. Rabada", "A. Nortje", "T. Shamsi"),
            "NZ", List.of("F. Allen", "D. Conway", "K. Williamson", "R. Ravindra", "D. Mitchell",
                    "G. Phillips", "M. Bracewell", "M. Santner", "T. Southee", "T. Boult", "L. Ferguson"),
            "PAK", List.of("M. Rizwan", "S. Ayub", "B. Azam", "F. Zaman", "U. Khan",
                    "I. Ahmed", "S. Khan", "I. Wasim", "S. Afridi", "N. Shah", "H. Rauf")
    );

    private static final java.util.Map<String, List<String>> TEAM_BOWLERS = java.util.Map.of(
            "IND", List.of("J. Bumrah", "A. Singh", "K. Yadav", "H. Pandya", "A. Patel"),
            "AUS", List.of("M. Starc", "P. Cummins", "J. Hazlewood", "A. Zampa", "M. Stoinis"),
            "ENG", List.of("J. Archer", "M. Wood", "A. Rashid", "S. Curran", "L. Livingstone"),
            "SA", List.of("K. Rabada", "A. Nortje", "M. Jansen", "K. Maharaj", "T. Shamsi"),
            "NZ", List.of("T. Boult", "T. Southee", "L. Ferguson", "M. Santner", "R. Ravindra"),
            "PAK", List.of("S. Afridi", "N. Shah", "H. Rauf", "S. Khan", "I. Wasim")
    );

    @Scheduled(fixedDelay = 2800)
    public void tickDemoMatch() {
        try {
            simulateNextBall("demo");
        } catch (Exception e) {
            log.warn("Demo simulator tick failed: {}", e.getMessage());
        }
    }

    public synchronized Ball simulateNextBall(String matchId) {
        Ball saved = transactionTemplate.execute(status -> simulateBallTx(matchId));
        if (saved == null) {
            throw new IllegalStateException("Simulation transaction returned null");
        }
        var scorecard = scorecardService.computeScorecard(matchId);
        webSocketHandler.broadcastBall(saved, scorecard);
        predictionService.scoreOverIfCompleted(saved);
        aiMatchService.generateBallCommentaryAsync(saved);
        return saved;
    }

    private Ball simulateBallTx(String matchId) {
        Match match = matchRepository.findById(matchId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Match not found"));

        List<Ball> existing = ballRepository.findByMatchIdOrderBySeqAsc(matchId);
        int currentInnings = match.getCurrentInnings();

        int firstInningsRuns = 0;
        int currentInningsRuns = 0;
        int legalBallsInInnings = 0;
        int wicketsInInnings = 0;
        int lastSeq = 0;

        // Reconstruct striker / non-striker indices deterministically from innings history
        int strikerIdx = 0;
        int nonStrikerIdx = 1;
        int nextBatterIdx = 2;

        for (Ball b : existing) {
            if (b.getSeq() > lastSeq) {
                lastSeq = b.getSeq();
            }
            if (b.getInnings() == 1) {
                firstInningsRuns += b.getRuns() + b.getExtras();
            }
            if (b.getInnings() == currentInnings) {
                currentInningsRuns += b.getRuns() + b.getExtras();
                if (Boolean.TRUE.equals(b.getIsLegal())) {
                    legalBallsInInnings++;
                }
                if (Boolean.TRUE.equals(b.getIsWicket())) {
                    wicketsInInnings++;
                    strikerIdx = Math.min(nextBatterIdx, 10);
                    nextBatterIdx++;
                } else if (b.getRuns() % 2 == 1) {
                    int tmp = strikerIdx;
                    strikerIdx = nonStrikerIdx;
                    nonStrikerIdx = tmp;
                }
                if (Boolean.TRUE.equals(b.getIsLegal()) && b.getBallInOver() == 6) {
                    int tmp = strikerIdx;
                    strikerIdx = nonStrikerIdx;
                    nonStrikerIdx = tmp;
                }
            }
        }

        boolean targetChased = currentInnings == 2 && currentInningsRuns >= firstInningsRuns + 1;

        // Switch innings at 20 overs, 10 wickets, or target chased; reset after innings 2
        if (legalBallsInInnings >= 120 || wicketsInInnings >= 10 || targetChased) {
            aiMatchService.generateInningsSummaryAsync(matchId, currentInnings);
            if (currentInnings == 1) {
                currentInnings = 2;
                match.setCurrentInnings(2);
                matchRepository.save(match);
                legalBallsInInnings = 0;
                wicketsInInnings = 0;
                strikerIdx = 0;
                nonStrikerIdx = 1;
            } else {
                saveCompletedMatchHistory(match, existing, firstInningsRuns, currentInningsRuns, wicketsInInnings, legalBallsInInnings);
                ballRepository.deleteByMatchId(matchId);
                predictionRepository.deleteByMatchId(matchId);
                MatchFixture nextFixture = nextRotationFixture(match);
                match.setTeamA(nextFixture.teamA());
                match.setTeamB(nextFixture.teamB());
                match.setTitle(nextFixture.title());
                currentInnings = 1;
                match.setCurrentInnings(1);
                matchRepository.save(match);
                legalBallsInInnings = 0;
                wicketsInInnings = 0;
                lastSeq = 0;
                strikerIdx = 0;
                nonStrikerIdx = 1;
            }
        }

        int outcome = random.nextInt(100);
        boolean isLegal = true;
        int runs = 0;
        int extras = 0;
        String extraType = null;
        boolean isWicket = false;
        String wicketType = null;

        if (outcome < 28) {
            runs = 0;
        } else if (outcome < 58) {
            runs = 1;
        } else if (outcome < 70) {
            runs = 2;
        } else if (outcome < 74) {
            runs = 3;
        } else if (outcome < 86) {
            runs = 4;
        } else if (outcome < 92) {
            runs = 6;
        } else if (outcome < 96) {
            isLegal = false;
            extras = 1;
            extraType = random.nextBoolean() ? "WD" : "NB";
        } else {
            isWicket = true;
            wicketType = List.of("CAUGHT", "BOWLED", "LBW").get(random.nextInt(3));
        }

        int nextLegalCount = isLegal ? legalBallsInInnings + 1 : legalBallsInInnings;
        int overNum = (nextLegalCount == 0) ? 0 : (nextLegalCount - 1) / 6;
        int ballInOver = (nextLegalCount == 0) ? 1 : ((nextLegalCount - 1) % 6) + 1;

        String battingTeam = currentInnings == 1 ? match.getTeamA() : match.getTeamB();
        String bowlingTeam = currentInnings == 1 ? match.getTeamB() : match.getTeamA();
        List<String> batters = TEAM_BATTERS.getOrDefault(battingTeam, TEAM_BATTERS.get("IND"));
        List<String> bowlers = TEAM_BOWLERS.getOrDefault(bowlingTeam, TEAM_BOWLERS.get("AUS"));
        String batsman = batters.get(Math.min(strikerIdx, batters.size() - 1));
        String bowler = bowlers.get(overNum % bowlers.size());

        return ballRepository.save(Ball.builder()
                .matchId(matchId)
                .seq(lastSeq + 1)
                .innings(currentInnings)
                .overNum(overNum)
                .ballInOver(ballInOver)
                .isLegal(isLegal)
                .runs(runs)
                .extras(extras)
                .extraType(extraType)
                .isWicket(isWicket)
                .wicketType(wicketType)
                .batsman(batsman)
                .bowler(bowler)
                .build());
    }

    private void saveCompletedMatchHistory(
            Match match,
            List<Ball> existing,
            int inn1Runs,
            int inn2Runs,
            int inn2Wickets,
            int inn2LegalBalls) {
        int inn1Wickets = 0;
        int inn1LegalBalls = 0;
        for (Ball b : existing) {
            if (b.getInnings() == 1) {
                if (Boolean.TRUE.equals(b.getIsWicket())) inn1Wickets++;
                if (Boolean.TRUE.equals(b.getIsLegal())) inn1LegalBalls++;
            }
        }
        String scoreA = inn1Runs + "/" + inn1Wickets + " (" + (inn1LegalBalls / 6) + "." + (inn1LegalBalls % 6) + ")";
        String scoreB = inn2Runs + "/" + inn2Wickets + " (" + (inn2LegalBalls / 6) + "." + (inn2LegalBalls % 6) + ")";
        String result;
        if (inn2Runs >= inn1Runs + 1) {
            result = match.getTeamB() + " won by " + (10 - inn2Wickets) + " wicket(s)";
        } else if (inn2Runs == inn1Runs) {
            result = "Match tied";
        } else {
            result = match.getTeamA() + " won by " + (inn1Runs - inn2Runs) + " run(s)";
        }
        matchHistoryRepository.save(MatchHistory.builder()
                .matchId(match.getId())
                .title(match.getTitle())
                .teamA(match.getTeamA())
                .teamB(match.getTeamB())
                .teamAScore(scoreA)
                .teamBScore(scoreB)
                .result(result)
                .build());
    }

    private MatchFixture nextRotationFixture(Match match) {
        for (int i = 0; i < MATCH_ROTATION.size(); i++) {
            MatchFixture f = MATCH_ROTATION.get(i);
            if (f.teamA().equalsIgnoreCase(match.getTeamA()) && f.teamB().equalsIgnoreCase(match.getTeamB())) {
                return MATCH_ROTATION.get((i + 1) % MATCH_ROTATION.size());
            }
        }
        return MATCH_ROTATION.get(1);
    }
}
