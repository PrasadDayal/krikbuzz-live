package com.krikbuzz.live;

import com.krikbuzz.live.model.Ball;
import com.krikbuzz.live.model.Match;
import com.krikbuzz.live.repository.BallRepository;
import com.krikbuzz.live.repository.MatchRepository;
import com.krikbuzz.live.service.ScorecardService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ScorecardServiceTest {

    @Mock
    private MatchRepository matchRepository;

    @Mock
    private BallRepository ballRepository;

    @InjectMocks
    private ScorecardService scorecardService;

    @Test
    void computesOversFromLegalBallsOnlyAndIncludesExtrasInRuns() {
        Match match = Match.builder().id("demo").title("T20").teamA("IND").teamB("AUS").currentInnings(1).build();
        when(matchRepository.findById("demo")).thenReturn(Optional.of(match));
        when(ballRepository.findByMatchIdOrderBySeqAsc("demo")).thenReturn(List.of(
                Ball.builder().matchId("demo").seq(1).innings(1).overNum(0).ballInOver(1).isLegal(true).runs(4).extras(0).isWicket(false).build(),
                Ball.builder().matchId("demo").seq(2).innings(1).overNum(0).ballInOver(1).isLegal(false).runs(0).extras(1).extraType("WD").isWicket(false).build(),
                Ball.builder().matchId("demo").seq(3).innings(1).overNum(0).ballInOver(2).isLegal(true).runs(6).extras(0).isWicket(false).build(),
                Ball.builder().matchId("demo").seq(4).innings(1).overNum(0).ballInOver(3).isLegal(true).runs(0).extras(0).isWicket(true).build()
        ));

        var sc = scorecardService.computeScorecard("demo");
        assertEquals(11, sc.runs());
        assertEquals(1, sc.wickets());
        assertEquals("0.3", sc.overs());
        assertEquals(3, sc.legalBalls());
        assertEquals(4, sc.lastSeq());
        assertEquals(22.0, sc.runRate());
    }
}
