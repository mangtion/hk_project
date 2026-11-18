// 관심 종목: 목록·추가·삭제·추가 후보·"새 소식" (2026-11-16 V8 에서 화면 파일 밖으로 뗌)
import { useCallback, useEffect, useMemo, useState } from 'react';
import { stockApi, watchlistApi } from '../api';
import { toDisplayTime, toUiStock } from '../api/adapters';
import { useApi } from './useApi';
import { hasNewSince, useSeenStocks } from './useDashboardData';

export const LOGIN_EXPIRED = '로그인이 만료되었습니다. 다시 로그인해 주세요.';

export function useWatchlist({ user, nav, rememberStocks, stockByCode, issueItems, triggerToast, requireLogin }) {
  const [watchlistCodes, setWatchlistCodes] = useState([]);

  useEffect(() => {
    if (!user) {
      setWatchlistCodes([]);
      return undefined;
    }
    let cancelled = false;
    watchlistApi.list()
      .then((res) => {
        if (cancelled) return;
        const items = res.items || [];
        rememberStocks(
          items.map((it) => ({
            ...toUiStock(it),
            todayMatchedCount: it.todayArticleCount,
            todayArticleCount: it.todayArticleCount,
            lastMatchedAt: toDisplayTime(it.lastMatchedAt) || '-',
            lastMatchedIso: it.lastMatchedAt || null, // 새 소식 표시용 (화면 글자 말고 원래 시각)
          }))
        );
        setWatchlistCodes(items.map((item) => item.stockCode));
      })
      .catch((error) => {
        if (cancelled) return;
        console.error('관심 종목 목록 조회 실패:', error);
        triggerToast('관심 종목 목록을 불러오지 못했습니다.');
      });
    return () => {
      cancelled = true;
    };
  }, [user, rememberStocks, triggerToast]);

  const isInWatchlist = useCallback((code) => watchlistCodes.includes(code), [watchlistCodes]);

  // "새 소식": 이 종목 화면을 마지막으로 본 뒤 새 글이 나왔나 (본 시각은 이 브라우저에만, 2026-11-13)
  const [seenAt, markSeen] = useSeenStocks();
  const watchlistStocks = useMemo(
    () =>
      watchlistCodes
        .map(stockByCode)
        .filter(Boolean)
        .map((st) => ({ ...st, hasNews: hasNewSince(st.lastMatchedIso, seenAt[st.code]) })),
    [watchlistCodes, stockByCode, seenAt]
  );
  const { activeNav, stockViewMode, selectedStockCode } = nav;
  useEffect(() => {
    if (activeNav === 'stock' && stockViewMode !== 'list' && watchlistCodes.includes(selectedStockCode)) {
      markSeen(selectedStockCode);
    }
  }, [activeNav, stockViewMode, selectedStockCode, watchlistCodes, markSeen]);

  const add = async (code, candidate = null) => {
    if (!user) {
      requireLogin('관심종목 추가는 로그인이 필요합니다.');
      return false;
    }
    const stock = stockByCode(code) || candidate;
    if (!stock) return false;
    if (watchlistCodes.includes(code)) {
      triggerToast(`이미 관심종목에 등록된 종목입니다: ${stock.name}`);
      return false;
    }
    try {
      await watchlistApi.add(code);
      rememberStocks([stock], { onlyNew: true });
      setWatchlistCodes((prev) => (prev.includes(code) ? prev : [code, ...prev]));
      triggerToast(`${stock.name}(${code}) 관심종목에 추가했습니다.`);
      return true;
    } catch (error) {
      console.error('관심종목 등록 실패:', error);
      if (error?.status === 401) requireLogin(LOGIN_EXPIRED); // 게시판과 같은 안내 (2026-11-12)
      else triggerToast('관심종목 등록에 실패했습니다.');
      return false;
    }
  };

  const remove = async (code) => {
    if (!user) {
      requireLogin('관심종목 삭제는 로그인이 필요합니다.');
      return;
    }
    const stock = stockByCode(code);
    try {
      await watchlistApi.remove(code);
      setWatchlistCodes((prev) => prev.filter((c) => c !== code));
      triggerToast(`${stock?.name ?? code} 관심종목에서 삭제했습니다.`);
    } catch (error) {
      console.error('관심종목 삭제 실패:', error);
      if (error?.status === 401) requireLogin(LOGIN_EXPIRED);
      else triggerToast('관심종목 삭제에 실패했습니다.');
    }
  };

  const toggle = (code, candidate = null) => (isInWatchlist(code) ? remove(code) : add(code, candidate));

  // 추가 후보: 검색어가 있으면 종목 검색 API, 없으면 오늘의 이슈 종목
  const [watchAddQuery, setWatchAddQuery] = useState('');
  const addSearch = useApi(
    (signal) => stockApi.search(watchAddQuery.trim(), { size: 8 }, { signal }),
    [watchAddQuery],
    { enabled: Boolean(watchAddQuery.trim()) }
  );
  const watchAddCandidates = useMemo(() => {
    const items = watchAddQuery.trim() ? addSearch.data?.items || [] : issueItems.slice(0, 8);
    return items.map((it) => stockByCode(it.stockCode) || toUiStock(it));
  }, [watchAddQuery, addSearch.data, issueItems, stockByCode]);

  const handleWatchAddSubmit = (e) => {
    e.preventDefault();
    if (!watchAddQuery.trim()) {
      triggerToast('추가할 종목명·종목코드 또는 별칭을 입력해 주세요.');
      return;
    }
    // Enter 는 이름·코드가 정확히 같거나 남은 후보가 하나일 때만 바로 추가 (11/18: 예전엔 검색 1순위를 묻지 않고 추가)
    const q = watchAddQuery.trim().toLowerCase();
    const open = watchAddCandidates.filter((s) => !isInWatchlist(s.code));
    const target = open.find((s) => s.code.toLowerCase() === q || (s.name || '').toLowerCase() === q) || (open.length === 1 ? open[0] : null);
    if (!target) {
      triggerToast(
        open.length > 1
          ? '후보가 여러 개입니다. 입력칸 아래 목록에서 골라 주세요.'
          : watchAddCandidates.length > 0
            ? '검색된 종목이 이미 모두 관심종목에 등록되어 있습니다.'
            : '일치하는 종목을 찾지 못했습니다.'
      );
      return;
    }
    pickWatchCandidate(target);
  };
  // 후보 목록에서 고른 종목 추가
  const pickWatchCandidate = (stock) =>
    add(stock.code, stock).then((added) => {
      if (added) setWatchAddQuery('');
    });

  return {
    watchlistCodes, watchlistStocks, isInWatchlist,
    handleRemoveWatchlist: remove, handleToggleWatchlist: toggle,
    watchAddQuery, setWatchAddQuery, watchAddCandidates, handleWatchAddSubmit, pickWatchCandidate,
  };
}
