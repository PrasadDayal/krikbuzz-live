package com.krikbuzz.live.service;

import com.krikbuzz.live.model.ChatMessage;
import com.krikbuzz.live.model.User;
import com.krikbuzz.live.repository.ChatMessageRepository;
import com.krikbuzz.live.repository.MatchRepository;
import com.krikbuzz.live.repository.UserRepository;
import com.krikbuzz.live.ws.MatchWebSocketHandler;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Slf4j
@Service
@RequiredArgsConstructor
public class ChatService {

    private static final int MAX_MESSAGES_PER_WINDOW = 5;
    private static final long WINDOW_SECONDS = 10;

    private final ChatMessageRepository chatMessageRepository;
    private final MatchRepository matchRepository;
    private final UserRepository userRepository;
    private final AiMatchService aiMatchService;
    private final MatchWebSocketHandler webSocketHandler;
    private final StringRedisTemplate redisTemplate;

    private final Map<String, Deque<Instant>> fallbackWindows = new ConcurrentHashMap<>();

    public ChatMessage postMessage(String matchId, Long userId, String text) {
        if (!matchRepository.existsById(matchId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Match not found");
        }
        String sanitized = text == null ? "" : text
                .replaceAll("<[^>]*>", "")
                .replaceAll("[\\p{Cntrl}&&[^\r\n\t]]", "")
                .trim();
        if (sanitized.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Message cannot be empty");
        }
        if (sanitized.length() > 500) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Message must be at most 500 characters");
        }

        enforceRateLimit(matchId, userId);

        if (aiMatchService.isAbusive(sanitized)) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Message blocked by moderation");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));

        ChatMessage saved = chatMessageRepository.save(ChatMessage.builder()
                .matchId(matchId)
                .userId(userId)
                .userName(user.getName())
                .text(sanitized)
                .build());

        webSocketHandler.broadcastEvent(matchId, Map.of(
                "type", "chat",
                "id", saved.getId(),
                "matchId", saved.getMatchId(),
                "userId", saved.getUserId(),
                "userName", saved.getUserName(),
                "text", saved.getText(),
                "createdAt", saved.getCreatedAt().toString()
        ));

        return saved;
    }

    public List<ChatMessage> getRecentMessages(String matchId) {
        List<ChatMessage> latest = new ArrayList<>(
                chatMessageRepository.findTop50ByMatchIdOrderByCreatedAtDesc(matchId));
        Collections.reverse(latest);
        return latest;
    }

    private void enforceRateLimit(String matchId, Long userId) {
        String key = "ratelimit:chat:" + matchId + ":" + userId;
        try {
            Long count = redisTemplate.opsForValue().increment(key);
            if (count != null && count == 1L) {
                redisTemplate.expire(key, Duration.ofSeconds(WINDOW_SECONDS));
            }
            if (count != null && count > MAX_MESSAGES_PER_WINDOW) {
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                        "Rate limit exceeded: max 5 messages per 10 seconds");
            }
            return;
        } catch (ResponseStatusException rse) {
            throw rse;
        } catch (Exception e) {
            log.debug("Redis unavailable for rate limit, using in-memory fallback: {}", e.getMessage());
        }

        Instant cutoff = Instant.now().minusSeconds(WINDOW_SECONDS);
        Deque<Instant> deque = fallbackWindows.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (deque) {
            while (!deque.isEmpty() && deque.peekFirst().isBefore(cutoff)) {
                deque.pollFirst();
            }
            if (deque.size() >= MAX_MESSAGES_PER_WINDOW) {
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                        "Rate limit exceeded: max 5 messages per 10 seconds");
            }
            deque.addLast(Instant.now());
        }
    }
}
