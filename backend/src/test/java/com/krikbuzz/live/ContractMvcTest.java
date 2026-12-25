package com.krikbuzz.live;

import com.krikbuzz.live.controller.*;
import com.krikbuzz.live.model.Ball;
import com.krikbuzz.live.model.ChatMessage;
import com.krikbuzz.live.model.Prediction;
import com.krikbuzz.live.model.User;
import com.krikbuzz.live.repository.BallRepository;
import com.krikbuzz.live.repository.MatchHistoryRepository;
import com.krikbuzz.live.repository.MatchRepository;
import com.krikbuzz.live.repository.UserRepository;
import com.krikbuzz.live.security.JwtAuthFilter;
import com.krikbuzz.live.security.JwtService;
import com.krikbuzz.live.security.SecurityConfig;
import com.krikbuzz.live.service.*;
import com.krikbuzz.live.ws.MatchWebSocketHandler;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = {
        HealthController.class,
        AuthController.class,
        MatchController.class,
        PredictionController.class,
        ChatController.class,
        AskController.class,
        GlobalExceptionHandler.class
})
@Import({SecurityConfig.class, JwtService.class, JwtAuthFilter.class})
@TestPropertySource(properties = {
        "app.jwt.secret=test-secret-key-at-least-32-bytes-long-for-hs256",
        "app.jwt.expiration-ms=3600000"
})
class ContractMvcTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private JwtService jwtService;
    @Autowired private PasswordEncoder passwordEncoder;

    @MockitoBean private UserRepository userRepository;
    @MockitoBean private MatchRepository matchRepository;
    @MockitoBean private BallRepository ballRepository;
    @MockitoBean private MatchHistoryRepository matchHistoryRepository;
    @MockitoBean private ScorecardService scorecardService;
    @MockitoBean private BallSimulatorService ballSimulatorService;
    @MockitoBean private MatchWebSocketHandler webSocketHandler;
    @MockitoBean private PredictionService predictionService;
    @MockitoBean private ChatService chatService;
    @MockitoBean private AiMatchService aiMatchService;

    @Test
    void healthEndpointReturnsOk() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ok"));
    }

    @Test
    void signupAndLoginContractWorks() throws Exception {
        when(userRepository.existsByEmail("fan@test.com")).thenReturn(false);
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(1L);
            return u;
        });

        mockMvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"fan@test.com","password":"password123","name":"Fan One"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.user.role").value("FAN"));

        User stored = User.builder()
                .id(1L)
                .email("fan@test.com")
                .passwordHash(passwordEncoder.encode("password123"))
                .name("Fan One")
                .role("FAN")
                .build();
        when(userRepository.findByEmail("fan@test.com")).thenReturn(Optional.of(stored));

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"fan@test.com","password":"password123"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty());
    }

    @Test
    void ballsSinceReturnsOrderedBalls() throws Exception {
        when(matchRepository.existsById("demo")).thenReturn(true);
        Ball b = Ball.builder().id(1L).matchId("demo").seq(5).innings(1).overNum(0).ballInOver(5)
                .runs(4).batsman("V. Kohli").bowler("M. Starc").createdAt(Instant.now()).build();
        when(ballRepository.findByMatchIdAndSeqGreaterThanOrderBySeqAsc("demo", 4)).thenReturn(List.of(b));
        when(webSocketHandler.toBallPayload(b, null))
                .thenReturn(Map.of("type", "ball", "seq", 5, "runs", 4));

        mockMvc.perform(get("/api/matches/demo/balls?since=4"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.balls[0].seq").value(5));
    }

    @Test
    void simulateIsAdminOnly() throws Exception {
        String fanToken = jwtService.generateToken(1L, "fan@test.com", "FAN");
        String adminToken = jwtService.generateToken(2L, "admin@test.com", "ADMIN");

        mockMvc.perform(post("/api/matches/demo/simulate")
                        .header("Authorization", "Bearer " + fanToken))
                .andExpect(status().isForbidden());

        Ball b = Ball.builder().id(1L).matchId("demo").seq(1).innings(1).overNum(0).ballInOver(1)
                .runs(1).batsman("R. Sharma").bowler("M. Starc").createdAt(Instant.now()).build();
        when(ballSimulatorService.simulateNextBall("demo")).thenReturn(b);
        when(webSocketHandler.toBallPayload(b, null)).thenReturn(Map.of("type", "ball", "seq", 1));
        when(scorecardService.computeScorecard("demo"))
                .thenReturn(new ScorecardService.ScorecardDto("demo", 1, 1, 0, "0.1", 6.0, 1, 1,
                        null, null, List.of(), List.of()));

        mockMvc.perform(post("/api/matches/demo/simulate")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ball.seq").value(1));
    }

    @Test
    void predictionsChatModerationAndAskContracts() throws Exception {
        String fanToken = jwtService.generateToken(1L, "fan@test.com", "FAN");

        when(predictionService.submitPrediction("demo", 1L, 1, 2, "6-10"))
                .thenReturn(Prediction.builder().id(10L).matchId("demo").userId(1L).innings(1).overNum(2).bucket("6-10").build());

        mockMvc.perform(post("/api/matches/demo/predictions")
                        .header("Authorization", "Bearer " + fanToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"innings":1,"over":2,"bucket":"6-10"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.bucket").value("6-10"));

        when(chatService.postMessage("demo", 1L, "bad word"))
                .thenThrow(new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Message blocked by moderation"));

        mockMvc.perform(post("/api/matches/demo/chat")
                        .header("Authorization", "Bearer " + fanToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"text":"bad word"}
                                """))
                .andExpect(status().isUnprocessableEntity());

        when(chatService.postMessage("demo", 1L, "Go India!"))
                .thenReturn(ChatMessage.builder().id(1L).matchId("demo").userId(1L).userName("Fan One").text("Go India!").build());

        mockMvc.perform(post("/api/matches/demo/chat")
                        .header("Authorization", "Bearer " + fanToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"text":"Go India!"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.text").value("Go India!"));

        when(aiMatchService.askMatch("demo", "Who is the top scorer?"))
                .thenReturn("V. Kohli is the top scorer with 10 runs.");

        mockMvc.perform(post("/api/matches/demo/ask")
                        .header("Authorization", "Bearer " + fanToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"question":"Who is the top scorer?"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.answer").value("V. Kohli is the top scorer with 10 runs."));
    }
}
