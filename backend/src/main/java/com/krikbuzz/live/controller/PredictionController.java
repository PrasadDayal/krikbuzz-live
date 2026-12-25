package com.krikbuzz.live.controller;

import com.krikbuzz.live.model.Prediction;
import com.krikbuzz.live.service.PredictionService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/matches/{matchId}")
@RequiredArgsConstructor
public class PredictionController {

    private final PredictionService predictionService;

    public record PredictionRequest(
            @NotNull Integer innings,
            @NotNull Integer over,
            @NotBlank String bucket) {}

    @PostMapping("/predictions")
    public ResponseEntity<Prediction> submitPrediction(
            @PathVariable String matchId,
            @Valid @RequestBody PredictionRequest req,
            Authentication auth) {
        Long userId = (Long) auth.getPrincipal();
        Prediction saved = predictionService.submitPrediction(
                matchId, userId, req.innings(), req.over(), req.bucket());
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    @GetMapping("/predictions/me")
    public Map<String, Object> myPredictions(
            @PathVariable String matchId,
            Authentication auth) {
        Long userId = (Long) auth.getPrincipal();
        return Map.of("predictions", predictionService.getUserPredictions(matchId, userId));
    }

    @GetMapping("/leaderboard")
    public Map<String, Object> leaderboard(@PathVariable String matchId) {
        return Map.of("leaderboard", predictionService.getLeaderboard(matchId));
    }
}
