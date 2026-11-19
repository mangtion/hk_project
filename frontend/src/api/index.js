// 화면에서 부르는 백엔드 API 모음. 주소·조건은 docs/api.md 와 같음 (바뀌면 둘 다 고침)
// 응답은 백엔드 모양 그대로 돌려줌. 화면 모양으로 바꾸는 일은 adapters.js
// 모든 함수의 마지막 인자 options 에 { signal } 을 넣으면 요청을 취소할 수 있음 (검색어가 바뀔 때 등)

import { ApiError, apiDelete, apiGet, apiPost, apiPut, apiUrl, tokenStore } from './client';

// 주소 조각은 인코딩 (11/17 QA: /stocks/..%2Fauth%2Fme 같은 주소가 /api/stocks/../auth/me 를 불렀음)
const enc = (v) => encodeURIComponent(String(v));

export { ApiError, tokenStore, AUTH_EXPIRED_EVENT } from './client';

/** 종목 */
export const stockApi = {
  /** 종목 검색 (이름·코드·별칭, 순위는 백엔드가 정함) → { items: [{ stockCode, stockName, market, sector }], totalCount } */
  search: (q, { page = 1, size = 20 } = {}, options) => apiGet('/api/stocks', { q, page, size }, options),
  /** 종목 하나 → { stockCode, stockName, market, sector } */
  get: (stockCode, options) => apiGet(`/api/stocks/${enc(stockCode)}`, undefined, options),
  /** 오늘의 이슈 종목 → { items: [{ rank, stockCode, stockName, articleCount, avgRelevance, lastPublishedAt }] }. market(KOSPI|KOSDAQ)·theme 로 거름 */
  issues: ({ source, limit = 10, market, theme } = {}, options) =>
    apiGet('/api/stocks/issues', { source, limit, market: market || undefined, theme: theme || undefined }, options),
  /** 테마 목록 (분류별 보기) → { items: [{ theme, stockCount, articleCount }] } 기사 많은 순. period: today|7d|30d */
  themes: (period = 'today', options) => apiGet('/api/stocks/themes', { period }, options),
  /** 오늘의 종합 요약·감성 비율 (요약이 아직 없으면 newsSummary·snsSummary 가 null) */
  summary: (stockCode, { source } = {}, options) =>
    apiGet(`/api/stocks/${enc(stockCode)}/summary`, { source }, options),
  /** 종합 요약 다시 생성 (로그인 필요). AI 서버가 같은 종목은 10분에 1번만 새로 만듦 → { regenerated, summary } */
  regenerate: (stockCode) => apiPost(`/api/stocks/${enc(stockCode)}/summary`, undefined, { timeoutMs: 40_000 }),
  /** 언급량 추이. period: today | 7d | 30d → { unit, items: [{ time, newsCount, snsCount, totalCount }] } */
  mentions: (stockCode, period = 'today', options) =>
    apiGet(`/api/stocks/${enc(stockCode)}/mentions`, { period }, options),
};

/** 뉴스·SNS 글 */
export const articleApi = {
  /** 글 목록. 조건: stockCode, source(NEWS|SNS), sort(latest|relevance), minRelevance, q, period(today|7d|30d), market(KOSPI|KOSDAQ), theme, page, size */
  list: (params = {}, options) => apiGet('/api/articles', params, options),
  /** 글 상세 (연결 이유·근거 문장·키워드·가까운 SNS 포함) */
  get: (articleId, options) => apiGet(`/api/articles/${enc(articleId)}`, undefined, options),
};

/** 통합 검색 (종목 5개 + 글 한 페이지) → { q, stocks: { items, totalCount }, articles: { items, totalCount } } */
export const searchApi = {
  all: (q, { period, source, sort, page, size } = {}, options) =>
    apiGet('/api/search', { q, period, source, sort, page, size }, options),
};

/** 회원 */
export const authApi = {
  /** 확인 질문(recoveryQuestion 코드·recoveryAnswer)은 선택. 둘 중 하나만 주면 400
   *  V8 은 (아이디, 비번, 질문, 답), 팀 화면(src/ours)은 (아이디, 비번, { question, answer }) 로 부름 → 둘 다 받음 */
  signup: (loginId, password, recoveryQuestion, recoveryAnswer) => {
    if (recoveryQuestion && typeof recoveryQuestion === 'object') {
      ({ question: recoveryQuestion, answer: recoveryAnswer } = recoveryQuestion);
    }
    return apiPost('/api/auth/signup', {
      loginId, password, recoveryQuestion: recoveryQuestion || undefined, recoveryAnswer: recoveryAnswer || undefined,
    });
  },
  /** 로그인하면 토큰을 저장해 두므로 이후 요청에 자동으로 붙음 */
  login: async (loginId, password) => {
    const res = await apiPost('/api/auth/login', { loginId, password });
    if (res?.accessToken) tokenStore.set(res.accessToken);
    return res;
  },
  /** 내 정보 → { userId, loginId, role, recoveryQuestion: {code, text} | null, createdAt, watchlistCount, postCount, commentCount } */
  me: (options) => apiGet('/api/auth/me', undefined, options),
  // 계정 관리 (2026-11-19 팀 main 에서 가져옴). 비밀번호·답이 틀리면 400, 여러 번 틀리면 429 TOO_MANY_ATTEMPTS
  /** 비밀번호 바꾸기. 지금 비밀번호가 틀리면 WRONG_PASSWORD, 같으면 SAME_PASSWORD */
  changePassword: (currentPassword, newPassword) => apiPut('/api/auth/me/password', { currentPassword, newPassword }),
  /** 확인 질문 정하기·바꾸기 → 바뀐 내 정보 */
  setRecovery: (password, question, answer) => apiPut('/api/auth/me/recovery', { password, question, answer }),
  /** 고를 수 있는 확인 질문 → [{ code, text }] */
  recoveryQuestions: (options) => apiGet('/api/auth/recovery/questions', undefined, options),
  /** 비밀번호 찾기 1단계: 그 아이디의 질문 → { code, text }. 없거나 안 정했으면 404 RECOVERY_NOT_SET */
  questionOf: (loginId) => apiPost('/api/auth/recovery/question', { loginId }),
  /** 비밀번호 찾기 2단계: 답이 맞으면 새 비밀번호로 (답이 틀리면 RECOVERY_ANSWER_MISMATCH) */
  resetPassword: (loginId, answer, newPassword) => apiPost('/api/auth/recovery/reset', { loginId, answer, newPassword }),
  /** 아이디 찾기: 질문·답·비밀번호가 모두 맞는 계정 → { loginId }. 없으면 404 ACCOUNT_NOT_FOUND */
  findLoginId: (question, answer, password) => apiPost('/api/auth/recovery/find-id', { question, answer, password }),
  /** 회원탈퇴 (비밀번호 확인). 틀리면 400 WRONG_PASSWORD. 성공하면 토큰도 지움 */
  withdraw: async (password) => {
    await apiDelete('/api/auth/me', { body: { password } });
    tokenStore.clear();
  },
  logout: () => tokenStore.clear(),
  /** 내 계정 (로그인 필요). 비밀번호가 틀리면 400 WRONG_PASSWORD */
  changePassword: (currentPassword, newPassword) => apiPut('/api/auth/me/password', { currentPassword, newPassword }),
  setRecovery: (password, question, answer) => apiPut('/api/auth/me/recovery', { password, question, answer }),
  deleteAccount: (password) => apiDelete('/api/auth/me', { body: { password } }),
  /** 확인 질문 목록 → [{ code, text }] */
  questions: (options) => apiGet('/api/auth/recovery/questions', undefined, options),
  /** 비밀번호 찾기: ① 아이디의 질문 → { code, text } (없으면 404 RECOVERY_NOT_SET) ② 답 + 새 비밀번호 */
  questionOf: (loginId) => apiPost('/api/auth/recovery/question', { loginId }),
  resetPassword: (loginId, answer, newPassword) => apiPost('/api/auth/recovery/reset', { loginId, answer, newPassword }),
  /** 아이디 찾기: 질문·답·비밀번호가 모두 맞으면 → { loginId } */
  findLoginId: (question, answer, password) => apiPost('/api/auth/recovery/find-id', { question, answer, password }),
};

/** 관심 종목 (로그인 필요) */
export const watchlistApi = {
  list: (options) => apiGet('/api/watchlist', undefined, options),
  articles: (params = {}, options) => apiGet('/api/watchlist/articles', params, options),
  add: (stockCode) => apiPost('/api/watchlist', { stockCode }),
  remove: (stockCode) => apiDelete(`/api/watchlist/${enc(stockCode)}`),
};

/** "연결이 틀렸어요" (로그인 필요, 2026-11-13). kind: WRONG_STOCK | WRONG_SENTIMENT */
export const feedbackApi = {
  report: (articleId, stockCode, kind) =>
    apiPost(`/api/articles/${encodeURIComponent(articleId)}/stocks/${encodeURIComponent(stockCode)}/feedback`, { kind }),
};

/** 종목 토론 게시판 */
export const boardApi = {
  posts: (stockCode, { page = 1, size = 20 } = {}, options) =>
    apiGet(`/api/stocks/${enc(stockCode)}/posts`, { page, size }, options),
  post: (postId, options) => apiGet(`/api/posts/${enc(postId)}`, undefined, options),
  write: (stockCode, title, content) => apiPost(`/api/stocks/${enc(stockCode)}/posts`, { title, content }),
  removePost: (postId) => apiDelete(`/api/posts/${enc(postId)}`),
  comments: (postId, options) => apiGet(`/api/posts/${enc(postId)}/comments`, undefined, options),
  writeComment: (postId, content) => apiPost(`/api/posts/${enc(postId)}/comments`, { content }),
  removeComment: (commentId) => apiDelete(`/api/comments/${enc(commentId)}`),
  toggleLike: (postId) => apiPost(`/api/posts/${enc(postId)}/like`),
};

/** 데이터 상태 (마지막 수집·요약 시각) */
export const statusApi = {
  get: (options) => apiGet('/api/status', undefined, options),
};

/**
 * 429 QUOTE_BUSY(KIS 초당 한도에 걸림)면 잠깐 쉬고 한 번만 다시 부름 (QA: 홈에서 가끔 현재가가 빈 칸으로 남던 것)
 * 백엔드도 KIS에 두 번 다시 묻고 나서야 429를 주므로, 여기서는 한 번이면 충분. 그사이 화면이 바뀌어 취소되면 바로 멈춤
 */
const BUSY_RETRY_MS = 1500;
async function retryIfBusy(call, signal) {
  try {
    return await call();
  } catch (err) {
    if (err?.status !== 429 || err.code !== 'QUOTE_BUSY' || signal?.aborted) throw err;
    await new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, BUSY_RETRY_MS);
      signal?.addEventListener(
        'abort',
        () => {
          clearTimeout(timer);
          reject(new DOMException('Aborted', 'AbortError'));
        },
        { once: true }
      );
    });
    return call();
  }
}

// 시세가 꺼진 서버(503 QUOTE_DISABLED)라고 한 번 들으면 그 뒤로는 묻지 않음 (새로고침 전까지). 전에는 글을 열 때마다 503 (2026-11-16)
let quotesOff = false;
export const quotesDisabled = () => quotesOff;
const quoteCall = (call, signal) =>
  quotesOff
    ? Promise.reject(new ApiError(503, 'QUOTE_DISABLED', '시세 기능이 꺼져 있습니다.'))
    : retryIfBusy(call, signal).catch((err) => {
      if (err?.code === 'QUOTE_DISABLED') quotesOff = true;
      throw err;
    });

/** 시세 (서버에서 KIS_ENABLED=true 일 때만, 아니면 503 QUOTE_DISABLED → "시세 준비 중") */
export const quoteApi = {
  get: (stockCode, options) =>
    quoteCall(() => apiGet(`/api/quotes/${enc(stockCode)}`, undefined, options), options?.signal),
  /** 최대 10종목 → { items: [현재가] } (없는·실패한 종목은 빠짐) */
  many: (codes, options) =>
    quoteCall(() => apiGet('/api/quotes', { codes: codes.join(',') }, options), options?.signal),
  /**
   * 봉 차트. unit: 1m | 5m | 10m | 30m | day | week | month | year → { unit, date, items: [{ time, open, high, low, close, volume }] }
   * date: 분봉의 그날 (없으면 오늘). to: 일·주·월봉을 그 날짜(포함)까지 거꾸로 100개 (과거 이어 받기)
   */
  chart: (stockCode, unit = 'day', { date, to } = {}, options) =>
    quoteCall(() => apiGet(`/api/quotes/${enc(stockCode)}/chart`, { unit, date, to }, options), options?.signal),
  /**
   * 과거 급등·급락일 + 그날 연결된 글 (F-17). period 3m·6m·1y, threshold 3~30(%)
   * → { items: [{ date, close, changeRate, direction, articleCount, articles: [{ articleId, title, press, publishedAt }] }] }
   */
  bigMoves: (stockCode, { period = '1y', threshold = 5 } = {}, options) =>
    quoteCall(() => apiGet(`/api/quotes/${enc(stockCode)}/big-moves`, { period, threshold }, options), options?.signal),
  /** 시장 지도: 코스피·코스닥 시총 상위 각 30개 → { items: [{ stockCode, stockName, market, sector, marketCap(억 원), price, changeRate, priceLimit }], fetchedAt } (docs/api.md) */
  marketMap: (options) => quoteCall(() => apiGet('/api/quotes/market-map', undefined, options), options?.signal),
  /** 실시간 방송(SSE) 주소. 최대 5종목 (docs/api.md 시세). 듣는 쪽은 hooks/useQuoteStream.js */
  streamUrl: (codes) => apiUrl(`/api/quotes/stream?codes=${encodeURIComponent(codes.join(','))}`),
};
