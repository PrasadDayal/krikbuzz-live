package com.krikbuzz.live.controller;

import com.krikbuzz.live.model.Ball;
import com.krikbuzz.live.model.Match;
import com.krikbuzz.live.model.MatchHistory;
import com.krikbuzz.live.repository.BallRepository;
import com.krikbuzz.live.repository.ChatMessageRepository;
import com.krikbuzz.live.repository.MatchHistoryRepository;
import com.krikbuzz.live.repository.MatchRepository;
import com.krikbuzz.live.repository.PredictionRepository;
import com.krikbuzz.live.service.BallSimulatorService;
import com.krikbuzz.live.service.ScorecardService;
import com.krikbuzz.live.ws.MatchWebSocketHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/matches")
@RequiredArgsConstructor
public class MatchController {

    private final MatchRepository matchRepository;
    private final BallRepository ballRepository;
    private final ChatMessageRepository chatMessageRepository;
    private final PredictionRepository predictionRepository;
    private final MatchHistoryRepository matchHistoryRepository;
    private final ScorecardService scorecardService;
    private final BallSimulatorService ballSimulatorService;
    private final MatchWebSocketHandler webSocketHandler;

    @GetMapping
    public List<Map<String, Object>> listMatches() {
        return matchRepository.findAll().stream()
                .map(m -> Map.<String, Object>of(
                        "id", m.getId(),
                        "title", m.getTitle(),
                        "teamA", m.getTeamA(),
                        "teamB", m.getTeamB(),
                        "status", m.getStatus(),
                        "currentInnings", m.getCurrentInnings(),
                        "scorecard", scorecardService.computeScorecard(m.getId())
                ))
                .toList();
    }

    @GetMapping("/history")
    public Map<String, List<MatchHistory>> getHistory() {
        return Map.of("history", matchHistoryRepository.findTop20ByOrderByFinishedAtDesc());
    }

    @GetMapping("/{id}")
    public Map<String, Object> getMatch(@PathVariable String id) {
        Match m = matchRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Match not found"));
        return Map.of(
                "match", m,
                "scorecard", scorecardService.computeScorecard(id)
        );
    }

    @GetMapping("/{id}/balls")
    public Map<String, Object> getBalls(
            @PathVariable String id,
            @RequestParam(defaultValue = "0") int since) {
        if (!matchRepository.existsById(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Match not found");
        }
        List<Map<String, Object>> balls = ballRepository
                .findByMatchIdAndSeqGreaterThanOrderBySeqAsc(id, since)
                .stream()
                .map(b -> webSocketHandler.toBallPayload(b, null))
                .toList();
        return Map.of("balls", balls);
    }

    @PostMapping("/{id}/simulate")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> simulateBall(@PathVariable String id) {
        Ball ball = ballSimulatorService.simulateNextBall(id);
        return Map.of(
                "ball", webSocketHandler.toBallPayload(ball, null),
                "scorecard", scorecardService.computeScorecard(id)
        );
    }

    @GetMapping("/{id}/admin/stats")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> getAdminStats(@PathVariable String id) {
        return Map.of(
                "matchId", id,
                "connectedClients", webSocketHandler.getConnectedClientsCount(id),
                "totalConnectedClients", webSocketHandler.getTotalConnectedClientsCount()
        );
    }

    @DeleteMapping("/{id}/chat")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public Map<String, Object> clearChat(@PathVariable String id) {
        chatMessageRepository.deleteByMatchId(id);
        return Map.of("status", "cleared", "matchId", id);
    }

    @PostMapping("/{id}/reset")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public Map<String, Object> resetMatch(@PathVariable String id) {
        Match match = matchRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Match not found"));
        ballRepository.deleteByMatchId(id);
        predictionRepository.deleteByMatchId(id);
        match.setCurrentInnings(1);
        matchRepository.save(match);
        return Map.of("status", "reset", "matchId", id);
    }

    @DeleteMapping("/history")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public Map<String, Object> clearHistory() {
        matchHistoryRepository.deleteAll();
        return Map.of("status", "cleared");
    }
}
