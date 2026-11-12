// src/pages/DashboardPageV7.jsx
import {
  useState,
  useMemo,
  useEffect,
  useRef,
  useCallback,
} from 'react';
import {
  stockApi,
  quoteApi,
  articleApi,
  watchlistApi,
  authApi,
  boardApi,
  statusApi,
  searchApi,
  tokenStore,
} from '../api';
import {
  toUiStock,
  toUiArticle,
  toUiSummary,
  toUiBoardComment,
  toDisplayTime,
  dayLabel,
  collectStaleMinutes,
} from '../api/adapters';
import { useApi } from '../hooks/useApi';
import {
  NAV_ITEMS,
  ARTICLE_PERIODS,
  ISSUE_LIMIT,
  PERIOD_PARAM,
} from '../components/dashboard/constants';
import {
  matchesSentiment,
  fetchNewsPages,
  serverChannel,
  serverSentiment,
  matchesChannel,
  isMainFor,
  sortArticles,
  formatRate,
  rateTone,
  nowTimeShort,
  sourceLabelOf,
} from '../components/dashboard/utils';
import { HomeView } from '../components/dashboard/HomeView';
import { StockView } from '../components/dashboard/StockView';
import { WatchlistView } from '../components/dashboard/WatchlistView';
import '../styles/dashboardV7.css';

export default function DashboardPageV7() {
  // 💡 [수정 포인트] 에러 방지를 위해 컴포넌트 최상단에 상태 변수들을 먼저 선언합니다.
  const [selectedStockCode, setSelectedStockCode] = useState('005930');
  const [activeNav, setActiveNav] = useState('home');
  const [stockViewMode, setStockViewMode] = useState('detail');
  const [stockTab, setStockTab] = useState('summary');
  const [searchQuery, setSearchQuery] = useState('');
  const [feedLocalQuery, setFeedLocalQuery] = useState('');
  const [homePage, setHomePage] = useState(1);
  const [stockNewsPage, setStockNewsPage] = useState(1);
  const [watchlistArticlesPage, setWatchlistArticlesPage] = useState(1);
  const [sentimentFilter, setSentimentFilter] = useState('ALL');
  const [channelFilter, setChannelFilter] = useState('ALL');
  const [articlePeriod, setArticlePeriod] = useState('ALL');
  // 관련도 % 대신 역할: "주인공인 글만" 거르기, 정렬은 최신순 / 주인공 먼저 (관련도 숫자는 역할을 못 가림, 11/10 측정)
  const [onlyMainRole, setOnlyMainRole] = useState(false);
  const [articleSort, setArticleSort] = useState('latest');
  const [onlyWatchlistArticles, setOnlyWatchlistArticles] = useState(false);
  const [expandedSummaryBox, setExpandedSummaryBox] = useState({ news: false });

  // 화면에 나온 종목 { 종목코드: 종목 } — 가짜 종목 목록 없이, API가 알려 준 종목만 모음
  // (이슈 순위·관심 종목·검색 결과·글의 연결 종목·종목 하나 조회). 값은 서버가 준 것만, 없으면 비워 둠
  const [knownStocks, setKnownStocks] = useState({});
  // onlyNew: 이름만 아는 종목(글의 연결 종목 등)은 처음 볼 때만 넣음 → 이슈 순위의 오늘 글 수를 덮지 않게
  const rememberStocks = useCallback((list, { onlyNew = false } = {}) => {
    if (!list?.length) return;
    setKnownStocks((prev) => {
      const next = { ...prev };
      list.forEach((st) => {
        if (!st?.code) return;
        const old = next[st.code];
        if (old && onlyNew) return;
        // 이미 아는 칸(오늘 글 수 등)은 새 값이 비어 있으면 그대로 둠
        next[st.code] = old
          ? Object.fromEntries(
            Object.entries({ ...old, ...st }).map(([k, v]) => [
              k,
              v === null || v === undefined || v === '' ? old[k] : v,
            ])
          )
          : { ...toUiStock({ stockCode: st.code, stockName: st.name }), ...st };
      });
      return next;
    });
  }, []);

  const [liveQuotes, setLiveQuotes] = useState({});

  const allStocks = useMemo(
    () =>
      Object.values(knownStocks).map((stock) => {
        const quote = liveQuotes[stock.code];
        const hasLive = quote && quote.price !== null && quote.price !== undefined;
        return {
          ...stock,
          price: hasLive ? quote.price : null,
          changeRate: hasLive ? quote.changeRate : null,
          changeAmount: hasLive ? quote.changeAmount : null,
        };
      }),
    [knownStocks, liveQuotes]
  );

  // 오늘의 이슈 종목 (뉴스 기준, 1분마다 다시). 홈 TOP 7 과 종목 탐색 기본 목록
  const issues = useApi(
    (signal) => stockApi.issues({ limit: ISSUE_LIMIT }, { signal }),
    [],
    { refreshMs: 60_000 }
  );
  const issueItems = useMemo(() => issues.data?.items || [], [issues.data]);
  // 순위를 센 날: "오늘" 또는 오늘 글이 없을 때 가장 최근 날 "11/10"
  const issueDay = dayLabel(issues.data?.date);
  // 현재가는 TOP 7 만 받음 (KIS 초당 호출 한도)
  const issueTopCodes = issueItems.slice(0, 7).map((it) => it.stockCode).join(',');
  useEffect(() => {
    rememberStocks(
      issueItems.map((it) => ({
        ...toUiStock(it),
        todayMatchedCount: it.articleCount,
        // 같은 소식 묶음을 1건으로 센 소식 수 (없는 서버면 null → 화면에 안 보임)
        todayEventCount: it.eventCount ?? null,
        // 오늘 공시 수 (2026-11-10: 순위 점수에서는 빠지고 배지로만). 없는 서버면 null → 안 보임
        todayDisclosureCount: it.disclosureCount ?? null,
        issueRank: it.rank,
        lastMatchedAt: toDisplayTime(it.lastPublishedAt) || '-',
        analysisReady: true,
      }))
    );
  }, [issueItems, rememberStocks]);

  // 종목 사전 기본 정보(이름·시장·업종)만 채움. 다른 칸(오늘 글 수 등)은 건드리지 않음
  const basicInfo = (item) => ({
    code: item.stockCode,
    name: item.stockName,
    market: item.market,
    sector: item.sector,
  });

  // 고른 종목의 시장·업종을 아직 모르면 종목 하나 조회로 받음 (글의 연결 종목은 이름만 알고 있음)
  const selectedKnown = knownStocks[selectedStockCode];
  useEffect(() => {
    if (!selectedStockCode || selectedKnown?.market) return undefined;
    const controller = new AbortController();
    stockApi
      .get(selectedStockCode, { signal: controller.signal })
      // 기본 정보만 넣음. 예전엔 처음 보는 종목이면 toUiStock(오늘 글 수 0 등 기본값 포함)을 넣었는데,
      // 이슈 순위가 먼저 와서 글 수를 채운 뒤 이 응답이 오면 0 으로 덮어씀 → 홈 TOP 7 에 "삼성전자 글 0건" (2026-11-10 QA)
      // 처음 보는 종목의 기본값은 rememberStocks 가 알아서 채움
      .then((res) => rememberStocks([basicInfo(res)]))
      .catch((err) => {
        if (err.name !== 'AbortError') console.error('종목 조회 실패:', err);
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStockCode, selectedKnown?.market, rememberStocks]);

  // 💡 selectedStock 변수 정의 (allStocks가 정의된 이후 안전하게 선언)
  const stockByCode = (code) => allStocks.find((s) => s.code === code);
  // 종목 정보를 받기 전에는 코드만 있는 빈 종목 (화면이 깨지지 않게, 값은 지어내지 않음)
  const selectedStock =
    stockByCode(selectedStockCode) ||
    toUiStock({ stockCode: selectedStockCode, stockName: selectedStockCode });

  const [allArticles, setAllArticles] = useState([]);
  const [feedBooted, setFeedBooted] = useState(false);
  // 받은 글을 기존 목록에 합침 (같은 글은 새 값으로). 홈·종목·관심 종목 화면이 같은 목록을 나눠 씀
  const mergeArticles = useCallback((articles) => {
    setAllArticles((prev) => {
      const merged = new Map(prev.map((article) => [String(article.id), article]));
      articles.forEach((article) => merged.set(String(article.id), article));
      return [...merged.values()];
    });
  }, []);
  // 새로고침 버튼을 누르면 1 씩 늘려 홈 글 목록을 다시 받음
  const [articlesTick, setArticlesTick] = useState(0);
  // 홈 글 목록은 홈 것만 따로 (공용 목록을 쓰면 종목 화면을 보고 온 뒤 홈 건수·순서가 바뀜, 2026-11-11). 공용 목록은 글 찾기용
  const [homeArticles, setHomeArticles] = useState([]);
  // 홈 검색어의 서버 검색 결과 { q, articles } (받아 둔 최근 글 밖의 글도 찾게). 검색어가 없으면 null
  const [homeHits, setHomeHits] = useState(null);
  // 화면별 글 목록 조회 실패 { home, stock, watchlist } → 빈 목록 대신 "불러오지 못했습니다 · 다시 시도"
  const [feedErrors, setFeedErrors] = useState({});
  const markFeed = useCallback((name, failed) => {
    setFeedErrors((prev) => (Boolean(prev[name]) === failed ? prev : { ...prev, [name]: failed }));
  }, []);
  const retryFeeds = useCallback(() => setArticlesTick((t) => t + 1), []);
  // 글 상세(연결 이유·근거) 조회 실패 { 글 번호: true } → 상세에 "불러오지 못했습니다 · 다시 시도" (#6, 2026-11-12)
  const [detailErrors, setDetailErrors] = useState({});
  const [detailRetryTick, setDetailRetryTick] = useState(0);
  const markDetail = useCallback((id, failed) => {
    setDetailErrors((prev) => (Boolean(prev[id]) === failed ? prev : { ...prev, [id]: failed }));
  }, []);
  const retryDetail = useCallback(() => setDetailRetryTick((t) => t + 1), []);
  // 종목 요약·언급량 조회 실패 시 다시 받기 (둘 다 다시 부름)
  const [stockRetryTick, setStockRetryTick] = useState(0);
  const retryStockPanels = useCallback(() => setStockRetryTick((t) => t + 1), []);
  // 감성 칩은 서버에서 거른 글을 받음 (받아 둔 최근 글 안에서만 거르면 몇 건 안 보임). 판단 보류는 서버 조건이 없어 받은 글 안에서만
  const sentimentParam = serverSentiment(sentimentFilter);
  // 뉴스·공시 버튼도 서버에서 거름 (뉴스만 고르면 뉴스 100건). 전체일 때만 뉴스가 찰 때까지 여러 쪽을 받음
  const channelParam = serverChannel(channelFilter);

  useEffect(() => {
    const controller = new AbortController();
    fetchNewsPages(
      (page, size) =>
        articleApi.list(
          { source: 'NEWS', page, size, sentiment: sentimentParam, channel: channelParam },
          { signal: controller.signal }
        ),
      { maxPages: channelParam ? 1 : 3 }
    )
      .then((items) => {
        const articles = items.map(toUiArticle);
        setHomeArticles(articles);
        mergeArticles(articles);
        markFeed('home', false);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          console.error('뉴스 API 조회 실패:', err);
          markFeed('home', true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setFeedBooted(true);
        }
      });
    return () => controller.abort();
  }, [articlesTick, sentimentParam, channelParam, mergeArticles, markFeed]);

  // 홈 검색: 글자 칠 때마다 부르지 않게 0.3초 기다렸다가 서버에서 찾음 (제목·요약·키워드). 서버 검색어는 50자까지
  const homeQuery = feedLocalQuery.trim().slice(0, 50);
  useEffect(() => {
    if (!homeQuery) {
      setHomeHits(null);
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      articleApi
        .list(
          { source: 'NEWS', page: 1, size: 100, q: homeQuery, sentiment: sentimentParam, channel: channelParam },
          { signal: controller.signal }
        )
        .then((res) => {
          const articles = (res.items || []).map(toUiArticle);
          setHomeHits({ q: homeQuery, articles });
          mergeArticles(articles);
          markFeed('home', false);
        })
        .catch((err) => {
          if (err.name !== 'AbortError') {
            console.error('뉴스 검색 실패:', err);
            setHomeHits({ q: homeQuery, articles: [] });
            markFeed('home', true);
          }
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [homeQuery, sentimentParam, channelParam, articlesTick, mergeArticles, markFeed]);
  const homeSearchPending = Boolean(homeQuery) && homeHits?.q !== homeQuery;
  const homeHitIds = useMemo(() => new Set((homeHits?.articles || []).map((art) => art.id)), [homeHits]);
  const homePool = useMemo(() => {
    const byId = new Map(homeArticles.map((art) => [art.id, art]));
    (homeHits?.articles || []).forEach((art) => byId.set(art.id, art));
    return [...byId.values()];
  }, [homeArticles, homeHits]);

  // 글에 연결된 종목도 이름을 알게 됨 → 종목 칩을 눌렀을 때 바로 이름이 보임
  useEffect(() => {
    rememberStocks(
      allArticles.flatMap((art) =>
        (art.relatedStocks || []).map((r) => toUiStock({ stockCode: r.code, stockName: r.name }))
      ),
      { onlyNew: true }
    );
  }, [allArticles, rememberStocks]);

  const [navCollapsed, setNavCollapsed] = useState(() => {
    try {
      return localStorage.getItem('snm_nav_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const [stockListQuery, setStockListQuery] = useState('');
  const [stockListMarket, setStockListMarket] = useState('ALL');
  const [stockListSort, setStockListSort] = useState('issue');

  const [watchlistCodes, setWatchlistCodes] = useState([]);

  useEffect(() => {
    // 고른 종목·관심 종목·이슈 TOP 7 의 현재가 (시세가 꺼진 서버면 503 → 그냥 비워 둠)
    const codes = [
      ...new Set([selectedStockCode, ...watchlistCodes, ...issueTopCodes.split(',')].filter(Boolean)),
    ];
    let cancelled = false;

    Promise.allSettled(
      codes.map((code) => quoteApi.get(code))
    ).then((results) => {
      if (cancelled) return;
      const quotes = {};
      results.forEach((result, index) => {
        if (result.status === 'fulfilled' && result.value?.price != null) {
          quotes[codes[index]] = result.value;
        }
      });
      setLiveQuotes((prev) => ({ ...prev, ...quotes }));
    });

    return () => {
      cancelled = true;
    };
  }, [selectedStockCode, watchlistCodes, issueTopCodes]);

  const [selectedArticleId, setSelectedArticleId] = useState(null);
  const [articleDetails, setArticleDetails] = useState({});

  useEffect(() => {
    if (!selectedArticleId) return;
    const article =
      articleDetails[selectedArticleId] ||
      allArticles.find((a) => String(a.id) === String(selectedArticleId));
    if (!article) return;

    const codes = [
      ...new Set(
        (article.relatedStocks || [])
          .map((stock) => stock.code)
          .filter(Boolean)
      ),
    ];
    const missingCodes = codes.filter((code) => !liveQuotes[code]);
    if (missingCodes.length === 0) return;

    let cancelled = false;
    Promise.allSettled(
      missingCodes.map((code) => quoteApi.get(code))
    ).then((results) => {
      if (cancelled) return;
      const quotes = {};
      results.forEach((result, index) => {
        if (result.status === 'fulfilled' && result.value?.price != null) {
          quotes[missingCodes[index]] = result.value;
        }
      });
      if (Object.keys(quotes).length > 0) {
        setLiveQuotes((prev) => ({ ...prev, ...quotes }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [selectedArticleId, articleDetails, allArticles, liveQuotes]);

  useEffect(() => {
    if (!selectedArticleId) return undefined;
    const controller = new AbortController();
    articleApi
      .get(selectedArticleId, { signal: controller.signal })
      .then((data) => {
        setArticleDetails((prev) => ({
          ...prev,
          [selectedArticleId]: toUiArticle(data),
        }));
        markDetail(selectedArticleId, false);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          console.error('뉴스 상세 API 조회 실패:', err);
          markDetail(selectedArticleId, true);
        }
      });
    return () => controller.abort();
  }, [selectedArticleId, detailRetryTick, markDetail]);

  const [homeRankFilter, setHomeRankFilter] = useState('issue');
  const [watchAddQuery, setWatchAddQuery] = useState('');
  const [showWatchModal, setShowWatchModal] = useState(false);
  const [searchPeriod, setSearchPeriod] = useState('ALL');
  const [showAutocomplete, setShowAutocomplete] = useState(false);
  const [trendPeriod, setTrendPeriod] = useState('today');

  const [mentionSeries, setMentionSeries] = useState([]);
  const [mentionLoading, setMentionLoading] = useState(false);
  const [mentionError, setMentionError] = useState(false);

  useEffect(() => {
    if (!selectedStockCode) return undefined;
    const controller = new AbortController();
    setMentionSeries([]);
    setMentionLoading(true);
    setMentionError(false);

    stockApi.mentions(selectedStockCode, trendPeriod, {
      signal: controller.signal,
    })
      .then((res) => {
        if (controller.signal.aborted) return;
        const series = (res.items || []).map((item) => ({
          label:
            trendPeriod === 'today'
              ? item.time.slice(11, 16)
              : item.time.slice(5, 10),
          news: Number(item.newsCount || 0),
          // SNS는 1차에서 모으지 않음(#93). 예전에 모은 SNS가 남아 있어도 그리지 않음
          sns: 0,
        }));
        setMentionSeries(series);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        console.error('언급량 API 조회 실패:', err);
        setMentionError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setMentionLoading(false);
        }
      });

    return () => controller.abort();
  }, [selectedStockCode, trendPeriod, stockRetryTick]);

  const [isFilterExpanded, setIsFilterExpanded] = useState(false);

  // [V4] 다크 모드 / 라이트 모드 상태 관리 (localStorage 및 시스템 선호도 연동)
  const [isDarkMode, setIsDarkMode] = useState(() => {
    try {
      const saved = localStorage.getItem('theme_mode');
      if (saved) return saved === 'dark';
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });

  const toggleTheme = () => {
    setIsDarkMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('theme_mode', next ? 'dark' : 'light');
      } catch { }
      return next;
    });
  };
  const homeFeedRef = useRef(null);
  const stockFeedRef = useRef(null);
  const watchlistFeedRef = useRef(null);

  const [findIdEmail, setFindIdEmail] = useState('');
  const [findPwUsername, setFindPwUsername] = useState('');
  const [findPwEmail, setFindPwEmail] = useState('');

  // 데이터 상태: 마지막 뉴스·SNS 수집, 요약 시각 (GET /api/status, 1분마다)
  const status = useApi((signal) => statusApi.get({ signal }), [], { refreshMs: 60_000 });
  // 수집기가 멈추면 아무도 모르던 문제(#8): 마지막 성공 수집이 15분 넘게 지나면 화면 위에 경고 (1분마다 다시 봄)
  const staleMin = collectStaleMinutes(status.data?.lastSuccessAt);
  const sysStatus = {
    lastUpdated: {
      quote: toDisplayTime(status.data?.lastSuccessAt) || '-',
      newsSns: toDisplayTime(status.data?.newsCollectedAt) || '-',
      summary: toDisplayTime(status.data?.summaryGeneratedAt) || '-',
    },
  };

  // 종목 종합 요약·감성 비율 { 종목코드: 화면 요약 } (GET /api/stocks/{code}/summary)
  const [summariesByStock, setSummariesByStock] = useState({});
  // 요약 조회 실패 { 종목코드: true } → "요약 없음"과 구별해 "불러오지 못했습니다"
  const [summaryErrors, setSummaryErrors] = useState({});
  const [regenerating, setRegenerating] = useState(false);
  useEffect(() => {
    if (!selectedStockCode) return undefined;
    const controller = new AbortController();
    stockApi
      .summary(selectedStockCode, { source: 'NEWS' }, { signal: controller.signal })
      .then((res) => {
        setSummariesByStock((prev) => ({ ...prev, [selectedStockCode]: toUiSummary(res) }));
        setSummaryErrors((prev) => ({ ...prev, [selectedStockCode]: false }));
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          console.error('종목 요약 조회 실패:', err);
          setSummaryErrors((prev) => ({ ...prev, [selectedStockCode]: true }));
        }
      });
    return () => controller.abort();
  }, [selectedStockCode, stockRetryTick]);

  const [user, setUser] = useState(null);
  useEffect(() => {
    // 저장된 로그인 토큰이 없으면 물어볼 필요가 없음 (로그인 전 401 요청 방지)
    if (!tokenStore.get()) return undefined;
    let cancelled = false;
    authApi.me()
      .then((res) => {
        if (cancelled) return;
        const username = res?.loginId ?? res?.username;
        if (username) {
          setUser({ username });
        }
      })
      .catch(() => {
        if (!cancelled) {
          authApi.logout();
          localStorage.removeItem('snm_current_user');
          setUser(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({
    username: '',
    password: '',
    passwordConfirm: '',
  });
  const [authError, setAuthError] = useState('');
  const [toast, setToast] = useState(null);

  // 종목별 토론 의견 { 종목코드: [의견] } (게시판 API). 화면은 댓글형, 서버는 게시판: 의견 하나 = 게시판 글 하나
  const [commentsByStock, setCommentsByStock] = useState({});
  const loadComments = useCallback((code) => {
    if (!code) return;
    boardApi
      .posts(code, { size: 50 })
      .then((res) =>
        setCommentsByStock((prev) => ({
          ...prev,
          [code]: (res.items || []).map((it) => toUiBoardComment(it, code)),
        }))
      )
      .catch(() => setCommentsByStock((prev) => ({ ...prev, [code]: prev[code] || [] })));
  }, []);
  useEffect(() => {
    loadComments(selectedStockCode);
  }, [selectedStockCode, loadComments]);

  const mainRef = useRef(null);
  const triggerToast = (msg) => setToast({ id: Date.now(), text: msg });

  useEffect(() => {
    setHomePage(1);
  }, [
    sentimentFilter,
    channelFilter,
    articlePeriod,
    onlyWatchlistArticles,
    feedLocalQuery,
  ]);

  // 💡 [에러 수정된 useEffect] 이제 selectedStock이 위쪽에 선언되었으므로 정상 작동합니다.
  useEffect(() => {
    setStockNewsPage(1);
  }, [
    sentimentFilter,
    channelFilter,
    articlePeriod,
    onlyMainRole,
    articleSort,
    selectedStock?.code,
    stockTab,
  ]);

  const watchlistStocks = useMemo(
    () => watchlistCodes.map(stockByCode).filter(Boolean),
    [watchlistCodes, allStocks]
  );

  useEffect(() => {
    setWatchlistArticlesPage(1);
  }, [
    sentimentFilter,
    channelFilter,
    articlePeriod,
    onlyMainRole,
    articleSort,
    watchlistStocks.length,
  ]);

  const handleHomePageChange = (page) => {
    setHomePage(page);
    if (homeFeedRef.current) {
      homeFeedRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleStockNewsPageChange = (page) => {
    setStockNewsPage(page);
    if (stockFeedRef.current) {
      stockFeedRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleWatchlistPageChange = (page) => {
    setWatchlistArticlesPage(page);
    if (watchlistFeedRef.current) {
      watchlistFeedRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleFindIdSubmit = (e) => {
    e.preventDefault();
    const email = findIdEmail.trim();
    if (!email) {
      setAuthError('이메일을 입력해 주세요.');
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      setAuthError('올바른 이메일 형식을 입력해 주세요.');
      return;
    }
    setAuthError('');
    triggerToast('ℹ️ 아이디 찾기는 현재 준비 중인 기능입니다.');
  };

  const handleFindPwSubmit = (e) => {
    e.preventDefault();
    const username = findPwUsername.trim();
    const email = findPwEmail.trim();
    if (!username) {
      setAuthError('아이디를 입력해 주세요.');
      return;
    }
    if (!email) {
      setAuthError('이메일을 입력해 주세요.');
      return;
    }
    setAuthError('');
    triggerToast('ℹ️ 비밀번호 재설정 링크 발송은 현재 준비 중인 기능입니다.');
  };

  useEffect(() => {
    if (!user) {
      setWatchlistCodes([]);
      return;
    }
    let cancelled = false;
    watchlistApi.list()
      .then((res) => {
        if (cancelled) return;
        const items = res.items || [];
        rememberStocks(
          items.map((it) => ({
            ...toUiStock(it),
            todayMatchedCount: it.todayArticleCount,
            todayArticleCount: it.todayArticleCount,
            lastMatchedAt: toDisplayTime(it.lastMatchedAt) || '-',
          }))
        );
        setWatchlistCodes(items.map((item) => item.stockCode));
      })
      .catch((error) => {
        if (cancelled) return;
        console.error('관심 종목 목록 조회 실패:', error);
        triggerToast('관심 종목 목록을 불러오지 못했습니다.');
      });
    return () => {
      cancelled = true;
    };
  }, [user, rememberStocks]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  const handleToggleNavCollapse = () => {
    setNavCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('snm_nav_collapsed', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleSwitchNav = (navKey) => {
    setActiveNav(navKey);
    if (navKey === 'home') {
      setSelectedArticleId(null);
    }
    mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (!showAuthModal && !showAutocomplete && !showWatchModal) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setShowAuthModal(false);
        setShowAutocomplete(false);
        setShowWatchModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showAuthModal, showAutocomplete, showWatchModal]);

  const isInWatchlist = (code) => watchlistCodes.includes(code);

  const navigateToStockDetail = (code, initialTab = 'summary', showFeedback = true) => {
    const st = stockByCode(code);
    setSelectedStockCode(code);
    setActiveNav('stock');
    setStockViewMode('detail');
    setStockTab(initialTab);
    setSelectedArticleId(null);
    mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    if (showFeedback && st) {
      triggerToast(`📊 ${st.name}(${st.code}) 종목 상세 화면으로 이동했습니다.`);
    }
  };

  const matchStockByQuery = (stock, q) =>
    stock.name.toLowerCase().includes(q) ||
    stock.code.includes(q) ||
    stock.aliases.some((al) => al.toLowerCase().includes(q)) ||
    stock.themes.some((th) => th.toLowerCase().includes(q));

  const [remoteStockResult, setRemoteStockResult] = useState(null);
  const requestedSearchQuotes = useRef(new Set());

  useEffect(() => {
    if (!remoteStockResult?.items?.length) return;
    const codes = remoteStockResult.items
      .map((item) => item.stockCode)
      .filter((code) => {
        if (liveQuotes[code] || requestedSearchQuotes.current.has(code)) {
          return false;
        }
        requestedSearchQuotes.current.add(code);
        return true;
      });

    if (codes.length === 0) return;
    let cancelled = false;

    Promise.allSettled(
      codes.map((code) => quoteApi.get(code))
    ).then((results) => {
      if (cancelled) return;
      const quotes = {};
      results.forEach((result, index) => {
        const code = codes[index];
        if (result.status === 'fulfilled' && result.value?.price != null) {
          quotes[code] = result.value;
        } else {
          requestedSearchQuotes.current.delete(code);
        }
      });
      if (Object.keys(quotes).length > 0) {
        setLiveQuotes((prev) => ({ ...prev, ...quotes }));
      }
    });

    return () => {
      cancelled = true;
      codes.forEach((code) => requestedSearchQuotes.current.delete(code));
    };
  }, [remoteStockResult, liveQuotes]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) return undefined;
    const controller = new AbortController();
    // 통합 검색 API 한 번으로 종목(이름·코드·별칭·테마) 5개 + 글(제목·요약·키워드) 5개
    const timer = setTimeout(() => {
      searchApi
        .all(
          q,
          {
            period: PERIOD_PARAM[searchPeriod],
            // SNS는 1차에서 모으지 않음(#93) → 글은 뉴스·공시만
            source: 'NEWS',
            size: 5,
          },
          { signal: controller.signal }
        )
        .then((res) => {
          rememberStocks((res.stocks?.items || []).map(basicInfo));
          setRemoteStockResult({
            q,
            period: searchPeriod,
            items: res.stocks?.items || [],
            articles: (res.articles?.items || []).map(toUiArticle),
          });
        })
        .catch((err) => {
          if (err.name !== 'AbortError') setRemoteStockResult(null);
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, searchPeriod]);

  const integratedSearchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { matchedStocks: [], matchedArticles: [] };

    const remote =
      remoteStockResult && remoteStockResult.q.toLowerCase() === q ? remoteStockResult.items : null;

    const matchedStocks = remote
      ? remote.map((item) => {
        const stock =
          allStocks.find((st) => st.code === item.stockCode) ||
          toUiStock(item);
        const quote = liveQuotes[item.stockCode];
        return quote
          ? {
            ...stock,
            price: quote.price,
            changeRate: quote.changeRate,
            changeAmount: quote.changeAmount,
          }
          : stock;
      })
      : allStocks.filter((st) => matchStockByQuery(st, q)).slice(0, 5);

    // 글은 서버 검색 결과 (전체 글 대상). 검색어·기간·출처가 바뀐 직후 응답 전에는 비워 둠
    const remoteFresh = remote && remoteStockResult.period === searchPeriod;
    const matchedArticles = remoteFresh ? remoteStockResult.articles : [];

    return { matchedStocks, matchedArticles };
  }, [searchQuery, searchPeriod, allStocks, remoteStockResult, liveQuotes]);

  // 관심 종목 추가 후보: 검색어가 있으면 종목 검색 API, 없으면 오늘의 이슈 종목
  const watchAddSearch = useApi(
    (signal) => stockApi.search(watchAddQuery.trim(), { size: 8 }, { signal }),
    [watchAddQuery],
    { enabled: Boolean(watchAddQuery.trim()) }
  );
  const watchAddCandidates = useMemo(() => {
    if (!watchAddQuery.trim()) {
      return issueItems.slice(0, 8).map((it) => stockByCode(it.stockCode) || toUiStock(it));
    }
    return (watchAddSearch.data?.items || []).map(
      (it) => stockByCode(it.stockCode) || toUiStock(it)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchAddQuery, watchAddSearch.data, issueItems, allStocks]);

  // 서버 요약을 화면 칸으로. 아직 받기 전이거나 오늘 요약이 없으면 "준비 중"을 그대로 알림 (요약을 지어내지 않음)
  const loadedSummary = summariesByStock[selectedStockCode];
  // SNS 반응 요약은 1차 화면에서 뺌(#93) → 뉴스 요약이 있어야 "준비됨"
  const currentSummary = loadedSummary?.newsSummary
    ? {
      ...loadedSummary,
      headline: `${selectedStock.name} ${loadedSummary.dayLabel === '오늘' ? '오늘의' : loadedSummary.dayLabel} AI 종합 요약`,
      summary: loadedSummary.newsSummary,
    }
    : summaryErrors[selectedStockCode] && !loadedSummary
    ? {
      updatedAt: '-',
      dayLabel: '오늘',
      failed: true,
      headline: `${selectedStock.name} AI 요약을 불러오지 못했습니다`,
      summary: '서버 연결을 확인한 뒤 다시 시도해 주세요.',
      newsSummary: '',
      snsSummary: '',
      sentimentRatio: null,
      sentimentByEvent: null,
      sentimentByEventCount: 0,
    }
    : {
      updatedAt: '-',
      dayLabel: loadedSummary?.dayLabel ?? '오늘',
      headline: loadedSummary ? `${selectedStock.name} 오늘 AI 요약 없음` : `${selectedStock.name} AI 요약 불러오는 중`,
      // "준비 중"이라고만 쓰면 영영 안 생기는 종목도 기다리게 됨 (2026-11-10 QA: 오늘 뉴스 종목 110개 중 22개는
      // AI 활용 금지 언론사 기사만 있어 요약이 생기지 않음) → 언제 생기고 왜 없을 수 있는지 알려 줌
      summary: loadedSummary
        ? '종목 요약은 1시간마다 만듭니다. AI 활용을 금지한 언론사 기사와 공시는 요약에 쓰지 않아서, 그런 글만 있는 종목은 요약이 없을 수 있습니다.'
        : 'AI 요약을 불러오는 중입니다.',
      newsSummary: '',
      snsSummary: '',
      sentimentRatio: loadedSummary?.sentimentRatio ?? null,
      sentimentByEvent: loadedSummary?.sentimentByEvent ?? null,
      sentimentByEventCount: loadedSummary?.sentimentByEventCount ?? 0,
    };

  const trendSeries = mentionSeries;

  // 오늘 뉴스·SNS 글 수: 언급량 API(오늘, 1시간 단위)를 더함. 그래프 기간을 바꿔도 이 숫자는 오늘 기준
  const todayMentions = useApi(
    (signal) => stockApi.mentions(selectedStockCode, 'today', { signal }),
    [selectedStockCode],
    { enabled: Boolean(selectedStockCode) }
  );
  const todayCounts = useMemo(
    () =>
      (todayMentions.data?.items || []).reduce(
        (acc, pt) => ({
          news: acc.news + Number(pt.newsCount || 0),
          sns: acc.sns + Number(pt.snsCount || 0),
        }),
        { news: 0, sns: 0 }
      ),
    [todayMentions.data]
  );

  // 홈: 뉴스·공시 최신순 (SNS 글은 1차 화면에서 뺌)
  const homeFeedArticles = useMemo(
    () =>
      sortArticles(
        homePool
          .filter((art) => art.sourceType !== 'SNS')
          .filter((art) => matchesChannel(art, channelFilter))
          .filter((art) => matchesSentiment(art, sentimentFilter))
          .filter((art) => {
            if (!onlyWatchlistArticles) return true;
            return art.relatedStocks.some((r) => watchlistCodes.includes(r.code));
          })
          .filter((art) => articlePeriod === 'ALL' || art.daysAgo <= Number(articlePeriod)),
        'latest',
        []
      ),
    [homePool, channelFilter, sentimentFilter, onlyWatchlistArticles, watchlistCodes, articlePeriod]
  );

  useEffect(() => {
    if (activeNav !== 'stock' || stockViewMode !== 'detail' || stockTab !== 'news') {
      return undefined;
    }

    const controller = new AbortController();
    // 이 종목의 뉴스·공시 최근 100건 (API 한 번에 받을 수 있는 최대) → 공용 글 목록에 합침
    articleApi
      .list(
        { stockCode: selectedStockCode, source: 'NEWS', page: 1, size: 100, sentiment: sentimentParam },
        { signal: controller.signal }
      )
      .then((res) => {
        mergeArticles((res.items || []).map(toUiArticle));
        markFeed('stock', false);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          console.error('종목별 뉴스 조회 실패:', err);
          markFeed('stock', true);
        }
      });

    return () => controller.abort();
  }, [activeNav, stockViewMode, stockTab, selectedStockCode, sentimentParam, articlesTick, mergeArticles, markFeed]);

  // 종목 화면 뉴스·공시: "이 종목이 주인공인 글만", 정렬은 최신순 / 주인공 먼저
  const stockFeedArticles = useMemo(
    () =>
      sortArticles(
        allArticles
          .filter((art) => art.sourceType !== 'SNS')
          .filter((art) => art.relatedStocks.some((r) => r.code === selectedStockCode))
          .filter((art) => matchesSentiment(art, sentimentFilter))
          .filter((art) => articlePeriod === 'ALL' || art.daysAgo <= Number(articlePeriod))
          .filter((art) => !onlyMainRole || isMainFor(art, [selectedStockCode])),
        articleSort,
        [selectedStockCode]
      ),
    [allArticles, selectedStockCode, sentimentFilter, articlePeriod, onlyMainRole, articleSort]
  );

  // 종목 화면 뉴스·공시 탭은 글을 고르기 전에도 첫 글을 오른쪽에 보여 줌 → 그 글의 상세(연결 이유·근거 문장)도 받음
  const defaultStockArticleId =
    activeNav === 'stock' && stockViewMode === 'detail' && stockTab === 'news' && !selectedArticleId
      ? stockFeedArticles[0]?.id || null
      : null;
  const defaultStockArticleLoaded = Boolean(defaultStockArticleId && articleDetails[defaultStockArticleId]);
  useEffect(() => {
    if (!defaultStockArticleId || defaultStockArticleLoaded) return undefined;
    const controller = new AbortController();
    articleApi
      .get(defaultStockArticleId, { signal: controller.signal })
      .then((data) => {
        setArticleDetails((prev) => ({ ...prev, [defaultStockArticleId]: toUiArticle(data) }));
        markDetail(defaultStockArticleId, false);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          console.error('뉴스 상세 API 조회 실패:', err);
          markDetail(defaultStockArticleId, true);
        }
      });
    return () => controller.abort();
  }, [defaultStockArticleId, defaultStockArticleLoaded, detailRetryTick, markDetail]);

  // 관심 종목 화면: 관심 종목 글 모아 보기 API (최근 100건) → 공용 글 목록에 합침
  useEffect(() => {
    if (activeNav !== 'watchlist' || !user || watchlistCodes.length === 0) return undefined;
    const controller = new AbortController();
    watchlistApi
      .articles(
        { source: 'NEWS', page: 1, size: 100, sentiment: sentimentParam, channel: channelParam },
        { signal: controller.signal }
      )
      .then((res) => {
        mergeArticles((res.items || []).map(toUiArticle));
        markFeed('watchlist', false);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          console.error('관심 종목 글 조회 실패:', err);
          markFeed('watchlist', true);
        }
      });
    return () => controller.abort();
  }, [activeNav, user, watchlistCodes, sentimentParam, channelParam, articlesTick, mergeArticles, markFeed]);

  // 관심 종목 화면: "관심 종목이 주인공인 글만", 정렬은 최신순 / 주인공 먼저
  const watchlistFeedArticles = useMemo(
    () =>
      sortArticles(
        allArticles
          .filter((art) => art.sourceType !== 'SNS')
          .filter((art) => art.relatedStocks.some((r) => watchlistCodes.includes(r.code)))
          .filter((art) => matchesChannel(art, channelFilter))
          .filter((art) => matchesSentiment(art, sentimentFilter))
          .filter((art) => articlePeriod === 'ALL' || art.daysAgo <= Number(articlePeriod))
          .filter((art) => !onlyMainRole || isMainFor(art, watchlistCodes)),
        articleSort,
        watchlistCodes
      ),
    [allArticles, watchlistCodes, channelFilter, sentimentFilter, articlePeriod, onlyMainRole, articleSort]
  );

  // 종목 탐색: 검색어가 있으면 종목 검색 API(2,655종목 전체), 없으면 오늘의 이슈 종목
  const stockListSearch = useApi(
    (signal) => stockApi.search(stockListQuery.trim(), { size: 30 }, { signal }),
    [stockListQuery],
    { enabled: Boolean(stockListQuery.trim()) }
  );
  useEffect(() => {
    rememberStocks((stockListSearch.data?.items || []).map(toUiStock), { onlyNew: true });
  }, [stockListSearch.data, rememberStocks]);

  const filteredStockList = useMemo(() => {
    const q = stockListQuery.trim();
    const codes = q
      ? (stockListSearch.data?.items || []).map((it) => it.stockCode)
      : issueItems.map((it) => it.stockCode);
    return codes
      .map(stockByCode)
      .filter(Boolean)
      .filter((st) => (stockListMarket === 'ALL' ? true : st.market === stockListMarket))
      .sort((a, b) => {
        if (stockListSort === 'up') return (b.changeRate ?? -999) - (a.changeRate ?? -999);
        if (stockListSort === 'down') return (a.changeRate ?? 999) - (b.changeRate ?? 999);
        if (stockListSort === 'name') return a.name.localeCompare(b.name, 'ko');
        return (b.todayMatchedCount || 0) - (a.todayMatchedCount || 0);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allStocks, stockListQuery, stockListSearch.data, issueItems, stockListMarket, stockListSort]);

  // 홈 오늘의 이슈 종목 TOP 7 (서버 순위). 급상승·급하락은 그중 현재가를 받은 종목을 등락률로 다시 정렬
  const homeRankedStocks = useMemo(() => {
    const list = issueItems.map((it) => stockByCode(it.stockCode)).filter(Boolean);
    if (homeRankFilter === 'up') {
      return list.sort((a, b) => (b.changeRate ?? -999) - (a.changeRate ?? -999)).slice(0, 7);
    }
    if (homeRankFilter === 'down') {
      return list.sort((a, b) => (a.changeRate ?? 999) - (b.changeRate ?? 999)).slice(0, 7);
    }
    return list.slice(0, 7);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allStocks, issueItems, homeRankFilter]);

  const currentComments = commentsByStock[selectedStockCode] || [];

  const LOGIN_EXPIRED = '🔒 로그인이 만료되었습니다. 다시 로그인해 주세요.';
  const requireLogin = (msg) => {
    triggerToast(msg);
    setAuthMode('login');
    setAuthError(msg);
    setShowAuthModal(true);
  };

  // 새로고침: 데이터 상태·이슈 순위·글 목록을 서버에서 다시 받음 (시각을 화면이 지어내지 않음)
  const handleRefreshData = () => {
    status.reload();
    issues.reload();
    setArticlesTick((t) => t + 1);
    triggerToast(`🔄 최신 데이터를 다시 불러왔습니다 (${nowTimeShort()})`);
  };

  // 종합 요약 다시 생성 (로그인 필요). AI 서버가 같은 종목은 10분에 1번만 새로 만들고, 그 사이엔 저장본을 돌려줌
  const handleRegenerateSummary = async () => {
    if (regenerating) return;
    if (!user) {
      requireLogin('🔒 AI 요약 다시 생성은 로그인이 필요합니다.');
      return;
    }
    const code = selectedStockCode;
    setRegenerating(true);
    try {
      const res = await stockApi.regenerate(code);
      setSummariesByStock((prev) => ({ ...prev, [code]: toUiSummary(res.summary) }));
      triggerToast(
        res.regenerated
          ? '🤖 AI 요약을 새로 만들었습니다.'
          : 'ℹ️ 최근 10분 안에 만든 요약이 있어 그대로 보여 드립니다.'
      );
    } catch (error) {
      console.error('요약 다시 생성 실패:', error);
      if (error?.status === 401) return requireLogin(LOGIN_EXPIRED);   // 게시판과 같은 안내 (2026-11-12)
      triggerToast('AI 요약 다시 생성에 실패했습니다. 잠시 뒤 다시 시도해 주세요.');
    } finally {
      setRegenerating(false);
    }
  };

  const handleAddWatchlist = async (code, candidate = null) => {
    if (!user) {
      requireLogin('관심종목 추가는 로그인이 필요합니다.');
      return false;
    }
    const stock = stockByCode(code) || candidate;
    if (!stock) return false;

    if (watchlistCodes.includes(code)) {
      triggerToast(`이미 관심종목에 등록된 종목입니다: ${stock.name}`);
      return false;
    }

    try {
      await watchlistApi.add(code);
      rememberStocks([stock], { onlyNew: true });
      setWatchlistCodes((prev) =>
        prev.includes(code) ? prev : [code, ...prev]
      );
      triggerToast(`★ ${stock.name}(${code}) 관심종목에 추가했습니다.`);
      return true;
    } catch (error) {
      console.error('관심종목 등록 실패:', error);
      if (error?.status === 401) return requireLogin(LOGIN_EXPIRED);   // 게시판과 같은 안내 (2026-11-12)
      triggerToast('관심종목 등록에 실패했습니다.');
      return false;
    }
  };

  const handleRemoveWatchlist = async (code) => {
    if (!user) {
      requireLogin('관심종목 삭제는 로그인이 필요합니다.');
      return;
    }
    const stock = stockByCode(code);
    try {
      await watchlistApi.remove(code);
      setWatchlistCodes((prev) =>
        prev.filter((c) => c !== code)
      );
      triggerToast(`☆ ${stock?.name ?? code} 관심종목에서 삭제했습니다.`);
    } catch (error) {
      console.error('관심종목 삭제 실패:', error);
      if (error?.status === 401) return requireLogin(LOGIN_EXPIRED);   // 게시판과 같은 안내 (2026-11-12)
      triggerToast('관심종목 삭제에 실패했습니다.');
    }
  };

  const handleToggleWatchlist = async (code, candidate = null) => {
    if (isInWatchlist(code)) {
      await handleRemoveWatchlist(code);
    } else {
      const added = await handleAddWatchlist(code, candidate);
      if (added && candidate) {
        // ensure stock if needed
      }
    }
  };

  const handleWatchAddSubmit = (e) => {
    e.preventDefault();
    if (!watchAddQuery.trim()) {
      triggerToast('추가할 종목명·종목코드 또는 별칭을 입력해 주세요.');
      return;
    }
    const target = watchAddCandidates.find((s) => !isInWatchlist(s.code));
    if (!target) {
      triggerToast(
        watchAddCandidates.length > 0
          ? '검색된 종목이 이미 모두 관심종목에 등록되어 있습니다.'
          : '일치하는 종목을 찾지 못했습니다.'
      );
      return;
    }
    handleAddWatchlist(target.code, target).then((added) => {
      if (added) setWatchAddQuery('');
    });
  };

  const handleSelectSearchStock = (stock) => {
    setSearchQuery('');
    setShowAutocomplete(false);
    navigateToStockDetail(stock.code, 'summary');
  };

  const handleSelectSearchArticle = (article) => {
    // 주인공 종목 화면의 뉴스·공시 탭으로 (relatedStocks 는 주인공 먼저)
    const primaryCode = article.relatedStocks[0]?.code || selectedStockCode;
    setSelectedStockCode(primaryCode);
    setActiveNav('stock');
    setStockViewMode('detail');
    setStockTab('news');
    setSelectedArticleId(article.id);
    setSearchQuery('');
    setShowAutocomplete(false);
    triggerToast(`📰 선택한 ${article.isDisclosure ? '공시' : '뉴스'} 상세 분석으로 이동했습니다.`);
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    const id = authForm.username.trim();
    const pw = authForm.password;

    if (!id || !pw.trim()) {
      setAuthError('아이디와 비밀번호를 모두 입력해 주세요.');
      return;
    }

    try {
      setAuthError('');
      if (authMode === 'signup') {
        if (id.length < 3 || id.length > 20) {
          setAuthError('아이디는 3~20자로 입력해 주세요.');
          return;
        }
        if (pw.length < 4) {
          setAuthError('비밀번호는 4자 이상으로 입력해 주세요.');
          return;
        }
        if (pw !== authForm.passwordConfirm) {
          setAuthError('비밀번호 확인이 일치하지 않습니다.');
          return;
        }
        await authApi.signup(id, pw);
      }

      const result = await authApi.login(id, pw);
      if (!result?.accessToken) {
        throw new Error('로그인 토큰이 발급되지 않았습니다.');
      }

      localStorage.setItem('snm_current_user', id);
      setUser({ username: id });
      setShowAuthModal(false);
      setAuthForm({
        username: '',
        password: '',
        passwordConfirm: '',
      });
      setAuthError('');
      triggerToast(`👋 환영합니다, ${id}님!`);
    } catch (error) {
      console.error('인증 API 오류:', error);
      setAuthError(
        authMode === 'signup'
          ? '회원가입 또는 로그인에 실패했습니다. 입력 정보와 서버 상태를 확인해 주세요.'
          : '로그인에 실패했습니다. 아이디와 비밀번호를 확인해 주세요.'
      );
    }
  };

  const handleLogout = () => {
    authApi.logout();
    localStorage.removeItem('snm_current_user');
    setUser(null);
    setWatchlistCodes([]);
    triggerToast('로그아웃되었습니다.');
  };

  // 게시판 오류 안내 (401 로그인 만료, 403 본인 글 아님 등은 서버 메시지를 그대로)
  const handleBoardError = (err, action) => {
    console.error(`종목토론 ${action} 실패:`, err);
    if (err?.status === 401) {
      requireLogin(LOGIN_EXPIRED);
      return;
    }
    triggerToast(err?.message ? `${action}하지 못했습니다: ${err.message}` : `${action}하지 못했습니다.`);
  };

  const handleAddCommentForStock = (stockCode, content) => {
    const targetCode = stockCode || selectedStockCode;
    // 화면은 댓글형, 서버는 게시판: 의견 하나 = 게시판 글 하나 (제목·본문에 같은 내용)
    boardApi
      .write(targetCode, content, content)
      .then(() => {
        loadComments(targetCode);
        triggerToast('💬 종목토론 의견이 등록되었습니다.');
      })
      .catch((err) => handleBoardError(err, '의견을 등록'));
  };

  const handleToggleLikeForStock = (stockCode, commentId) => {
    if (!user) {
      requireLogin('🔒 의견 공감은 로그인이 필요합니다.');
      return;
    }
    const targetCode = stockCode || selectedStockCode;
    // 공감 토글 결과(liked, likeCount)는 서버 답 그대로 (화면이 짐작하지 않음)
    boardApi
      .toggleLike(commentId)
      .then((res) =>
        setCommentsByStock((prev) => ({
          ...prev,
          [targetCode]: (prev[targetCode] || []).map((c) =>
            (c.commentId ?? c.id) === commentId
              ? { ...c, likedByMe: res.liked, likes: res.likeCount }
              : c
          ),
        }))
      )
      .catch((err) => handleBoardError(err, '공감'));
  };

  const handleDeleteCommentForStock = (stockCode, commentId) => {
    const targetCode = stockCode || selectedStockCode;
    boardApi
      .removePost(commentId)
      .then(() => {
        setCommentsByStock((prev) => ({
          ...prev,
          [targetCode]: (prev[targetCode] || []).filter(
            (c) => (c.commentId ?? c.id) !== commentId
          ),
        }));
        triggerToast('🗑️ 의견이 삭제되었습니다.');
      })
      .catch((err) => handleBoardError(err, '의견을 삭제'));
  };

  const commentsProps = {
    stock: selectedStock,
    comments: currentComments,
    user,
    tabKey: stockTab,
    onAdd: (content) => handleAddCommentForStock(selectedStockCode, content),
    onDelete: (cid) => handleDeleteCommentForStock(selectedStockCode, cid),
    onToggleLike: (cid) => handleToggleLikeForStock(selectedStockCode, cid),
    onRequireLogin: requireLogin,
  };

  const detailSharedProps = {
    allStocks,
    allArticles,
    liveQuotes,
    regenerating,
    onRegenerateSummary: handleRegenerateSummary,
    showComments: true,
    preferredStockCode: selectedStockCode,
    commentsByStock,
    user,
    onAddCommentForStock: handleAddCommentForStock,
    onDeleteCommentForStock: handleDeleteCommentForStock,
    onToggleLikeForStock: handleToggleLikeForStock,
    onRequireLogin: requireLogin,
    onNeedComments: loadComments,
    detailErrors,
    onRetryDetail: retryDetail,
  };

  const renderSearchAutocomplete = () => {
    if (!showAutocomplete || !searchQuery.trim()) return null;
    return (
      <div
        id="searchResult"
        className="autocomplete-dropdown"
        onMouseDown={(e) => e.preventDefault()}
        role="listbox"
        aria-label="통합 검색 자동완성 결과"
      >
        <div className="auto-filter-bar">
          <div className="auto-filter-group">
            {ARTICLE_PERIODS.map((p) => (
              <button
                key={p.key}
                type="button"
                className={`more-link2 ${searchPeriod === p.key ? 'active' : ''}`}
                onClick={() => setSearchPeriod(p.key)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="auto-section-label">📈 매칭 종목 (클릭 시 종목 상세 이동)</div>
        {integratedSearchResults.matchedStocks.length === 0 ? (
          <div className="auto-empty">일치하는 종목이 없습니다.</div>
        ) : (
          integratedSearchResults.matchedStocks.map((s) => (
            <div key={s.code} className="auto-row">
              <button
                type="button"
                className="auto-item"
                onClick={() => handleSelectSearchStock(s)}
              >
                <span>
                  <strong>{s.name}</strong>{' '}
                  <span className="stock-code num">
                    ({s.code} · {s.market})
                  </span>
                </span>
                <span className="num">
                  {s.price !== null ? (
                    <span className={rateTone(s.changeRate)}>
                      {s.price.toLocaleString()}원 ({formatRate(s.changeRate)})
                    </span>
                  ) : s.analysisReady === false ? (
                    <span className="auto-action">{s.sector}</span>
                  ) : (
                    <span className="auto-action">매칭 {s.todayMatchedCount}건</span>
                  )}
                </span>
              </button>
              <button
                type="button"
                className="star-btn"
                title={isInWatchlist(s.code) ? '관심종목 해제' : '관심종목 추가'}
                aria-label={`${s.name} ${isInWatchlist(s.code) ? '관심종목 해제' : '관심종목 추가'}`}
                onClick={() => handleToggleWatchlist(s.code)}
              >
                {isInWatchlist(s.code) ? '★' : '☆'}
              </button>
            </div>
          ))
        )}

        <div className="auto-section-label">📰 매칭 뉴스·공시 (제목·3줄요약·키워드)</div>
        {integratedSearchResults.matchedArticles.length === 0 ? (
          <div className="auto-empty">조건에 일치하는 뉴스·공시가 없습니다.</div>
        ) : (
          integratedSearchResults.matchedArticles.map((art) => (
            <button
              key={art.id}
              type="button"
              className="auto-item"
              onClick={() => handleSelectSearchArticle(art)}
            >
              <span className="auto-article-title">
                <span className={`source-pill ${art.isDisclosure ? 'disclosure' : 'news'}`}>
                  {sourceLabelOf(art)}
                </span>
                <span>{art.title}</span>
              </span>
              <span className="stock-meta num">{art.publishedAt.slice(5)}</span>
            </button>
          ))
        )}
      </div>
    );
  };

  const renderQuickSwitch = () => {
    const extraStock = isInWatchlist(selectedStock.code) ? null : selectedStock;
    return (
      <nav className="quick-switch" aria-label="관심종목 빠른 전환">
        <span className="quick-label">⚡ 관심종목 퀵 스위치</span>
        <div className="quick-chips">
          {extraStock && (
            <button
              type="button"
              className="quick-chip active"
              onClick={() => navigateToStockDetail(extraStock.code, stockTab, false)}
            >
              <span className="quick-chip-tag">선택됨</span>
              <span>{extraStock.name}</span>
              {extraStock.changeRate !== null && (
                <span className={`quick-chip-rate num ${rateTone(extraStock.changeRate)}`}>
                  {formatRate(extraStock.changeRate)}
                </span>
              )}
            </button>
          )}
          {watchlistStocks.map((st) => (
            <button
              key={st.code}
              type="button"
              className={`quick-chip ${st.code === selectedStockCode ? 'active' : ''}`}
              onClick={() => navigateToStockDetail(st.code, stockTab, true)}
            >
              <span>★ {st.name}</span>
              {st.changeRate !== null ? (
                <span className={`quick-chip-rate num ${rateTone(st.changeRate)}`}>
                  {formatRate(st.changeRate)}
                </span>
              ) : (
                <span className="quick-chip-rate num">{st.todayMatchedCount}건</span>
              )}
            </button>
          ))}
          <button
            type="button"
            className="more-link2"
            onClick={() => setShowWatchModal(true)}
            aria-label="관심종목 관리 열기"
          >
            + 관심종목 관리
          </button>
        </div>
      </nav>
    );
  };

  return (
    <div className={`app-shell ${isDarkMode ? 'dark-mode' : ''}`}>
      {/* V4 다크모드 / 라이트모드 통합 지원 */}
      <nav
        className={`left-nav-menu ${navCollapsed ? 'collapsed' : 'expanded'}`}
        aria-label="메인 장소 네비게이션"
      >
        <div className="nav-top-row">
          <button
            type="button"
            className="nav-brand-btn"
            title="뉴스×종목 매칭 대시보드 홈으로 이동"
            aria-label="뉴스×종목 매칭 대시보드 홈으로 이동"
            onClick={() => handleSwitchNav('home')}
          >
            <span className="nav-logo">N×S</span>
            {!navCollapsed && <span className="nav-brand-text">StockNews</span>}
          </button>
          <button
            type="button"
            className="nav-toggle-btn"
            onClick={handleToggleNavCollapse}
            aria-label={navCollapsed ? '사이드바 펼치기' : '사이드바 접기'}
            title={navCollapsed ? '사이드바 펼치기' : '사이드바 접기'}
          >
            ☰
          </button>
        </div>

        {NAV_ITEMS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`nav-item-btn ${activeNav === item.key ? 'active' : ''}`}
            aria-label={item.title}
            aria-current={activeNav === item.key ? 'page' : undefined}
            onClick={() => handleSwitchNav(item.key)}
          >
            <span className="nav-icon" aria-hidden="true">
              {item.icon}
            </span>
            {!navCollapsed && <span>{item.label}</span>}
          </button>
        ))}

        {/* [V7] D2: 사이드바 하단 테마 토글 버튼 및 최근 갱신 시각 */}
        <div className="nav-bottom-actions">
          <button
            type="button"
            className={`theme-toggle-btn ${isDarkMode ? 'dark' : 'light'}`}
            onClick={toggleTheme}
            title={isDarkMode ? '☀️ 라이트 모드로 전환' : '🌙 다크 모드로 전환'}
            aria-label={isDarkMode ? '☀️ 라이트 모드로 전환' : '🌙 다크 모드로 전환'}
          >
            <span className="theme-toggle-icon">{isDarkMode ? '☀️' : '🌙'}</span>
            {!navCollapsed && (
              <span className="theme-toggle-text">
                {isDarkMode ? '라이트 모드' : '다크 모드'}
              </span>
            )}
          </button>
          {!navCollapsed && (
            <div className="nav-update-time num" title="최근 시세·뉴스 동기화 시각">
              갱신 {sysStatus.lastUpdated.quote}
            </div>
          )}
        </div>
      </nav>

      <div className="main-area">
        <header className="top-header">
          <div className="header-content">
            {/* [V7] D1: 헤더 로고 옆 설명 배지 제거 */}
            <div
              className="logo"
              onClick={() => handleSwitchNav('home')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') handleSwitchNav('home');
              }}
            >
              StockNews AI
            </div>

            {/* [V7] D1: 검색창 폭 충분히 확보 */}
            <div className="header-search-compact">
              <input
                type="text"
                className="search-input compact"
                placeholder="종목명·코드·별칭 또는 뉴스 키워드 통합 검색..."
                aria-label="상단 컴팩트 통합 검색"
                value={searchQuery}
                onFocus={() => setShowAutocomplete(true)}
                onBlur={() => setShowAutocomplete(false)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowAutocomplete(true);
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="clear-search-btn"
                  aria-label="검색어 지우기"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setSearchQuery('')}
                >
                  ✕
                </button>
              )}
              {renderSearchAutocomplete()}
            </div>

            <div className="user-actions">
              {/* [V7] D1: AI 실시간 매칭 상태와 최근 갱신 시각을 하나의 배지로 통합 */}
              <button
                type="button"
                className="live-sync-badge"
                title="AI 실시간 매칭 동기화 중 · 클릭 시 새로고침"
                aria-label="AI 실시간 매칭 동기화 상태 및 새로고침"
                onClick={handleRefreshData}
              >
                <span className="live-dot" aria-hidden="true" />
                <span className="live-sync-text">AI 실시간 매칭</span>
                <span className="live-sync-sep">·</span>
                <span className="live-sync-time num">{sysStatus.lastUpdated.quote}</span>
                <span className="live-sync-icon" aria-hidden="true">🔄</span>
              </button>

              {user ? (
                <>
                  <span className="user-name">👤 {user.username}님</span>
                  <button type="button" className="btn-outline" onClick={handleLogout}>
                    로그아웃
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => {
                      setAuthMode('login');
                      setAuthError('');
                      setShowAuthModal(true);
                    }}
                  >
                    로그인
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      setAuthMode('signup');
                      setAuthError('');
                      setShowAuthModal(true);
                    }}
                  >
                    회원가입
                  </button>
                </>
              )}
            </div>
          </div>
        </header>

        <main className="main-content" ref={mainRef}>
          {staleMin > 0 && (
            <div className="collect-stale-banner" role="alert">
              ⚠️ 뉴스·공시 수집이 {staleMin >= 120 ? `${Math.floor(staleMin / 60)}시간` : `${staleMin}분`}째 멈춰 있습니다
              (마지막 수집 {toDisplayTime(status.data.lastSuccessAt)}). 지금 보이는 글과 요약은 그때까지의 내용입니다.
            </div>
          )}
          {activeNav === 'home' && (
            <HomeView
              feedErrors={feedErrors}
              homeHitIds={homeHitIds}
              homeSearchPending={homeSearchPending}
              retryFeeds={retryFeeds}
              articleDetails={articleDetails}
              articlePeriod={articlePeriod}
              channelFilter={channelFilter}
              detailSharedProps={detailSharedProps}
              feedBooted={feedBooted}
              feedLocalQuery={feedLocalQuery}
              handleHomePageChange={handleHomePageChange}
              handleRemoveWatchlist={handleRemoveWatchlist}
              handleSwitchNav={handleSwitchNav}
              handleWatchAddSubmit={handleWatchAddSubmit}
              homeFeedArticles={homeFeedArticles}
              homeFeedRef={homeFeedRef}
              homePage={homePage}
              homeRankedStocks={homeRankedStocks}
              issueDay={issueDay}
              homeRankFilter={homeRankFilter}
              isFilterExpanded={isFilterExpanded}
              navigateToStockDetail={navigateToStockDetail}
              onlyWatchlistArticles={onlyWatchlistArticles}
              selectedArticleId={selectedArticleId}
              sentimentFilter={sentimentFilter}
              setActiveNav={setActiveNav}
              setArticlePeriod={setArticlePeriod}
              setAuthError={setAuthError}
              setAuthMode={setAuthMode}
              setChannelFilter={setChannelFilter}
              setFeedLocalQuery={setFeedLocalQuery}
              setHomePage={setHomePage}
              setHomeRankFilter={setHomeRankFilter}
              setIsFilterExpanded={setIsFilterExpanded}
              setOnlyWatchlistArticles={setOnlyWatchlistArticles}
              setSelectedArticleId={setSelectedArticleId}
              setSentimentFilter={setSentimentFilter}
              setShowAuthModal={setShowAuthModal}
              setStockViewMode={setStockViewMode}
              setWatchAddQuery={setWatchAddQuery}
              user={user}
              watchAddQuery={watchAddQuery}
              watchlistStocks={watchlistStocks}
            />
          )}
          {activeNav === 'stock' && (
            <StockView
              feedErrors={feedErrors}
              retryFeeds={retryFeeds}
              articleDetails={articleDetails}
              articlePeriod={articlePeriod}
              articleSort={articleSort}
              commentsProps={commentsProps}
              currentComments={currentComments}
              currentSummary={currentSummary}
              issueDay={issueDay}
              detailSharedProps={detailSharedProps}
              expandedSummaryBox={expandedSummaryBox}
              feedBooted={feedBooted}
              filteredStockList={filteredStockList}
              handleRegenerateSummary={handleRegenerateSummary}
              handleStockNewsPageChange={handleStockNewsPageChange}
              handleToggleWatchlist={handleToggleWatchlist}
              isFilterExpanded={isFilterExpanded}
              isInWatchlist={isInWatchlist}
              mentionError={mentionError}
              onRetryStockPanels={retryStockPanels}
              mentionLoading={mentionLoading}
              navigateToStockDetail={navigateToStockDetail}
              onlyMainRole={onlyMainRole}
              regenerating={regenerating}
              renderQuickSwitch={renderQuickSwitch}
              selectedArticleId={selectedArticleId}
              selectedStock={selectedStock}
              selectedStockCode={selectedStockCode}
              sentimentFilter={sentimentFilter}
              setArticlePeriod={setArticlePeriod}
              setArticleSort={setArticleSort}
              setExpandedSummaryBox={setExpandedSummaryBox}
              setIsFilterExpanded={setIsFilterExpanded}
              setOnlyMainRole={setOnlyMainRole}
              setSelectedArticleId={setSelectedArticleId}
              setSentimentFilter={setSentimentFilter}
              setStockListMarket={setStockListMarket}
              setStockListQuery={setStockListQuery}
              setStockListSort={setStockListSort}
              setStockNewsPage={setStockNewsPage}
              setStockTab={setStockTab}
              setStockViewMode={setStockViewMode}
              setTrendPeriod={setTrendPeriod}
              stockFeedArticles={stockFeedArticles}
              stockFeedRef={stockFeedRef}
              stockListMarket={stockListMarket}
              stockListQuery={stockListQuery}
              stockListSort={stockListSort}
              stockNewsPage={stockNewsPage}
              stockTab={stockTab}
              stockViewMode={stockViewMode}
              summariesByStock={summariesByStock}
              todayCounts={todayCounts}
              trendPeriod={trendPeriod}
              trendSeries={trendSeries}
            />
          )}
          {activeNav === 'watchlist' && (
            <WatchlistView
              feedErrors={feedErrors}
              retryFeeds={retryFeeds}
              articleDetails={articleDetails}
              articlePeriod={articlePeriod}
              articleSort={articleSort}
              channelFilter={channelFilter}
              detailSharedProps={detailSharedProps}
              feedBooted={feedBooted}
              handleRemoveWatchlist={handleRemoveWatchlist}
              handleWatchAddSubmit={handleWatchAddSubmit}
              handleWatchlistPageChange={handleWatchlistPageChange}
              isFilterExpanded={isFilterExpanded}
              navigateToStockDetail={navigateToStockDetail}
              onlyMainRole={onlyMainRole}
              selectedArticleId={selectedArticleId}
              sentimentFilter={sentimentFilter}
              setArticlePeriod={setArticlePeriod}
              setArticleSort={setArticleSort}
              setAuthError={setAuthError}
              setAuthMode={setAuthMode}
              setChannelFilter={setChannelFilter}
              setIsFilterExpanded={setIsFilterExpanded}
              setOnlyMainRole={setOnlyMainRole}
              setSelectedArticleId={setSelectedArticleId}
              setSentimentFilter={setSentimentFilter}
              setShowAuthModal={setShowAuthModal}
              setShowWatchModal={setShowWatchModal}
              setWatchAddQuery={setWatchAddQuery}
              setWatchlistArticlesPage={setWatchlistArticlesPage}
              user={user}
              watchAddQuery={watchAddQuery}
              watchlistArticlesPage={watchlistArticlesPage}
              watchlistFeedArticles={watchlistFeedArticles}
              watchlistFeedRef={watchlistFeedRef}
              watchlistStocks={watchlistStocks}
            />
          )}

          {/* 모든 화면 아래 안내 (멘토 피드백 11/09: 판단은 투자자, 화면은 보수적으로 정보만) */}
          <footer className="app-disclaimer-footer" role="contentinfo">
            투자 권유가 아니며 최종 판단과 책임은 투자자에게 있습니다. 요약·판단은 AI가 만들어 빠지거나 틀릴 수
            있으니 원문을 확인해 주세요.
          </footer>
        </main>
      </div>

      {toast && (
        <div key={toast.id} className="toast-popup" role="status" aria-live="polite">
          {toast.text}
        </div>
      )}

      {showWatchModal && (
        <div className="modal-backdrop" onClick={() => setShowWatchModal(false)}>
          <div
            className="modal-card modal-wide"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="watch-modal-title"
          >
            <div className="card-header">
              <h3 id="watch-modal-title" className="card-title">
                ⭐ 나의 관심 종목 관리 ({watchlistStocks.length})
              </h3>
              <button
                type="button"
                className="remove-btn"
                aria-label="관심종목 관리 모달 닫기"
                onClick={() => setShowWatchModal(false)}
              >
                ✕
              </button>
            </div>

            <form className="watch-add-inline" onSubmit={handleWatchAddSubmit}>
              <input
                type="text"
                className="watch-inline-input"
                placeholder="종목명, 종목코드(6자리), 별칭 검색..."
                aria-label="모달 내 관심종목 검색"
                value={watchAddQuery}
                onChange={(e) => setWatchAddQuery(e.target.value)}
              />
              <button type="submit" className="btn-primary">
                + 관심 추가
              </button>
            </form>

            <div className="watch-modal-list">
              {watchAddCandidates.map((s) => {
                const added = isInWatchlist(s.code);
                return (
                  <div key={s.code} className="watch-modal-row">
                    <div>
                      <strong>{s.name}</strong>{' '}
                      <span className="stock-code num">
                        ({s.code} · {s.market})
                      </span>
                      <div className="stock-meta">
                        {s.sector} · 오늘 매칭 {s.todayMatchedCount}건
                      </div>
                    </div>
                    <button
                      type="button"
                      className={`more-link2 ${added ? '' : 'active'}`}
                      onClick={() => handleToggleWatchlist(s.code)}
                    >
                      {added ? '★ 등록됨 (해제)' : '+ 관심종목 추가'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {showAuthModal && (
        <div className="modal-backdrop" onClick={() => setShowAuthModal(false)}>
          <div
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-modal-title"
          >
            <div className="card-header">
              <h3 id="auth-modal-title" className="card-title">
                {authMode === 'login'
                  ? '🔐 로그인'
                  : authMode === 'signup'
                    ? '✨ 회원가입'
                    : authMode === 'findId'
                      ? '🔍 아이디 찾기'
                      : '🔑 비밀번호 재설정'}
              </h3>
              <button
                type="button"
                className="remove-btn"
                aria-label="인증 모달 닫기"
                onClick={() => setShowAuthModal(false)}
              >
                ✕
              </button>
            </div>

            {(authMode === 'login' || authMode === 'signup') && (
              <div className="segmented modal-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'login'}
                  className={authMode === 'login' ? 'active' : ''}
                  onClick={() => {
                    setAuthMode('login');
                    setAuthError('');
                  }}
                >
                  로그인
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'signup'}
                  className={authMode === 'signup' ? 'active' : ''}
                  onClick={() => {
                    setAuthMode('signup');
                    setAuthError('');
                  }}
                >
                  회원가입
                </button>
              </div>
            )}

            <p className="card-caption">
              {authMode === 'login' || authMode === 'signup'
                ? '대시보드 조회는 로그인 없이 가능하며, 관심종목 저장 및 종목토론 작성·공감 시 로그인이 필요합니다.'
                : authMode === 'findId'
                  ? '가입 시 등록한 이메일 주소를 입력하시면 아이디를 안내해 드립니다.'
                  : '가입하신 아이디와 등록된 이메일 주소를 입력하시면 비밀번호 재설정 링크를 발송해 드립니다.'}
            </p>

            {authError && (
              <div className="sns-warning-inline" role="alert">
                {authError}
              </div>
            )}

            {(authMode === 'login' || authMode === 'signup') && (
              <form className="comment-form" onSubmit={handleAuthSubmit}>
                <input
                  type="text"
                  className="watch-inline-input"
                  placeholder="아이디 (예: tester01)"
                  aria-label="아이디"
                  value={authForm.username}
                  onChange={(e) => setAuthForm({ ...authForm, username: e.target.value })}
                  required
                />
                <input
                  type="password"
                  className="watch-inline-input"
                  placeholder="비밀번호"
                  aria-label="비밀번호"
                  value={authForm.password}
                  onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                  required
                />
                {authMode === 'signup' && (
                  <input
                    type="password"
                    className="watch-inline-input"
                    placeholder="비밀번호 확인"
                    aria-label="비밀번호 확인"
                    value={authForm.passwordConfirm}
                    onChange={(e) =>
                      setAuthForm({ ...authForm, passwordConfirm: e.target.value })
                    }
                    required
                  />
                )}
                <div className="comment-form-footer">
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => setShowAuthModal(false)}
                  >
                    취소
                  </button>
                  <button type="submit" className="btn-primary">
                    {authMode === 'login' ? '로그인' : '가입 완료 및 로그인'}
                  </button>
                </div>

                {authMode === 'login' && (
                  <div className="auth-find-links">
                    <button
                      type="button"
                      className="auth-link-btn"
                      onClick={() => {
                        setAuthMode('findId');
                        setAuthError('');
                        setFindIdEmail('');
                      }}
                    >
                      아이디 찾기
                    </button>
                    <span className="auth-link-divider">·</span>
                    <button
                      type="button"
                      className="auth-link-btn"
                      onClick={() => {
                        setAuthMode('findPw');
                        setAuthError('');
                        setFindPwUsername('');
                        setFindPwEmail('');
                      }}
                    >
                      비밀번호 찾기
                    </button>
                  </div>
                )}
              </form>
            )}

            {authMode === 'findId' && (
              <form className="comment-form" onSubmit={handleFindIdSubmit}>
                <input
                  type="email"
                  className="watch-inline-input"
                  placeholder="가입 시 등록한 이메일 주소 (예: user@example.com)"
                  aria-label="가입 이메일 주소"
                  value={findIdEmail}
                  onChange={(e) => {
                    setFindIdEmail(e.target.value);
                    if (authError) setAuthError('');
                  }}
                />
                <div className="comment-form-footer">
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => {
                      setAuthMode('login');
                      setAuthError('');
                    }}
                  >
                    ← 로그인으로
                  </button>
                  <button type="submit" className="btn-primary">
                    아이디 찾기
                  </button>
                </div>
              </form>
            )}

            {authMode === 'findPw' && (
              <form className="comment-form" onSubmit={handleFindPwSubmit}>
                <input
                  type="text"
                  className="watch-inline-input"
                  placeholder="아이디 (예: tester01)"
                  aria-label="아이디"
                  value={findPwUsername}
                  onChange={(e) => {
                    setFindPwUsername(e.target.value);
                    if (authError) setAuthError('');
                  }}
                />
                <input
                  type="email"
                  className="watch-inline-input"
                  placeholder="가입 시 등록한 이메일 주소 (예: user@example.com)"
                  aria-label="가입 이메일 주소"
                  value={findPwEmail}
                  onChange={(e) => {
                    setFindPwEmail(e.target.value);
                    if (authError) setAuthError('');
                  }}
                />
                <div className="comment-form-footer">
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => {
                      setAuthMode('login');
                      setAuthError('');
                    }}
                  >
                    ← 로그인으로
                  </button>
                  <button type="submit" className="btn-primary">
                    재설정 링크 보내기
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}