// V7 대시보드에서 나눈 화면 (2026-11-11): 관심 종목. 동작은 나누기 전과 같음
// 상태와 처리 함수는 DashboardPageV8(과 hooks/)이 갖고, 이 화면은 받은 값으로 그리기만 함
import { WatchAddCandidates } from './WatchAddCandidates';
import { ARTICLE_PERIODS, CHANNEL_FILTERS, ARTICLE_PAGE_SIZE } from './constants';
import { sentimentChips } from './utils';
import { QuotePrice, QuoteRate } from './Badges';
import { Pagination, LoadMoreButton } from './Pagination';
import { ArticleList } from './ArticleList';
import { ArticleDetail } from './ArticleDetail';
import { Icon } from './Icon';

// [V7] B1, B2: 2컬럼 레이아웃 (좌측 280px 패널 + 우측 피드), 비로그인/빈 상태 정리
export function WatchlistView(props) {
  const {
    articleDetails,
    articlePeriod,
    articleSort,
    channelFilter,
    detailSharedProps,
    feedBooted,
    feedErrors,
    retryFeeds,
    handleRemoveWatchlist,
    handleWatchAddSubmit,
    watchAddCandidates,
    pickWatchCandidate,
    isInWatchlist,
    handleWatchlistPageChange,
    isFilterExpanded,
    navigateToStockDetail,
    onlyMainRole,
    selectedArticleId,
    sentimentFilter,
    setArticlePeriod,
    setArticleSort,
    setAuthError,
    setAuthMode,
    setChannelFilter,
    setIsFilterExpanded,
    setOnlyMainRole,
    setSelectedArticleId,
    setSentimentFilter,
    setShowAuthModal,
    setShowWatchModal,
    setWatchAddQuery,
    setWatchlistArticlesPage,
    user,
    watchAddQuery,
    watchlistArticlesPage,
    watchMore,
    watchlistFeedArticles,
    watchSentimentCounts,
    watchlistFeedRef,
    watchlistStocks,
  } = props;
  if (!user) {
    return (
      <div className="wrapper">
        <div className="content-card watchlist-guest-card">
          <div className="empty-state">
            <div className="empty-title">로그인하고 관심 종목을 등록하세요</div>
            <div className="empty-sub">
              관심 종목을 등록하면 맞춤형 뉴스·공시 모아보기와 시세를 확인할 수 있습니다.
            </div>
            <button
              type="button"
              className="btn-primary"
              style={{ marginTop: '16px' }}
              onClick={() => {
                setAuthMode('login');
                setAuthError('');
                setShowAuthModal(true);
              }}
            >
              로그인하기
            </button>
          </div>
        </div>
      </div>
    );
  }


  let watchActiveSubCount = 0;
  if (articlePeriod !== 'ALL') watchActiveSubCount += 1;
  if (onlyMainRole) watchActiveSubCount += 1;

  // 글을 누르면 목록 아래에 상세 (연결 이유·근거 문장은 상세 API 응답에 있음)
  const activeWatchArticleBase =
    watchlistFeedArticles.find((a) => a.id === selectedArticleId) || null;
  const activeWatchArticle = activeWatchArticleBase
    ? articleDetails[activeWatchArticleBase.id] || activeWatchArticleBase
    : null;

  return (
    <div className="wrapper">
      <div className="watchlist-2col-layout">
        {/* [V7] B1: 좌측 280px 패널 (빠른 추가 입력창 + 관심 종목 칩/목록) */}
        <aside className="watchlist-left-panel" aria-label="관심 종목 관리 패널">
          <div className="content-card">
            <div className="card-header">
              <div className="card-title">
                관심 종목 <span className="count-badge num">{watchlistStocks.length}</span>
              </div>
              <button
                type="button"
                className="more-link2"
                onClick={() => setShowWatchModal(true)}
                title="전체 종목 검색 후 추가"
              >
                + 검색
              </button>
            </div>

            <form className="watch-add-inline" onSubmit={handleWatchAddSubmit}>
              <div className="watch-input-wrap">
                <input
                  type="text"
                  className="watch-inline-input"
                  placeholder="종목명·코드 빠른 추가"
                  aria-label="관심종목 빠른 추가 입력"
                  value={watchAddQuery}
                  onChange={(e) => setWatchAddQuery(e.target.value)}
                />
                {watchAddQuery && (
                  <button
                    type="button"
                    className="clear-search-btn"
                    aria-label="검색어 지우기"
                    onClick={() => setWatchAddQuery('')}
                  >
                    <Icon name="close" />
                  </button>
                )}
              </div>
              <button type="submit" className="more-link2 active">
                추가
              </button>
            </form>
<WatchAddCandidates query={watchAddQuery} candidates={watchAddCandidates} isInWatchlist={isInWatchlist} onPick={pickWatchCandidate} />

            {watchlistStocks.length === 0 ? (
              <div className="empty-state" style={{ padding: '24px 12px' }}>
                <div className="empty-title" style={{ fontSize: '14px' }}>종목을 추가하세요</div>
                <div className="empty-sub" style={{ fontSize: '12px' }}>
                  위 입력창에서 종목명 또는 코드를 입력해 추가하세요.
                </div>
              </div>
            ) : (
              <div className="watchlist-side-items">
                {watchlistStocks.map((st) => (
                  <div
                    key={st.code}
                    className="watchlist-side-item"
                    role="button"
                    tabIndex={0}
                    onClick={() => navigateToStockDetail(st.code, 'summary')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigateToStockDetail(st.code, 'summary');
                      }
                    }}
                  >
                    <div className="side-item-main">
                      <span className="side-item-name">{st.name}</span>
                      {st.hasNews && <span className="new-news-badge" title="이 종목 화면을 마지막으로 본 뒤 새 글이 나왔어요">새 소식</span>}
                      <span className="side-item-code num">{st.code}</span>
                    </div>
                    <div className="side-item-sub">
                      <QuotePrice price={st.price} className="side-item-price" />
                      <QuoteRate rate={st.changeRate} size="sm" />
                      <span className="side-item-cnt num" title="오늘 이 종목이 나온 글 수">오늘 {st.todayMatchedCount}건</span>
                      <button
                        type="button"
                        className="remove-btn"
                        aria-label={`${st.name} 관심종목에서 삭제`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveWatchlist(st.code);
                        }}
                      >
                        <Icon name="close" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* [V7] B1: 우측 관심 종목 피드 (홈과 동일한 통합 필터 적용) */}
        <section className="watchlist-right-feed" aria-label="관심 종목 뉴스 및 공시 피드">
          <div className="content-card" ref={watchlistFeedRef}>
            <div className="card-header">
              <div className="card-title">
                관심 종목 뉴스·공시{' '}
                <span className="count-badge num">{watchlistFeedArticles.length}</span>
              </div>
            </div>

            {/* 통합 필터 바 */}
            <div className="unified-feed-toolbar">
              <div className="feed-toolbar-left">
                <div className="seg-group" role="group" aria-label="출처 선택">
                  {CHANNEL_FILTERS.map((ch) => (
                    <button
                      key={ch.key}
                      type="button"
                      className={`more-link2 seg-btn ${channelFilter === ch.key ? 'active' : ''}`}
                      onClick={() => {
                        setChannelFilter(ch.key);
                        setWatchlistArticlesPage(1);
                      }}
                    >
                      {ch.label}
                    </button>
                  ))}
                </div>

                <div className="sentiment-filter-chips" role="group" aria-label="기사 내용 필터 칩">
                  {sentimentChips(watchSentimentCounts).map((chip) => {
                    const isActive = sentimentFilter === chip.key;
                    const isZero = chip.count === 0 && chip.key !== 'ALL'; // null(숫자 모름)은 잠그지 않음
                    return (
                      <button
                        key={chip.key}
                        type="button"
                        className={`more-link2 sentiment-chip-btn ${chip.cls} ${isActive ? 'active' : ''} ${isZero ? 'zero-count' : ''}`}
                        onClick={() => {
                          setSentimentFilter(chip.key);
                          setWatchlistArticlesPage(1);
                        }}
                        aria-pressed={isActive}
                      >
                        <span className="chip-dot-icon" aria-hidden="true" />
                        <span>{chip.label}{chip.count != null && ` ${chip.count}`}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="seg-group" role="group" aria-label="정렬">
                  <button
                    type="button"
                    className={`more-link2 seg-btn ${articleSort === 'latest' ? 'active' : ''}`}
                    onClick={() => setArticleSort('latest')}
                  >
                    최신순
                  </button>
                  <button
                    type="button"
                    className={`more-link2 seg-btn ${articleSort === 'main' ? 'active' : ''}`}
                    onClick={() => setArticleSort('main')}
                    title="관심 종목이 중심인 글을 먼저 보여 줍니다"
                  >
                    중심 종목 먼저
                  </button>
                </div>
              </div>

              <div className="feed-toolbar-right">
                <button
                  type="button"
                  className={`more-link2 filter-toggle-btn ${watchActiveSubCount > 0 ? 'active' : ''}`}
                  onClick={() => setIsFilterExpanded((prev) => !prev)}
                  aria-expanded={isFilterExpanded}
                  aria-label="상세 필터 접기/펼치기"
                >
                  <span>상세 필터</span>
                  {watchActiveSubCount > 0 && (
                    <span className="filter-count-badge num">{watchActiveSubCount}</span>
                  )}
                  <Icon name={isFilterExpanded ? 'chevronUp' : 'chevronDown'} />
                </button>
              </div>
            </div>

            {isFilterExpanded && (
              <div className="sub-filter-row">
                <div className="sub-filter-group" role="group" aria-label="기간 필터">
                  <span className="sub-filter-label">기간</span>
                  {ARTICLE_PERIODS.map((ap) => (
                    <button
                      key={ap.key}
                      type="button"
                      className={`more-link2 filter-chip ${articlePeriod === ap.key ? 'active' : ''}`}
                      onClick={() => {
                        setArticlePeriod(ap.key);
                        setWatchlistArticlesPage(1);
                      }}
                    >
                      {ap.label}
                    </button>
                  ))}
                </div>

                <div className="sub-filter-group" role="group" aria-label="역할 필터">
                  <span className="sub-filter-label">역할</span>
                  <button
                    type="button"
                    className={`more-link2 filter-chip ${onlyMainRole ? 'active' : ''}`}
                    aria-pressed={onlyMainRole}
                    onClick={() => {
                      setOnlyMainRole((prev) => !prev);
                      setWatchlistArticlesPage(1);
                    }}
                  >
                    관심 종목이 중심인 글만
                  </button>
                </div>

                {watchActiveSubCount > 0 && (
                  <button
                    type="button"
                    className="more-link2 reset-btn"
                    onClick={() => {
                      setArticlePeriod('ALL');
                      setOnlyMainRole(false);
                      setWatchlistArticlesPage(1);
                    }}
                  >
                    초기화 <Icon name="refresh" />
                  </button>
                )}
              </div>
            )}

            <ArticleList
              articles={watchlistFeedArticles.slice(
                (watchlistArticlesPage - 1) * ARTICLE_PAGE_SIZE,
                watchlistArticlesPage * ARTICLE_PAGE_SIZE
              )}
              selectedId={activeWatchArticle?.id}
              onSelect={(artId) =>
                setSelectedArticleId((prev) => (prev === artId ? null : artId))
              }
              onSelectStock={(code) => navigateToStockDetail(code, 'summary')}
              loading={!feedBooted}
              error={Boolean(feedErrors.watchlist)}
              onRetry={retryFeeds}
            />
            <Pagination
              currentPage={watchlistArticlesPage}
              totalPages={Math.max(1, Math.ceil(watchlistFeedArticles.length / ARTICLE_PAGE_SIZE))}
              totalItems={watchlistFeedArticles.length}
              onPageChange={handleWatchlistPageChange}
            />
            <LoadMoreButton more={watchMore} atLastPage={watchlistArticlesPage >= Math.ceil(watchlistFeedArticles.length / ARTICLE_PAGE_SIZE)} />
          </div>

          {activeWatchArticle && (
            <div className="content-card watchlist-detail-card">
              <ArticleDetail
                {...detailSharedProps}
                article={activeWatchArticle}
                onSelectStock={(code) => navigateToStockDetail(code, 'summary')}
                onClose={() => setSelectedArticleId(null)}
                closeLabel="상세 닫기"
              />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
