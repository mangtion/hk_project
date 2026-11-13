import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiGet } from './client';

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
