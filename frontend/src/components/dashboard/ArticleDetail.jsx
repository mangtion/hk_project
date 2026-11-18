// V7 대시보드에서 나눈 파일 (2026-11-11). 동작은 나누기 전과 같음
import { useState, useMemo, useEffect } from 'react';
import { useQuoteStream } from '../../hooks/useQuoteStream';
import { sourceLabelOf, quoteBasisText, safeUrl } from './utils';
import { CONTEXT_TIP } from './constants';
import { QuotePrice, QuoteRate, JudgeBadge, missingSummaryText, groupSentimentText, AiNote, ArticleInfoBadges, RoleBadge } from './Badges';
import { StockComments } from './StockComments';
import { LinkFeedback } from './LinkFeedback';
import { Icon } from './Icon';

// 우측 글 상세 패널
export function ArticleDetail({
  article,
  allStocks,
  liveQuotes,
  onSelectStock,
  onClose,
  closeLabel = '관심·이슈 종목 요약으로 돌아가기',
  regenerating = false,
  onRegenerateSummary,
  showComments = true,
  preferredStockCode,
  commentsByStock = {},
  user = null,
  onAddCommentForStock,
  onDeleteCommentForStock,
  onToggleLikeForStock,
  onRequireLogin,
  onNeedComments,
  detailErrors = {},
  onRetryDetail,
}) {
  // 주인공 먼저 (adapters 에서 정렬해 둠). 관련도 % 는 주된 신호로 쓰지 않음
  const sortedRelatedStocks = useMemo(() => [...(article?.relatedStocks || [])], [article]);
  const mainRelated = sortedRelatedStocks.filter((r) => r.role === 'MAIN');
  const mentionedRelated = sortedRelatedStocks.filter((r) => r.role !== 'MAIN');
  const [showMentioned, setShowMentioned] = useState(false);

  // 연결 종목의 오늘 시세를 기사를 열어 둔 동안 실시간으로 (주인공 먼저 5종목, 나머지는 처음 불러온 값).
  // "기사 때문에 몇 % 올랐다"가 아니라 "이 종목의 지금" — 기사 뒤 주가 반응은 붙이지 않기로 함 (docs/decisions.md 2026-11-10)
  const [streamQuotes, setStreamQuotes] = useState({});
  useQuoteStream(
    sortedRelatedStocks.map((r) => r.code),
    (q) => setStreamQuotes((prev) => ({ ...prev, [q.stockCode]: q }))
  );
  const quoteOf = (code) => streamQuotes[code] || liveQuotes[code];
  const quoteBasis = quoteBasisText(sortedRelatedStocks.map((r) => quoteOf(r.code)));

  const [commentTargetCode, setCommentTargetCode] = useState(
    preferredStockCode || sortedRelatedStocks[0]?.code || '005930'
  );

  useEffect(() => {
    if (!article) return;
    setShowMentioned(false);

    const hasPreferred = sortedRelatedStocks.some(
      (r) => r.code === preferredStockCode
    );

    setCommentTargetCode(
      hasPreferred
        ? preferredStockCode
        : sortedRelatedStocks[0]?.code || preferredStockCode || '005930'
    );
  }, [article, preferredStockCode, sortedRelatedStocks]);

  // 의견을 보여 줄 종목의 토론 글을 아직 안 받았으면 받음
  useEffect(() => {
    if (commentTargetCode && !commentsByStock[commentTargetCode]) onNeedComments?.(commentTargetCode);
  }, [commentTargetCode, commentsByStock, onNeedComments]);

  if (!article) {
    return (
      <div className="empty-text">
        왼쪽 목록에서 뉴스·공시를 선택하면 AI 3줄 요약과 종목 연결 근거, 하단 종목토론 의견이 표시됩니다.
      </div>
    );
  }

  const isSns = article.sourceType === 'SNS';
  // 의견을 남길 종목: 글의 연결 종목 중 고른 것 (종목 정보를 아직 모르면 이름만으로)
  const targetRel = sortedRelatedStocks.find((r) => r.code === commentTargetCode) || sortedRelatedStocks[0];
  const primaryStock =
    allStocks.find((s) => s.code === commentTargetCode) ||
    (targetRel ? { code: targetRel.code, name: targetRel.name } : null);

  const targetStockComments = commentsByStock[primaryStock?.code] || [];
  const commentTabKey = 'news';
  const visibleEvidence = showMentioned ? sortedRelatedStocks : mainRelated;

  return (
    <div className="article-detail">
      {onClose && (
        <div className="detail-back-bar">
          <button type="button" className="more-link2" onClick={onClose}>
            {closeLabel}
          </button>
        </div>
      )}

      <div className="article-detail-head">
        <div>
          <div className="article-meta-left">
            <span className={`source-pill ${isSns ? 'sns' : article.isDisclosure ? 'disclosure' : 'news'}`}>
              {sourceLabelOf(article, { long: true })}
            </span>
            <ArticleInfoBadges article={article} />
            <span className="stock-meta num">
              {article.press}{article.reporter && ` ${article.reporter}`} · {article.publishedAt}
            </span>
          </div>
          <h3>{article.title}</h3>
          {article.contextDependent && (
            <div className="context-note">목적·방식에 따라 해석이 달라지는 공시입니다 — {CONTEXT_TIP}</div>
          )}
        </div>
        <a
          href={safeUrl(article.url)}
          target="_blank"
          rel="noreferrer"
          className="btn-outline"
          aria-label="원문 보러가기 외부 링크"
        >
          원문 <Icon name="external" />
        </a>
      </div>

      {isSns && (
        <div className="sns-warning-inline" role="alert">
          <strong>참고용 · 확인되지 않은 정보:</strong> SNS(블로그·카페·커뮤니티) 게시글은 사실 여부가 검증되지 않았습니다. 원문과 공시를 반드시 확인해 주세요.
        </div>
      )}

      {article.keywords?.length > 0 && (
        <div className="theme-tags">
          {article.keywords.map((kw) => (
            <span key={kw} className="theme-tag">
              #{kw}
            </span>
          ))}
        </div>
      )}

      <div className="ai-card">
        <div className="ai-card-header">
          <span className="ai-card-badge">AI 3줄 요약</span>
          <div className="header-btn-group">
            <JudgeBadge article={article} />
            {onRegenerateSummary && (
              <button
                type="button"
                className="more-link2"
                onClick={onRegenerateSummary}
                disabled={regenerating}
                title="이 종목의 오늘 종합 요약을 다시 만듭니다"
              >
                {regenerating ? '다시 만드는 중…' : '종목 요약 다시 만들기'}
              </button>
            )}
          </div>
        </div>
        {article.hasSummary === false ? (
          <div className="summary-missing">
            {missingSummaryText(article)}
            {groupSentimentText(article) && <div className="summary-missing-group num">{groupSentimentText(article)}</div>}
          </div>
        ) : (
          <ul className="summary-lines">
            {article.summary.map((line, idx) => (
              <li key={idx}>{line}</li>
            ))}
          </ul>
        )}
        <AiNote />
        {article.hasSummary !== false && article.model && (
          <div className="ai-note num">
            요약: {article.model}{article.summarizedAt && ` · ${article.summarizedAt}`}
          </div>
        )}
      </div>

      <div className="detail-section-block">
        {detailErrors[article?.id] && (
          <div className="empty-text" role="alert">
            연결 이유·근거 원문을 불러오지 못했습니다.{' '}
            <button type="button" className="more-link2 reset-btn" onClick={onRetryDetail}>
              다시 시도
            </button>
          </div>
        )}
        <div className="sub-title">
          연결 종목과 근거 (중심 {mainRelated.length}
          {mentionedRelated.length > 0 && ` · 함께 언급 ${mentionedRelated.length}`})
        </div>
        {sortedRelatedStocks.length === 0 ? (
          <div className="empty-text">연결된 종목이 없습니다.</div>
        ) : (
          <>
            <table className="stock-table compact-table">
              <thead>
                <tr>
                  <th>종목명 (클릭 시 이동)</th>
                  <th>역할</th>
                  <th className="num-col">현재가</th>
                  <th className="num-col">오늘 등락률</th>
                </tr>
              </thead>
              <tbody>
                {sortedRelatedStocks
                  .filter((rel) => showMentioned || rel.role === 'MAIN')
                  .map((rel) => {
                    const quote = quoteOf(rel.code);
                    return (
                      <tr
                        key={rel.code}
                        className={rel.role === 'MAIN' ? '' : 'mentioned-row'}
                        onClick={() => onSelectStock(rel.code)}
                        title={`${rel.name} 종목 상세 화면으로 이동`}
                      >
                        <td>
                          <strong>{rel.name}</strong>{' '}
                          <span className="stock-code num">{rel.code}</span>
                        </td>
                        <td>
                          <RoleBadge role={rel.role} />
                        </td>
                        <td className="num-col num">
                          <QuotePrice price={quote?.price} />
                        </td>
                        <td className="num-col num">
                          <QuoteRate rate={quote?.changeRate} size="sm" />
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
            {quoteBasis && (
              <div className="context-note quote-basis-note">
                {quoteBasis} · 어제 종가 대비 이 종목의 현재 값입니다. 기사 때문에 움직였다는 뜻이 아닙니다.
              </div>
            )}

            {mentionedRelated.length > 0 && (
              <button
                type="button"
                className="mention-toggle-btn block"
                aria-expanded={showMentioned}
                onClick={() => setShowMentioned((prev) => !prev)}
              >
                {showMentioned
                  ? '함께 언급 종목 접기'
                  : `+${mentionedRelated.length} 함께 언급 종목 보기`}
              </button>
            )}

            <div className="evidence-list">
              {visibleEvidence.map((rel) => (
                <div
                  key={rel.code}
                  className={`evidence-card ${rel.role === 'MAIN' ? '' : 'mentioned'}`}
                >
                  <div className="evidence-head">
                    <button
                      type="button"
                      className="btn-text stock-jump-btn"
                      onClick={() => onSelectStock(rel.code)}
                      title={`${rel.name} 종목 상세 대시보드로 이동`}
                    >
                      {rel.name} <span className="stock-code num">({rel.code})</span> 상세 <Icon name="arrowRight" />
                    </button>
                    <span className="evidence-role">
                      <RoleBadge role={rel.role} />
                      {rel.relationType && (
                        <span className="stock-meta">{rel.relationType} 연결</span>
                      )}
                    </span>
                  </div>
                  {rel.matchedKeywords?.length > 0 && (
                    <div className="matched-kw-row">
                      {rel.matchedKeywords.map((mk) => (
                        <span key={mk} className="theme-tag">
                          #{mk}
                        </span>
                      ))}
                    </div>
                  )}
                  {rel.reason && (
                    <div className="evidence-reason">
                      <strong>연결 이유:</strong> {rel.reason}
                    </div>
                  )}
                  {rel.evidence?.trim() && (
                    <div className="evidence-quote">
                      <strong>근거 원문</strong>
                      {rel.factTypeLabel && (
                        <span className="fact-type-label">{rel.factTypeLabel}</span>
                      )}
                      <strong>:</strong> {rel.evidence.trim()}
                    </div>
                  )}
                  <LinkFeedback key={`${article.id}-${rel.code}`} articleId={article.id} rel={rel} user={user} onRequireLogin={onRequireLogin} />
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {showComments && primaryStock && (
        <div className="detail-comments-wrap">
          {sortedRelatedStocks.length > 1 && (
            <div className="detail-comment-stock-bar">
              <span className="stock-meta">댓글 작성 종목 선택:</span>
              {sortedRelatedStocks.map((rel) => (
                <button
                  key={rel.code}
                  type="button"
                  className={`more-link2 ${primaryStock.code === rel.code ? 'active' : ''}`}
                  onClick={() => setCommentTargetCode(rel.code)}
                >
                  {rel.name}
                </button>
              ))}
            </div>
          )}
          <StockComments
            key={`${primaryStock.code}-${commentTabKey}`}
            stock={primaryStock}
            comments={targetStockComments}
            user={user}
            tabKey={commentTabKey}
            compact
            onAdd={(content) => onAddCommentForStock?.(primaryStock.code, content)}
            onDelete={(cid) => onDeleteCommentForStock?.(primaryStock.code, cid)}
            onToggleLike={(cid) => onToggleLikeForStock?.(primaryStock.code, cid)}
            onRequireLogin={onRequireLogin}
          />
        </div>
      )}
    </div>
  );
}
