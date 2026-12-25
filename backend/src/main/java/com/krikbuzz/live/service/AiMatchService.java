package com.krikbuzz.live.service;

import com.krikbuzz.live.model.Ball;
import com.krikbuzz.live.model.Match;
import com.krikbuzz.live.repository.BallRepository;
import com.krikbuzz.live.repository.MatchRepository;
import com.krikbuzz.live.ws.MatchWebSocketHandler;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.*;
import java.util.regex.Pattern;

@Slf4j
@Service
@RequiredArgsConstructor
public class AiMatchService {

    private static final Pattern LOCAL_PROFANITY = Pattern.compile(
            "\\b(fuck|shit|bitch|asshole|bastard|idiot|stupid|moron|mc|bc|chutiya|madarchod|behenchod|gaandu|harami|kamina|slut|whore)\\b",
            Pattern.CASE_INSENSITIVE
    );

    private final BallRepository ballRepository;
    private final MatchRepository matchRepository;
    private final ScorecardService scorecardService;
    private final MatchWebSocketHandler webSocketHandler;
    private final ObjectMapper objectMapper;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(4))
            .build();

    private volatile long quotaCooldownUntilMs = 0L;

    @Value("${app.gemini.api-key:}")
    private String geminiApiKey;

    public boolean isAbusive(String text) {
        if (text == null || text.isBlank()) {
            return false;
        }
        if (LOCAL_PROFANITY.matcher(text).find()) {
            return true;
        }
        if (geminiApiKey == null || geminiApiKey.isBlank()) {
            return false;
        }
        try {
            String prompt = """
                    You are a strict chat moderator for a live cricket fan chat.
                    Reply with ONLY one word: BLOCK or ALLOW.
                    Reply BLOCK if the message contains hate speech, slurs, profanity, harassment, threats, or personal abuse.
                    Otherwise reply ALLOW.
                    Message: "%s"
                    """.formatted(text.replace("\"", "'"));
            String reply = callGemini(prompt, 0.0);
            return reply != null && reply.trim().toUpperCase().startsWith("BLOCK");
        } catch (Exception e) {
            log.warn("Gemini moderation fallback (allowing): {}", e.getMessage());
            return false;
        }
    }

    @Async
    public void generateBallCommentaryAsync(Ball ball) {
        try {
            String line = buildCommentary(ball);
            ball.setCommentary(line);
            ballRepository.save(ball);

            webSocketHandler.broadcastEvent(ball.getMatchId(), Map.of(
                    "type", "commentary",
                    "matchId", ball.getMatchId(),
                    "seq", ball.getSeq(),
                    "text", line
            ));
        } catch (Exception e) {
            log.warn("Async commentary failed for seq {}: {}", ball.getSeq(), e.getMessage());
        }
    }

    @Async
    public void generateInningsSummaryAsync(String matchId, int innings) {
        try {
            List<Ball> inningsBalls = ballRepository.findByMatchIdOrderBySeqAsc(matchId).stream()
                    .filter(b -> b.getInnings() == innings)
                    .toList();
            if (inningsBalls.isEmpty()) {
                return;
            }
            int totalRuns = inningsBalls.stream().mapToInt(b -> b.getRuns() + b.getExtras()).sum();
            long totalWickets = inningsBalls.stream().filter(b -> Boolean.TRUE.equals(b.getIsWicket())).count();
            long boundaries = inningsBalls.stream().filter(b -> b.getRuns() == 4 || b.getRuns() == 6).count();

            List<String> highlights = null;
            if (geminiApiKey != null && !geminiApiKey.isBlank()) {
                try {
                    String statsJson = objectMapper.writeValueAsString(Map.of(
                            "innings", innings,
                            "runs", totalRuns,
                            "wickets", totalWickets,
                            "balls", inningsBalls.size(),
                            "boundaries", boundaries
                    ));
                    String prompt = "Give exactly 3 short bullet highlights (one per line, no numbering) from ONLY this innings JSON: " + statsJson;
                    String reply = callGemini(prompt, 0.3);
                    if (reply != null && !reply.isBlank()) {
                        List<String> parsed = Arrays.stream(reply.split("\\r?\\n"))
                                .map(s -> s.replaceFirst("^[-*•\\d.\\s]+", "").trim())
                                .filter(s -> !s.isBlank())
                                .limit(3)
                                .toList();
                        if (parsed.size() == 3) {
                            highlights = parsed;
                        }
                    }
                } catch (Exception ignored) {
                    // fall back to deterministic highlights
                }
            }
            if (highlights == null) {
                highlights = List.of(
                        "Innings " + innings + " finished at " + totalRuns + "/" + totalWickets + ".",
                        boundaries + " boundaries were struck across " + inningsBalls.size() + " deliveries.",
                        "Momentum shifted into the next phase of the contest."
                );
            }

            webSocketHandler.broadcastEvent(matchId, Map.of(
                    "type", "innings_summary",
                    "matchId", matchId,
                    "innings", innings,
                    "highlights", highlights
            ));
        } catch (Exception e) {
            log.warn("Innings summary failed: {}", e.getMessage());
        }
    }

    public String askMatch(String matchId, String question) {
        Match match = matchRepository.findById(matchId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Match not found"));

        var scorecard = scorecardService.computeScorecard(matchId);
        List<Ball> balls = ballRepository.findByMatchIdOrderBySeqAsc(matchId);

        Map<String, Integer> batterRuns = new LinkedHashMap<>();
        Map<String, Integer> batterBalls = new LinkedHashMap<>();
        Map<String, Integer> bowlerWickets = new LinkedHashMap<>();

        for (Ball b : balls) {
            if (b.getInnings() == match.getCurrentInnings()) {
                batterRuns.merge(b.getBatsman(), b.getRuns(), Integer::sum);
                if (Boolean.TRUE.equals(b.getIsLegal())) {
                    batterBalls.merge(b.getBatsman(), 1, Integer::sum);
                }
                if (Boolean.TRUE.equals(b.getIsWicket())) {
                    bowlerWickets.merge(b.getBowler(), 1, Integer::sum);
                }
            }
        }

        List<Map<String, Object>> topScorers = batterRuns.entrySet().stream()
                .sorted(Map.Entry.<String, Integer>comparingByValue().reversed())
                .limit(5)
                .map(e -> Map.<String, Object>of(
                        "player", e.getKey(),
                        "runs", e.getValue(),
                        "balls", batterBalls.getOrDefault(e.getKey(), 0)))
                .toList();

        List<Map<String, Object>> topBowlers = bowlerWickets.entrySet().stream()
                .sorted(Map.Entry.<String, Integer>comparingByValue().reversed())
                .limit(5)
                .map(e -> Map.<String, Object>of(
                        "player", e.getKey(),
                        "wickets", e.getValue()))
                .toList();

        Map<String, Object> context = new LinkedHashMap<>();
        context.put("matchTitle", match.getTitle());
        context.put("teamA", match.getTeamA());
        context.put("teamB", match.getTeamB());
        context.put("scorecard", scorecard);
        context.put("topScorers", topScorers);
        context.put("topBowlers", topBowlers);
        context.put("totalRecordedBalls", balls.size());

        if (geminiApiKey != null && !geminiApiKey.isBlank()) {
            try {
                String contextJson = objectMapper.writeValueAsString(context);
                String prompt = """
                        You are Krikbuzz AI, a factual cricket match assistant.
                        Answer the user's question using ONLY the JSON match data below.
                        Rules:
                        1. Never invent, estimate, or recall any numbers, players, or facts outside the JSON.
                        2. If the JSON does not contain enough data to answer, say: "I cannot answer that from the available match data."
                        3. Keep the answer concise (1-2 sentences).

                        Match Data JSON:
                        %s

                        Question: %s
                        """.formatted(contextJson, question);
                String answer = callGemini(prompt, 0.1);
                if (answer != null && !answer.isBlank() && containsOnlyContextNumbers(answer, contextJson)) {
                    return answer.trim();
                }
            } catch (Exception e) {
                log.warn("Gemini askMatch failed, using grounded fallback: {}", e.getMessage());
            }
        }

        return deterministicAskFallback(question, scorecard, topScorers, topBowlers);
    }

    private String deterministicAskFallback(
            String question,
            ScorecardService.ScorecardDto scorecard,
            List<Map<String, Object>> topScorers,
            List<Map<String, Object>> topBowlers) {
        String q = question.toLowerCase();
        if (q.contains("top scorer") || q.contains("most runs") || q.contains("highest") || q.contains("batsman") || q.contains("batter")) {
            if (topScorers.isEmpty()) {
                return "No batting data has been recorded yet in this innings.";
            }
            var top = topScorers.get(0);
            return top.get("player") + " is the top scorer with " + top.get("runs")
                    + " runs off " + top.get("balls") + " balls.";
        }
        if (q.contains("wicket") || q.contains("bowler")) {
            if (topBowlers.isEmpty()) {
                return "No wickets have fallen yet in the current innings (total wickets: " + scorecard.wickets() + ").";
            }
            var top = topBowlers.get(0);
            return top.get("player") + " leads the bowling with " + top.get("wickets") + " wicket(s).";
        }
        if (q.contains("score") || q.contains("run rate") || q.contains("over")) {
            return String.format("The current score is %d/%d in %s overs (Run Rate: %.2f).",
                    scorecard.runs(), scorecard.wickets(), scorecard.overs(), scorecard.runRate());
        }
        return "I cannot answer that from the available match data.";
    }

    private String buildCommentary(Ball ball) {
        if (geminiApiKey != null && !geminiApiKey.isBlank()) {
            try {
                String ballJson = objectMapper.writeValueAsString(Map.of(
                        "over", ball.getOverNum() + "." + ball.getBallInOver(),
                        "batsman", ball.getBatsman(),
                        "bowler", ball.getBowler(),
                        "runs", ball.getRuns(),
                        "extras", ball.getExtras(),
                        "extraType", ball.getExtraType() == null ? "" : ball.getExtraType(),
                        "isWicket", ball.getIsWicket(),
                        "wicketType", ball.getWicketType() == null ? "" : ball.getWicketType()
                ));
                String prompt = """
                        Write exactly ONE punchy, exciting cricket commentary sentence (max 18 words) using ONLY this ball JSON. Do not invent score totals or unmentioned details.
                        %s
                        """.formatted(ballJson);
                String reply = callGemini(prompt, 0.4);
                if (reply != null && !reply.isBlank()) {
                    return reply.trim().replaceAll("\\s+", " ");
                }
            } catch (Exception e) {
                log.warn("Gemini commentary fallback: {}", e.getMessage());
            }
        }
        if (Boolean.TRUE.equals(ball.getIsWicket())) {
            return "OUT! " + ball.getBowler() + " strikes — " + ball.getBatsman()
                    + " departs (" + ball.getWicketType() + ")!";
        }
        if (ball.getExtraType() != null) {
            return ball.getBowler() + " bowls a " + ball.getExtraType() + ", "
                    + ball.getExtras() + " extra run(s) added.";
        }
        if (ball.getRuns() == 6) {
            return "MASSIVE SIX! " + ball.getBatsman() + " launches " + ball.getBowler() + " over the ropes!";
        }
        if (ball.getRuns() == 4) {
            return "CRACKING FOUR! " + ball.getBatsman() + " pierces the gap off " + ball.getBowler() + ".";
        }
        if (ball.getRuns() == 0) {
            return "Tight delivery from " + ball.getBowler() + ", " + ball.getBatsman() + " defends for no run.";
        }
        return ball.getBatsman() + " works " + ball.getBowler() + " away for " + ball.getRuns() + " run(s).";
    }

    private boolean containsOnlyContextNumbers(String answer, String contextJson) {
        var matcher = Pattern.compile("\\b\\d+(?:\\.\\d+)?\\b").matcher(answer);
        while (matcher.find()) {
            String num = matcher.group();
            if (!contextJson.contains(num)) {
                return false;
            }
        }
        return true;
    }

    private String callGemini(String prompt, double temperature) throws Exception {
        if (System.currentTimeMillis() < quotaCooldownUntilMs) {
            throw new IllegalStateException("Gemini quota cooldown active");
        }
        String url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key="
                + geminiApiKey;
        Map<String, Object> body = Map.of(
                "contents", List.of(Map.of("parts", List.of(Map.of("text", prompt)))),
                "generationConfig", Map.of("temperature", temperature, "maxOutputTokens", 150)
        );
        String payload = objectMapper.writeValueAsString(body);

        for (int attempt = 0; attempt < 2; attempt++) {
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(6))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(payload))
                    .build();

            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() == 429) {
                quotaCooldownUntilMs = System.currentTimeMillis() + 30_000L;
                throw new IllegalStateException("Gemini HTTP 429 quota exceeded");
            }
            if (resp.statusCode() >= 500 && attempt == 0) {
                Thread.sleep(250);
                continue;
            }
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                throw new IllegalStateException("Gemini HTTP " + resp.statusCode());
            }
            JsonNode root = objectMapper.readTree(resp.body());
            return root.path("candidates").path(0).path("content").path("parts").path(0).path("text").asText(null);
        }
        return null;
    }
}
