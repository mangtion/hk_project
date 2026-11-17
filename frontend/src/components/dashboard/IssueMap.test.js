import { describe, expect, it } from 'vitest';
import { squarify } from './IssueMap';

describe('squarify', () => {
  it('칸 넓이 합 = 판 넓이, 칸은 판 밖으로 안 나감, 넓이는 값에 비례', () => {
    const vals = [11, 10, 8, 8, 6, 4, 4, 2, 1];
    const rects = squarify(vals, 0, 0, 600, 300);
    const area = rects.reduce((s, r) => s + r.w * r.h, 0);
    expect(area).toBeCloseTo(600 * 300, 3);
    rects.forEach((r, i) => {
      expect(r.x).toBeGreaterThanOrEqual(-1e-6);
      expect(r.y).toBeGreaterThanOrEqual(-1e-6);
      expect(r.x + r.w).toBeLessThanOrEqual(600 + 1e-6);
      expect(r.y + r.h).toBeLessThanOrEqual(300 + 1e-6);
      expect(r.w * r.h).toBeCloseTo((vals[i] / 54) * 600 * 300, 3);
    });
  });
  it('판 크기를 아직 모르면 빈 칸', () => {
    expect(squarify([3, 1], 0, 0, 0, 0)).toEqual([{ x: 0, y: 0, w: 0, h: 0 }, { x: 0, y: 0, w: 0, h: 0 }]);
  });
});
