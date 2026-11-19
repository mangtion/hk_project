// V7 대시보드에서 나눈 화면 (2026-11-11): 종목별 조회: 요약·차트·뉴스·토론. 동작은 나누기 전과 같음
// 상태와 처리 함수는 DashboardPageV8(과 hooks/)이 갖고, 이 화면은 받은 값으로 그리기만 함
import { STOCK_TABS, TREND_PERIODS, ARTICLE_PERIODS, COMMENT_TAGS, ARTICLE_PAGE_SIZE, CHANNEL_FILTERS } from './constants';
import { sentimentChips, formatDateTime, parseComment, safeUrl } from './utils';
import { QuotePrice, QuoteRate, AiNote, SentimentBar, TopSentimentBadge, TITLE_ONLY_TIP } from './Badges';
import { BuzzNote, Sparkline } from './StockExtras';
import { MentionTrendChart } from './MentionTrendChart';
import { Pagination, LoadMoreButton } from './Pagination';
import { ArticleList } from './ArticleList';
import { StockComments } from './StockComments';
import { ArticleDetail } from './ArticleDetail';
import { StockPriceChart } from './StockPriceChart';
import { Icon } from './Icon';

export function StockView(props) {
  const {
    articleDetails,
    articlePeriod,
    articleSort,
    commentsProps,
    currentComments,
    currentSummary,
    todayTitleOnly = [],
    issueDay,
    detailSharedProps,
    feedErrors,
    retryFeeds,
    feedBooted,
    filteredStockList,
    handleRegenerateSummary,
    handleStockNewsPageChange,
    handleToggleWatchlist,
    isFilterExpanded,
    isInWatchlist,
    mentionError,
    onRetryStockPanels,
    mentionLoading,
    navigateToStockDetail,
    onlyMainRole,
    regenerating,
    renderQuickSwitch,
    selectedArticleId,
    selectedStock,
    selectedStockCode,
    sentimentFilter,
    channelFilter,
    setChannelFilter,
    setArticlePeriod,
    setArticleSort,
    setIsFilterExpanded,
    setOnlyMainRole,
    setSelectedArticleId,
    setSentimentFilter,
    setStockListMarket,
    setStockListQuery,
    setStockListSort,
    setStockNewsPage,
    setStockTab,
    setStockViewMode,
    setTrendPeriod,
    stockFeedArticles,
    stockSentimentCounts,
    stockFeedRef,
    stockListMarket,
    stockListQuery,
    stockListSort,
    stockNewsPage,
    stockMore,
    stockTab,
    stockViewMode,
    summariesByStock,
    todayCounts,
    trendPeriod,
    trendSeries,
  } = props;
  if (stockViewMode === 'list') {
    return (
      <div className="wrapper">
        <div className="content-card">
          <div className="card-header">
            <div className="card-title">
              전체 종목{' '}
              <span className="count-badge num">{filteredStockList.length}</span>
            </div>
            <div className="header-btn-group">
              {['ALL', 'KOSPI', 'KOSDAQ'].map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`more-link2 ${stockListMarket === m ? 'active' : ''}`}
                  onClick={() => setStockListMarket(m)}
                >
                  {m === 'ALL' ? '전체 시장' : m}
                </button>
              ))}
              {[
                { key: 'issue', label: '이슈급증순' },
                { key: 'up', label: '급상승순' },
                { key: 'down', label: '급하락순' },
                { key: 'name', label: '가나다순' },
              ].map((s) => (
                <button
                  key={s.key}
                  type="button"
                  className={`more-link2 ${stockListSort === s.key ? 'active' : ''}`}
                  onClick={() => setStockListSort(s.key)}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="watch-add-inline">
            <div className="watch-input-wrap">
              <input
                type="text"
                className="watch-inline-input"
                placeholder="찾으실 종목명, 종목코드(6자리), 별칭 또는 테마 검색..."
                aria-label="전체 종목 필터 검색"
                value={stockListQuery}
                onChange={(e) => setStockListQuery(e.target.value)}
              />
              {stockListQuery && (
                <button
                  type="button"
                  className="clear-search-btn"
                  aria-label="종목 검색어 지우기"
                  onClick={() => setStockListQuery('')}
                >
                  <Icon name="close" />
                </button>
              )}
            </div>
          </div>

          <table className="stock-table">
            <thead>
              <tr>
                <th>순위 · 종목명</th>
                <th>시장 · 업종 · 핵심 테마</th>
                <th className="num-col">현재가</th>
                <th className="num-col">등락률</th>
                <th className="num-col" title="최근 20거래일 종가 흐름">20일 흐름</th>
                <th className="num-col" title="같은 소식을 여러 곳이 쓰면 소식은 1건으로 셉니다">{issueDay} 글 · 소식</th>
                <th className="num-col">기사 내용</th>
                <th className="num-col">관심</th>
              </tr>
            </thead>
            <tbody>
              {filteredStockList.map((st, idx) => {
                // 순위 번호·메달은 순위로 정렬했을 때만 (11/18: 가나다순에서 DL 이 1위 메달을 받았음)
                const ranked = stockListSort !== 'name';
                const rankClass = ranked && idx < 3 ? `rank-${idx + 1}` : '';
                return (
                  <tr
                    key={st.code}
                    className={st.code === selectedStockCode ? 'selected-row' : ''}
                    tabIndex={0}
                    aria-label={`${st.name} 종목 상세 대시보드로 이동`}
                    onClick={() => navigateToStockDetail(st.code, 'summary')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigateToStockDetail(st.code, 'summary');
                      }
                    }}
                  >
                    <td>
                      {ranked && <span className={`rank-badge num ${rankClass}`}>{idx + 1}</span>}
                      <strong>{st.name}</strong>{' '}
                      <span className="stock-code num">{st.code}</span>
                      {st.matchedTheme && <span className="theme-tag">테마: {st.matchedTheme}</span>}
                    </td>
                    <td>
                      <span className="source-pill">{st.market}</span> {st.sector}
                      {st.themes.length > 0 && (
                        <span className="stock-meta"> · #{st.themes.slice(0, 2).join(' #')}</span>
                      )}
                    </td>
                    <td className="num-col num">
                      <QuotePrice price={st.price} />
                    </td>
                    <td className="num-col num">
                      <QuoteRate rate={st.changeRate} size="sm" />
                    </td>
                    <td className="num-col">
                      <Sparkline code={st.code} name={st.name} />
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
                    <td className="num-col">
                      {summariesByStock[st.code]?.sentimentCount > 0 ? (
                        <TopSentimentBadge ratio={summariesByStock[st.code].sentimentRatio} />
                      ) : (
                        <span className="num" title="종목을 누르면 오늘 기사 내용 비율을 볼 수 있어요">-</span>
                      )}
                    </td>
                    <td className="num-col">
                      <button
                        type="button"
                        className={`star-btn ${isInWatchlist(st.code) ? 'active' : ''}`}
                        aria-label={`${st.name} ${isInWatchlist(st.code) ? '관심종목 해제' : '관심종목 추가'}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleWatchlist(st.code);
                        }}
                      >
                        <Icon name="star" filled={isInWatchlist(st.code)} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // 고른 글이 이 종목의 최근 100건 밖이면(검색에서 연 예전 글) 상세 API 로 받은 그 글을 씀.
  // 11/18: 예전엔 목록 첫 글(엉뚱한 최신 기사)로 바뀌었음. 고른 글이 없을 때만 첫 글
  const activeStockArticle = selectedArticleId
    ? stockFeedArticles.find((a) => a.id === selectedArticleId) || articleDetails[selectedArticleId] || null
    : stockFeedArticles[0] || null;
  // 상세는 연결 이유·근거 문장이 있는 상세 API 응답을 먼저 씀 (목록 응답에는 없음)
  const activeStockArticleDetail = activeStockArticle
    ? articleDetails[activeStockArticle.id] || activeStockArticle
    : null;


  let stockActiveSubCount = 0;
  if (articlePeriod !== 'ALL') stockActiveSubCount += 1;
  if (onlyMainRole) stockActiveSubCount += 1;

  return (
    <div className="wrapper">
      {renderQuickSwitch()}

      {/* [V7] C1: 헤더 2줄 압축 및 C3: 밑줄 스타일 탭 */}
      <section className="content-card stock-head-card">
        <div className="stock-header-tier1">
          <div className="stock-tier1-main">
            <button
              type="button"
              className="more-link2 back-to-list-btn"
              onClick={() => setStockViewMode('list')}
            >
              <Icon name="arrowLeft" /> 종목 찾기
            </button>
            <h2 className="stock-head-name">{selectedStock.name}</h2>
            <span className="stock-code num">{selectedStock.code}</span>
            <span className="source-pill">{selectedStock.market}</span>
            <div className="stock-head-price-inline">
              <QuotePrice price={selectedStock.price} className="price-large" />
              <QuoteRate rate={selectedStock.changeRate} size="lg" />
            </div>
          </div>
          <div className="stock-tier1-actions">
            <button
              type="button"
              className={`more-link2 watch-toggle-btn ${isInWatchlist(selectedStock.code) ? 'active' : ''}`}
              onClick={() => handleToggleWatchlist(selectedStock.code)}
            >
              <Icon name="star" filled={isInWatchlist(selectedStock.code)} /> {isInWatchlist(selectedStock.code) ? '관심 종목 등록됨' : '관심 종목 추가'}
            </button>
          </div>
        </div>

        <div className="stock-header-tier2">
          {selectedStock.sector && (
            <span className="stock-sector-pill">{selectedStock.sector}</span>
          )}
          {selectedStock.aliases?.length > 0 && (
            <span className="stock-meta">
              별칭: {selectedStock.aliases.slice(0, 3).join(', ')}
              {selectedStock.aliases.length > 3 && ` 외 ${selectedStock.aliases.length - 3}개`}
            </span>
          )}
          <div className="theme-tags compact">
            {selectedStock.themes.slice(0, 3).map((t) => (
              <span key={t} className="theme-tag">
                #{t}
              </span>
            ))}
            {selectedStock.themes.length > 3 && (
              <span className="theme-tag-more num">외 {selectedStock.themes.length - 3}개</span>
            )}
          </div>
          <div className="stock-quick-stats num">
            <span>오늘 뉴스·공시 {todayCounts.news}건</span>
            <BuzzNote code={selectedStock.code} sep={<span className="stat-dot">·</span>} />
            {selectedStock.todayEventCount != null && (
              <>
                <span className="stat-dot">·</span>
                <span title="같은 소식을 여러 곳이 쓰면 1건으로 셉니다">소식 {selectedStock.todayEventCount}건</span>
              </>
            )}
            <span className="stat-dot">·</span>
            <span>최근 매칭 {selectedStock.lastMatchedAt}</span>
          </div>
        </div>

        <div className="stock-tabs underline-tabs" role="tablist" aria-label="종목 상세 분석 탭">
          {STOCK_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={stockTab === t.key}
              className={`stock-tab-btn ${stockTab === t.key ? 'active' : ''}`}
              onClick={() => {
                setStockTab(t.key);
                setSelectedArticleId(null);
              }}
            >
              {t.icon && <span>{t.icon}</span>}
              <span>{t.label}</span>
              {t.key === 'board' && (
                <span className="count-badge num">{currentComments.length}</span>
              )}
            </button>
          ))}
        </div>
      </section>

      {/* [V7] C4: 요약 탭 구성 순서: AI 요약 → 뉴스 요약(최대 3줄 clamp, [더 보기/접기] 토글) → 주가 차트 → 언급량 추이 + 토론장 */}
      {stockTab === 'summary' && (
        <>
          <div className="content-card">
            <div className="card-header">
              <div className="card-title">
                {currentSummary.dayLabel === '오늘' ? '오늘' : `${currentSummary.dayLabel} 기준`} 요약과 기사 내용 비율
              </div>
              <div className="header-btn-group">
                <span className="stock-meta num">생성 시각 {currentSummary.updatedAt}</span>
                <button
                  type="button"
                  className="more-link2"
                  onClick={handleRegenerateSummary}
                  disabled={regenerating}
                >
                  {regenerating ? '다시 만드는 중…' : '요약 다시 만들기'}
                </button>
              </div>
            </div>

            <div className="ai-card">
              <p className="ai-card-headline">{currentSummary.headline}</p>
              <p className="ai-card-body">{currentSummary.summary}</p>
              {todayTitleOnly.length > 0 && (
                <div className="title-only-today">
                  <div className="title-only-today-head">
                    오늘 제목으로 확인한 소식 {todayTitleOnly.length}건
                    <span className="trend-badge trend-hold title-only" title={TITLE_ONLY_TIP}>
                      제목만 확인
                    </span>
                  </div>
                  <ul>
                    {todayTitleOnly.map((art) => (
                      <li key={art.id}>
                        <a href={safeUrl(art.url)} target="_blank" rel="noopener noreferrer">
                          {art.title}
                        </a>
                        <span className="stock-meta num">
                          {' '}
                          {art.press} · {art.publishedAt}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {currentSummary.failed && (
                <button type="button" className="more-link2 reset-btn" onClick={onRetryStockPanels}>
                  다시 시도
                </button>
              )}
              <SentimentBar ratio={currentSummary.sentimentRatio} />
              {currentSummary.sentimentByEvent && currentSummary.sentimentByEventCount > 0 && (
                <div className="event-ratio-line num">
                  같은 소식을 1건으로 세면: 긍정 {currentSummary.sentimentByEvent.positive}% · 중립{' '}
                  {currentSummary.sentimentByEvent.neutral}% · 부정 {currentSummary.sentimentByEvent.negative}%
                  <span className="stock-meta"> (소식 {currentSummary.sentimentByEventCount}건)</span>
                </div>
              )}
              <AiNote />
            </div>

          </div>

          <StockPriceChart
            stockCode={selectedStockCode}
            stockName={selectedStock?.name || selectedStockCode}
            onOpenArticle={(id) => {
              setStockTab('news');
              setSelectedArticleId(id);
            }}
          />

          <div className="dashboard-grid">
            <div className="content-card">
              <div className="card-header">
                <div className="card-title">시간대별 언급량</div>
                <div className="header-btn-group">
                  {TREND_PERIODS.map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      className={`more-link2 ${trendPeriod === p.key ? 'active' : ''}`}
                      onClick={() => setTrendPeriod(p.key)}
                    >
                      {p.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="more-link"
                    onClick={() => setStockTab('mention')}
                  >
                    언급량 상세 수치표 <Icon name="arrowRight" />
                  </button>
                </div>
              </div>
              <MentionTrendChart series={trendSeries} plotHeight={190} />
            </div>

            <div className="content-card">
              <div className="card-header">
                <div className="card-title">
                  최근 종목 토론{' '}
                  <span className="count-badge num">{currentComments.length}</span>
                </div>
                <button
                  type="button"
                  className="more-link"
                  onClick={() => setStockTab('board')}
                >
                  전체 보기 / 의견 작성 <Icon name="arrowRight" />
                </button>
              </div>

              {currentComments.length === 0 ? (
                <div className="empty-text">아직 등록된 종목 의견이 없습니다.</div>
              ) : (
                <ul className="comment-list">
                  {currentComments.slice(0, 3).map((c) => {
                    const cid = c.commentId ?? c.id;
                    const parsed = parseComment(c.content);
                    return (
                      <li key={cid} className="comment-item">
                        <div className="comment-meta">
                          {parsed.tagKey && COMMENT_TAGS[parsed.tagKey] && (
                            <span
                              className={`comment-tag ${COMMENT_TAGS[parsed.tagKey].className}`}
                            >
                              {COMMENT_TAGS[parsed.tagKey].label}
                            </span>
                          )}
                          <strong>{c.author}</strong>
                          <span className="num">{formatDateTime(c.createdAt)}</span>
                        </div>
                        <p className="comment-content">{parsed.text}</p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </>
      )}

      {stockTab === 'news' && (
        <>
          <div className="split-layout">
            <div className="content-card" ref={stockFeedRef}>
              <div className="card-header">
                <div className="card-title">
                  {`${selectedStock.name} 뉴스·공시`}{' '}
                  <span className="count-badge num">{stockFeedArticles.length}</span>
                </div>
              </div>

              {/* 통합 필터 툴바 */}
              <div className="unified-feed-toolbar">
                <div className="feed-toolbar-left">
                  {/* 뉴스 / 공시 (11/18: 홈·관심 종목엔 있고 종목 화면에만 없었음) */}
                  <div className="seg-group" role="group" aria-label="출처 필터">
                    {CHANNEL_FILTERS.map((ch) => (
                      <button
                        key={ch.key}
                        type="button"
                        className={`more-link2 seg-btn ${channelFilter === ch.key ? 'active' : ''}`}
                        aria-pressed={channelFilter === ch.key}
                        onClick={() => {
                          setChannelFilter(ch.key);
                          setStockNewsPage(1);
                        }}
                      >
                        {ch.label}
                      </button>
                    ))}
                  </div>
                  <div className="sentiment-filter-chips" role="group" aria-label="기사 내용 필터 칩">
                    {sentimentChips(stockSentimentCounts).map((chip) => {
                      const isActive = sentimentFilter === chip.key;
                      const isZero = chip.count === 0 && chip.key !== 'ALL'; // null(숫자 모름)은 잠그지 않음
                      return (
                        <button
                          key={chip.key}
                          type="button"
                          className={`more-link2 sentiment-chip-btn ${chip.cls} ${isActive ? 'active' : ''} ${isZero ? 'zero-count' : ''}`}
                          onClick={() => {
                            setSentimentFilter(chip.key);
                            setStockNewsPage(1);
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
                      title="이 종목이 중심인 글을 먼저 보여 줍니다"
                    >
                      중심 종목 먼저
                    </button>
                  </div>
                </div>

                <div className="feed-toolbar-right">
                  <button
                    type="button"
                    className={`more-link2 filter-toggle-btn ${stockActiveSubCount > 0 ? 'active' : ''}`}
                    onClick={() => setIsFilterExpanded((prev) => !prev)}
                    aria-expanded={isFilterExpanded}
                    aria-label="상세 필터 접기/펼치기"
                  >
                    <span>상세 필터</span>
                    {stockActiveSubCount > 0 && (
                      <span className="filter-count-badge num">{stockActiveSubCount}</span>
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
                          setStockNewsPage(1);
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
                        setStockNewsPage(1);
                      }}
                    >
                      {selectedStock.name}이(가) 중심인 글만
                    </button>
                  </div>

                  {stockActiveSubCount > 0 && (
                    <button
                      type="button"
                      className="more-link2 reset-btn"
                      onClick={() => {
                        setArticlePeriod('ALL');
                        setOnlyMainRole(false);
                        setStockNewsPage(1);
                      }}
                    >
                      초기화 <Icon name="refresh" />
                    </button>
                  )}
                </div>
              )}

              <ArticleList
                articles={stockFeedArticles.slice((stockNewsPage - 1) * ARTICLE_PAGE_SIZE, stockNewsPage * ARTICLE_PAGE_SIZE)}
                selectedId={activeStockArticle?.id}
                onSelect={setSelectedArticleId}
                onSelectStock={(code) => navigateToStockDetail(code, stockTab)}
                loading={!feedBooted}
                error={Boolean(feedErrors.stock)}
                onRetry={retryFeeds}
              />
              <Pagination
                currentPage={stockNewsPage}
                totalPages={Math.max(1, Math.ceil(stockFeedArticles.length / ARTICLE_PAGE_SIZE))}
                totalItems={stockFeedArticles.length}
                onPageChange={handleStockNewsPageChange}
              />
              <LoadMoreButton more={stockMore} atLastPage={stockNewsPage >= Math.ceil(stockFeedArticles.length / ARTICLE_PAGE_SIZE)} />
            </div>

            <aside className="panel sticky-detail-panel" aria-label="종목 기사 상세 패널">
              <ArticleDetail
                {...detailSharedProps}
                article={activeStockArticleDetail}
                onSelectStock={(code) => navigateToStockDetail(code, 'summary')}
              />
            </aside>
          </div>
        </>
      )}

      {stockTab === 'mention' && (
        <>
          <div className="content-card">
            <div className="card-header">
              <div className="card-title">
                {selectedStock.name} ({selectedStock.code}) 뉴스·공시 언급량 추이 차트
              </div>
              <div className="header-btn-group" role="group" aria-label="언급량 주기 선택">
                {TREND_PERIODS.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    className={`more-link2 ${trendPeriod === p.key ? 'active' : ''}`}
                    onClick={() => setTrendPeriod(p.key)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
            {mentionLoading ? (
              <div className="empty-text">언급량 데이터를 불러오는 중...</div>
            ) : mentionError ? (
              <div className="empty-text" role="alert">
                언급량 데이터를 불러오지 못했습니다.{' '}
                <button type="button" className="more-link2 reset-btn" onClick={onRetryStockPanels}>
                  다시 시도
                </button>
              </div>
            ) : (
              <>
                <MentionTrendChart series={trendSeries} plotHeight={250} />
                {/* 시점별 수치표 (11/18: '상세 수치표' 버튼이 같은 그래프만 크게 보여 줬음). 최근 시점부터 */}
                <table className="stock-table compact-table mention-table">
                  <thead>
                    <tr>
                      <th>시점</th>
                      <th className="num-col">뉴스·공시</th>
                      {trendSeries.some((pt) => pt.sns > 0) && <th className="num-col">SNS</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {[...trendSeries].reverse().map((pt) => (
                      <tr key={pt.label}>
                        <td className="num">{pt.label}</td>
                        <td className="num-col num">{pt.news}건</td>
                        {trendSeries.some((p2) => p2.sns > 0) && <td className="num-col num">{pt.sns}건</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </div>
        </>
      )}

      {stockTab === 'board' && <StockComments key={selectedStockCode} {...commentsProps} />}
    </div>
  );
}
