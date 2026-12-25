package com.krikbuzz.live;

import com.krikbuzz.live.model.Ball;
import com.krikbuzz.live.repository.BallRepository;
import com.krikbuzz.live.ws.MatchWebSocketHandler;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.time.Instant;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class MatchWebSocketHandlerTest {

    @Mock private BallRepository ballRepository;
    @Mock private StringRedisTemplate redisTemplate;
    @Spy private ObjectMapper objectMapper = new ObjectMapper();

    @InjectMocks
    private MatchWebSocketHandler handler;

    @Test
    void replaysMissedBallsInOrderAndDeliversLiveBalls() throws Exception {
        WebSocketSession session = mock(WebSocketSession.class);
        when(session.getId()).thenReturn("sess-1");
        when(session.getUri()).thenReturn(new URI("ws://localhost:8081/ws?matchId=demo&since=102"));
        when(session.isOpen()).thenReturn(true);

        Ball b103 = Ball.builder().matchId("demo").seq(103).innings(1).overNum(17).ballInOver(1)
                .runs(1).batsman("V. Kohli").bowler("M. Starc").createdAt(Instant.now()).build();
        Ball b104 = Ball.builder().matchId("demo").seq(104).innings(1).overNum(17).ballInOver(2)
                .runs(4).batsman("V. Kohli").bowler("M. Starc").createdAt(Instant.now()).build();
        when(ballRepository.findByMatchIdAndSeqGreaterThanOrderBySeqAsc("demo", 102))
                .thenReturn(List.of(b103, b104));

        handler.afterConnectionEstablished(session);

        Ball b105 = Ball.builder().matchId("demo").seq(105).innings(1).overNum(17).ballInOver(3)
                .runs(6).batsman("V. Kohli").bowler("M. Starc").createdAt(Instant.now()).build();
        handler.deliverLocally("demo", handler.toBallPayload(b105, null));

        ArgumentCaptor<TextMessage> captor = ArgumentCaptor.forClass(TextMessage.class);
        verify(session, times(3)).sendMessage(captor.capture());

        List<Integer> seqs = captor.getAllValues().stream()
                .map(m -> objectMapper.readTree(m.getPayload()).get("seq").asInt())
                .toList();
        assertEquals(List.of(103, 104, 105), seqs);
    }
}
