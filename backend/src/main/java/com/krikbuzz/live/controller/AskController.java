package com.krikbuzz.live.controller;

import com.krikbuzz.live.service.AiMatchService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/matches/{matchId}/ask")
@RequiredArgsConstructor
public class AskController {

    private final AiMatchService aiMatchService;

    public record AskRequest(@NotBlank String question) {}

    @PostMapping
    public Map<String, String> ask(
            @PathVariable String matchId,
            @Valid @RequestBody AskRequest req) {
        return Map.of("answer", aiMatchService.askMatch(matchId, req.question()));
    }
}
