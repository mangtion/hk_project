package com.hkteam2.stocknews.stock;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * 요약 다시 생성 횟수 제한 (회원 한 명 기준). 10분 안에 5번까지.
 * AI 서버의 10분 대기는 종목마다 따로라서, 한 사람이 종목을 돌아가며 부르면 LLM 비용이 계속 나감 → 사람 기준으로도 막음.
 * - 메모리에 셈: 서버가 한 대라 충분. 여러 대면 Redis 같은 공용 저장소가 필요 (LoginAttemptLimiter 와 같은 한계)
 */
@Component
public class SummaryRegenerateLimiter {

    static final int MAX_CALLS = 5;
    static final Duration WINDOW = Duration.ofMinutes(10);
    private static final int CLEANUP_SIZE = 10_000; // 기록이 이만큼 쌓이면 끝난 것을 지움

    private final Clock clock;
    private final ConcurrentHashMap<Long, Window> windows = new ConcurrentHashMap<>();

    @Autowired
    public SummaryRegenerateLimiter() {
        this(Clock.systemUTC());
    }

    SummaryRegenerateLimiter(Clock clock) {
        this.clock = clock;
    }

    /** 이번 호출을 세고, 한도 안이면 true */
    public boolean tryAcquire(Long userId) {
        Instant now = clock.instant();
        Window w = windows.compute(userId, (k, old) -> {
            Window next = (old == null || old.ended(now)) ? new Window(now) : old;
            next.calls++;
            return next;
        });
        if (windows.size() > CLEANUP_SIZE) {
            windows.values().removeIf(old -> old.ended(now));
        }
        return w.calls <= MAX_CALLS;
    }

    private static final class Window {
        final Instant start;
        int calls;

        Window(Instant start) {
            this.start = start;
        }

        boolean ended(Instant now) {
            return !now.isBefore(start.plus(WINDOW));
        }
    }
}
