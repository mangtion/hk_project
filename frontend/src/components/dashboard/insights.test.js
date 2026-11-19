import { describe, expect, it } from 'vitest';
import { buzzOf, groupStories, titleConflicts, topicRows } from './insights';

const art = (id, { code = '005930', same = null, press = 'A', first = false, title = '', sentiment = 'POSITIVE', at = '2026-11-18T10:00:00+09:00' } = {}) => ({
  id,
  title,
  summary: [],
  press,
  publishedAtIso: at,
  firstReport: first,
  relatedStocks: [{ code, name: '삼성전자', role: 'MAIN', sameNewsCount: same, firstReportPress: 'A', sentiment }],
});

describe('insights', () => {
  it('같은 소식은 한 묶음, 첫 보도가 대표', () => {
    const st = groupStories([art('1', { same: 2, press: 'B' }), art('2', { same: 2, first: true }), art('3')]);
    expect(st.map((s) => s.lead.id)).toEqual(['2', '3']);
    expect(st[0].size).toBe(2);
    expect(st[0].pressCount).toBe(2);
  });

  it('주제는 기사 수로', () => {
    const st = groupStories([art('1', { title: '반도체 수주' }), art('2', { title: '반도체 실적', code: '000660' }), art('3', { title: '수주', code: '1' })]);
    expect(topicRows(st)[0]).toMatchObject({ label: '수주·계약', size: 2 });
  });

  it('보도량은 평소의 1.5배 이상일 때만', () => {
    const day = (d, n) => ({ time: `2026-11-${d}T00:00:00+09:00`, totalCount: n });
    expect(buzzOf({ items: [day(12, 2), day(13, 2), day(17, 2), day(18, 6)] })?.text).toBe('평소의 3.0배');
    expect(buzzOf({ items: [day(12, 2), day(13, 2), day(17, 2), day(18, 2)] })).toBeNull();
  });

  it('제목 엇갈림', () => {
    expect(titleConflicts({ title: '영업이익 20%↓', sentiment: 'POSITIVE' })).toBe(true);
    expect(titleConflicts({ title: '영업이익 20%↑', sentiment: 'POSITIVE' })).toBe(false);
  });
});
