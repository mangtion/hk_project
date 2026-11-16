// 글 상세(연결 이유·근거 문장) { 글 번호: 글 } (2026-11-16 V8 에서 화면 파일 밖으로 뗌)
// 고른 글, 그리고 종목 화면 뉴스·공시 탭에서 고르기 전에 먼저 보여 주는 첫 글
import { useCallback, useEffect, useState } from 'react';
import { articleApi } from '../api';
import { toUiArticle } from '../api/adapters';

export function useArticleDetails(selectedArticleId, defaultArticleId) {
  const [articleDetails, setArticleDetails] = useState({});
  // 조회 실패 { 글 번호: true } → 상세에 "불러오지 못했습니다 · 다시 시도" (#6, 2026-11-12)
  const [detailErrors, setDetailErrors] = useState({});
  const [retryTick, setRetryTick] = useState(0);
  const retryDetail = useCallback(() => setRetryTick((t) => t + 1), []);

  const load = useCallback((id, signal) => {
    articleApi
      .get(id, { signal })
      .then((data) => {
        setArticleDetails((prev) => ({ ...prev, [id]: toUiArticle(data) }));
        setDetailErrors((prev) => (prev[id] ? { ...prev, [id]: false } : prev));
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          console.error('뉴스 상세 API 조회 실패:', err);
          setDetailErrors((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
        }
      });
  }, []);

  useEffect(() => {
    if (!selectedArticleId) return undefined;
    const controller = new AbortController();
    load(selectedArticleId, controller.signal);
    return () => controller.abort();
  }, [selectedArticleId, retryTick, load]);

  const defaultLoaded = Boolean(defaultArticleId && articleDetails[defaultArticleId]);
  useEffect(() => {
    if (!defaultArticleId || defaultLoaded) return undefined;
    const controller = new AbortController();
    load(defaultArticleId, controller.signal);
    return () => controller.abort();
  }, [defaultArticleId, defaultLoaded, retryTick, load]);

  return { articleDetails, detailErrors, retryDetail };
}
