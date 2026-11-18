// V7 대시보드에서 따로 떼어 낸 상태 묶음 (2026-11-13, 보완점 "상태 52개"). 동작은 떼어 내기 전과 같음
// 다른 상태와 얽히지 않은 것만: 화면 설정(다크 모드·메뉴 접기), 알림, 로그인 사용자, 종목별 언급량·요약·토론
import { useCallback, useEffect, useState } from 'react';
import { authApi, boardApi, stockApi, tokenStore, AUTH_EXPIRED_EVENT } from '../api';
import { toUiBoardComment, toUiSummary } from '../api/adapters';

// localStorage 에 남기는 켜기/끄기 값. 저장소를 못 쓰면(사생활 보호 창 등) 기본값으로 계속 동작
function useStoredFlag(key, onValue, offValue, fallback) {
  const [value, setValue] = useState(() => {
    try {
      const saved = localStorage.getItem(key);
      return saved ? saved === onValue : fallback();
    } catch {
      return false;
    }
  });
  const toggle = useCallback(() => {
    setValue((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(key, next ? onValue : offValue);
      } catch {
        // 저장 못 해도 화면은 바뀜
      }
      return next;
    });
  }, [key, onValue, offValue]);
  return [value, toggle];
}

// [V4] 다크 모드: 저장한 값, 없으면 시스템 설정
export const useDarkMode = () =>
  useStoredFlag('theme_mode', 'dark', 'light', () => Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches));

export const useNavCollapsed = () => useStoredFlag('snm_nav_collapsed', 'true', 'false', () => false);

// 화면 아래 잠깐 뜨는 알림 (2.6초 뒤 사라짐)
export function useToast() {
  const [toast, setToast] = useState(null);
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(timer);
  }, [toast]);
  const triggerToast = useCallback((msg) => setToast({ id: Date.now(), text: msg }), []);
  return [toast, triggerToast];
}

// 로그인한 사용자. 저장된 토큰이 있을 때만 서버에 물어봄 (로그인 전 401 요청 방지), 토큰이 만료됐으면 로그아웃
export function useLoginUser() {
  const [user, setUser] = useState(null);
  useEffect(() => {
    if (!tokenStore.get()) return undefined;
    let cancelled = false;
    authApi.me()
      .then((res) => {
        if (cancelled) return;
        const username = res?.loginId ?? res?.username;
        if (username) {
          setUser({ username });
        }
      })
      .catch(() => {
        if (!cancelled) {
          authApi.logout();
          localStorage.removeItem('snm_current_user');
          setUser(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);
  // 다른 요청에서 401 로 토큰이 지워지면 헤더도 로그아웃 상태로 (2026-11-16)
  useEffect(() => {
    const onExpired = () => setUser(null);
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
  }, []);
  return [user, setUser];
}

// 종목 언급량 그래프 (시간·날짜별 뉴스 수). retryTick 이 바뀌면 다시 받음
export function useMentionSeries(stockCode, period, retryTick) {
  const [mentionSeries, setMentionSeries] = useState([]);
  const [mentionLoading, setMentionLoading] = useState(false);
  const [mentionError, setMentionError] = useState(false);

  useEffect(() => {
    if (!stockCode) return undefined;
    const controller = new AbortController();
    setMentionSeries([]);
    setMentionLoading(true);
    setMentionError(false);

    stockApi.mentions(stockCode, period, {
      signal: controller.signal,
    })
      .then((res) => {
        if (controller.signal.aborted) return;
        const series = (res.items || []).map((item) => ({
          label:
            period === 'today'
              ? item.time.slice(11, 16)
              : item.time.slice(5, 10),
          news: Number(item.newsCount || 0),
          // SNS는 1차에서 모으지 않음(#93). 예전에 모은 SNS가 남아 있어도 그리지 않음
          sns: 0,
        }));
        setMentionSeries(series);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        console.error('언급량 API 조회 실패:', err);
        setMentionError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setMentionLoading(false);
        }
      });

    return () => controller.abort();
  }, [stockCode, period, retryTick]);

  return { mentionSeries, mentionLoading, mentionError };
}

// 종목 종합 요약·감성 비율 { 종목코드: 화면 요약 } (GET /api/stocks/{code}/summary)
// 조회 실패 { 종목코드: true } → "요약 없음"과 구별해 "불러오지 못했습니다". 다시 생성은 화면이 setSummariesByStock 으로 넣음
export function useStockSummaries(stockCode, retryTick) {
  const [summariesByStock, setSummariesByStock] = useState({});
  const [summaryErrors, setSummaryErrors] = useState({});
  useEffect(() => {
    if (!stockCode) return undefined;
    const controller = new AbortController();
    stockApi
      .summary(stockCode, { source: 'NEWS' }, { signal: controller.signal })
      .then((res) => {
        setSummariesByStock((prev) => ({ ...prev, [stockCode]: toUiSummary(res) }));
        setSummaryErrors((prev) => ({ ...prev, [stockCode]: false }));
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          console.error('종목 요약 조회 실패:', err);
          setSummaryErrors((prev) => ({ ...prev, [stockCode]: true }));
        }
      });
    return () => controller.abort();
  }, [stockCode, retryTick]);
  return { summariesByStock, setSummariesByStock, summaryErrors };
}

// 종목별 토론 의견 { 종목코드: [의견] } (게시판 API). 화면은 댓글형, 서버는 게시판: 의견 하나 = 게시판 글 하나
// userKey: 로그인·로그아웃하면 다시 받음 (공감 표시 likedByMe 가 사람마다 다름)
export function useStockComments(stockCode, userKey) {
  const [commentsByStock, setCommentsByStock] = useState({});
  const loadComments = useCallback((code) => {
    if (!code) return;
    boardApi
      .posts(code, { size: 50 })
      .then((res) =>
        setCommentsByStock((prev) => ({
          ...prev,
          [code]: (res.items || []).map((it) => toUiBoardComment(it, code)),
        }))
      )
      .catch(() => setCommentsByStock((prev) => ({ ...prev, [code]: prev[code] || [] })));
  }, []);
  useEffect(() => {
    loadComments(stockCode);
  }, [stockCode, userKey, loadComments]);
  return { commentsByStock, setCommentsByStock, loadComments };
}

// 종목 토론 쓰기·공감·삭제 (2026-11-16 V8 에서 화면 파일 밖으로 뗌). 공감 결과(liked, likeCount)는 서버 답 그대로
export function useBoardActions({ user, setCommentsByStock, loadComments, triggerToast, requireLogin, loginExpired }) {
  // 오류 안내 (401 로그인 만료, 403 본인 글 아님 등은 서버 메시지를 그대로)
  const fail = (err, action) => {
    console.error(`종목토론 ${action} 실패:`, err);
    if (err?.status === 401) {
      requireLogin(loginExpired);
      return;
    }
    triggerToast(err?.message ? `${action}하지 못했습니다: ${err.message}` : `${action}하지 못했습니다.`);
  };
  const sameId = (c, id) => (c.commentId ?? c.id) === id;

  // 화면은 댓글형, 서버는 게시판: 의견 하나 = 게시판 글 하나 (제목·본문에 같은 내용)
  const add = (code, content) =>
    boardApi
      .write(code, content, content)
      .then(() => {
        loadComments(code);
        triggerToast('종목토론 의견이 등록되었습니다.');
        return true;
      })
      // 실패하면 false → 작성 중이던 글을 지우지 않음 (2026-11-16)
      .catch((err) => {
        fail(err, '의견을 등록');
        return false;
      });

  const toggleLike = (code, commentId) => {
    if (!user) {
      requireLogin('의견 공감은 로그인이 필요합니다.');
      return;
    }
    boardApi
      .toggleLike(commentId)
      .then((res) =>
        setCommentsByStock((prev) => ({
          ...prev,
          [code]: (prev[code] || []).map((c) => (sameId(c, commentId) ? { ...c, likedByMe: res.liked, likes: res.likeCount } : c)),
        }))
      )
      .catch((err) => fail(err, '공감'));
  };

  const remove = (code, commentId) =>
    boardApi
      .removePost(commentId)
      .then(() => {
        setCommentsByStock((prev) => ({ ...prev, [code]: (prev[code] || []).filter((c) => !sameId(c, commentId)) }));
        triggerToast('의견이 삭제되었습니다.');
      })
      .catch((err) => fail(err, '의견을 삭제'));

  return { add, toggleLike, remove };
}

// 관심 종목을 마지막으로 본 시각 { 종목코드: ISO } — 이 브라우저에만 (서버·다른 기기와 공유 안 함, 2026-11-13)
const SEEN_KEY = 'snm_watch_seen';
export function useSeenStocks() {
  const [seenAt, setSeenAt] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(SEEN_KEY) || '{}') || {};
    } catch {
      return {};
    }
  });
  const markSeen = useCallback((code) => {
    setSeenAt((prev) => {
      const next = { ...prev, [code]: new Date().toISOString() };
      try {
        localStorage.setItem(SEEN_KEY, JSON.stringify(next));
      } catch {
        // 저장 못 해도 이번 화면에서는 표시가 꺼짐
      }
      return next;
    });
  }, []);
  return [seenAt, markSeen];
}

/** 마지막으로 본 뒤 새 글이 나왔나. 한 번도 안 본 종목은 false (처음부터 전부 "새 소식"이면 의미가 없음) */
export function hasNewSince(lastMatchedIso, seenIso) {
  if (!lastMatchedIso || !seenIso) return false;
  return new Date(lastMatchedIso).getTime() > new Date(seenIso).getTime();
}
