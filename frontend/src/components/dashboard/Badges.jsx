// V7 대시보드에서 나눈 파일 (2026-11-11). 동작은 나누기 전과 같음
import { SENTIMENT_LABEL, SENTIMENT_NONE_LABEL, MARKET_SESSION_LABEL } from '../../api/adapters';
import { AI_NOTE_TEXT, PRICE_MOVE_TIP, CORRECTION_TIP, SAME_NEWS_TIP, SESSION_TIP, CONTEXT_TIP } from './constants';
import { sentimentKeyOf, formatRate, rateTone } from './utils';

export function RatePill({ rate, size = 'md' }) {
  if (rate === null || rate === undefined || Number.isNaN(Number(rate))) {
    return <span className="quote-pending-chip">시세 연동 전</span>;
  }
  const tone = rateTone(rate);
  const arrow = tone === 'up' ? '▲' : tone === 'down' ? '▼' : '';
  return (
    <span className={`rate-pill ${tone} ${size}`}>
      {arrow && <span className="rate-arrow">{arrow}</span>}
      {formatRate(rate)}
    </span>
  );
}

export function QuotePrice({ price, className = '' }) {
  if (price === null || price === undefined || Number.isNaN(Number(price))) {
    return <span className={`num quote-pending-text ${className}`}>-</span>;
  }
  return <span className={`num ${className}`}>{Number(price).toLocaleString()}원</span>;
}

export function QuoteRate({ rate, size = 'sm' }) {
  if (rate === null || rate === undefined || Number.isNaN(Number(rate))) {
    return <span className="quote-pending-chip">시세 연동 전</span>;
  }
  return <RatePill rate={rate} size={size} />;
}

// 기사 내용 감성 배지: "기사 내용: 긍정 / 부정 / 중립". 판단하지 않은 글(null)은 "판단 보류"
// (주가 판단 낱말은 쓰지 않음. 판단은 투자자, 화면은 기사 내용 정보만)
export const SENTIMENT_BADGE_CLASS = { POSITIVE: 'trend-up', NEGATIVE: 'trend-down', NEUTRAL: 'trend-neutral' };

export function SentimentBadge({ sentiment, short = false }) {
  const key = sentimentKeyOf(sentiment);
  if (key === 'NONE') {
    return (
      <span className="trend-badge trend-hold" title="AI가 기사 내용을 판단하지 않은 글입니다">
        {SENTIMENT_NONE_LABEL}
      </span>
    );
  }
  return (
    <span className={`trend-badge ${SENTIMENT_BADGE_CLASS[key]}`}>
      {short ? SENTIMENT_LABEL[key] : `기사 내용: ${SENTIMENT_LABEL[key]}`}
    </span>
  );
}

// 글마다 붙는 '기사 내용' 배지. 제목만 연결한 기사는 판단 보류와 다른 이유라 따로 알려 줌 (2026-11-12)
export const TITLE_ONLY_TIP = '이 언론사는 기사에 AI 활용 금지를 밝혀서, 본문을 읽지 않고 제목으로만 종목을 연결했어요. 내용은 원문에서 확인해 주세요.';
const ROUTINE_TIP = '정기보고서·지분 변동 같은 일반 공시는 AI 요약 대상이 아니에요. 제목과 원문으로 확인해 주세요.';
const DISCLOSURE_PENDING_TIP = '공시 원문을 아직 AI가 읽지 않았어요. 잠시 뒤 요약과 함께 표시돼요.';
export function JudgeBadge({ article, short = false }) {
  if (article.titleOnly) {
    return (
      <span className="trend-badge trend-hold title-only" title={TITLE_ONLY_TIP} aria-label={TITLE_ONLY_TIP}>
        제목만 확인
      </span>
    );
  }
  if (article.routineDisclosure) {
    return (
      <span className="trend-badge trend-hold" title={ROUTINE_TIP} aria-label={ROUTINE_TIP}>
        일반 공시
      </span>
    );
  }
  if (article.disclosurePending) {
    return (
      <span className="trend-badge trend-hold" title={DISCLOSURE_PENDING_TIP} aria-label={DISCLOSURE_PENDING_TIP}>
        원문 확인 전
      </span>
    );
  }
  return <SentimentBadge sentiment={article.sentiment} short={short} />;
}

// 요약이 없을 때 이유별 안내 (원문 링크는 상세 화면 아래에 늘 있음)
export const missingSummaryText = (article) => {
  if (article.titleOnly) return 'AI 활용을 금지한 언론사 기사라 요약하지 않았어요 · 원문 보기로 확인해 주세요';
  if (article.routineDisclosure) return '일반 공시라 AI 요약 대상이 아니에요 · 원문 보기로 확인해 주세요';
  if (article.disclosurePending) return '공시 원문을 아직 요약하지 않았어요 · 잠시 뒤 다시 보거나 원문 보기로 확인해 주세요';
  return 'AI 요약 없음 · 원문 보기로 확인해 주세요';
};

// 감성·요약 옆에 붙이는 짧은 안내
export function AiNote({ className = '' }) {
  return <span className={`ai-note ${className}`}>{AI_NOTE_TEXT}</span>;
}

// 글의 정보 표시 (판단 없이 제목·출처에서 읽은 사실만): 주가 움직임 뒤 기사, 해석이 갈리는 공시
// 목록 카드용 메타 글자: 장중/장외·같은 소식 N건 (카드에 배지가 너무 많아 글자로 내림, 2026-11-16)
export function articleMetaText(article) {
  const parts = [MARKET_SESSION_LABEL[article.marketSession]];
  if (article.sameNewsCount >= 2) parts.push(`같은 소식 ${article.sameNewsCount}건${article.firstReport ? ' · 첫 보도' : ''}`);
  return parts.filter(Boolean).join(' · ');
}

// 이 글은 판단하지 않았지만(제목만·판단 보류) 같은 소식의 다른 기사가 받은 AI 판단 수. 판단이 하나도 없으면 null (11/18)
export function groupSentimentText(article) {
  const g = article.groupSentiment;
  if (!g || article.sentiment || g.pos + g.neg + g.neu === 0) return null;
  return `같은 소식 다른 기사 판단: 긍정 ${g.pos} · 부정 ${g.neg} · 중립 ${g.neu}`;
}

export function ArticleInfoBadges({ article, withNote = false, compact = false }) {
  if (!article) return null;
  return (
    <>
      {!compact && MARKET_SESSION_LABEL[article.marketSession] && (
        <span className="info-badge" title={SESSION_TIP} aria-label={SESSION_TIP}>
          {MARKET_SESSION_LABEL[article.marketSession]}
        </span>
      )}
      {article.priceMoveTitle && (
        <span className="info-badge" title={PRICE_MOVE_TIP} aria-label={PRICE_MOVE_TIP}>
          주가 움직임 뒤 기사
        </span>
      )}
      {article.disclosureCorrection && (
        <span className="info-badge" title={CORRECTION_TIP} aria-label={CORRECTION_TIP}>
          정정 공시
        </span>
      )}
      {!compact && article.sameNewsCount >= 2 && (
        <span className="info-badge" title={SAME_NEWS_TIP} aria-label={SAME_NEWS_TIP}>
          {article.firstReport
            ? `첫 보도 · 같은 소식 ${article.sameNewsCount}건`
            : `같은 소식 ${article.sameNewsCount}건${article.firstReportPress ? ` · 첫 보도 ${article.firstReportPress}` : ''}`}
        </span>
      )}
      {withNote && article.contextDependent && (
        <span className="info-badge" title={CONTEXT_TIP} aria-label={CONTEXT_TIP}>목적·방식에 따라 해석이 달라지는 공시입니다</span>
      )}
    </>
  );
}

// 역할 배지: 주인공 / 함께 언급 (관련도 % 대신)
export function RoleBadge({ role }) {
  if (role !== 'MAIN' && role !== 'MENTIONED') return null;
  return (
    <span className={`role-badge ${role === 'MAIN' ? 'main' : 'mentioned'}`}>
      {role === 'MAIN' ? '중심' : '함께 언급'}
    </span>
  );
}

// 종목 목록 '기사 내용' 칸: 가장 많은 쪽 감성과 그 비율 (예전엔 긍정 0%도 긍정 배지로 떴음, 2026-11-16)
export function TopSentimentBadge({ ratio }) {
  const [key, pct] = [['POSITIVE', ratio?.positive], ['NEUTRAL', ratio?.neutral], ['NEGATIVE', ratio?.negative]]
    .map(([k, v]) => [k, Number(v ?? 0)])
    .reduce((best, cur) => (cur[1] > best[1] ? cur : best));
  return (
    <span className={`trend-badge ${SENTIMENT_BADGE_CLASS[key]} num`}>
      {SENTIMENT_LABEL[key]} {pct}%
    </span>
  );
}

export function SentimentBar({ ratio }) {
  const pos = Number(ratio?.positive ?? 0);
  const neu = Number(ratio?.neutral ?? 0);
  const neg = Number(ratio?.negative ?? 0);
  // 오늘 감성을 판단한 글이 없으면 비율을 지어내지 않고 그렇다고 알림
  if (pos + neu + neg === 0) {
    return (
      <div className="sentiment">
        <div className="sentiment-legend num">
          <span className="sent-neu">오늘 기사 내용을 판단한 글이 없습니다</span>
        </div>
      </div>
    );
  }
  return (
    <div className="sentiment">
      <div className="sentiment-bar" role="img" aria-label={`긍정 ${pos}%, 중립 ${neu}%, 부정 ${neg}%`}>
        <div className="seg pos" style={{ width: `${pos}%` }} />
        <div className="seg neu" style={{ width: `${neu}%` }} />
        <div className="seg neg" style={{ width: `${neg}%` }} />
      </div>
      <div className="sentiment-legend num">
        <span className="sent-pos">긍정 {pos}%</span>
        <span className="sent-neu">중립 {neu}%</span>
        <span className="sent-neg">부정 {neg}%</span>
      </div>
    </div>
  );
}
