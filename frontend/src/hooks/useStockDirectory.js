// 화면에 나온 종목과 현재가 (2026-11-16 V8 에서 화면 파일 밖으로 뗌)
// 가짜 종목 목록 없이, API 가 알려 준 종목만 모음 (이슈 순위·관심 종목·검색 결과·글의 연결 종목·종목 하나 조회)
import { useCallback, useEffect, useMemo, useState } from 'react';
import { quoteApi } from '../api';
import { toUiStock } from '../api/adapters';

// 종목 사전 기본 정보(이름·시장·업종)만. 다른 칸(오늘 글 수 등)은 건드리지 않음
export const basicInfo = (item) => ({
  code: item.stockCode,
  name: item.stockName,
  market: item.market,
  sector: item.sector,
});

/** 현재가 여러 개 → { 종목코드: 시세 }. 10개씩 한 번에 (/api/quotes?codes=). 시세가 꺼진 서버면 503 → 비어 있음 */
export async function loadQuotes(codes) {
  const chunks = [];
  for (let i = 0; i < codes.length; i += 10) chunks.push(codes.slice(i, i + 10));
  const results = await Promise.allSettled(chunks.map((chunk) => quoteApi.many(chunk)));
  const quotes = {};
  results.forEach((r) => {
    if (r.status !== 'fulfilled') return;
    (r.value?.items || []).forEach((q) => {
      if (q?.stockCode && q.price != null) quotes[q.stockCode] = q;
    });
  });
  return quotes;
}

export function useStockDirectory() {
  // { 종목코드: 종목 }. 값은 서버가 준 것만, 없으면 비워 둠
  const [knownStocks, setKnownStocks] = useState({});
  // onlyNew: 이름만 아는 종목(글의 연결 종목 등)은 처음 볼 때만 넣음 → 이슈 순위의 오늘 글 수를 덮지 않게
  const rememberStocks = useCallback((list, { onlyNew = false } = {}) => {
    if (!list?.length) return;
    setKnownStocks((prev) => {
      const next = { ...prev };
      list.forEach((st) => {
        if (!st?.code) return;
        const old = next[st.code];
        if (old && onlyNew) return;
        // 이미 아는 칸(오늘 글 수 등)은 새 값이 비어 있으면 그대로 둠
        next[st.code] = old
          ? Object.fromEntries(
            Object.entries({ ...old, ...st }).map(([k, v]) => [
              k,
              v === null || v === undefined || v === '' ? old[k] : v,
            ])
          )
          : { ...toUiStock({ stockCode: st.code, stockName: st.name }), ...st };
      });
      return next;
    });
  }, []);

  const [liveQuotes, setLiveQuotes] = useState({});
  const addQuotes = useCallback((quotes) => {
    if (Object.keys(quotes).length > 0) setLiveQuotes((prev) => ({ ...prev, ...quotes }));
  }, []);

  const allStocks = useMemo(
    () =>
      Object.values(knownStocks).map((stock) => {
        const quote = liveQuotes[stock.code];
        const hasLive = quote && quote.price !== null && quote.price !== undefined;
        return {
          ...stock,
          price: hasLive ? quote.price : null,
          changeRate: hasLive ? quote.changeRate : null,
          changeAmount: hasLive ? quote.changeAmount : null,
        };
      }),
    [knownStocks, liveQuotes]
  );
  const stockByCode = useCallback((code) => allStocks.find((s) => s.code === code), [allStocks]);

  return { knownStocks, rememberStocks, liveQuotes, addQuotes, allStocks, stockByCode };
}

/** codesKey("005930,000660") 의 현재가를 받아 addQuotes 로 넣음. 같은 목록이면 다시 받지 않음 */
export function useQuoteFetch(codesKey, addQuotes) {
  useEffect(() => {
    if (!codesKey) return undefined;
    let cancelled = false;
    loadQuotes(codesKey.split(',')).then((quotes) => {
      if (!cancelled) addQuotes(quotes);
    });
    return () => {
      cancelled = true;
    };
  }, [codesKey, addQuotes]);
}
