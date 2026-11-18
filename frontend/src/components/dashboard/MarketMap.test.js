import { describe, expect, it } from 'vitest';
import { changeTone, groupBySector, squarify } from './MarketMap';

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
  it('업종으로 묶고 업종 시총 합 큰 순, 업종 모르면 기타', () => {
    const g = groupBySector([
      { stockCode: 'a', sector: '반도체', marketCap: 10 },
      { stockCode: 'b', sector: '은행', marketCap: 30 },
      { stockCode: 'c', sector: '반도체', marketCap: 25 },
      { stockCode: 'd', sector: null, marketCap: 5 },
      { stockCode: 'e', sector: '은행', marketCap: 0 },
    ]);
    expect(g.map((x) => x.sector)).toEqual(['반도체', '은행', '기타']);
    expect(g[0].items.map((x) => x.stockCode)).toEqual(['c', 'a']);
    expect(g[1].items).toHaveLength(1); // 시총 0 은 그릴 넓이가 없어 뺌
  });
  it('등락률 단계', () => {
    expect([3.2, 1, 0.1, 0, -0.1, -1, -5].map(changeTone)).toEqual(['up-3', 'up-2', 'up-1', 'flat', 'down-1', 'down-2', 'down-3']);
  });
});
