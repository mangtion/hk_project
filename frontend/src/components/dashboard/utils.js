// V7 대시보드에서 나눈 파일 (2026-11-11). 동작은 나누기 전과 같음
import { SENTIMENT_NONE_LABEL } from '../../api/adapters';
import { COMMENT_TAGS, COMMENT_TAG_PATTERN, PERIOD_PARAM, SENTIMENT_KEYS } from './constants';

/** 원문 링크는 http(s) 주소만 (javascript: 같은 주소가 DB 에 들어와도 링크로 걸지 않음, 2026-11-16) */
export const safeUrl = (url) => (/^https?:\/\//i.test(url || '') ? url : undefined);

export const sentimentKeyOf = (sentiment) => {
  const norm = sentiment ? String(sentiment).toUpperCase().trim() : '';
  return SENTIMENT_KEYS.includes(norm) ? norm : 'NONE';
};

export const matchesSentiment = (art, filter) => filter === 'ALL' || sentimentKeyOf(art.sentiment) === filter;

/** 감성 칩 → 서버 조건 (NONE = 판단 보류, 2026-11-11 백엔드에 추가). 전체는 조건 없음 */
export const serverSentiment = (filter) => (SENTIMENT_KEYS.includes(filter) || filter === 'NONE' ? filter : undefined);

/** 기간 버튼(오늘·7일·30일) → 서버 조건 (today·7d·30d). 전체 기간은 조건 없음 */
export const serverPeriod = (period) => PERIOD_PARAM[period];

/** 뉴스·공시 버튼 → 서버 조건 (NEWS·DISCLOSURE). 전체는 조건 없음 */
export const serverChannel = (filter) => (filter === 'NEWS' || filter === 'DISCLOSURE' ? filter : undefined);

/**
 * 홈 글 목록 받기. 공시가 몰리면 한 쪽(100건)이 거의 공시라 뉴스가 모자람 (11/10 17시 기준 최근 100건 중 뉴스 30건)
 * → 뉴스가 wantNews 건 찰 때까지 다음 쪽을 받음 (최대 maxPages 쪽). fetchPage(page, size) 는 { items } 를 돌려줌
 */
export async function fetchNewsPages(fetchPage, { size = 100, wantNews = 100, maxPages = 3 } = {}) {
  const items = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const got = (await fetchPage(page, size)).items || [];
    items.push(...got);
    if (got.length < size || items.filter((a) => a.channel !== 'DART').length >= wantNews) break;
  }
  return items;
}

export const matchesChannel = (art, filter) =>
  filter === 'ALL' || (filter === 'DISCLOSURE' ? art.isDisclosure : !art.isDisclosure);

export const countSentiments = (articles) => {
  const counts = { total: articles.length, pos: 0, neg: 0, neu: 0, none: 0 };
  articles.forEach((a) => {
    const key = sentimentKeyOf(a.sentiment);
    if (key === 'POSITIVE') counts.pos += 1;
    else if (key === 'NEGATIVE') counts.neg += 1;
    else if (key === 'NEUTRAL') counts.neu += 1;
    else counts.none += 1;
  });
  return counts;
};

export const sentimentChips = (counts) => [
  { key: 'ALL', label: '전체', count: counts.total, cls: 'sent-chip-all' },
  { key: 'POSITIVE', label: '긍정', count: counts.pos, cls: 'sent-chip-pos' },
  { key: 'NEGATIVE', label: '부정', count: counts.neg, cls: 'sent-chip-neg' },
  { key: 'NEUTRAL', label: '중립', count: counts.neu, cls: 'sent-chip-neu' },
  { key: 'NONE', label: SENTIMENT_NONE_LABEL, count: counts.none, cls: 'sent-chip-none' },
];

// 글이 고른 종목들(codes) 중 하나를 주인공(MAIN)으로 다루는가 → "주인공 먼저" 정렬, "주인공인 글만" 거르기
export const isMainFor = (art, codes) =>
  (art.relatedStocks || []).some((r) => codes.includes(r.code) && r.role === 'MAIN');

export const sortArticles = (list, sort, codes) =>
  [...list].sort((a, b) => {
    if (sort === 'main') {
      const diff = (isMainFor(a, codes) ? 0 : 1) - (isMainFor(b, codes) ? 0 : 1);
      if (diff !== 0) return diff;
    }
    return b.publishedAt.localeCompare(a.publishedAt);
  });

export const formatRate = (rate) => {
  if (rate === null || rate === undefined || Number.isNaN(Number(rate))) return '0.00%';
  const num = Number(rate);
  return `${num > 0 ? '+' : ''}${num.toFixed(2)}%`;
};

export const rateTone = (rate) => {
  const num = Number(rate ?? 0);
  if (num > 0) return 'up';
  if (num < 0) return 'down';
  return 'flat';
};

export const formatPercent = (value) => `${(Math.round(value * 10) / 10).toFixed(1)}%`;

export const nowTimeShort = () => {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
};

export const formatDateTime = (iso) => {
  if (!iso) return '';
  if (iso.includes('T')) return iso.slice(5, 16).replace('T', ' ');
  return iso;
};

export const parseComment = (content) => {
  const str = String(content || '');
  const match = str.match(COMMENT_TAG_PATTERN);
  if (!match) return { tagKey: null, text: str };
  const tagKey =
    Object.keys(COMMENT_TAGS).find((key) => COMMENT_TAGS[key].label === match[1]) ?? null;
  return { tagKey, text: str.slice(match[0].length) };
};

export const niceScale = (maxValue, tickCount = 4) => {
  const rough = Math.max(maxValue, 1) / tickCount;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
    .map((m) => m * pow)
    .find((s) => s >= rough);
  const intStep = Math.max(1, Math.ceil(step));
  return {
    yMax: intStep * tickCount,
    ticks: Array.from({ length: tickCount + 1 }, (_, i) => i * intStep),
  };
};

// [V7] C2: 가격/등락률 전용 렌더링 헬퍼 (목업 숫자 73,200원 등 배제)
/**
 * 시세 기준 문구: 가장 최근 시세 시각 + 장중이면 "실시간"/"장중", 아니면 "장 마감".
 * 장 시간은 한국 시간 평일 09:00~15:30 으로만 봄 (공휴일은 따지지 않음). 시세가 하나도 없으면 '' (KIS 꺼진 PC)
 */
export function quoteBasisText(quotes) {
  const shown = quotes.filter((q) => q?.fetchedAt);
  if (shown.length === 0) return '';
  const last = shown.map((q) => String(q.fetchedAt)).sort().at(-1);
  const hhmm = last.slice(11, 16); // 서버 시각은 +09:00 (docs/api.md)
  const kstDay = new Date(Date.parse(last) + 9 * 3600 * 1000).getUTCDay(); // 0 일요일 ~ 6 토요일
  const open = kstDay >= 1 && kstDay <= 5 && hhmm >= '09:00' && hhmm <= '15:30';
  if (!open) return `${hhmm} 기준 · 장 마감 (마지막 체결가)`;
  return `${hhmm} 기준 · ${shown.some((q) => q.live) ? '실시간' : '장중 (몇 초마다 갱신)'}`;
}

// 출처 표시: 공시면 "공시(의무/자율/공정공시) · 유형", 아니면 뉴스 (예전 SNS 글이 남아 있으면 SNS)
export const sourceLabelOf = (art, { long = false } = {}) => {
  if (art.sourceType === 'SNS') return long ? 'SNS 게시글' : 'SNS';
  if (art.isDisclosure) {
    const head = art.disclosureKindLabel ? `공시(${art.disclosureKindLabel})` : '공시';
    return art.disclosureType ? `${head} · ${art.disclosureType}` : head;
  }
  return long ? '뉴스 기사' : '뉴스';
};
