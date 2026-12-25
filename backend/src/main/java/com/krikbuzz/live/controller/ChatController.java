package com.krikbuzz.live.controller;

import com.krikbuzz.live.model.ChatMessage;
import com.krikbuzz.live.service.ChatService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/matches/{matchId}/chat")
@RequiredArgsConstructor
public class ChatController {

    private final ChatService chatService;

    public record ChatRequest(@NotBlank String text) {}

    @GetMapping
    public Map<String, List<ChatMessage>> getChat(@PathVariable String matchId) {
        return Map.of("messages", chatService.getRecentMessages(matchId));
    }

    @PostMapping
    public ResponseEntity<ChatMessage> postChat(
            @PathVariable String matchId,
            @Valid @RequestBody ChatRequest req,
            Authentication auth) {
        Long userId = (Long) auth.getPrincipal();
        ChatMessage saved = chatService.postMessage(matchId, userId, req.text());
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }
}
