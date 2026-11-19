// V7 대시보드에서 나눈 파일 (2026-11-11). 동작은 나누기 전과 같음
import { useState } from 'react';
import { sentimentKeyOf, sourceLabelOf } from './utils';
import { JudgeBadge, ArticleInfoBadges, articleMetaText, groupSentimentText } from './Badges';
import { titleConflicts } from './insights';

// [V7] A3, D3: 감성 배지를 메타 맨 앞(출처 옆)으로 배치, 첫 로딩 중 스켈레톤 3개
// 종목 칩은 주인공 먼저, 함께 언급 종목은 "+N 함께 언급"으로 접어 둠 (관련도 % 대신 역할)
export function ArticleList({ articles, selectedId, onSelect, onSelectStock, loading = false, error = false, onRetry }) {
  const [openMentions, setOpenMentions] = useState(() => new Set());
  const toggleMentions = (id) =>
    setOpenMentions((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (loading && (!articles || articles.length === 0)) {
    return (
      <div className="article-list skeleton-list" aria-busy="true" aria-label="목록 불러오는 중">
        {[1, 2, 3].map((sk) => (
          <div key={sk} className="article-item skeleton-card">
            <div className="skeleton-line skeleton-meta" />
            <div className="skeleton-line skeleton-title" />
            <div className="skeleton-line skeleton-tags" />
          </div>
        ))}
      </div>
    );
  }

  if (error && articles.length === 0) {
    return (
      <div className="empty-state" role="alert">
        <div className="empty-title">글 목록을 불러오지 못했습니다</div>
        <div className="empty-sub">서버 연결을 확인한 뒤 다시 시도해 주세요.</div>
        <button type="button" className="more-link2 reset-btn" style={{ marginTop: '10px' }} onClick={onRetry}>
          다시 시도
        </button>
      </div>
    );
  }

  if (articles.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-title">조건에 맞는 분석 완료 글이 없습니다</div>
        <div className="empty-sub">상단 필터 조건을 변경하거나 검색어를 초기화해 보세요.</div>
      </div>
    );
  }

  return (
    <div className="article-list">
      {articles.map((art) => {
        const isSns = art.sourceType === 'SNS';
        const related = art.relatedStocks || [];
        const mainStocks = related.filter((r) => r.role === 'MAIN');
        const mentionedStocks = related.filter((r) => r.role !== 'MAIN');
        const mentionsOpen = openMentions.has(art.id);

        const sentKey = sentimentKeyOf(art.sentiment);
        const sentBorderClass =
          sentKey === 'POSITIVE'
            ? 'sent-border-pos'
            : sentKey === 'NEGATIVE'
              ? 'sent-border-neg'
              : sentKey === 'NEUTRAL'
                ? 'sent-border-neu'
                : 'sent-border-none';

        const renderChip = (rel, muted = false) => (
          <button
            key={rel.code}
            type="button"
            className={`matched-stock-tag num ${muted ? 'mentioned' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              onSelectStock(rel.code);
            }}
            title={`${rel.name} 종목 상세 화면으로 이동 (${rel.roleLabel})`}
          >
            #{rel.name}
            {!muted && <span className="chip-role">중심</span>}
          </button>
        );

        return (
          <article
            key={art.id}
            className={`article-item ${sentBorderClass} ${selectedId === art.id ? 'selected' : ''}`}
            role="button"
            tabIndex={0}
            aria-label={`${art.title} 상세 보기`}
            onClick={() => onSelect(art.id)}
            onKeyDown={(e) => {
              if (e.target !== e.currentTarget) return;
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(art.id);
              }
            }}
          >
            <div className="article-top-meta">
              <div className="article-meta-left">
                <span
                  className={`source-pill ${isSns ? 'sns' : art.isDisclosure ? 'disclosure' : 'news'}`}
                >
                  {sourceLabelOf(art)}
                </span>
                <JudgeBadge article={art} short />
                {/* 11/18 추가: 긍정·부정이 어느 종목 기준인지, 제목 화살표와 판단이 엇갈리면 그렇다고 */}
                {(sentKey === 'POSITIVE' || sentKey === 'NEGATIVE') && mainStocks[0] && (
                  <span
                    className="judge-target"
                    title={titleConflicts(art) ? '제목의 화살표(↑↓)와 AI 판단이 반대예요. 둘 다 기사에 있는 내용이니 원문으로 확인해 주세요.' : undefined}
                  >
                    {mainStocks[0].name} 기준{titleConflicts(art) ? ' · 제목과 엇갈림' : ''}
                  </span>
                )}
                <ArticleInfoBadges article={art} compact />
              </div>
              {/* 11/18: 출처·시각은 오른쪽으로 떼어 연한 글자로 (한 줄에 이름표 6~7개가 이어져 제목과 뭉쳐 보였음) */}
              <span className="article-press-time num">
                {[art.press, art.publishedAt, articleMetaText(art)].filter(Boolean).join(' · ')}
              </span>
            </div>

            <h4 className="article-title">{art.title}</h4>
            {groupSentimentText(art) && <div className="article-group-sentiment num">{groupSentimentText(art)}</div>}

            <div className="article-stock-tags">
              {mainStocks.map((rel) => renderChip(rel))}
              {mentionedStocks.length > 0 && (
                <>
                  {mentionsOpen && mentionedStocks.map((rel) => renderChip(rel, true))}
                  <button
                    type="button"
                    className="mention-toggle-btn"
                    aria-expanded={mentionsOpen}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleMentions(art.id);
                    }}
                  >
                    {mentionsOpen ? '접기' : `+${mentionedStocks.length} 함께 언급`}
                  </button>
                </>
              )}
              {isSns && <span className="sns-mini-tag">참고용 · 확인되지 않은 정보</span>}
            </div>
          </article>
        );
      })}
    </div>
  );
}
