// 화면 계산 함수 시험: 감성 세기·정렬·숫자 표기·토론 태그
import { describe, expect, it } from 'vitest';
import { countSentiments, formatRate, isMainFor, niceScale, parseComment, rateTone, sortArticles, sourceLabelOf } from './utils';

const art = (id, publishedAt, sentiment, roles = {}) => ({
  id, publishedAt, sentiment, relatedStocks: Object.entries(roles).map(([code, role]) => ({ code, role })),
});

describe('감성', () => {
  it('모르는 값과 null 은 판단 보류로 셈', () => {
    const c = countSentiments([art(1, '', 'POSITIVE'), art(2, '', 'negative'), art(3, '', null), art(4, '', 'MIXED'), art(5, '', 'NEUTRAL')]);
    expect(c).toEqual({ total: 5, pos: 1, neg: 1, neu: 1, none: 2 });
  });
});

describe('정렬', () => {
  const list = [art('a', '2026-11-11 09:00', null, { '005930': 'MENTIONED' }), art('b', '2026-11-11 08:00', null, { '005930': 'MAIN' }),
    art('c', '2026-11-11 10:00', null, { '000660': 'MAIN' })];
  it('최신순', () => expect(sortArticles(list, 'latest', ['005930']).map((a) => a.id)).toEqual(['c', 'a', 'b']));
  it('주인공 먼저 (고른 종목 기준), 그 안에서 최신순', () => {
    expect(sortArticles(list, 'main', ['005930']).map((a) => a.id)).toEqual(['b', 'c', 'a']);
    expect(isMainFor(list[2], ['005930'])).toBe(false);
  });
  it('원래 목록은 그대로', () => {
    sortArticles(list, 'latest', []);
    expect(list.map((a) => a.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('숫자 표기', () => {
  it('등락률', () => {
    expect(formatRate(1.234)).toBe('+1.23%');
    expect(formatRate(-0.5)).toBe('-0.50%');
    expect(formatRate(null)).toBe('0.00%');
    expect(rateTone(-1)).toBe('down');
    expect(rateTone(undefined)).toBe('flat');
  });
  it('그래프 눈금은 정수이고 최댓값을 덮음', () => {
    for (const max of [0, 1, 3, 7, 13, 99, 1234]) {
      const { yMax, ticks } = niceScale(max);
      expect(yMax).toBeGreaterThanOrEqual(max);
      expect(ticks.every(Number.isInteger)).toBe(true);
      expect(ticks).toHaveLength(5);
    }
  });
});

describe('토론 태그·출처 표시', () => {
  it('[뉴스] 태그를 떼어 냄', () => {
    expect(parseComment('[뉴스] 좋네요')).toEqual({ tagKey: expect.any(String), text: '좋네요' });
    expect(parseComment('그냥 글')).toEqual({ tagKey: null, text: '그냥 글' });
    expect(parseComment(null).text).toBe('');
  });
  it('공시는 의무/자율과 유형까지', () => {
    expect(sourceLabelOf({ isDisclosure: true, disclosureKindLabel: '의무', disclosureType: '자기주식 취득' })).toBe('공시(의무) · 자기주식 취득');
    expect(sourceLabelOf({ isDisclosure: false }, { long: true })).toBe('뉴스 기사');
  });
});
