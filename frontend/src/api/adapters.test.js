// 서버 응답 → 화면 모양 변환 시험 (docs/api.md 의 칸 이름 기준)
import { describe, expect, it } from 'vitest';
import { collectStaleMinutes, dayLabel, daysAgoKst, toDisplayTime, toUiArticle, toUiBoardComment, toUiMentionSeries, marketSession, toUiSummary } from './adapters';
import { groupSentimentText } from '../components/dashboard/Badges';

const stock = (code, extra) => ({ stockCode: code, stockName: `종목${code}`, matchType: 'DIRECT', ...extra });

describe('toUiArticle', () => {
  it('주인공 종목을 앞으로, 역할 이름을 붙임', () => {
    const a = toUiArticle({
      articleId: 7, channel: 'RSS', sourceType: 'NEWS', title: 't', publishedAt: '2026-11-11T09:04:19+09:00',
      stocks: [stock('000660', { role: 'MENTIONED' }), stock('005930', { role: 'MAIN', isMain: true, sentiment: 'POSITIVE' })],
    });
    expect(a.id).toBe('7');
    expect(a.relatedStocks.map((s) => s.code)).toEqual(['005930', '000660']);
    expect(a.relatedStocks[0].roleLabel).toBe('중심');
    expect(a.relatedStocks[1].roleLabel).toBe('함께 언급');
    expect(a.publishedAt).toBe('2026-11-11 09:04');
  });

  it('감성은 주인공 종목 감성 (판단 보류면 null), 종목이 없을 때만 글 감성', () => {
    expect(toUiArticle({ summary: '요약', stocks: [stock('005930', { role: 'MAIN', isMain: true, sentiment: 'NEGATIVE' })] }).sentiment).toBe('NEGATIVE');
    expect(toUiArticle({ summary: '요약', stocks: [stock('005930', { role: 'MAIN', isMain: true })] }).sentiment).toBeNull();
    // 상세 API 는 글 전체 감성(옛 기준, 판단 보류 없음)도 줌 → 목록과 같게 종목 감성을 씀 (11/11 검토 ①: 12021 목록 긍정·상세 중립)
    expect(toUiArticle({ summary: '요약', sentiment: 'NEUTRAL', stocks: [stock('005930', { role: 'MAIN', isMain: true, sentiment: 'POSITIVE' })] }).sentiment).toBe('POSITIVE');
    expect(toUiArticle({ summary: '요약', sentiment: 'POSITIVE', stocks: [stock('000660', { role: 'MAIN', isMain: true })] }).sentiment).toBeNull();
    expect(toUiArticle({ summary: '요약', sentiment: 'POSITIVE', stocks: [] }).sentiment).toBe('POSITIVE');
    // 요약이 없는 기사 = 제목만 연결 (AI 활용 금지 언론사) → 감성을 판단하지 않은 글 (2026-11-12)
    expect(toUiArticle({ stocks: [stock('005930', { role: 'MAIN', isMain: true, sentiment: 'NEGATIVE' })] }).sentiment).toBeNull();
  });

  it('요약은 문장으로 나눠 3줄까지', () => {
    const a = toUiArticle({ summary: '하나다. 둘이다! 셋인가? 넷이다.' });
    expect(a.summary).toEqual(['하나다.', '둘이다!', '셋인가?']);
    expect(a.hasSummary).toBe(true);
    expect(toUiArticle({ summary: '' }).hasSummary).toBe(false);
  });

  it('공시만 공시 유형·의무/자율 표시, 모르는 사실 종류는 버림', () => {
    const dart = toUiArticle({ channel: 'DART', disclosureType: '자기주식 취득', disclosureKind: 'MANDATORY', stocks: [stock('005930', { factType: 'GOSSIP' })] });
    expect(dart.isDisclosure).toBe(true);
    expect(dart.disclosureKindLabel).toBe('의무');
    expect(dart.relatedStocks[0].factType).toBeNull();
    const news = toUiArticle({ channel: 'RSS', disclosureType: '자기주식 취득', disclosureKind: 'MANDATORY' });
    expect(news.isDisclosure).toBe(false);
    expect(news.disclosureType).toBeNull();
  });
});

describe('11/18 서버 칸 연결', () => {
  it('게시판 공감 표시는 서버 likedByMe 그대로', () => {
    expect(toUiBoardComment({ postId: 1, title: 'x', likedByMe: true }, '005930').likedByMe).toBe(true);
    expect(toUiBoardComment({ postId: 2, title: 'x' }, '005930').likedByMe).toBe(false);
  });
  it('판단 안 한 글에만 같은 소식 다른 기사 판단 수, 판단이 없으면 안 보임', () => {
    const base = { articleId: 9, channel: 'RSS', sourceType: 'NEWS', title: 't', publishedAt: '2026-11-18T09:00:00+09:00' };
    const unjudged = toUiArticle({ ...base, stocks: [stock('005930', { role: 'MAIN', isMain: true, groupPositive: 2, groupNegative: 1, groupNeutral: 0 })] });
    expect(groupSentimentText(unjudged)).toBe('같은 소식 다른 기사 판단: 긍정 2 · 부정 1 · 중립 0');
    const judged = toUiArticle({ ...base, summary: '요약 문장.', model: 'm', stocks: [stock('005930', { role: 'MAIN', isMain: true, sentiment: 'POSITIVE', groupPositive: 2, groupNegative: 0, groupNeutral: 0 })] });
    expect(groupSentimentText(judged)).toBeNull();
    const none = toUiArticle({ ...base, stocks: [stock('005930', { role: 'MAIN', isMain: true, groupPositive: 0, groupNegative: 0, groupNeutral: 0 })] });
    expect(groupSentimentText(none)).toBeNull();
  });
});

describe('toUiSummary', () => {
  it('요약이 없으면 준비 안 됨, 센 글이 없으면 비율 0', () => {
    const s = toUiSummary({ newsSummary: null, sentiment: { articleCount: 0, positive: 50, neutral: 50, negative: 0 } });
    expect(s.ready).toBe(false);
    expect(s.sentimentRatio).toEqual({ positive: 0, neutral: 0, negative: 0 });
  });
  it('요약과 소식 단위 비율', () => {
    const s = toUiSummary({ newsSummary: '요약', generatedAt: '2026-11-11T10:05:00+09:00',
      sentiment: { articleCount: 4, positive: 50, neutral: 25, negative: 25 }, sentimentByEvent: { articleCount: 2, positive: 50, neutral: 50, negative: 0 } });
    expect(s.ready).toBe(true);
    expect(s.updatedAt).toBe('10:05');
    expect(s.sentimentByEvent).toEqual({ positive: 50, neutral: 50, negative: 0 });
    expect(s.sentimentByEventCount).toBe(2);
  });
});

describe('시각', () => {
  it('언급량 점 이름: 시간 단위면 "09시", 날짜 단위면 "11/02"', () => {
    expect(toUiMentionSeries({ unit: 'HOUR', items: [{ time: '2026-11-11T09:00:00+09:00', newsCount: 3, snsCount: 0 }] }))
      .toEqual([{ label: '09시', news: 3, sns: 0 }]);
    expect(toUiMentionSeries({ unit: 'DAY', items: [{ time: '2026-11-02T00:00:00+09:00', newsCount: 1, snsCount: 2 }] })[0].label).toBe('11/02');
  });
  it('며칠 전은 한국 날짜 기준 (밤 11시 글은 다음 날 0시에 1일 전)', () => {
    expect(daysAgoKst('2026-11-10T23:00:00+09:00', new Date('2026-11-11T00:30:00+09:00'))).toBe(1);
    expect(daysAgoKst('2026-11-11T00:10:00+09:00', new Date('2026-11-11T23:50:00+09:00'))).toBe(0);
    expect(toDisplayTime(null)).toBe('');
  });
});

describe('dayLabel', () => {
  const now = new Date('2026-11-12T00:30:00+09:00');   // 한국 0시 30분 (UTC 로는 아직 11/11)
  it('오늘이거나 날짜가 없으면 "오늘", 아니면 월/일', () => {
    expect(dayLabel('2026-11-12', now)).toBe('오늘');
    expect(dayLabel(undefined, now)).toBe('오늘');
    expect(dayLabel('2026-11-10', now)).toBe('11/10');
    expect(dayLabel('2026-11-09', now)).toBe('11/9');
  });
});

describe('collectStaleMinutes', () => {
  const now = new Date('2026-11-12T10:30:00+09:00');
  it('마지막 성공이 15분 넘게 지나면 분, 아니면 0', () => {
    expect(collectStaleMinutes('2026-11-12T10:20:00+09:00', now)).toBe(0);
    expect(collectStaleMinutes('2026-11-12T10:15:00+09:00', now)).toBe(0);
    expect(collectStaleMinutes('2026-11-12T10:14:00+09:00', now)).toBe(16);
    expect(collectStaleMinutes('2026-11-11T17:46:00+09:00', now)).toBe(1004);
    expect(collectStaleMinutes(null, now)).toBe(0);
  });
});

describe('공시 시각', () => {
  it('DART 는 날짜만 주므로 00:00 으로 저장된 공시는 날짜만, 뉴스 00:00 은 그대로', () => {
    const at = '2026-11-11T00:00:00+09:00';
    expect(toUiArticle({ articleId: 1, channel: 'DART', publishedAt: at }).publishedAt).toBe('2026-11-11');
    expect(toUiArticle({ articleId: 2, channel: 'DART', publishedAt: '2026-11-12T09:05:00+09:00' }).publishedAt).toBe('2026-11-12 09:05');
    expect(toUiArticle({ articleId: 3, channel: 'RSS', publishedAt: at }).publishedAt).toBe('2026-11-11 00:00');
  });
});

describe('marketSession', () => {
  it('정규장(평일 09:00~15:30 KST) 앞·안·뒤, 주말, 시각 모름', () => {
    expect(marketSession('2026-11-13T08:59:00+09:00')).toBe('PRE');
    expect(marketSession('2026-11-13T09:00:00+09:00')).toBe('OPEN');
    expect(marketSession('2026-11-13T15:29:00+09:00')).toBe('OPEN');
    expect(marketSession('2026-11-13T15:30:00+09:00')).toBe('AFTER');
    expect(marketSession('2026-11-13T00:30:00Z')).toBe('OPEN'); // UTC 로 와도 KST 로 나눔 (09:30)
    expect(marketSession('2026-11-14T10:00:00+09:00')).toBe('CLOSED'); // 토요일
    expect(marketSession('2026-11-13T00:00:00+09:00')).toBeNull(); // 공시 00:00 = 시각 모름
    expect(marketSession(null)).toBeNull();
  });
});
