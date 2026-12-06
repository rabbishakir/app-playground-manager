package com.example.app;

import java.util.Map;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class CacheController {

    private final StringRedisTemplate redis;

    public CacheController(StringRedisTemplate redis) {
        this.redis = redis;
    }

    @GetMapping("/api/cache/hits")
    public Map<String, Long> hits() {
        return Map.of("hits", redis.opsForValue().increment("hits"));
    }
}
