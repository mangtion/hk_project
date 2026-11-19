// V8 (2026-11-16): V7 과 화면·동작은 같고, 상태와 서버 부르기를 hooks/ 로, 검색창·메뉴·창을 components/dashboard/ 로 나눔
// 이 파일은 조각을 모으고 화면 이동만 맡음. 화면 하나를 고칠 때는 그 화면 파일(HomeView 등)이나 훅을 염
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { authApi, statusApi, stockApi } from '../api';
import { collectStaleMinutes, dayLabel, toDisplayTime, toUiStock, toUiSummary } from '../api/adapters';
import { useApi } from '../hooks/useApi';
import { useArticleDetails } from '../hooks/useArticleDetails';
import { useArticleFeeds, useFeedFilters, useFeedPages } from '../hooks/useArticleFeeds';
import {
  useBoardActions,
  useDarkMode,
  useLoginUser,
  useMentionSeries,
  useNavCollapsed,
  useStockComments,
  useStockSummaries,
  useToast,
} from '../hooks/useDashboardData';
import { basicInfo, useQuoteFetch, useStockDirectory } from '../hooks/useStockDirectory';
import { useDocumentTitle, useUrlNav } from '../hooks/useUrlNav';
import { LOGIN_EXPIRED, useWatchlist } from '../hooks/useWatchlist';
import { AuthModal } from '../components/dashboard/AuthModal';
import { ISSUE_LIMIT } from '../components/dashboard/constants';
import { HomeView } from '../components/dashboard/HomeView';
import { Methodology } from '../components/dashboard/Methodology';
import { MyPageView } from '../components/dashboard/MyPageView';
import { QuickSwitch } from '../components/dashboard/QuickSwitch';
import { SearchBox } from '../components/dashboard/SearchBox';
import { SideNav } from '../components/dashboard/SideNav';
import { StockView } from '../components/dashboard/StockView';
import { WatchlistView } from '../components/dashboard/WatchlistView';
import { WatchModal } from '../components/dashboard/WatchModal';
import { nowTimeShort } from '../components/dashboard/utils';
import '../styles/dashboard.css';
import { Icon } from '../components/dashboard/Icon';
import { isNetworkError } from '../components/dashboard/insights';

// 서버 요약 → 화면 칸. 받기 전이거나 오늘 요약이 없으면 그대로 알림 (요약을 지어내지 않음). SNS 요약은 1차 화면에서 뺌(#93)
function summaryView(loaded, failed, name) {
  const empty = { newsSummary: '', snsSummary: '' };
  if (loaded?.newsSummary) {
    return {
      ...loaded,
      headline: `${name} ${loaded.dayLabel === '오늘' ? '오늘의' : loaded.dayLabel} AI 종합 요약`,
      summary: loaded.newsSummary,
    };
  }
  if (failed && !loaded) {
    return {
      ...empty,
      updatedAt: '-',
      dayLabel: '오늘',
      failed: true,
      headline: `${name} AI 요약을 불러오지 못했습니다`,
      summary: '서버 연결을 확인한 뒤 다시 시도해 주세요.',
      sentimentRatio: null,
      sentimentByEvent: null,
      sentimentByEventCount: 0,
    };
  }
  return {
    ...empty,
    updatedAt: '-',
    dayLabel: loaded?.dayLabel ?? '오늘',
    headline: loaded ? `${name} 오늘 AI 요약 없음` : `${name} AI 요약 불러오는 중`,
    // "준비 중"이라고만 쓰면 영영 안 생기는 종목도 기다리게 됨 (2026-11-10 QA: 오늘 뉴스 종목 110개 중 22개는
    // AI 활용 금지 언론사 기사만 있어 요약이 생기지 않음) → 언제 생기고 왜 없을 수 있는지 알려 줌
    summary: loaded
      ? '종목 요약은 1시간마다 만듭니다. AI 활용을 금지한 언론사 기사와 공시는 요약에 쓰지 않아서, 그런 글만 있는 종목은 요약이 없을 수 있습니다.'
      : 'AI 요약을 불러오는 중입니다.',
    sentimentRatio: loaded?.sentimentRatio ?? null,
    sentimentByEvent: loaded?.sentimentByEvent ?? null,
    sentimentByEventCount: loaded?.sentimentByEventCount ?? 0,
  };
}

// 현재가로 다시 정렬 (급상승·급하락). 현재가가 없는 종목은 뒤로
const byRate = (dir) => (a, b) =>
  dir === 'up' ? (b.changeRate ?? -999) - (a.changeRate ?? -999) : (a.changeRate ?? 999) - (b.changeRate ?? 999);

export default function DashboardPageV8() {
  const nav = useUrlNav();
  const { selectedStockCode, setSelectedStockCode, activeNav, setActiveNav, stockViewMode, setStockViewMode, stockTab, setStockTab, selectedArticleId, setSelectedArticleId } = nav;

  const [toast, triggerToast] = useToast();
  const [user, setUser] = useLoginUser();
  const [isDarkMode, toggleTheme] = useDarkMode();
  const [navCollapsed, handleToggleNavCollapse] = useNavCollapsed();

  // 로그인 창 (로그인이 필요한 버튼을 누르면 이유와 함께 열림)
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const [authError, setAuthError] = useState('');
  const requireLogin = useCallback((msg) => {
    triggerToast(msg);
    setAuthMode('login');
    setAuthError(msg);
    setShowAuthModal(true);
  }, [triggerToast]);
  const [showWatchModal, setShowWatchModal] = useState(false);
  const [showMethod, setShowMethod] = useState(false); // "이용 안내" 창 (2026-11-13 판단 방법 → 11/18 면책 문구도 여기로)

  const { knownStocks, rememberStocks, liveQuotes, addQuotes, allStocks, stockByCode } = useStockDirectory();

  // 오늘의 이슈 종목 (뉴스 기준, 1분마다 다시). 홈 TOP 7 과 종목 탐색 기본 목록
  const issues = useApi((signal) => stockApi.issues({ limit: ISSUE_LIMIT }, { signal }), [], { refreshMs: 60_000 });
  const issueItems = useMemo(() => issues.data?.items || [], [issues.data]);
  const issueDay = dayLabel(issues.data?.date); // 순위를 센 날: "오늘" 또는 가장 최근 날 "11/10"
  useEffect(() => {
    rememberStocks(
      issueItems.map((it) => ({
        ...toUiStock(it),
        todayMatchedCount: it.articleCount,
        todayEventCount: it.eventCount ?? null, // 같은 소식 묶음을 1건으로 센 소식 수 (없는 서버면 null → 안 보임)
        todayDisclosureCount: it.disclosureCount ?? null, // 오늘 공시 수 (순위 점수에서는 빠지고 배지로만)
        issueRank: it.rank,
        lastMatchedAt: toDisplayTime(it.lastPublishedAt) || '-',
        analysisReady: true,
      }))
    );
  }, [issueItems, rememberStocks]);

  // 고른 종목의 시장·업종을 아직 모르면 종목 하나 조회로 받음 (글의 연결 종목은 이름만 알고 있음)
  // 기본 정보만 넣음: 이슈 순위가 채운 오늘 글 수를 0 으로 덮지 않게 (2026-11-10 QA "삼성전자 글 0건")
  const selectedMarketKnown = Boolean(knownStocks[selectedStockCode]?.market);
  useEffect(() => {
    if (!selectedStockCode || selectedMarketKnown) return undefined;
    const controller = new AbortController();
    stockApi
      .get(selectedStockCode, { signal: controller.signal })
      .then((res) => rememberStocks([basicInfo(res)]))
      .catch((err) => {
        if (err.name !== 'AbortError') console.error('종목 조회 실패:', err);
      });
    return () => controller.abort();
  }, [selectedStockCode, selectedMarketKnown, rememberStocks]);

  // 종목 정보를 받기 전에는 코드만 있는 빈 종목 (화면이 깨지지 않게, 값은 지어내지 않음)
  const selectedStock = stockByCode(selectedStockCode) || toUiStock({ stockCode: selectedStockCode, stockName: selectedStockCode });
  useDocumentTitle(nav, selectedStock?.name);

  const watch = useWatchlist({ user, nav, rememberStocks, stockByCode, issueItems, triggerToast, requireLogin });
  const { watchlistCodes, watchlistStocks, isInWatchlist, handleToggleWatchlist } = watch;

  // 현재가: 고른 종목·관심 종목·이슈 TOP 7 (KIS 초당 호출 한도). 시세가 꺼진 서버면 503 → 비워 둠
  const issueTopCodes = issueItems.slice(0, 7).map((it) => it.stockCode);
  useQuoteFetch([...new Set([selectedStockCode, ...watchlistCodes, ...issueTopCodes].filter(Boolean))].join(','), addQuotes);

  const filters = useFeedFilters();
  // 화면(홈·종목·관심 종목)이나 종목을 바꾸면 거르기 조건을 처음으로 (11/18: 홈에서 '부정'·'공시'를 고른 채
  // 종목으로 가면 그 조건이 남아 글이 0건처럼 보였음). 검색어는 홈 것이라 그대로
  const { setSentimentFilter, setChannelFilter, setArticlePeriod, setOnlyMainRole, setOnlyWatchlistArticles } = filters;
  useEffect(() => {
    setSentimentFilter('ALL');
    setChannelFilter('ALL');
    setArticlePeriod('ALL');
    setOnlyMainRole(false);
    setOnlyWatchlistArticles(false);
  }, [activeNav, selectedStockCode, setSentimentFilter, setChannelFilter, setArticlePeriod, setOnlyMainRole, setOnlyWatchlistArticles]);
  const pages = useFeedPages(filters, selectedStockCode, stockTab, watchlistStocks.length);
  const feeds = useArticleFeeds({ nav, filters, user, watchlistCodes, rememberStocks });
  const { allArticles, stockFeedArticles } = feeds;

  // 종목 화면 뉴스·공시 탭은 글을 고르기 전에도 첫 글을 오른쪽에 보여 줌 → 그 글의 상세(연결 이유·근거 문장)도 받음
  const defaultStockArticleId =
    activeNav === 'stock' && stockViewMode === 'detail' && stockTab === 'news' && !selectedArticleId
      ? stockFeedArticles[0]?.id || null
      : null;
  const { articleDetails, detailErrors, retryDetail } = useArticleDetails(selectedArticleId, defaultStockArticleId);

  // 고른 글에 연결된 종목 중 현재가를 아직 모르는 것
  const selectedArticle = selectedArticleId
    && (articleDetails[selectedArticleId] || allArticles.find((a) => String(a.id) === String(selectedArticleId)));
  useQuoteFetch(
    [...new Set((selectedArticle?.relatedStocks || []).map((s) => s.code).filter((code) => code && !liveQuotes[code]))].join(','),
    addQuotes
  );

  // 데이터 상태: 마지막 수집·요약 시각 (GET /api/status, 1분마다)
  const status = useApi((signal) => statusApi.get({ signal }), [], { refreshMs: 60_000 });
  // 수집기가 멈추면 아무도 모르던 문제(#8): 마지막 성공 수집이 15분 넘게 지나면 화면 위에 경고
  const staleMin = collectStaleMinutes(status.data?.lastSuccessAt);
  const lastCollected = toDisplayTime(status.data?.lastSuccessAt) || '-';

  // 종목 요약·언급량 (실패하면 다시 받기로 둘 다 다시 부름)
  const [stockRetryTick, setStockRetryTick] = useState(0);
  const retryStockPanels = useCallback(() => setStockRetryTick((t) => t + 1), []);
  const [trendPeriod, setTrendPeriod] = useState('today');
  const { mentionSeries, mentionLoading, mentionError } = useMentionSeries(selectedStockCode, trendPeriod, stockRetryTick);
  const { summariesByStock, setSummariesByStock, summaryErrors } = useStockSummaries(selectedStockCode, stockRetryTick);
  const loadedSummary = summariesByStock[selectedStockCode];
  const currentSummary = summaryView(loadedSummary, summaryErrors[selectedStockCode], selectedStock.name);
  const [regenerating, setRegenerating] = useState(false);

  // 요약이 없는 종목: 오늘 제목으로만 연결한 기사(AI 활용 금지 언론사)를 대신 보여 줌 → 빈 카드 대신 "무슨 소식이 있었나"
  const todayTitleOnly = useMemo(
    () =>
      allArticles
        .filter((art) => art.titleOnly && art.daysAgo === 0)
        .filter((art) => art.relatedStocks.some((r) => r.code === selectedStockCode))
        .slice(0, 5),
    [allArticles, selectedStockCode]
  );

  // 오늘 뉴스 글 수: 언급량 API(오늘, 1시간 단위)를 더함. 그래프 기간을 바꿔도 이 숫자는 오늘 기준
  const todayMentions = useApi((signal) => stockApi.mentions(selectedStockCode, 'today', { signal }), [selectedStockCode], {
    enabled: Boolean(selectedStockCode),
  });
  const todayCounts = useMemo(
    () =>
      (todayMentions.data?.items || []).reduce(
        (acc, pt) => ({ news: acc.news + Number(pt.newsCount || 0), sns: acc.sns + Number(pt.snsCount || 0) }),
        { news: 0, sns: 0 }
      ),
    [todayMentions.data]
  );

  const { commentsByStock, setCommentsByStock, loadComments } = useStockComments(selectedStockCode, user?.username);
  const board = useBoardActions({ user, setCommentsByStock, loadComments, triggerToast, requireLogin, loginExpired: LOGIN_EXPIRED });

  // 종목 탐색: 검색어가 있으면 종목 검색 API(전체 종목), 없으면 오늘의 이슈 종목
  const [stockListQuery, setStockListQuery] = useState('');
  const [stockListMarket, setStockListMarket] = useState('ALL');
  const [stockListSort, setStockListSort] = useState('issue');
  const stockListSearch = useApi((signal) => stockApi.search(stockListQuery.trim(), { size: 30 }, { signal }), [stockListQuery], {
    enabled: Boolean(stockListQuery.trim()),
  });
  useEffect(() => {
    rememberStocks((stockListSearch.data?.items || []).map(toUiStock), { onlyNew: true });
  }, [stockListSearch.data, rememberStocks]);
  const filteredStockList = useMemo(() => {
    const searchItems = stockListQuery.trim() ? stockListSearch.data?.items || [] : null;
    const themeOf = Object.fromEntries((searchItems || []).map((it) => [it.stockCode, it.matchedTheme || null]));
    return (searchItems || issueItems)
      .map((it) => stockByCode(it.stockCode))
      .filter(Boolean)
      .map((st) => (themeOf[st.code] ? { ...st, matchedTheme: themeOf[st.code] } : st))
      .filter((st) => stockListMarket === 'ALL' || st.market === stockListMarket)
      .sort((a, b) => {
        if (stockListSort === 'up' || stockListSort === 'down') return byRate(stockListSort)(a, b);
        if (stockListSort === 'name') return a.name.localeCompare(b.name, 'ko');
        return (b.todayMatchedCount || 0) - (a.todayMatchedCount || 0);
      });
  }, [stockByCode, stockListQuery, stockListSearch.data, issueItems, stockListMarket, stockListSort]);
  // 종목 탐색 목록은 보이는 종목 전부의 현재가를 받음 (11/18: 상위 7개·관심 종목만 받아 8위 아래는 '시세 연동 전',
  // 등락률 정렬도 틀렸음). 정렬이 바뀌어도 다시 묻지 않게 코드를 정렬해 키로
  useQuoteFetch(
    activeNav === 'stock' && stockViewMode === 'list'
      ? [...new Set(filteredStockList.map((st) => st.code))].sort().join(',')
      : '',
    addQuotes
  );

  // 홈 오늘의 이슈 종목 TOP 7 (서버 순위). 급상승·급하락은 그중 현재가를 받은 종목을 등락률로 다시 정렬
  const [homeRankFilter, setHomeRankFilter] = useState('issue');
  const homeRankedStocks = useMemo(() => {
    const list = issueItems.map((it) => stockByCode(it.stockCode)).filter(Boolean);
    return (homeRankFilter === 'issue' ? list : list.sort(byRate(homeRankFilter))).slice(0, 7);
  }, [stockByCode, issueItems, homeRankFilter]);

  // ---- 화면 이동 ----
  const mainRef = useRef(null);
  const homeFeedRef = useRef(null);
  const stockFeedRef = useRef(null);
  const watchlistFeedRef = useRef(null);
  const toTop = () => mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  const pageChanger = (setPage, ref) => (page) => {
    setPage(page);
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    // 넓은 화면은 칸마다 따로 스크롤 → 목록이 든 칸도 맨 위로
    ref.current?.closest('.split-layout > *, .watchlist-2col-layout > *')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSwitchNav = (navKey) => {
    setActiveNav(navKey);
    if (navKey === 'home') setSelectedArticleId(null);
    toTop();
  };

  const navigateToStockDetail = (code, initialTab = 'summary', showFeedback = true) => {
    const st = stockByCode(code);
    setSelectedStockCode(code);
    setActiveNav('stock');
    setStockViewMode('detail');
    setStockTab(initialTab);
    setSelectedArticleId(null);
    toTop();
    if (showFeedback && st) triggerToast(`${st.name}(${st.code}) 종목 상세 화면으로 이동했습니다.`);
  };

  // 검색에서 글을 고르면 주인공 종목 화면의 뉴스·공시 탭으로 (relatedStocks 는 주인공 먼저)
  const openArticleFromSearch = (article) => {
    setSelectedStockCode(article.relatedStocks[0]?.code || selectedStockCode);
    setActiveNav('stock');
    setStockViewMode('detail');
    setStockTab('news');
    setSelectedArticleId(article.id);
    triggerToast(`선택한 ${article.isDisclosure ? '공시' : '뉴스'} 상세 분석으로 이동했습니다.`);
  };

  // 새로고침: 데이터 상태·이슈 순위·글 목록을 서버에서 다시 받음 (시각을 화면이 지어내지 않음)
  const handleRefreshData = () => {
    status.reload();
    issues.reload();
    feeds.reloadFeeds();
    triggerToast(`최신 데이터를 다시 불러왔습니다 (${nowTimeShort()})`);
  };

  // 종합 요약 다시 생성 (로그인 필요). AI 서버가 같은 종목은 10분에 1번만 새로 만들고, 그 사이엔 저장본을 돌려줌
  const handleRegenerateSummary = async () => {
    if (regenerating) return;
    if (!user) {
      requireLogin('AI 요약 다시 생성은 로그인이 필요합니다.');
      return;
    }
    const code = selectedStockCode;
    setRegenerating(true);
    try {
      const res = await stockApi.regenerate(code);
      setSummariesByStock((prev) => ({ ...prev, [code]: toUiSummary(res.summary) }));
      triggerToast(res.regenerated ? 'AI 요약을 새로 만들었습니다.' : '최근 10분 안에 만든 요약이 있어 그대로 보여 드립니다.');
    } catch (error) {
      console.error('요약 다시 생성 실패:', error);
      if (error?.status === 401) requireLogin(LOGIN_EXPIRED); // 게시판과 같은 안내 (2026-11-12)
      else triggerToast('AI 요약 다시 생성에 실패했습니다. 잠시 뒤 다시 시도해 주세요.');
    } finally {
      setRegenerating(false);
    }
  };

  const openAuth = (mode) => {
    setAuthMode(mode);
    setAuthError('');
    setShowAuthModal(true);
  };
  const handleLoggedIn = (id) => {
    setUser({ username: id });
    setShowAuthModal(false);
    setAuthError('');
    triggerToast(`${id}님, 로그인했습니다.`);
  };
  const handleLogout = () => {
    authApi.logout();
    localStorage.removeItem('snm_current_user');
    setUser(null);
    triggerToast('로그아웃되었습니다.');
  };

  const commentsProps = {
    stock: selectedStock,
    comments: commentsByStock[selectedStockCode] || [],
    user,
    tabKey: stockTab,
    onAdd: (content) => board.add(selectedStockCode, content),
    onDelete: (cid) => board.remove(selectedStockCode, cid),
    onToggleLike: (cid) => board.toggleLike(selectedStockCode, cid),
    onRequireLogin: requireLogin,
  };

  const detailSharedProps = {
    allStocks,
    allArticles,
    liveQuotes,
    showComments: true,
    preferredStockCode: selectedStockCode,
    commentsByStock,
    user,
    onAddCommentForStock: (code, content) => board.add(code || selectedStockCode, content),
    onDeleteCommentForStock: (code, cid) => board.remove(code || selectedStockCode, cid),
    onToggleLikeForStock: (code, cid) => board.toggleLike(code || selectedStockCode, cid),
    onRequireLogin: requireLogin,
    onNeedComments: loadComments,
    detailErrors,
    onRetryDetail: retryDetail,
  };

  // 세 화면이 같이 쓰는 값 (이름은 화면 파일이 받는 이름 그대로)
  const shared = {
    feedErrors: feeds.feedErrors,
    retryFeeds: feeds.reloadFeeds,
    articleDetails,
    detailSharedProps,
    feedBooted: feeds.feedBooted,
    navigateToStockDetail,
    selectedArticleId,
    setSelectedArticleId,
    ...filters,
  };

  return (
    <div className={`app-shell ${isDarkMode ? 'dark-mode' : ''}`}>
      <SideNav
        activeNav={activeNav}
        onSwitch={handleSwitchNav}
        collapsed={navCollapsed}
        onToggleCollapse={handleToggleNavCollapse}
        isDarkMode={isDarkMode}
        onToggleTheme={toggleTheme}
        lastUpdated={lastCollected}
        onShowGuide={() => setShowMethod(true)}
      />

      <div className="main-area">
        <header className="top-header">
          <div className="header-content">
            <div
              className="logo"
              onClick={() => handleSwitchNav('home')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') handleSwitchNav('home');
              }}
            >
              StockNews
            </div>

            <SearchBox
              allStocks={allStocks}
              liveQuotes={liveQuotes}
              addQuotes={addQuotes}
              rememberStocks={rememberStocks}
              isInWatchlist={isInWatchlist}
              onToggleWatchlist={handleToggleWatchlist}
              onSelectStock={(stock) => navigateToStockDetail(stock.code, 'summary')}
              onSelectArticle={openArticleFromSearch}
            />

            <div className="user-actions">
              <button
                type="button"
                className="live-sync-badge"
                title="마지막 수집 시각 · 누르면 새로 불러옴"
                aria-label="새로 불러오기"
                onClick={handleRefreshData}
              >
                <span className="live-dot" aria-hidden="true" />
                <span className="live-sync-text">수집</span>
                <span className="live-sync-sep">·</span>
                <span className="live-sync-time num">{lastCollected}</span>
                <Icon name="refresh" className="live-sync-icon" />
              </button>

              <button type="button" className="guide-link" onClick={() => setShowMethod(true)}>
                이용 안내
              </button>
              {user ? (
                <>
                  {/* 11/18: 이름을 누르면 내 정보 (회원탈퇴도 여기) */}
                  <button
                    type="button"
                    className="user-name user-name-link"
                    title="내 정보"
                    aria-current={activeNav === 'me' ? 'page' : undefined}
                    onClick={() => handleSwitchNav('me')}
                  >
                    {user.username}님
                  </button>
                  <button type="button" className="btn-outline" onClick={handleLogout}>
                    로그아웃
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="btn-outline" onClick={() => openAuth('login')}>
                    로그인
                  </button>
                  <button type="button" className="btn-primary" onClick={() => openAuth('signup')}>
                    회원가입
                  </button>
                </>
              )}
            </div>
          </div>
        </header>

        <main className="main-content" ref={mainRef}>
          {/* 11/18 추가: 서버에 닿지 않으면 위에 한 줄 (데이터 상태를 1분마다 묻는 것으로 알아냄) */}
          {isNetworkError(status.error) && (
            <div className="collect-stale-banner" role="alert">
              서버에 연결되지 않습니다. 지금 보이는 내용은 마지막으로 받은 것이고, 연결되면 1분 안에 다시 받아 옵니다.
            </div>
          )}
          {staleMin > 0 && (
            <div className="collect-stale-banner" role="alert">
              뉴스·공시 수집이 {staleMin >= 120 ? `${Math.floor(staleMin / 60)}시간` : `${staleMin}분`}째 멈춰 있습니다
              (마지막 수집 {lastCollected}). 지금 보이는 글과 요약은 그때까지의 내용입니다.
            </div>
          )}
          {activeNav === 'home' && (
            <HomeView
              {...shared}
              homeHitIds={feeds.homeHitIds}
              homeSearchPending={feeds.homeSearchPending}
              handleHomePageChange={pageChanger(pages.setHomePage, homeFeedRef)}
              handleRemoveWatchlist={watch.handleRemoveWatchlist}
              handleSwitchNav={handleSwitchNav}
              handleWatchAddSubmit={watch.handleWatchAddSubmit}
              watchAddCandidates={watch.watchAddCandidates}
              pickWatchCandidate={watch.pickWatchCandidate}
              isInWatchlist={isInWatchlist}
              homeFeedArticles={feeds.homeFeedArticles}
              homeSentimentCounts={feeds.homeSentimentCounts}
              homeTotal={feeds.homeTotal}
              homeHasMore={feeds.homeHasMore}
              homeLoadingMore={feeds.homeLoadingMore}
              loadMoreHome={feeds.loadMoreHome}
              homeFeedRef={homeFeedRef}
              homePage={pages.homePage}
              homeRankedStocks={homeRankedStocks}
              issueItems={issueItems}
              issueDay={issueDay}
              homeRankFilter={homeRankFilter}
              setActiveNav={setActiveNav}
              setAuthError={setAuthError}
              setAuthMode={setAuthMode}
              setHomePage={pages.setHomePage}
              setHomeRankFilter={setHomeRankFilter}
              setShowAuthModal={setShowAuthModal}
              setStockViewMode={setStockViewMode}
              setWatchAddQuery={watch.setWatchAddQuery}
              user={user}
              watchAddQuery={watch.watchAddQuery}
              watchlistStocks={watchlistStocks}
            />
          )}
          {activeNav === 'stock' && (
            <StockView
              {...shared}
              todayTitleOnly={loadedSummary?.newsSummary ? [] : todayTitleOnly}
              commentsProps={commentsProps}
              currentComments={commentsProps.comments}
              currentSummary={currentSummary}
              issueDay={issueDay}
              filteredStockList={filteredStockList}
              handleRegenerateSummary={handleRegenerateSummary}
              handleStockNewsPageChange={pageChanger(pages.setStockNewsPage, stockFeedRef)}
              handleToggleWatchlist={handleToggleWatchlist}
              isInWatchlist={isInWatchlist}
              mentionError={mentionError}
              onRetryStockPanels={retryStockPanels}
              mentionLoading={mentionLoading}
              regenerating={regenerating}
              renderQuickSwitch={() => (
                <QuickSwitch
                  selectedStock={selectedStock}
                  watchlistStocks={watchlistStocks}
                  isInWatchlist={isInWatchlist}
                  onSelect={(code, feedback) => navigateToStockDetail(code, stockTab, feedback)}
                  onManage={() => setShowWatchModal(true)}
                />
              )}
              selectedStock={selectedStock}
              selectedStockCode={selectedStockCode}
              setStockListMarket={setStockListMarket}
              setStockListQuery={setStockListQuery}
              setStockListSort={setStockListSort}
              setStockNewsPage={pages.setStockNewsPage}
              setStockTab={setStockTab}
              setStockViewMode={setStockViewMode}
              setTrendPeriod={setTrendPeriod}
              stockFeedArticles={stockFeedArticles}
              stockMore={{ has: feeds.stockHasMore, loading: feeds.stockLoadingMore, onLoad: feeds.loadMoreStock }}
              stockSentimentCounts={feeds.stockSentimentCounts}
              stockFeedRef={stockFeedRef}
              stockListMarket={stockListMarket}
              stockListQuery={stockListQuery}
              stockListSort={stockListSort}
              stockNewsPage={pages.stockNewsPage}
              stockTab={stockTab}
              stockViewMode={stockViewMode}
              summariesByStock={summariesByStock}
              todayCounts={todayCounts}
              trendPeriod={trendPeriod}
              trendSeries={mentionSeries}
            />
          )}
          {activeNav === 'watchlist' && (
            <WatchlistView
              {...shared}
              handleRemoveWatchlist={watch.handleRemoveWatchlist}
              handleWatchAddSubmit={watch.handleWatchAddSubmit}
              watchAddCandidates={watch.watchAddCandidates}
              pickWatchCandidate={watch.pickWatchCandidate}
              isInWatchlist={isInWatchlist}
              handleWatchlistPageChange={pageChanger(pages.setWatchlistArticlesPage, watchlistFeedRef)}
              setAuthError={setAuthError}
              setAuthMode={setAuthMode}
              setShowAuthModal={setShowAuthModal}
              setShowWatchModal={setShowWatchModal}
              setWatchAddQuery={watch.setWatchAddQuery}
              setWatchlistArticlesPage={pages.setWatchlistArticlesPage}
              user={user}
              watchAddQuery={watch.watchAddQuery}
              watchlistArticlesPage={pages.watchlistArticlesPage}
              watchlistFeedArticles={feeds.watchlistFeedArticles}
              watchMore={{ has: feeds.watchHasMore, loading: feeds.watchLoadingMore, onLoad: feeds.loadMoreWatch }}
              watchSentimentCounts={feeds.watchSentimentCounts}
              watchlistFeedRef={watchlistFeedRef}
              watchlistStocks={watchlistStocks}
            />
          )}

          {activeNav === 'me' && (
            <MyPageView
              user={user}
              onLogin={() => openAuth('login')}
              onLogout={() => {
                handleLogout();
                handleSwitchNav('home');
              }}
              onGoWatchlist={() => handleSwitchNav('watchlist')}
              onWithdrawn={() => {
                localStorage.removeItem('snm_current_user');
                setUser(null);
                handleSwitchNav('home');
                triggerToast('탈퇴했습니다. 그동안 이용해 주셔서 감사합니다.');
              }}
            />
          )}

          {/* 모든 화면 아래 안내 (멘토 피드백 11/09: 판단은 투자자, 화면은 보수적으로 정보만) */}
        </main>
      </div>

      {toast && (
        <div key={toast.id} className="toast-popup" role="status" aria-live="polite">
          {toast.text}
        </div>
      )}

      {showMethod && <Methodology onClose={() => setShowMethod(false)} lastCollected={lastCollected} staleMin={staleMin} />}

      {showWatchModal && (
        <WatchModal
          count={watchlistStocks.length}
          query={watch.watchAddQuery}
          setQuery={watch.setWatchAddQuery}
          candidates={watch.watchAddCandidates}
          isInWatchlist={isInWatchlist}
          onToggle={handleToggleWatchlist}
          onSubmit={watch.handleWatchAddSubmit}
          onClose={() => setShowWatchModal(false)}
        />
      )}

      {showAuthModal && (
        <AuthModal
          mode={authMode}
          setMode={setAuthMode}
          error={authError}
          setError={setAuthError}
          onClose={() => setShowAuthModal(false)}
          onLoggedIn={handleLoggedIn}
        />
      )}
    </div>
  );
}
