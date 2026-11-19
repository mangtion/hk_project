// V7 대시보드에서 나눈 화면 (2026-11-11): 홈: 글 목록·오늘의 이슈 종목. 동작은 나누기 전과 같음
// 상태와 처리 함수는 DashboardPageV8(과 hooks/)이 갖고, 이 화면은 받은 값으로 그리기만 함
import { WatchAddCandidates } from './WatchAddCandidates';
import { SENTIMENT_NONE_LABEL } from '../../api/adapters';
import { ARTICLE_PERIODS, CHANNEL_FILTERS, ARTICLE_PAGE_SIZE } from './constants';
import { sentimentChips } from './utils';
import { QuotePrice, QuoteRate, AiNote } from './Badges';
import { Pagination, LoadMoreButton } from './Pagination';
import { ArticleList } from './ArticleList';
import { ArticleDetail } from './ArticleDetail';
import { Icon } from './Icon';
import { DayLine } from './DayLine';
import { MarketMap } from './MarketMap';
import { IssueMap } from './IssueMap';
import { TodayOverview } from './TodayOverview';
import { IntradaySpark } from './StockExtras';
import { useCallback, useState } from 'react';

export function HomeView(props) {
  const {
    articleDetails,
    articlePeriod,
    channelFilter,
    detailSharedProps,
    feedBooted,
    feedErrors,
    feedLocalQuery,
    handleHomePageChange,
    handleRemoveWatchlist,
    handleSwitchNav,
    handleWatchAddSubmit,
    watchAddCandidates,
    pickWatchCandidate,
    isInWatchlist,
    homeFeedArticles,
    homeSentimentCounts,
    homeHasMore,
    homeTotal,
    homeLoadingMore,
    loadMoreHome,
    homeFeedRef,
    homeHitIds,
    homeSearchPending,
    homePage,
    homeRankedStocks,
    issueItems,
    issueDay,
    homeRankFilter,
    isFilterExpanded,
    navigateToStockDetail,
    onlyWatchlistArticles,
    retryFeeds,
    selectedArticleId,
    sentimentFilter,
    setActiveNav,
    setArticlePeriod,
    setAuthError,
    setAuthMode,
    setChannelFilter,
    setFeedLocalQuery,
    setHomePage,
    setHomeRankFilter,
    setIsFilterExpanded,
    setOnlyWatchlistArticles,
    setSelectedArticleId,
    setSentimentFilter,
    setShowAuthModal,
    setStockViewMode,
    setWatchAddQuery,
    user,
    watchAddQuery,
    watchlistStocks,
  } = props;
  // 오늘 장 노선에서 고른 시간대 (PRE·OPEN·AFTER, 안 골랐으면 null)
  const [daySession, setDaySession] = useState(null);

  const homeChannelCounts = { news: homeSentimentCounts.news, disclosure: homeSentimentCounts.disclosure };

  let homeActiveSubFilterCount = 0;
  if (articlePeriod !== 'ALL') homeActiveSubFilterCount += 1;
  if (onlyWatchlistArticles) homeActiveSubFilterCount += 1;

  const queryHomeArticles = (() => {
    const q = feedLocalQuery.trim().toLowerCase();
    if (!q) return homeFeedArticles;
    return homeFeedArticles.filter((art) => {
      const matchTitle = (art.title || '').toLowerCase().includes(q);
      const matchKeywords = (art.keywords || []).some((kw) =>
        kw.toLowerCase().includes(q)
      );
      const matchStocks = (art.relatedStocks || []).some(
        (st) =>
          (st.name || '').toLowerCase().includes(q) ||
          (st.code || '').toLowerCase().includes(q)
      );
      const matchPress = (art.press || '').toLowerCase().includes(q);
      // 서버 검색이 찾은 글 (요약에만 검색어가 있거나 받아 둔 최근 글 밖의 글)
      return matchTitle || matchKeywords || matchStocks || matchPress || homeHitIds.has(art.id);
    });
  })();

  const filteredHomeArticles = daySession
    ? queryHomeArticles.filter((art) => art.daysAgo === 0 && art.marketSession === daySession)
    : queryHomeArticles;

  const PAGE_SIZE = ARTICLE_PAGE_SIZE;
  const homeTotalPages = Math.max(1, Math.ceil(filteredHomeArticles.length / PAGE_SIZE));
  const currentHomeArticles = filteredHomeArticles.slice(
    (homePage - 1) * PAGE_SIZE,
    homePage * PAGE_SIZE
  );

  const selectedHomeArticle =
    articleDetails[selectedArticleId] ||
    homeFeedArticles.find((a) => a.id === selectedArticleId) ||
    null;

  // 지도 기준: 시총(업종별 시세) · 기사(오늘 글 수·감성)
  // null = 아직 안 고름 → 시총. 시세가 꺼져 있으면 기사로 자동 전환 (직접 고른 뒤에는 그대로 둠)
  const [pickedMapMode, setMapMode] = useState(null);
  const mapMode = pickedMapMode || 'cap';
  const onQuoteOff = useCallback(() => setMapMode((m) => m ?? 'article'), []);
  const openStock = (code) => navigateToStockDetail(code, 'summary');
  const mapToggle = (
    <div className="segmented map-mode" role="group" aria-label="지도 기준">
      {[['cap', '시총'], ['article', '기사']].map(([k, label]) => (
        <button key={k} type="button" className={mapMode === k ? 'active' : ''} aria-pressed={mapMode === k} onClick={() => setMapMode(k)}>
          {label}
        </button>
      ))}
    </div>
  );

  return (
    <div className="wrapper">
      {/* [V7] A1: 상단 별도 필터 바를 제거하고 목록 카드 안으로 통합 */}
      {mapMode === 'cap' ? (
        <MarketMap onSelect={openStock} toggle={mapToggle} onQuoteOff={onQuoteOff} />
      ) : (
        <IssueMap items={issueItems} day={issueDay} onSelect={openStock} toggle={mapToggle} />
      )}

      {/* 11/18 추가: 오늘 한눈에 (말·주제를 누르면 아래 목록 검색, 소식을 누르면 오른쪽 상세) */}
      <TodayOverview
        onSearchWord={(word) => {
          setFeedLocalQuery(word);
          setHomePage(1);
          homeFeedRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
        onOpenArticle={(id) => {
          setSelectedArticleId(id);
          homeFeedRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
        onSelectStock={openStock}
      />

      <div className="split-layout">
        <div className="content-card" ref={homeFeedRef}>
          <div className="card-header">
            <div className="card-title">
              뉴스·공시{' '}
              <span className="count-badge num" title="지금 목록에 보이는 글 수">{filteredHomeArticles.length}</span>
            </div>
            {/* 받아 둔 글 수와 서버의 전체 수를 나눠 보여 줌 (11/18: '200'이 오늘 전체 글 수처럼 보였음) */}
            <span className="card-caption num">
              {homeTotal != null && homeTotal > homeFeedArticles.length
                ? `최근 ${homeFeedArticles.length.toLocaleString('ko-KR')}건 받음 · 전체 ${homeTotal.toLocaleString('ko-KR')}건`
                : '글을 누르면 상세가 열립니다'}
            </span>
          </div>

          <DayLine
            articles={queryHomeArticles}
            session={daySession}
            onSession={(next) => {
              setDaySession(next);
              setHomePage(1);
            }}
          />

          {/* [V7] A1: 순서 1 [목록 검색창] */}
          <div className="feed-local-search-bar">
            <input
              type="text"
              className="feed-local-search-input"
              placeholder="종목명·키워드로 이 목록 검색"
              aria-label="실시간 소식 목록 전용 검색"
              value={feedLocalQuery}
              onChange={(e) => {
                setFeedLocalQuery(e.target.value);
                setHomePage(1);
              }}
            />
            {feedLocalQuery && (
              <button
                type="button"
                className="clear-search-btn"
                aria-label="목록 검색어 지우기"
                onClick={() => {
                  setFeedLocalQuery('');
                  setHomePage(1);
                }}
              >
                <Icon name="close" />
              </button>
            )}
          </div>

          {/* [V7] A1: 순서 2 [채널 탭 · 감성 칩 · 정렬 select를 한 줄 배치] */}
          <div className="unified-feed-toolbar">
            <div className="feed-toolbar-left">
              {/* 출처 탭: 뉴스 / 공시 (SNS는 1차에서 모으지 않음) */}
              <div className="seg-group" role="group" aria-label="출처 필터">
                {CHANNEL_FILTERS.map((ch) => (
                  <button
                    key={ch.key}
                    type="button"
                    className={`more-link2 seg-btn ${channelFilter === ch.key ? 'active' : ''}`}
                    onClick={() => {
                      setChannelFilter(ch.key);
                      setHomePage(1);
                    }}
                  >
                    {ch.label}
                  </button>
                ))}
              </div>

              {/* [V7] A2: 기사 내용 칩에 건수 표시("긍정 12"), 0건 칩 흐리게, 점 아이콘 통일 */}
              <div className="sentiment-filter-chips" role="group" aria-label="기사 내용 필터 칩">
                {sentimentChips(homeSentimentCounts).map((chip) => {
                  const isActive = sentimentFilter === chip.key;
                  const isZero = chip.count === 0 && chip.key !== 'ALL'; // null(숫자 모름)은 잠그지 않음
                  return (
                    <button
                      key={chip.key}
                      type="button"
                      className={`more-link2 sentiment-chip-btn ${chip.cls} ${isActive ? 'active' : ''} ${isZero ? 'zero-count' : ''}`}
                      onClick={() => {
                        setSentimentFilter(chip.key);
                        setHomePage(1);
                      }}
                      aria-pressed={isActive}
                    >
                      <span className="chip-dot-icon" aria-hidden="true" />
                      <span>{chip.label}{chip.count != null && ` ${chip.count}`}</span>
                    </button>
                  );
                })}
              </div>

            </div>

            {/* [V7] A1: 우측 상세 필터 버튼 */}
            <div className="feed-toolbar-right">
              <button
                type="button"
                className={`more-link2 filter-toggle-btn ${homeActiveSubFilterCount > 0 ? 'active' : ''}`}
                onClick={() => setIsFilterExpanded((prev) => !prev)}
                aria-expanded={isFilterExpanded}
                aria-label="상세 필터 접기/펼치기"
              >
                <span>상세 필터</span>
                {homeActiveSubFilterCount > 0 && (
                  <span className="filter-count-badge num">{homeActiveSubFilterCount}</span>
                )}
                <Icon name={isFilterExpanded ? 'chevronUp' : 'chevronDown'} />
              </button>
            </div>
          </div>

          {/* [V7] A1: 서브 필터 드롭다운 (감성 항목 완전히 삭제됨) */}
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
                      setHomePage(1);
                    }}
                  >
                    {ap.label}
                  </button>
                ))}
              </div>

              <div className="sub-filter-group" role="group" aria-label="관심종목 글만 보기">
                <button
                  type="button"
                  className={`more-link2 filter-chip ${onlyWatchlistArticles ? 'active' : ''}`}
                  onClick={() => {
                    setOnlyWatchlistArticles((prev) => !prev);
                    setHomePage(1);
                  }}
                >
                  관심 종목 글만
                </button>
              </div>

              {homeActiveSubFilterCount > 0 && (
                <button
                  type="button"
                  className="more-link2 reset-btn"
                  onClick={() => {
                    setArticlePeriod('ALL');
                    setOnlyWatchlistArticles(false);
                    setHomePage(1);
                  }}
                >
                  초기화 <Icon name="refresh" />
                </button>
              )}
            </div>
          )}

          {filteredHomeArticles.length === 0 && feedLocalQuery && !homeSearchPending && !feedErrors.home ? (
            <div className="empty-state">
              <div className="empty-title">검색 결과가 없어요</div>
              <div className="empty-sub">
                ‘{feedLocalQuery}’에 해당하는 뉴스·공시를 찾을 수 없습니다.
              </div>
              <button
                type="button"
                className="more-link2 reset-btn"
                style={{ marginTop: '10px' }}
                onClick={() => {
                  setFeedLocalQuery('');
                  setHomePage(1);
                }}
              >
                검색어 지우기
              </button>
            </div>
          ) : (
            <>
              <ArticleList
                articles={currentHomeArticles}
                selectedId={selectedHomeArticle?.id}
                onSelect={(artId) =>
                  setSelectedArticleId((prev) => (prev === artId ? null : artId))
                }
                onSelectStock={(code) => navigateToStockDetail(code, 'summary')}
                loading={!feedBooted || homeSearchPending}
                error={Boolean(feedErrors.home)}
                onRetry={retryFeeds}
              />
              <Pagination
                currentPage={homePage}
                totalPages={homeTotalPages}
                totalItems={filteredHomeArticles.length}
                onPageChange={handleHomePageChange}
              />
              <LoadMoreButton
                more={{ has: homeHasMore && !feedLocalQuery, loading: homeLoadingMore, onLoad: loadMoreHome }}
                atLastPage={homePage >= homeTotalPages}
              />
            </>
          )}
        </div>

        <aside className="sticky-detail-panel" aria-label="우측 요약 및 상세 분석 패널">
          {selectedHomeArticle ? (
            <div className="panel">
              <ArticleDetail
                {...detailSharedProps}
                article={selectedHomeArticle}
                onSelectStock={(code) => navigateToStockDetail(code, 'summary')}
                onSelectArticle={(artId) => setSelectedArticleId(artId)}
                onClose={() => setSelectedArticleId(null)}
              />
            </div>
          ) : (
            <div className="side-stack">
              <div className="content-card">
                <div className="card-header">
                  <div className="card-title">{issueDay === '오늘' ? '오늘' : `${issueDay} 기준`} 많이 나온 종목</div>
                  <div className="header-btn-group">
                    <button
                      type="button"
                      className={`more-link2 ${homeRankFilter === 'issue' ? 'active' : ''}`}
                      onClick={() => setHomeRankFilter('issue')}
                    >
                      이슈급증
                    </button>
                    {/* 시세가 하나도 없으면(시세 연동 전) 등락률 정렬은 뜻이 없어 숨김 (2026-11-17) */}
                    {homeRankedStocks.some((s) => s.changeRate != null) && (
                      <>
                        <button
                          type="button"
                          className={`more-link2 ${homeRankFilter === 'up' ? 'active' : ''}`}
                          onClick={() => setHomeRankFilter('up')}
                        >
                          급상승
                        </button>
                        <button
                          type="button"
                          className={`more-link2 ${homeRankFilter === 'down' ? 'active' : ''}`}
                          onClick={() => setHomeRankFilter('down')}
                        >
                          급하락
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <table className="stock-table compact-table">
                  <thead>
                    <tr>
                      <th>순위 · 종목명</th>
                      <th className="num-col">현재가</th>
                      <th className="num-col">등락률</th>
                      <th className="num-col" title="같은 소식을 여러 곳이 쓰면 소식은 1건으로 셉니다">글 · 소식</th>
                    </tr>
                  </thead>
                  <tbody>
                    {homeRankedStocks.map((st, idx) => {
                      const rankClass = idx < 3 ? `rank-${idx + 1}` : '';
                      return (
                        <tr
                          key={st.code}
                          tabIndex={0}
                          aria-label={`${idx + 1}위 ${st.name} 종목 상세로 이동`}
                          onClick={() => navigateToStockDetail(st.code, 'summary')}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              navigateToStockDetail(st.code, 'summary');
                            }
                          }}
                        >
                          <td>
                            <span className={`rank-badge num ${rankClass}`}>{idx + 1}</span>
                            <strong>{st.name}</strong>
                          </td>
                          <td className="num-col num">
                            <QuotePrice price={st.price} />
                            {/* 11/18 추가: 오늘 5분 흐름 (점선 = 어제 종가) */}
                            <div><IntradaySpark code={st.code} name={st.name} price={st.price} changeRate={st.changeRate} /></div>
                          </td>
                          <td className="num-col num">
                            <QuoteRate rate={st.changeRate} size="sm" />
                          </td>
                          <td className="num-col num">
                            <strong>글 {st.todayMatchedCount}건</strong>
                            {st.todayEventCount != null && (
                              <div className="stock-meta num">
                                소식 {st.todayEventCount}건
                                {st.todayDisclosureCount > 0 && (
                                  <span title="오늘 공시 수 (순위는 뉴스 기사 수로만 매김)"> · 공시 {st.todayDisclosureCount}</span>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                <div className="card-footer-link">
                  <button
                    type="button"
                    className="more-link"
                    onClick={() => {
                      setActiveNav('stock');
                      setStockViewMode('list');
                    }}
                  >
                    전체 종목 시세·순위 <Icon name="arrowRight" />
                  </button>
                </div>
              </div>

              {/* [V7] A4: '오늘의 이슈 종목 TOP 7' 아래에 '오늘의 소식 요약' 카드 추가 */}
              <div className="content-card today-summary-card">
                <div className="card-header">
                  <div className="card-title">오늘의 소식 요약</div>
                  <span className="count-badge num">총 {homeSentimentCounts.total ?? '-'}건</span>
                </div>
                <div className="today-summary-body">
                  <div className="summary-stat-row">
                    <span className="summary-stat-label">출처 구분</span>
                    <div className="summary-stat-values num">
                      <span>뉴스 <strong>{homeChannelCounts.news}</strong>건</span>
                      <span className="stat-dot">·</span>
                      {/* '전체'는 주요 공시만 받으므로 '공시' 버튼(일반 공시 포함)과 숫자가 다름 → 이름을 나눔 (11/18) */}
                      <span title={channelFilter === 'DISCLOSURE' ? '일반 공시 포함' : '주요 공시만 (일반 공시는 공시 탭에서)'}>
                        {channelFilter === 'DISCLOSURE' ? '공시' : '주요 공시'} <strong>{homeChannelCounts.disclosure}</strong>건
                      </span>
                    </div>
                  </div>
                  <div className="summary-stat-row">
                    <span className="summary-stat-label">기사 내용</span>
                    <div className="summary-stat-values num">
                      <span className="sent-pos">긍정 <strong>{homeSentimentCounts.pos ?? '-'}</strong></span>
                      <span className="stat-dot">·</span>
                      <span className="sent-neg">부정 <strong>{homeSentimentCounts.neg ?? '-'}</strong></span>
                      <span className="stat-dot">·</span>
                      <span className="sent-neu">중립 <strong>{homeSentimentCounts.neu ?? '-'}</strong></span>
                      <span className="stat-dot">·</span>
                      <span className="sent-neu">{SENTIMENT_NONE_LABEL} <strong>{homeSentimentCounts.none ?? '-'}</strong></span>
                    </div>
                  </div>
                  <AiNote />
                </div>
              </div>

              {!user ? (
                <div className="watchlist-compact-banner">
                  <div className="compact-banner-left">
                    <div>
                      <div className="compact-banner-text">관심 종목 모아보기</div>
                      <div className="compact-banner-sub">로그인하고 관심 종목을 등록해 보세요</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="compact-banner-btn"
                    onClick={() => {
                      setAuthMode('login');
                      setAuthError('');
                      setShowAuthModal(true);
                    }}
                  >
                    로그인
                  </button>
                </div>
              ) : watchlistStocks.length === 0 ? (
                <div className="content-card">
                  <div className="card-header">
                    <div className="card-title">
                      나의 관심 종목 <span className="count-badge num">0</span>
                    </div>
                    <button
                      type="button"
                      className="more-link"
                      onClick={() => handleSwitchNav('watchlist')}
                    >
                      관심 종목 글 <Icon name="arrowRight" />
                    </button>
                  </div>
                  <form className="watch-add-inline" onSubmit={handleWatchAddSubmit}>
                    <div className="watch-input-wrap">
                      <input
                        type="text"
                        className="watch-inline-input"
                        placeholder="종목명·코드·별칭 빠른 추가"
                        aria-label="관심종목 검색 및 추가"
                        value={watchAddQuery}
                        onChange={(e) => setWatchAddQuery(e.target.value)}
                      />
                      {watchAddQuery && (
                        <button
                          type="button"
                          className="clear-search-btn"
                          aria-label="관심종목 검색어 지우기"
                          onClick={() => setWatchAddQuery('')}
                        >
                          <Icon name="close" />
                        </button>
                      )}
                    </div>
                    <button type="submit" className="more-link2 active">
                      + 추가
                    </button>
                  </form>
<WatchAddCandidates query={watchAddQuery} candidates={watchAddCandidates} isInWatchlist={isInWatchlist} onPick={pickWatchCandidate} />
                  <div className="watchlist-compact-banner" style={{ marginTop: '8px' }}>
                    <div className="compact-banner-left">
                      <span className="compact-banner-text">등록된 관심 종목이 없습니다. 위에서 검색해 추가하세요.</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="content-card">
                  <div className="card-header">
                    <div className="card-title">
                      나의 관심 종목 <span className="count-badge num">{watchlistStocks.length}</span>
                    </div>
                    <button
                      type="button"
                      className="more-link"
                      onClick={() => handleSwitchNav('watchlist')}
                    >
                      관심 종목 뉴스·공시 <Icon name="arrowRight" />
                    </button>
                  </div>

                  <form className="watch-add-inline" onSubmit={handleWatchAddSubmit}>
                    <div className="watch-input-wrap">
                      <input
                        type="text"
                        className="watch-inline-input"
                        placeholder="종목명·코드·별칭 빠른 추가"
                        aria-label="관심종목 검색 및 추가"
                        value={watchAddQuery}
                        onChange={(e) => setWatchAddQuery(e.target.value)}
                      />
                      {watchAddQuery && (
                        <button
                          type="button"
                          className="clear-search-btn"
                          aria-label="관심종목 검색어 지우기"
                          onClick={() => setWatchAddQuery('')}
                        >
                          <Icon name="close" />
                        </button>
                      )}
                    </div>
                    <button type="submit" className="more-link2 active">
                      + 추가
                    </button>
                  </form>
<WatchAddCandidates query={watchAddQuery} candidates={watchAddCandidates} isInWatchlist={isInWatchlist} onPick={pickWatchCandidate} />

                  <table className="stock-table compact-table">
                    <thead>
                      <tr>
                        <th>종목명</th>
                        <th className="num-col">현재가</th>
                        <th className="num-col">등락률</th>
                        <th className="num-col">삭제</th>
                      </tr>
                    </thead>
                    <tbody>
                      {watchlistStocks.map((st) => (
                        <tr
                          key={st.code}
                          tabIndex={0}
                          onClick={() => navigateToStockDetail(st.code, 'summary')}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              navigateToStockDetail(st.code, 'summary');
                            }
                          }}
                        >
                          <td>
                            <strong>{st.name}</strong>
                            <div className="stock-meta num">오늘 {st.todayMatchedCount}건</div>
                          </td>
                          <td className="num-col num">
                            <QuotePrice price={st.price} />
                          </td>
                          <td className="num-col num">
                            <QuoteRate rate={st.changeRate} size="sm" />
                          </td>
                          <td className="num-col">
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
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
