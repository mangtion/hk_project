package com.hkteam2.stocknews.quote;

import java.math.BigDecimal;

/** 홈 시장 지도 한 칸: 시총 상위 종목. 화면은 sector(업종)로 묶고, 넓이 = marketCap, 색 = changeRate */
public record MarketMapItem(
        String stockCode,
        String stockName,
        String sector,
        long price,
        BigDecimal changeRate,
        String direction,
        long marketCap
) {
}
