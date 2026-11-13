import { describe, expect, it } from 'vitest';
import { hasNewSince } from './useDashboardData';

describe('관심 종목 새 소식', () => {
  it('본 뒤에 새 글이 나왔을 때만', () => {
    expect(hasNewSince('2026-11-13T10:00:00+09:00', '2026-11-13T09:00:00+09:00')).toBe(true);
    expect(hasNewSince('2026-11-13T08:00:00+09:00', '2026-11-13T09:00:00+09:00')).toBe(false);
    expect(hasNewSince('2026-11-13T10:00:00+09:00', undefined)).toBe(false); // 한 번도 안 본 종목
    expect(hasNewSince(null, '2026-11-13T09:00:00+09:00')).toBe(false);
  });
});
