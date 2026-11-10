// 백엔드 응답 → 화면(DashboardPage)이 쓰는 모양으로 바꾸기
// 원칙: 백엔드에 없는 값은 지어내지 않음 (가짜 감성 %·가짜 연결 이유 금지) → 비워 두고 화면에서 "준비 중"

export const EMPTY_RATIO = Object.freeze({ positive: 0, neutral: 0, negative: 0 });

/** "2026-11-02T09:04:19+09:00" → "2026-11-02 09:04" (화면 표기) */
export function toDisplayTime(iso) {
  if (!iso) return '';
  return String(iso).slice(0, 16).replace('T', ' ');
}

/** "2026-11-02T09:04:19+09:00" → "09:04" */
export function toClock(iso) {
  return iso ? String(iso).slice(11, 16) : '';
}

/** 한국 시간 기준 오늘부터 며칠 전 글인지 (0 = 오늘). 기간 필터(오늘·7일·30일)에 씀 */
export function daysAgoKst(iso, now = new Date()) {
  if (!iso) return 0;
  const toKstDay = (d) => Math.floor((d.getTime() + 9 * 3600 * 1000) / 86400000);
  return Math.max(0, toKstDay(now) - toKstDay(new Date(iso)));
}

/**
 * 종목 사전 한 건 { stockCode, stockName, market, sector } → 화면 종목 모양
 * 시세·매칭 수·감성·요약은 이 API에 없음 → 비워 둠 (analysisReady: false). 다른 API로 채울 것:
 *   현재가 quoteApi, 오늘 글 수 stockApi.issues / watchlistApi.list, 감성·요약 stockApi.summary
 */
export function toUiStock(item) {
  return {
    code: item.stockCode,
    name: item.stockName,
    market: item.market || '',
    sector: item.sector || '',
    aliases: [],
    themes: [],
    price: null,
    changeRate: null,
    todayMatchedCount: 0,
    todayArticleCount: 0,
    lastMatchedAt: '-',
    issueRank: '-',
    sentimentRatio: EMPTY_RATIO,
    sentiment: EMPTY_RATIO,
    headline: '',
    summary: '',
    newsSummary: '',
    snsSummary: '',
    analysisReady: false,
    dataSource: 'api',
  };
}

/** 종목 사전 한 건에서 받은 칸만 (이미 아는 종목의 오늘 글 수·감성을 지우지 않게) */
export function toUiStockInfo(item) {
  return { code: item.stockCode, name: item.stockName, market: item.market || '', sector: item.sector || '' };
}

/** 이슈 순위 한 건에서 받은 칸만 */
export function toUiIssueStock(item) {
  return {
    code: item.stockCode,
    name: item.stockName,
    issueRank: item.rank,
    todayMatchedCount: item.articleCount,
    todayArticleCount: item.articleCount,
    lastMatchedAt: toClock(item.lastPublishedAt) || '-',
  };
}

/** 관심 종목 한 건에서 받은 칸만 */
export function toUiWatchStock(item) {
  return {
    code: item.stockCode,
    name: item.stockName,
    market: item.market || '',
    todayMatchedCount: item.todayArticleCount,
    todayArticleCount: item.todayArticleCount,
    lastMatchedAt: toClock(item.lastMatchedAt) || '-',
  };
}

/** 게시판 글 1건 → 화면 의견 1건. detail 이 없으면(상세 조회 실패) 제목으로 대신함 */
export function toUiComment(post, detail, stockCode) {
  return {
    commentId: post.postId,
    id: post.postId,
    stockCode,
    author: post.authorLoginId,
    content: detail?.content ?? post.title,
    createdAt: post.createdAt,
    likes: post.likeCount,
    likedByMe: false, // API 가 내 공감 여부를 안 줌. 누르면 응답으로 바뀜
  };
}

/** 글 목록·상세 한 건 → 화면 글 모양 */
export function toUiArticle(item) {
  const relatedStocks = (item.stocks || []).map((s) => ({
    code: s.stockCode,
    name: s.stockName,
    relationType: s.matchType === 'DIRECT' ? '직접' : s.matchType === 'INDIRECT' ? '간접' : '',
    matchType: s.matchType || null,
    relevance: s.relevance ?? null,
    sentiment: s.sentiment || null,
    isMain: Boolean(s.isMain),
    matchedKeywords: s.matchedKeywords || [],
    // 목록 API에는 없고 상세 API(articleApi.get)에만 있음. 없으면 빈 값 (가짜 문장을 채우지 않음)
    reason: s.reason || '',
    evidence: s.evidence || '',
  }));
  // 글 전체 감성은 상세에만 있음. 목록에서는 주인공 종목(isMain)에 대한 감성으로 대신함
  const main = relatedStocks.find((s) => s.isMain) || relatedStocks[0];
  const summaryLines = String(item.summary || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  return {
    id: String(item.articleId),
    sourceType: item.sourceType === 'SNS' ? 'SNS' : 'NEWS',
    channelType: item.channel || item.sourceType,
    press: item.press || '',
    title: item.title || '',
    publishedAt: toDisplayTime(item.publishedAt),
    publishedAtIso: item.publishedAt || null,
    daysAgo: daysAgoKst(item.publishedAt),
    url: item.url || '',
    analysisStatus: 'COMPLETED',
    summary: summaryLines.slice(0, 3),
    keywords: item.keywords || [],
    sentiment: item.sentiment || main?.sentiment || 'NEUTRAL',
    relatedStocks,
    matchedStocks: relatedStocks,
    relatedSns: (item.relatedSns || []).map((s) => ({
      id: String(s.articleId),
      press: s.press || s.channel || 'SNS',
      channel: s.channel || 'SNS',
      title: s.title || '',
      publishedAt: toDisplayTime(s.publishedAt),
      time: toClock(s.publishedAt),
      sentiment: null,
      url: s.url || '',
    })),
  };
}

/** 종합 요약 응답 → 화면 요약 모양. 요약이 아직 없으면 ready: false */
export function toUiSummary(res) {
  const s = res?.sentiment;
  const ratio = s && s.articleCount > 0
    ? { positive: s.positive, neutral: s.neutral, negative: s.negative }
    : EMPTY_RATIO;
  const time = toClock(res?.generatedAt);
  return {
    ready: Boolean(res?.newsSummary || res?.snsSummary),
    updatedAt: time || '-',
    generatedAt: time || '-',
    headline: res?.newsSummary || '',
    summary: res?.newsSummary || '',
    newsSummary: res?.newsSummary || '',
    snsSummary: res?.snsSummary || '',
    sentimentRatio: ratio,
    sentiment: ratio,
  };
}

/** 언급량 응답 → 화면 그래프 점 [{ label, news, sns }]. 시간 칸이면 "09시", 날짜 칸이면 "11/02" */
export function toUiMentionSeries(res) {
  return (res?.items || []).map((pt) => ({
    label: res.unit === 'HOUR' ? `${String(pt.time).slice(11, 13)}시` : `${String(pt.time).slice(5, 7)}/${String(pt.time).slice(8, 10)}`,
    news: pt.newsCount,
    sns: pt.snsCount,
  }));
}
