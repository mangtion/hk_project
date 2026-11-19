// 백엔드 API 호출 공용 함수
// - 주소: VITE_API_BASE_URL (비우면 지금 페이지와 같은 주소)
//   개발 중에는 비워 두면 vite.config.js의 프록시가 /api 요청을 백엔드(localhost:8080)로 넘겨 줌 → CORS 걱정 없음
//   배포할 때만 frontend/.env 에 VITE_API_BASE_URL=https://백엔드주소 를 적음
// - 응답 규칙(docs/api.md 1절): 목록은 { items, totalCount }, 실패는 { code, message } + HTTP 상태
// - 로그인 토큰: tokenStore에 저장해 두면 요청마다 Authorization: Bearer 를 붙임

const BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const TOKEN_KEY = 'snm_access_token';
/** 토큰이 만료돼 지웠을 때 window 에 보내는 알림 → 화면의 로그인 상태도 같이 풂 (useLoginUser) */
export const AUTH_EXPIRED_EVENT = 'snm:auth-expired';

/** 전체 주소 (fetch 가 아닌 EventSource 처럼 주소만 필요한 곳) */
export function apiUrl(path) {
  return `${BASE_URL}${path}`;
}

/** API 실패. code는 백엔드 오류 코드(예: STOCK_NOT_FOUND), message는 화면에 그대로 보여 줘도 되는 문장 */
export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

/** 로그인 토큰 보관 (브라우저 저장소를 못 쓰는 환경에서도 앱이 멈추지 않게 try/catch) */
export const tokenStore = {
  get() {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token) {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      // 저장 못 해도 이번 화면에서는 계속 동작
    }
  },
  clear() {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      // ignore storage error
    }
  },
};

/** 값이 없는 조건(undefined·null·'')은 주소에서 뺌 */
function toQuery(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') qs.append(key, String(value));
  });
  const text = qs.toString();
  return text ? `?${text}` : '';
}

// 서버가 답 없이 멈추면 끝없이 기다리지 않게 (2026-11-13). 다시 생성(LLM)은 백엔드가 AI 서버를 30초까지 기다려서 따로 길게
export const TIMEOUT_MS = 15_000;
const TIMEOUT_MESSAGE = '서버 응답이 늦습니다. 잠시 후 다시 시도해 주세요.';

/** 부른 쪽 signal(화면을 떠나면 취소)과 시간 제한을 합침. 부른 쪽 취소는 그대로 AbortError (화면들이 무시함) */
function withTimeout(signal, ms) {
  if (!ms || typeof AbortSignal.timeout !== 'function') return signal;
  const timeout = AbortSignal.timeout(ms);
  if (!signal) return timeout;
  return typeof AbortSignal.any === 'function' ? AbortSignal.any([signal, timeout]) : signal;
}

async function request(method, path, { params, body, signal, timeoutMs = TIMEOUT_MS } = {}, retried = false) {
  const headers = { Accept: 'application/json' };
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const init = { method, headers, signal: withTimeout(signal, timeoutMs) };
  if (body !== undefined) init.body = JSON.stringify(body);
  let res;
  try {
    res = await fetch(`${BASE_URL}${path}${toQuery(params)}`, init);
  } catch (err) {
    if (err?.name === 'TimeoutError') throw new ApiError(0, 'TIMEOUT', TIMEOUT_MESSAGE);
    throw err;
  }

  // 만료·위조 토큰이면 로그인이 필요 없는 API도 401 → 토큰을 지우고 알림 (docs/api.md 2절)
  if (res.status === 401) {
    // 보낸 토큰이 아직 저장된 그 토큰일 때만 지움: 늦게 돌아온 옛 요청이 방금 다시 로그인한 새 토큰을 지우지 않게 (11/16 2차 코드 리뷰)
    if (token && tokenStore.get() === token) {
      tokenStore.clear();
      // 화면(로그인 상태)에도 알림: 토큰만 지우고 머리에는 계속 '로그인됨'으로 남던 것 (11/16 코드 리뷰)
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    }
    // 읽기(GET)는 토큰 없이 한 번 더: 어제 로그인한 사람이 다시 오면 공개 화면(종목 정보 등)까지 '로그인이 필요해요'로 막혔음 (11/16 점검)
    // 로그인이 꼭 필요한 API 는 다시 401 이 나서 그대로 로그인 안내로 감
    if (token && method === 'GET' && !retried) return request(method, path, { params, body, signal, timeoutMs }, true);
  }

  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(res.status, data?.code || 'UNKNOWN', data?.message || '요청을 처리하지 못했습니다.');
  }
  return data;
}

export const apiGet = (path, params, options = {}) => request('GET', path, { ...options, params });
export const apiPost = (path, body, options = {}) => request('POST', path, { ...options, body });
export const apiPut = (path, body, options = {}) => request('PUT', path, { ...options, body });
/** 본문이 필요하면 options.body (탈퇴처럼 비밀번호를 한 번 더 받을 때) */
export const apiDelete = (path, options = {}) => request('DELETE', path, options);
