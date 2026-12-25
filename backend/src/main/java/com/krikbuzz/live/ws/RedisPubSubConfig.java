package com.krikbuzz.live.ws;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.ApplicationListener;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.connection.Message;
import org.springframework.data.redis.connection.MessageListener;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

import java.nio.charset.StandardCharsets;
import java.util.Map;

@Slf4j
@Configuration
@RequiredArgsConstructor
public class RedisPubSubConfig {

    public static final String MATCH_EVENTS_TOPIC = "krikbuzz:match:events";

    private final MatchWebSocketHandler webSocketHandler;
    private final ObjectMapper objectMapper;

    @Bean
    public ChannelTopic matchEventsTopic() {
        return new ChannelTopic(MATCH_EVENTS_TOPIC);
    }

    @Bean
    public RedisMessageListenerContainer redisMessageListenerContainer(
            RedisConnectionFactory connectionFactory,
            ChannelTopic matchEventsTopic) {
        RedisMessageListenerContainer container = new RedisMessageListenerContainer();
        container.setConnectionFactory(connectionFactory);
        container.setAutoStartup(false);
        container.setErrorHandler(t -> log.debug("Redis pub/sub listener error: {}", t.getMessage()));
        container.addMessageListener(new MessageListener() {
            @Override
            public void onMessage(Message message, byte[] pattern) {
                try {
                    String json = new String(message.getBody(), StandardCharsets.UTF_8);
                    Map<String, Object> payload = objectMapper.readValue(
                            json, new TypeReference<Map<String, Object>>() {});
                    Object matchIdObj = payload.get("matchId");
                    if (matchIdObj != null) {
                        webSocketHandler.deliverLocally(matchIdObj.toString(), payload);
                    }
                } catch (Exception e) {
                    log.warn("Failed to process Redis pub/sub message: {}", e.getMessage());
                }
            }
        }, matchEventsTopic);
        return container;
    }

    @Bean
    public ApplicationListener<ApplicationReadyEvent> redisPubSubStarter(
            RedisMessageListenerContainer container) {
        return event -> {
            try {
                container.start();
                log.info("Redis Pub/Sub listener started on topic {}", MATCH_EVENTS_TOPIC);
            } catch (Exception e) {
                log.warn("Redis unavailable on startup ({}); running in single-instance local WS mode.",
                        e.getMessage());
            }
        };
    }
}
