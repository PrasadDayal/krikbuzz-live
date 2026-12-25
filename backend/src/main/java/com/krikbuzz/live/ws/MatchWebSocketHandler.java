package com.krikbuzz.live.ws;

import com.krikbuzz.live.model.Ball;
import com.krikbuzz.live.repository.BallRepository;
import com.krikbuzz.live.service.ScorecardService.ScorecardDto;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.PingMessage;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.ConcurrentWebSocketSessionDecorator;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.nio.ByteBuffer;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedQueue;

@Slf4j
@Component
@RequiredArgsConstructor
public class MatchWebSocketHandler extends TextWebSocketHandler {

    private static final int SEND_TIME_LIMIT_MS = 2000;
    private static final int BUFFER_SIZE_LIMIT_BYTES = 64 * 1024;

    private final BallRepository ballRepository;
    private final ObjectMapper objectMapper;
    private final StringRedisTemplate redisTemplate;

    private final Map<String, Set<SessionState>> sessionsByMatch = new ConcurrentHashMap<>();
    private final Map<String, SessionState> stateBySessionId = new ConcurrentHashMap<>();

    private static class SessionState {
        final WebSocketSession session;
        final String matchId;
        final Queue<Map<String, Object>> buffer = new ConcurrentLinkedQueue<>();
        volatile boolean replaying = true;
        int lastSentSeq = 0;

        SessionState(WebSocketSession session, String matchId) {
            this.session = session;
            this.matchId = matchId;
        }
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession rawSession) throws Exception {
        WebSocketSession safeSession = new ConcurrentWebSocketSessionDecorator(
                rawSession, SEND_TIME_LIMIT_MS, BUFFER_SIZE_LIMIT_BYTES);

        Map<String, String> params = parseQuery(rawSession.getUri());
        String matchId = params.getOrDefault("matchId", "demo");
        int since = parseIntOrDefault(params.get("since"), 0);

        SessionState state = new SessionState(safeSession, matchId);
        stateBySessionId.put(rawSession.getId(), state);
        sessionsByMatch.computeIfAbsent(matchId, k -> ConcurrentHashMap.newKeySet()).add(state);

        // 1. Replay missed balls from DB while live events queue in state.buffer
        List<Ball> missed = ballRepository.findByMatchIdAndSeqGreaterThanOrderBySeqAsc(matchId, since);
        for (Ball ball : missed) {
            sendPayload(state, toBallPayload(ball, null));
            state.lastSentSeq = Math.max(state.lastSentSeq, ball.getSeq());
        }

        // 2. Drain buffered live balls deduplicated by seq and switch to live mode
        synchronized (state) {
            while (!state.buffer.isEmpty()) {
                Map<String, Object> buffered = state.buffer.poll();
                Object seqObj = buffered.get("seq");
                if (seqObj instanceof Integer seq && seq <= state.lastSentSeq) {
                    continue;
                }
                sendPayload(state, buffered);
                if (seqObj instanceof Integer seq) {
                    state.lastSentSeq = Math.max(state.lastSentSeq, seq);
                }
            }
            state.replaying = false;
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        SessionState state = stateBySessionId.remove(session.getId());
        if (state != null) {
            Set<SessionState> set = sessionsByMatch.get(state.matchId);
            if (set != null) {
                set.remove(state);
            }
        }
    }

    @Scheduled(fixedRate = 25000)
    public void sendHeartbeats() {
        if (stateBySessionId.isEmpty()) {
            return;
        }
        PingMessage ping = new PingMessage(ByteBuffer.wrap("hb".getBytes()));
        for (SessionState state : stateBySessionId.values()) {
            if (state.session.isOpen()) {
                try {
                    state.session.sendMessage(ping);
                } catch (Exception e) {
                    log.debug("Heartbeat failed for session {}: {}", state.session.getId(), e.getMessage());
                }
            }
        }
    }

    public void broadcastBall(Ball ball, ScorecardDto scorecard) {
        Map<String, Object> payload = toBallPayload(ball, scorecard);
        broadcastEvent(ball.getMatchId(), payload);
    }

    public void broadcastEvent(String matchId, Map<String, Object> payload) {
        try {
            String json = objectMapper.writeValueAsString(payload);
            redisTemplate.convertAndSend(RedisPubSubConfig.MATCH_EVENTS_TOPIC, json);
            return;
        } catch (Exception e) {
            log.debug("Redis pub/sub unavailable, delivering locally: {}", e.getMessage());
        }
        deliverLocally(matchId, payload);
    }

    public void deliverLocally(String matchId, Map<String, Object> payload) {
        Set<SessionState> states = sessionsByMatch.get(matchId);
        if (states == null || states.isEmpty()) {
            return;
        }
        for (SessionState state : states) {
            if (state.replaying) {
                synchronized (state) {
                    if (state.replaying) {
                        state.buffer.add(payload);
                        continue;
                    }
                }
            }
            sendPayload(state, payload);
        }
    }

    private void sendPayload(SessionState state, Map<String, Object> payload) {
        if (!state.session.isOpen()) {
            return;
        }
        try {
            String json = objectMapper.writeValueAsString(payload);
            state.session.sendMessage(new TextMessage(json));
        } catch (Exception e) {
            log.warn("Failed to send WS message to session {}: {}", state.session.getId(), e.getMessage());
        }
    }

    public Map<String, Object> toBallPayload(Ball ball, ScorecardDto scorecard) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("type", "ball");
        map.put("seq", ball.getSeq());
        map.put("matchId", ball.getMatchId());
        map.put("innings", ball.getInnings());
        map.put("over", ball.getOverNum());
        map.put("ballInOver", ball.getBallInOver());
        map.put("isLegal", ball.getIsLegal());
        map.put("runs", ball.getRuns());
        map.put("extras", ball.getExtras());
        map.put("extraType", ball.getExtraType());
        map.put("isWicket", ball.getIsWicket());
        map.put("wicketType", ball.getWicketType());
        map.put("batsman", ball.getBatsman());
        map.put("bowler", ball.getBowler());
        map.put("commentary", ball.getCommentary());
        map.put("createdAt", ball.getCreatedAt().toString());
        if (scorecard != null) {
            map.put("scorecard", scorecard);
        }
        return map;
    }

    public int getConnectedClientsCount(String matchId) {
        return (int) sessionsByMatch.getOrDefault(matchId, Set.of()).stream()
                .filter(s -> s.session.isOpen())
                .count();
    }

    public int getTotalConnectedClientsCount() {
        return (int) stateBySessionId.values().stream()
                .filter(s -> s.session.isOpen())
                .count();
    }

    private Map<String, String> parseQuery(URI uri) {
        Map<String, String> map = new HashMap<>();
        if (uri == null || uri.getQuery() == null) {
            return map;
        }
        for (String pair : uri.getQuery().split("&")) {
            int idx = pair.indexOf('=');
            if (idx > 0) {
                map.put(pair.substring(0, idx), pair.substring(idx + 1));
            }
        }
        return map;
    }

    private int parseIntOrDefault(String value, int def) {
        if (value == null || value.isBlank()) {
            return def;
        }
        try {
            return Integer.parseInt(value);
        } catch (NumberFormatException e) {
            return def;
        }
    }
}
