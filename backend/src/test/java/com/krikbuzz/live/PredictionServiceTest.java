package com.krikbuzz.live;

import com.krikbuzz.live.model.Ball;
import com.krikbuzz.live.model.Match;
import com.krikbuzz.live.model.Prediction;
import com.krikbuzz.live.repository.BallRepository;
import com.krikbuzz.live.repository.MatchRepository;
import com.krikbuzz.live.repository.PredictionRepository;
import com.krikbuzz.live.service.PredictionService;
import com.krikbuzz.live.ws.MatchWebSocketHandler;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PredictionServiceTest {

    @Mock private PredictionRepository predictionRepository;
    @Mock private MatchRepository matchRepository;
    @Mock private BallRepository ballRepository;
    @Mock private MatchWebSocketHandler webSocketHandler;

    @InjectMocks
    private PredictionService predictionService;

    @Test
    void rejectsPredictionWhenOverAlreadyStarted() {
        Match match = Match.builder().id("demo").currentInnings(1).build();
        when(matchRepository.findById("demo")).thenReturn(Optional.of(match));
        when(ballRepository.findByMatchIdOrderBySeqAsc("demo")).thenReturn(List.of(
                Ball.builder().matchId("demo").seq(1).innings(1).overNum(2).ballInOver(1).build()
        ));

        assertThrows(ResponseStatusException.class,
                () -> predictionService.submitPrediction("demo", 1L, 1, 2, "6-10"));
    }

    @Test
    void scoresExact10Adjacent3AndMiss0WhenOverCompletes() {
        List<Ball> overBalls = List.of(
                Ball.builder().matchId("demo").innings(1).overNum(1).ballInOver(1).isLegal(true).runs(4).extras(0).build(),
                Ball.builder().matchId("demo").innings(1).overNum(1).ballInOver(6).isLegal(true).runs(4).extras(0).build()
        ); // total 8 runs -> bucket "6-10"
        when(ballRepository.findByMatchIdOrderBySeqAsc("demo")).thenReturn(overBalls);

        Prediction exact = Prediction.builder().matchId("demo").userId(1L).innings(1).overNum(1).bucket("6-10").build();
        Prediction adjacent = Prediction.builder().matchId("demo").userId(2L).innings(1).overNum(1).bucket("0-5").build();
        Prediction adjacentHigh = Prediction.builder().matchId("demo").userId(3L).innings(1).overNum(1).bucket("11+").build();
        when(predictionRepository.findByMatchIdAndInningsAndOverNumAndScoredFalse("demo", 1, 1))
                .thenReturn(List.of(exact, adjacent, adjacentHigh));
        when(predictionRepository.findLeaderboardRows("demo")).thenReturn(List.of());

        predictionService.scoreOverIfCompleted(overBalls.get(1));

        assertEquals(10, exact.getPoints());
        assertEquals(3, adjacent.getPoints());
        assertEquals(3, adjacentHigh.getPoints());
        assertTrue(exact.getScored());
        verify(predictionRepository).saveAll(any());
        verify(webSocketHandler).broadcastEvent(eq("demo"), any());
    }
}
