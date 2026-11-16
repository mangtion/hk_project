// 시험용 가짜 백엔드: fetch 를 바꿔 docs/api.md 모양으로 답함. 시세(KIS)는 꺼진 PC 처럼 503
const T = '2026-11-11T09:30:00+09:00';
const STOCKS = [['005930', '삼성전자', 'KOSPI', '전기전자'], ['000660', 'SK하이닉스', 'KOSPI', '전기전자'], ['035420', 'NAVER', 'KOSPI', '서비스업']];
const st = (i) => ({ stockCode: STOCKS[i][0], stockName: STOCKS[i][1], market: STOCKS[i][2], sector: STOCKS[i][3] });
const article = (id, i, j) => ({
  articleId: id, channel: id % 4 === 0 ? 'DART' : 'RSS', sourceType: 'NEWS', press: id % 4 === 0 ? 'DART' : '한국경제',
  title: `${STOCKS[i][1]} 테스트 기사 ${id}`, summary: `${STOCKS[i][1]} 실적이 늘었다. 두 번째 문장이다.`,
  publishedAt: `2026-11-11T0${id % 9}:1${id % 6}:00+09:00`, url: `https://example.com/${id}`, keywords: ['실적'],
  sentiment: ['POSITIVE', 'NEGATIVE', 'NEUTRAL'][id % 3], priceMoveTitle: id % 5 === 0,
  disclosureType: id % 4 === 0 ? '자기주식 취득' : null, contextDependent: id % 4 === 0, disclosureKind: id % 4 === 0 ? 'MANDATORY' : null,
  reporter: null, model: 'gpt', summarizedAt: T, relatedSns: [],
  stocks: [
    { ...st(i), matchType: 'DIRECT', role: 'MAIN', isMain: true, sentiment: id % 3 ? 'POSITIVE' : null, factType: 'FACT', sameNewsCount: 2,
      firstReportPress: '한국경제', firstReport: true, reason: '주인공', evidence: `근거 문장 ${id}이다.`, matchedKeywords: [] },
    { ...st(j), matchType: 'DIRECT', role: 'MENTIONED', isMain: false, sentiment: 'NEUTRAL', factType: 'FORECAST', reason: '함께 언급', evidence: null, matchedKeywords: [] },
  ],
});
export const ARTICLES = Array.from({ length: 23 }, (_, k) => article(k + 1, k % 3, (k + 1) % 3));
// 최근 목록(ARTICLES)에 없는 글: 서버 검색으로만 찾거나, 종목 화면에서만 받음
const OLD_ARTICLE = { ...article(101, 0, 1), title: '삼성전자 오래된 단독 기사' };
const STOCK_ONLY_ARTICLE = { ...article(102, 0, 1), title: '삼성전자 종목 화면 전용 기사', publishedAt: '2026-11-11T09:50:00+09:00' };
const list = (items) => ({ items, totalCount: items.length });
// 종목 검색(/api/stocks?q=)에서만 나오는 종목 (홈 이슈 순위에 없음 → 화면이 처음 보는 종목)
const SEARCH_ONLY = { stockCode: '207940', stockName: '삼성바이오로직스', market: 'KOSPI', sector: '의약품' };
/** 시험에서 바꾸는 값: failArticles = 글 목록 API 를 500 으로, lastSuccessAt = 마지막 수집 성공 시각 (없으면 지금) */
export const fakeState = { failArticles: false, lastSuccessAt: null };

function answer(method, url) {
  const p = url.pathname;
  let m;
  if (p.startsWith('/api/quotes')) return [503, { code: 'QUOTE_DISABLED', message: '시세 꺼짐' }];
  // docs/api.md 와 같은 이름 (2026-11-16: 전에는 옛 이름이라 "수집 멈춤" 경고·마지막 수집 시각을 시험하지 못했음)
  if (p === '/api/status') {
    const last = fakeState.lastSuccessAt || new Date().toISOString();
    return [200, { newsCollectedAt: last, snsCollectedAt: null, summaryGeneratedAt: T, lastSuccessAt: last,
      lastRun: { status: 'SUCCESS', startedAt: last, finishedAt: last, collectedCount: 3, summarizedCount: 2 } }];
  }
  if (p === '/api/stocks/issues')
    return [200, { date: new Date().toISOString().slice(0, 10),
      ...list(STOCKS.map((_, i) => ({ ...st(i), rank: i + 1, articleCount: 9 - i, eventCount: 5 - i, disclosureCount: i, avgRelevance: null, lastPublishedAt: T }))) }];
  if (p === '/api/stocks') {
    const q = url.searchParams.get('q') || '';
    return [200, list([...STOCKS.map((_, i) => st(i)), SEARCH_ONLY].filter((s) => s.stockName.includes(q) || s.stockCode.includes(q)))];
  }
  if ((m = p.match(/^\/api\/stocks\/(\w+)\/summary$/)))
    return [200, { stockCode: m[1], newsSummary: `${m[1]} 오늘 요약 문장이다.`, snsSummary: null, generatedAt: T,
      sentiment: { articleCount: 10, positive: 50, neutral: 30, negative: 20 }, sentimentByEvent: null }];
  if (/^\/api\/stocks\/\w+\/mentions$/.test(p))
    return [200, { unit: 'HOUR', items: [9, 10].map((h) => ({ time: `2026-11-11T${h}:00:00+09:00`, newsCount: h - 7, snsCount: 0 })) }];
  if (/^\/api\/stocks\/\w+\/posts$/.test(p))
    return [200, list([{ postId: 1, authorLoginId: 'tester', title: '[뉴스] 의견입니다', createdAt: T, likeCount: 2 }])];
  if ((m = p.match(/^\/api\/stocks\/(\w+)$/))) return [200, st(Math.max(0, STOCKS.findIndex((s) => s[0] === m[1])))];
  if (p === '/api/articles') {
    if (fakeState.failArticles) return [500, { code: 'INTERNAL_ERROR', message: '서버 오류' }];
    const code = url.searchParams.get('stockCode');
    const q = url.searchParams.get('q');
    if (q) return [200, list([...ARTICLES, OLD_ARTICLE].filter((a) => a.title.includes(q)))];
    const items = ARTICLES.filter((a) => !code || a.stocks.some((s) => s.stockCode === code));
    return [200, list(code ? [...items, STOCK_ONLY_ARTICLE] : items)];
  }
  if ((m = p.match(/^\/api\/articles\/(\d+)$/))) return [200, ARTICLES[(+m[1] - 1) % ARTICLES.length]];
  if (p === '/api/search') return [200, { stocks: list([st(0)]), articles: list(ARTICLES.slice(0, 3)) }];
  if (/^\/api\/articles\/\d+\/stocks\/\w+\/feedback$/.test(p) && method === 'POST') return [204, null];
  if (p === '/api/auth/login' && method === 'POST') return [200, { accessToken: 'tok', tokenType: 'Bearer', expiresIn: 3600 }];
  if (p === '/api/auth/me') return [200, { userId: 1, loginId: 'tester', role: 'USER' }];
  if (p === '/api/watchlist' && method === 'POST') return [201, { stockCode: 'added' }];
  if (p === '/api/watchlist') return [200, list([0, 2].map((i) => ({ ...st(i), addedAt: T, todayArticleCount: 3, lastMatchedAt: T })))];
  if (p === '/api/watchlist/articles') return [200, list(ARTICLES.filter((a) => ['005930', '035420'].includes(a.stocks[0].stockCode)))];
  return [404, { code: 'NOT_FOUND', message: '없음' }];
}

/** fetch 를 가짜로 바꿈. 부른 주소 목록을 돌려줌 */
export function installFakeApi() {
  const calls = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input), 'http://localhost');
    const method = init.method || 'GET';
    calls.push(`${method} ${url.pathname}`);
    const [status, body] = answer(method, url);
    if (status === 204) return new Response(null, { status }); // 204 는 본문을 가질 수 없음
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  };
  // jsdom 에 없는 브라우저 기능
  globalThis.EventSource ??= class { close() {} addEventListener() {} };
  window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  Element.prototype.scrollIntoView ??= () => {};
  Element.prototype.scrollTo ??= () => {};
  window.scrollTo = () => {};
  return calls;
}
