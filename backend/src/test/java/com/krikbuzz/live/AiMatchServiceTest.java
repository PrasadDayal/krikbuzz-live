package com.krikbuzz.live;

import com.krikbuzz.live.model.Ball;
import com.krikbuzz.live.model.Match;
import com.krikbuzz.live.repository.BallRepository;
import com.krikbuzz.live.repository.MatchRepository;
import com.krikbuzz.live.service.AiMatchService;
import com.krikbuzz.live.service.ScorecardService;
import com.krikbuzz.live.ws.MatchWebSocketHandler;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AiMatchServiceTest {

    @Mock private BallRepository ballRepository;
    @Mock private MatchRepository matchRepository;
    @Mock private ScorecardService scorecardService;
    @Mock private MatchWebSocketHandler webSocketHandler;
    @Spy private ObjectMapper objectMapper = new ObjectMapper();

    @InjectMocks
    private AiMatchService aiMatchService;

    @Test
    void blocksAbusiveChatLocally() {
        assertTrue(aiMatchService.isAbusive("you are such an idiot"));
        assertFalse(aiMatchService.isAbusive("What a six by Kohli!"));
    }

    @Test
    void askMatchUsesGroundedStatsAndRefusesUnknownQuestions() {
        Match match = Match.builder().id("demo").title("IND vs AUS").teamA("IND").teamB("AUS").currentInnings(1).build();
        when(matchRepository.findById("demo")).thenReturn(Optional.of(match));
        when(scorecardService.computeScorecard("demo"))
                .thenReturn(new ScorecardService.ScorecardDto("demo", 1, 10, 0, "0.2", 30.0, 2, 2,
                        null, null, List.of(), List.of()));
        when(ballRepository.findByMatchIdOrderBySeqAsc("demo")).thenReturn(List.of(
                Ball.builder().matchId("demo").seq(1).innings(1).batsman("V. Kohli").bowler("M. Starc").runs(6).extras(0).isLegal(true).isWicket(false).build(),
                Ball.builder().matchId("demo").seq(2).innings(1).batsman("V. Kohli").bowler("M. Starc").runs(4).extras(0).isLegal(true).isWicket(false).build()
        ));

        String topScorer = aiMatchService.askMatch("demo", "Who is the top scorer?");
        assertTrue(topScorer.contains("V. Kohli"));
        assertTrue(topScorer.contains("10"));

        String unknown = aiMatchService.askMatch("demo", "Who won the 2011 World Cup?");
        assertTrue(unknown.toLowerCase().contains("cannot answer"));
    }
}
