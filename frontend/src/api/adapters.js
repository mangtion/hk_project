// 백엔드 응답 → 화면(DashboardPage)이 쓰는 모양으로 바꾸기
// 화면 조각(글 카드·상세·감성 막대 등)이 처음 만들어질 때 쓰던 칸 이름에 맞춤 → 화면 코드를 덜 고치고 연결
// 원칙: 백엔드에 없는 값은 지어내지 않음 (가짜 감성 %·가짜 연결 이유 금지) → 비워 두고 화면에서 "준비 중"

/** 원문 주소는 http(s) 만 (11/17 QA: React 는 javascript: 만 막고 data: 같은 것은 통과). 아니면 undefined → 링크에 주소가 안 붙음 */
export function safeUrl(u) {
  return typeof u === 'string' && /^https?:\/\//i.test(u) ? u : undefined;
}

const EMPTY_RATIO = Object.freeze({ positive: 0, neutral: 0, negative: 0 });

/**
 * 화면 표기 (2026-11-10 "판단은 투자자, 보수적으로 정보만 제공"):
 * - 감성은 '기사 내용'의 긍정·부정·중립. 호재·악재(주가 판단)라고 쓰지 않음. null 은 판단하지 않은 것 → "판단 보류"
 * - 종목 연결은 관련도 % 대신 역할: MAIN 주인공 / MENTIONED 함께 언급
 * - 근거 문장의 사실 종류: 일어난 일 / 회사 계획 / 전망 / 소문
 */
export const SENTIMENT_LABEL = Object.freeze({ POSITIVE: '긍정', NEGATIVE: '부정', NEUTRAL: '중립' });
export const SENTIMENT_NONE_LABEL = '판단 보류';
export const ROLE_LABEL = Object.freeze({ MAIN: '중심', MENTIONED: '함께 언급' });
export const FACT_TYPE_LABEL = Object.freeze({ FACT: '일어난 일', PLAN: '회사 계획', FORECAST: '전망', RUMOR: '소문' });
// 공시의 의무/자율 (보고서 이름의 "(자율공시)"·"(공정공시)" 표시로 나눔. 그 밖은 주요사항보고서·수시공시 = 의무)
export const DISCLOSURE_KIND_LABEL = Object.freeze({ MANDATORY: '의무', VOLUNTARY: '자율', FAIR: '공정공시' });

/** { articleCount, positive, neutral, negative } → 화면 비율. 센 글이 없으면 0 */
function toRatio(s) {
  return s && s.articleCount > 0
    ? { positive: s.positive, neutral: s.neutral, negative: s.negative }
    : EMPTY_RATIO;
}

/** "2026-11-02T09:04:19+09:00" → "2026-11-02 09:04" (화면 표기) */
export function toDisplayTime(iso) {
  if (!iso) return '';
  return String(iso).slice(0, 16).replace('T', ' ');
}

/** "2026-11-02T09:04:19+09:00" → "09:04" */
export function toClock(iso) {
  return iso ? String(iso).slice(11, 16) : '';
}

/**
 * 서버가 센 날("2026-11-10") → 화면 표기. 오늘(한국 시간)이거나 없으면 "오늘", 아니면 "11/10"
 * 이슈 순위·종목 요약은 오늘 글이 없으면 가장 최근 날 것을 주므로 (#7, 2026-11-12) 어느 날인지 알려 줌
 */
/** 시각을 한국 시간으로 옮긴 Date (UTC 칸으로 읽으면 KST 시·분·날짜). 한국 시간 계산은 모두 이것 하나로 (11/18: 4곳에 같은 식이 흩어져 있었음) */
export const KST_OFFSET_MS = 9 * 3600 * 1000;
export const toKst = (time) => new Date(new Date(time).getTime() + KST_OFFSET_MS);

export function dayLabel(isoDate, now = new Date()) {
  if (!isoDate) return '오늘';
  const kstToday = toKst(now).toISOString().slice(0, 10);
  if (isoDate === kstToday) return '오늘';
  const [, m, d] = isoDate.split('-');
  return `${Number(m)}/${Number(d)}`;
}

/**
 * 수집이 멈췄는지: 마지막 성공 수집(lastSuccessAt)부터 지금까지 몇 분인지. 정상이면 0 (#8, 2026-11-12)
 * 수집은 5분마다라 STALE_MIN 분이 넘으면 멈춘 것으로 봄 (AI 점검 health.py GAP_MIN 과 같은 기준)
 * 데이터가 아예 없으면(null) 0 → 처음 켠 PC 에서 경고가 뜨지 않게
 */
export const STALE_MIN = 15;
export function collectStaleMinutes(lastSuccessAt, now = new Date()) {
  if (!lastSuccessAt) return 0;
  const minutes = Math.floor((now.getTime() - new Date(lastSuccessAt).getTime()) / 60000);
  return minutes > STALE_MIN ? minutes : 0;
}

/**
 * 글이 나온 때가 정규장(한국거래소, 평일 09:00~15:30 KST) 앞·안·뒤 중 어디인지: 'PRE' | 'OPEN' | 'AFTER', 주말이면 'CLOSED'
 * 시각을 모르면(공시 00:00 = DART 가 날짜만 줌) null. 판단이 아니라 시각을 나눈 것뿐 (2026-11-13)
 * ponytail: 공휴일·임시 휴장은 모름 → 평일이면 그대로 나눔. 필요해지면 휴장일 목록을 받아 'CLOSED'
 */
export function marketSession(iso) {
  if (!iso) return null;
  const t = toKst(iso); // KST 를 UTC 칸으로 읽음
  if (Number.isNaN(t.getTime())) return null;
  const minutes = t.getUTCHours() * 60 + t.getUTCMinutes();
  if (minutes === 0 && t.getUTCSeconds() === 0) return null;
  if (t.getUTCDay() === 0 || t.getUTCDay() === 6) return 'CLOSED';
  if (minutes < 9 * 60) return 'PRE';
  return minutes < 15 * 60 + 30 ? 'OPEN' : 'AFTER';
}
export const MARKET_SESSION_LABEL = Object.freeze({ PRE: '장 시작 전', OPEN: '장중', AFTER: '장 마감 후', CLOSED: '주말' });

/** 한국 시간 기준 오늘부터 며칠 전 글인지 (0 = 오늘). 기간 필터(오늘·7일·30일)에 씀 */
export function daysAgoKst(iso, now = new Date()) {
  if (!iso) return 0;
  const toKstDay = (d) => Math.floor(toKst(d).getTime() / 86400000);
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
    // 같은 소식 묶음을 1건으로 센 오늘 소식 수 (이슈 순위 eventCount). 모르면 null → 화면에 안 보임
    todayEventCount: null,
    // 오늘 공시 수 (이슈 순위 disclosureCount, 순위 점수에는 안 들어감). 모르면 null
    todayDisclosureCount: null,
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

/** 글 목록·상세 한 건 → 화면 글 모양 (normalizeArticle 결과와 같은 칸) */
export function toUiArticle(item) {
  const relatedStocks = (item.stocks || [])
    .map((s) => {
      // role 칸이 아직 없는 서버면 isMain 으로 같은 값을 만듦 (백엔드도 role = isMain ? MAIN : MENTIONED)
      const role = s.role === 'MAIN' || s.role === 'MENTIONED' ? s.role : s.isMain ? 'MAIN' : 'MENTIONED';
      const factType = FACT_TYPE_LABEL[s.factType] ? s.factType : null;
      return {
        code: s.stockCode,
        name: s.stockName,
        relationType: s.matchType === 'DIRECT' ? '직접' : s.matchType === 'INDIRECT' ? '간접' : '',
        matchType: s.matchType || null,
        relevance: s.relevance ?? null,
        sentiment: s.sentiment || null,
        isMain: Boolean(s.isMain),
        role,
        roleLabel: ROLE_LABEL[role],
        factType,
        factTypeLabel: factType ? FACT_TYPE_LABEL[factType] : '',
        // 같은 소식 묶음 (V13): 이 종목에서 같은 소식으로 묶인 기사 수(묶이지 않았으면 null), 첫 보도 언론사, 이 기사가 첫 보도인가
        sameNewsCount: Number.isInteger(s.sameNewsCount) ? s.sameNewsCount : null,
        firstReportPress: s.firstReportPress || '',
        firstReport: s.firstReport === true,
        groupPositive: Number.isInteger(s.groupPositive) ? s.groupPositive : null,
        groupNegative: Number.isInteger(s.groupNegative) ? s.groupNegative : null,
        groupNeutral: Number.isInteger(s.groupNeutral) ? s.groupNeutral : null,
        // 같은 소식 묶음의 AI 판단 수 (11/17 백엔드): 제목만 받은 기사도 같은 소식의 판단으로 링을 그리려고. 없으면 null
        group: Number.isInteger(s.groupPositive)
          ? { pos: s.groupPositive, neg: s.groupNegative || 0, neu: s.groupNeutral || 0 }
          : null,
        matchedKeywords: s.matchedKeywords || [],
        // 목록 API에는 없고 상세 API(articleApi.get)에만 있음. 없으면 빈 값 (가짜 문장을 채우지 않음)
        reason: s.reason || '',
        evidence: s.evidence || '',
      };
    })
    // 주인공 먼저 (서버는 관련도 순으로 줌. 같은 역할 안에서는 그 순서를 그대로)
    .sort((a, b) => (a.role === 'MAIN' ? 0 : 1) - (b.role === 'MAIN' ? 0 : 1));
  // 글 전체 감성은 상세에만 있음. 목록에서는 주인공 종목(isMain)에 대한 감성으로 대신함
  const main = relatedStocks.find((s) => s.isMain) || relatedStocks[0];
  // AI 요약은 2~3문장이 한 줄로 옴 → 문장마다 한 줄 (화면의 "3줄 요약"). 줄바꿈이 있으면 그대로
  const rawSummary = String(item.summary || '').trim();
  const summaryLines = (rawSummary.includes('\n') ? rawSummary.split('\n') : rawSummary.split(/(?<=[.!?])\s+/))
    .map((line) => line.trim())
    .filter(Boolean);

  const isDisclosure = item.channel === 'DART';
  // 원문을 아직 요약하지 않은 공시: 서버는 요약 칸에 제목을, 감성 칸에 기본값 NEUTRAL 을 넣어 둠
  // → "중립"으로 보이면 '판단해서 중립'으로 읽히므로 판단하지 않은 글(null)로 바꿈 (2026-11-12 서준님 피드백)
  const disclosurePending = isDisclosure && (!rawSummary || rawSummary === String(item.title || '').trim());
  // 제목만 연결한 기사: AI 활용을 금지한 언론사라 본문·요약·감성이 없음 (일반 '판단 보류'와 구분해서 보여 줌)
  const titleOnly = !isDisclosure && item.sourceType !== 'SNS' && summaryLines.length === 0;
  return {
    id: String(item.articleId),
    sourceType: item.sourceType === 'SNS' ? 'SNS' : 'NEWS',
    channelType: item.channel || item.sourceType,
    // 공시(DART)인가, 공시 유형 이름(자기주식 취득 …, 모르면 null), 목적·방식에 따라 해석이 갈리는 공시인가
    isDisclosure,
    disclosureType: isDisclosure ? item.disclosureType || null : null,
    contextDependent: Boolean(item.contextDependent),
    // 공시의 의무/자율: MANDATORY 의무 · VOLUNTARY 자율 · FAIR 공정공시 (보고서 이름의 표시로 나눔), 정정 공시인가
    disclosureKind: isDisclosure ? item.disclosureKind || null : null,
    disclosureKindLabel: isDisclosure ? DISCLOSURE_KIND_LABEL[item.disclosureKind] || '' : '',
    disclosureCorrection: item.disclosureCorrection === true,
    // 같은 소식: 주인공 종목(없으면 첫 종목) 기준으로 묶음 크기·첫 보도
    sameNewsCount: main && Number.isInteger(main.sameNewsCount) ? main.sameNewsCount : null,
    firstReportPress: main?.firstReportPress || '',
    firstReport: main?.firstReport === true,
    // 같은 소식 묶음의 AI 판단 수 (서버 groupPositive…, 묶이지 않았으면 null). 제목만 받은 기사도 같은 소식 다른 기사의 판단을 보여 줌 (11/18)
    groupSentiment: main && Number.isInteger(main.groupPositive)
      ? { pos: main.groupPositive, neg: main.groupNegative ?? 0, neu: main.groupNeutral ?? 0 }
      : null,
    // 제목이 주가가 이미 움직인 뒤 쓴 기사인가 (특징주·급등 …). 칸이 없는 서버면 false → 표시 안 함
    priceMoveTitle: item.priceMoveTitle === true,
    press: item.press || '',
    // 상세 API 에만 있음 (목록은 빈 값): 기자명, 요약한 AI 모델, 요약 시각
    reporter: item.reporter && item.reporter !== item.press ? item.reporter : '',  // 기자명 칸에 언론사 이름만 든 기사가 있음
    model: item.model || '',
    summarizedAt: item.summarizedAt ? toDisplayTime(item.summarizedAt) : '',
    title: item.title || '',
    // DART 는 날짜만 줌 → 늦게 받은 공시는 00:00 으로 저장됨 (AI dart.py published). 지어낸 시각 대신 날짜만 (2026-11-12)
    publishedAt: isDisclosure && toClock(item.publishedAt) === '00:00'
      ? toDisplayTime(item.publishedAt).slice(0, 10)
      : toDisplayTime(item.publishedAt),
    publishedAtIso: item.publishedAt || null,
    daysAgo: daysAgoKst(item.publishedAt),
    marketSession: marketSession(item.publishedAt),
    url: safeUrl(item.url) || '', // http(s) 만 (팀 main 11/17 QA)
    analysisStatus: 'COMPLETED',
    summary: disclosurePending ? [] : summaryLines.slice(0, 3),
    // AI 요약이 없는 글 (AI 활용 금지 언론사·원문 요약 전 공시 등) → 화면 "AI 요약 없음 · 원문 보기"
    hasSummary: summaryLines.length > 0 && !disclosurePending,
    titleOnly,
    disclosurePending,
    // 일반 공시(정기보고서·지분 변동 등): AI 는 주요 공시만 요약하므로 이건 '요약 전'이 아니라 '요약 대상 아님' (11/17 공시 전부 수집)
    routineDisclosure: disclosurePending && !item.disclosureType,
    keywords: item.keywords || [],
    // 감성이 없으면 null (AI 활용 금지 언론사 기사는 제목만 연결하고 감성을 판단하지 않음. 중립으로 채우면 '중립 판단'과 구별이 안 됨)
    // 종목이 있으면 주인공 종목 감성 (판단 보류면 null). 상세 API 의 글 전체 감성(item.sentiment)은 옛 기준이라 종목이 없을 때만
    // (목록은 주인공 감성, 상세는 글 감성을 써서 같은 기사가 "긍정"/"중립"으로 갈리던 문제, 2026-11-11)
    // 제목만 연결·원문 요약 전 공시는 판단하지 않은 글 (2026-11-12)
    sentiment: titleOnly || disclosurePending ? null : main ? main.sentiment : item.sentiment || null,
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
      url: safeUrl(s.url),
    })),
  };
}

/** 종합 요약 응답 → 화면 요약 모양. 요약이 아직 없으면 ready: false */
export function toUiSummary(res) {
  const s = res?.sentiment;
  const ratio = toRatio(s);
  // 같은 소식 묶음을 1표로 센 비율 (2026-11-09). 칸이 없는 서버면 null → 화면에 안 보임
  const byEvent = res?.sentimentByEvent;
  const time = toClock(res?.generatedAt);
  return {
    ready: Boolean(res?.newsSummary || res?.snsSummary),
    dayLabel: dayLabel(res?.date),
    updatedAt: time || '-',
    generatedAt: time || '-',
    headline: res?.newsSummary || '',
    summary: res?.newsSummary || '',
    newsSummary: res?.newsSummary || '',
    snsSummary: res?.snsSummary || '',
    sentimentRatio: ratio,
    sentiment: ratio,
    // 감성 비율을 센 글 수. 0이면 비율이 없으므로 화면에서 "오늘 글 없음"
    sentimentCount: s?.articleCount ?? 0,
    sentimentByEvent: byEvent ? toRatio(byEvent) : null,
    // 감성을 센 소식 수 (글 수가 아님)
    sentimentByEventCount: byEvent?.articleCount ?? 0,
  };
}

/**
 * 종목 토론 게시판 글 → 화면 댓글 모양 (화면은 댓글형, 서버는 게시판: 댓글 하나 = 게시판 글 하나, 내용은 제목 칸)
 * likedByMe: 목록 API 가 로그인한 사람 기준으로 줌 (11/17 백엔드 추가, 비로그인은 false)
 */
export function toUiBoardComment(item, stockCode) {
  return {
    commentId: item.postId,
    id: item.postId,
    stockCode,
    author: item.authorLoginId,
    content: item.title,
    createdAt: item.createdAt,
    likes: item.likeCount,
    likedByMe: Boolean(item.likedByMe),
    replies: item.commentCount ?? 0, // 댓글 수 (11/17 댓글 화면 연결)
  };
}

/** 언급량 응답 → 화면 그래프 점 [{ label, news, sns }]. 시간 칸이면 "09시", 날짜 칸이면 "11/02" */
export function toUiMentionSeries(res) {
  return (res?.items || []).map((pt) => ({
    label: res.unit === 'HOUR' ? `${String(pt.time).slice(11, 13)}시` : `${String(pt.time).slice(5, 7)}/${String(pt.time).slice(8, 10)}`,
    news: Number(pt.newsCount || 0),
    sns: 0, // SNS 는 1차에서 모으지 않음(#93). 예전에 모은 SNS 가 남아 있어도 그리지 않음
  }));
}
