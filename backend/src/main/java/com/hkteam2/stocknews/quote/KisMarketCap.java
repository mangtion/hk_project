package com.hkteam2.stocknews.quote;

import java.math.BigDecimal;

/**
 * 시가총액 순위 한 줄 (KIS 국내주식 시가총액 상위 market-cap, FHPST01740000 의 필요한 칸)
 * marketCap: KIS stck_avls 그대로. 단위는 예제 코드에 없어서 화면은 종목끼리 크기 비교에만 씀
 */
public record KisMarketCap(
        String stockCode,
        String stockName,
        long price,
        String changeSign,
        BigDecimal changeRate,
        long marketCap
) {
}
