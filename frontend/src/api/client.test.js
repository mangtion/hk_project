import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiGet, AUTH_EXPIRED_EVENT } from './client';

describe('요청 시간 제한 (2026-11-13)', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });
  // 서버가 답하지 않음: signal 이 끊길 때까지 기다림
  const hang = () => (_, init) =>
    new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)));

  it('서버가 멈추면 TIMEOUT 오류로 끝남', async () => {
    globalThis.fetch = vi.fn(hang());
    await expect(apiGet('/api/x', undefined, { timeoutMs: 30 })).rejects.toMatchObject({ code: 'TIMEOUT' });
  });

  it('화면을 떠나 취소한 것은 그대로 AbortError (오류 안내 안 함)', async () => {
    globalThis.fetch = vi.fn(hang());
    const c = new AbortController();
    const p = apiGet('/api/x', undefined, { signal: c.signal });
    c.abort();
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('로그인 만료 (2026-11-16)', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
    localStorage.clear();
  });

  it('401 이면 토큰을 지우고 화면에 만료 알림을 보냄', async () => {
    localStorage.setItem('snm_access_token', 'old');
    globalThis.fetch = vi.fn(async () => new Response('{}', { status: 401 }));
    const heard = vi.fn();
    window.addEventListener(AUTH_EXPIRED_EVENT, heard);
    await expect(apiGet('/api/x')).rejects.toMatchObject({ status: 401 });
    window.removeEventListener(AUTH_EXPIRED_EVENT, heard);
    expect(localStorage.getItem('snm_access_token')).toBeNull();
    expect(heard).toHaveBeenCalledTimes(1);
  });
});
