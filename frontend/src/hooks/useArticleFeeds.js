// 홈·종목·관심 종목 화면의 글 목록: 거르기 조건, 서버에서 받기, 화면별 목록과 감성 칩 숫자 (2026-11-16 V8 에서 화면 파일 밖으로 뗌)
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { articleApi, watchlistApi } from '../api';
import { toUiArticle, toUiStock } from '../api/adapters';
import {
  countSentiments,
  fetchNewsPages,
  isMainFor,
  matchesChannel,
  matchesSentiment,
  serverChannel,
  serverPeriod,
  serverSentiment,
  sortArticles,
} from '../components/dashboard/utils';

// 거르기 조건 (홈·종목·관심 종목이 같이 씀)
export function useFeedFilters() {
  const [sentimentFilter, setSentimentFilter] = useState('ALL');
  const [channelFilter, setChannelFilter] = useState('ALL');
  const [articlePeriod, setArticlePeriod] = useState('ALL');
  // 관련도 % 대신 역할: "주인공인 글만" 거르기, 정렬은 최신순 / 주인공 먼저 (관련도 숫자는 역할을 못 가림, 11/10 측정)
  const [onlyMainRole, setOnlyMainRole] = useState(false);
  const [articleSort, setArticleSort] = useState('latest');
  const [onlyWatchlistArticles, setOnlyWatchlistArticles] = useState(false);
  const [feedLocalQuery, setFeedLocalQuery] = useState('');
  const [isFilterExpanded, setIsFilterExpanded] = useState(false);
  return {
    sentimentFilter, setSentimentFilter,
    channelFilter, setChannelFilter,
    articlePeriod, setArticlePeriod,
    onlyMainRole, setOnlyMainRole,
    articleSort, setArticleSort,
    onlyWatchlistArticles, setOnlyWatchlistArticles,
    feedLocalQuery, setFeedLocalQuery,
    isFilterExpanded, setIsFilterExpanded,
  };
}

// 화면별 쪽 번호. 거르기 조건이 바뀌면 1쪽으로
export function useFeedPages(filters, selectedStockCode, stockTab, watchCount) {
  const [homePage, setHomePage] = useState(1);
  const [stockNewsPage, setStockNewsPage] = useState(1);
  const [watchlistArticlesPage, setWatchlistArticlesPage] = useState(1);
  const { sentimentFilter, channelFilter, articlePeriod, onlyWatchlistArticles, feedLocalQuery, onlyMainRole, articleSort } = filters;
  useEffect(() => {
    setHomePage(1);
  }, [sentimentFilter, channelFilter, articlePeriod, onlyWatchlistArticles, feedLocalQuery]);
  useEffect(() => {
    setStockNewsPage(1);
  }, [sentimentFilter, channelFilter, articlePeriod, onlyMainRole, articleSort, selectedStockCode, stockTab]);
  useEffect(() => {
    setWatchlistArticlesPage(1);
  }, [sentimentFilter, channelFilter, articlePeriod, onlyMainRole, articleSort, watchCount]);
  return { homePage, setHomePage, stockNewsPage, setStockNewsPage, watchlistArticlesPage, setWatchlistArticlesPage };
}

// 거르기 전 목록에서 감성 칩 숫자, 고른 감성으로 거른 뒤 정렬
const HOME_PAGE_SIZE = 100; // API 한 번에 받을 수 있는 최대
const ALL_ARTICLES_MAX = 2000; // 글 찾기용 공용 목록 상한 (화면별 목록은 따로라 영향 없음)
const notSns = (art) => art.sourceType !== 'SNS'; // SNS 글은 1차 화면에서 뺌(#93)
const inPeriod = (period) => (art) => period === 'ALL' || art.daysAgo <= Number(period);

// 감성 칩을 고르면 그 감성 글만 받으므로, 다른 칩 숫자는 "전체"일 때 센 숫자를 기억해 씀 (2026-11-12)
// 기억은 그때의 다른 조건(key)과 같이. 조건이 바뀌어 모르는 숫자는 0 대신 null (0 이면 칩이 잠김, 2026-11-16)
const COUNT_FIELD = { POSITIVE: 'pos', NEGATIVE: 'neg', NEUTRAL: 'neu', NONE: 'none' };
function useStickyCounts(counts, sentimentFilter, key) {
  const ref = useRef(null);
  if (sentimentFilter === 'ALL') {
    if (counts.total > 0) ref.current = { key, counts }; // 받기 전 빈 숫자는 기억하지 않음
    return counts;
  }
  if (ref.current?.key === key) return ref.current.counts;
  const field = COUNT_FIELD[sentimentFilter];
  return { ...counts, total: null, pos: null, neg: null, neu: null, none: null, [field]: counts[field] };
}

export function useArticleFeeds({ nav, filters, user, watchlistCodes, rememberStocks }) {
  const { activeNav, stockViewMode, stockTab, selectedStockCode } = nav;
  const { sentimentFilter, channelFilter, articlePeriod, onlyMainRole, articleSort, onlyWatchlistArticles, feedLocalQuery } = filters;

  // 공용 글 목록 (홈·종목·관심 종목이 받은 글을 합침, 글 찾기용). 같은 글은 새 값으로
  const [allArticles, setAllArticles] = useState([]);
  const [feedBooted, setFeedBooted] = useState(false);
  // 받은 글을 합침. 오래 켜 둬도 끝없이 늘지 않게 최근 받은 ALL_ARTICLES_MAX 건만 (11/18).
  // 종목 이름 기억도 새로 받은 글에서만 (예전엔 합칠 때마다 전체 글의 종목을 다시 훑었음)
  const mergeArticles = useCallback((articles) => {
    setAllArticles((prev) => {
      const merged = new Map(prev.map((article) => [String(article.id), article]));
      articles.forEach((article) => {
        merged.delete(String(article.id)); // 다시 받은 글은 맨 뒤(최근)로
        merged.set(String(article.id), article);
      });
      const all = [...merged.values()];
      return all.length > ALL_ARTICLES_MAX ? all.slice(-ALL_ARTICLES_MAX) : all;
    });
    rememberStocks(
      articles.flatMap((art) => (art.relatedStocks || []).map((r) => toUiStock({ stockCode: r.code, stockName: r.name }))),
      { onlyNew: true }
    );
  }, [rememberStocks]);
  // 새로고침·다시 시도하면 1 씩 늘려 글 목록을 다시 받음
  const [articlesTick, setArticlesTick] = useState(0);
  const reloadFeeds = useCallback(() => setArticlesTick((t) => t + 1), []);
  // 홈 글 목록은 홈 것만 따로 (공용 목록을 쓰면 종목 화면을 보고 온 뒤 홈 건수·순서가 바뀜, 2026-11-11)
  const [homeArticles, setHomeArticles] = useState([]);
  // 서버가 센 홈 조건의 전체 글 수 (받아 둔 글 수와 다름, 11/18: 받아 둔 200건이 오늘 전체처럼 보였음)
  const [homeTotal, setHomeTotal] = useState(null);
  // "이전 글 더 받기": 화면별 다음에 받을 쪽 번호 (마지막 쪽이 꽉 찼을 때만, 아니면 없음) · 받는 중인가.
  // 예전엔 홈 300건·종목·관심 종목 100건 넘는 글은 볼 길이 없었음 (11/18)
  const [more, setMore] = useState({}); // { home|stock|watchlist: { next, loading } }
  const setNext = useCallback((name, got, page) => {
    setMore((prev) => ({ ...prev, [name]: { next: got > 0 && got % HOME_PAGE_SIZE === 0 ? page + 1 : null, loading: false } }));
  }, []);
  // 종목·관심 종목 화면도 자기 목록을 따로 (11/18: 예전엔 공용 목록에서 걸러서 홈·감성 칩으로 받은 글이 섞여 건수가 흔들렸음)
  const [stockArticles, setStockArticles] = useState([]);
  const [watchArticles, setWatchArticles] = useState([]);
  // 홈 검색어의 서버 검색 결과 { q, articles } (받아 둔 최근 글 밖의 글도 찾게). 검색어가 없으면 null
  const [homeHits, setHomeHits] = useState(null);
  // 화면별 글 목록 조회 실패 { home, stock, watchlist } → 빈 목록 대신 "불러오지 못했습니다 · 다시 시도"
  const [feedErrors, setFeedErrors] = useState({});
  const markFeed = useCallback((name, failed) => {
    setFeedErrors((prev) => (Boolean(prev[name]) === failed ? prev : { ...prev, [name]: failed }));
  }, []);

  // 감성·뉴스/공시·기간은 서버에서 거름 (받아 둔 최근 글 안에서만 거르면 몇 건 안 보임, 2026-11-12). 판단 보류는 서버 조건이 없어 받은 글 안에서만
  const sentimentParam = serverSentiment(sentimentFilter);
  const channelParam = serverChannel(channelFilter);
  // 홈 '전체' = 뉴스 + 주요 공시 (11/17: 공시를 전부 넣으면서 일반 공시 수백 건이 뉴스를 덮지 않게). 공시 버튼은 전부
  const homeChannel = channelParam || 'MAJOR';
  const periodParam = serverPeriod(articlePeriod);

  // 받은 글을 화면에 넣는 공통 처리
  const receive = useCallback((name, signal, request, onItems) => {
    request(signal)
      .then((items) => {
        const articles = items.map(toUiArticle);
        onItems?.(articles);
        mergeArticles(articles);
        markFeed(name, false);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          console.error(`글 목록 조회 실패 (${name}):`, err);
          markFeed(name, true);
        }
      });
  }, [mergeArticles, markFeed]);

  // 홈: 뉴스가 찰 때까지 여러 쪽 (뉴스·공시 버튼을 고르면 한 쪽)
  useEffect(() => {
    const controller = new AbortController();
    fetchNewsPages(
      (page, size) =>
        articleApi
          .list(
            { source: 'NEWS', page, size, sentiment: sentimentParam, channel: homeChannel, period: periodParam },
            { signal: controller.signal }
          )
          .then((res) => {
            if (page === 1) setHomeTotal(Number.isFinite(res.totalCount) ? res.totalCount : null);
            return res;
          }),
      { size: HOME_PAGE_SIZE, maxPages: channelParam ? 1 : 3 }
    )
      .then((items) => {
        const articles = items.map(toUiArticle);
        setHomeArticles(articles);
        setNext('home', items.length, items.length / HOME_PAGE_SIZE);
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
        if (!controller.signal.aborted) setFeedBooted(true);
      });
    return () => controller.abort();
  }, [articlesTick, sentimentParam, channelParam, periodParam, mergeArticles, markFeed, setNext]);

  // 화면마다 같은 조건으로 쪽(page)만 바꿔 묻는 함수
  const homeRequest = (page) => articleApi.list({ source: 'NEWS', page, size: HOME_PAGE_SIZE, sentiment: sentimentParam, channel: homeChannel, period: periodParam });
  const stockRequest = (page, opts) => articleApi.list({ stockCode: selectedStockCode, source: 'NEWS', page, size: HOME_PAGE_SIZE, sentiment: sentimentParam, channel: channelParam, period: periodParam }, opts);
  const watchRequest = (page, opts) => watchlistApi.articles({ source: 'NEWS', page, size: HOME_PAGE_SIZE, sentiment: sentimentParam, channel: channelParam, period: periodParam }, opts);
  const loadMore = (name, request, setList) => {
    const next = more[name]?.next;
    if (!next || more[name]?.loading) return;
    setMore((prev) => ({ ...prev, [name]: { next, loading: true } }));
    request(next)
      .then((res) => {
        const got = res.items || [];
        const articles = got.map(toUiArticle);
        setList((prev) => {
          const have = new Set(prev.map((a) => a.id));
          return [...prev, ...articles.filter((a) => !have.has(a.id))];
        });
        mergeArticles(articles);
        setNext(name, got.length === HOME_PAGE_SIZE ? HOME_PAGE_SIZE : 0, next);
      })
      .catch((err) => {
        console.error('이전 글 더 받기 실패:', err);
        setMore((prev) => ({ ...prev, [name]: { next, loading: false } }));
        markFeed(name, true);
      });
  };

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
          { source: 'NEWS', page: 1, size: 100, q: homeQuery, sentiment: sentimentParam, channel: homeChannel, period: periodParam },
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
  }, [homeQuery, sentimentParam, channelParam, periodParam, articlesTick, mergeArticles, markFeed]);

  // 종목 화면 뉴스·공시 탭: 이 종목의 최근 100건 (API 한 번에 받을 수 있는 최대)
  const stockNewsOpen = activeNav === 'stock' && stockViewMode === 'detail' && stockTab === 'news';
  useEffect(() => {
    if (!stockNewsOpen) return undefined;
    const controller = new AbortController();
    receive('stock', controller.signal, (signal) => stockRequest(1, { signal }).then((res) => res.items || []), (articles) => {
      setStockArticles(articles);
      setNext('stock', articles.length, 1);
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- stockRequest 는 아래 조건들로만 바뀜
  }, [stockNewsOpen, selectedStockCode, sentimentParam, channelParam, periodParam, articlesTick, receive, setNext]);

  // 관심 종목 화면: 관심 종목 글 모아 보기 (최근 100건)
  const watchOpen = activeNav === 'watchlist' && Boolean(user) && watchlistCodes.length > 0;
  useEffect(() => {
    if (!watchOpen) return undefined;
    const controller = new AbortController();
    receive('watchlist', controller.signal, (signal) => watchRequest(1, { signal }).then((res) => res.items || []), (articles) => {
      setWatchArticles(articles);
      setNext('watchlist', articles.length, 1);
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- watchRequest 는 아래 조건들로만 바뀜
  }, [watchOpen, watchlistCodes, sentimentParam, channelParam, periodParam, articlesTick, receive, setNext]);

  // ---- 홈 ----
  const homeSearchPending = Boolean(homeQuery) && homeHits?.q !== homeQuery;
  const homeHitIds = useMemo(() => new Set((homeHits?.articles || []).map((art) => art.id)), [homeHits]);
  const homeBaseArticles = useMemo(() => {
    const byId = new Map(homeArticles.map((art) => [art.id, art]));
    (homeHits?.articles || []).forEach((art) => byId.set(art.id, art));
    return [...byId.values()]
      .filter(notSns)
      .filter((art) => matchesChannel(art, channelFilter))
      .filter((art) => !onlyWatchlistArticles || art.relatedStocks.some((r) => watchlistCodes.includes(r.code)))
      .filter(inPeriod(articlePeriod));
  }, [homeArticles, homeHits, channelFilter, onlyWatchlistArticles, watchlistCodes, articlePeriod]);
  const homeFeedArticles = useMemo(
    () => sortArticles(homeBaseArticles.filter((art) => matchesSentiment(art, sentimentFilter)), 'latest', []),
    [homeBaseArticles, sentimentFilter]
  );
  const homeCounts = useMemo(() => ({
    ...countSentiments(homeBaseArticles),
    news: homeBaseArticles.filter((a) => !a.isDisclosure).length,
    disclosure: homeBaseArticles.filter((a) => a.isDisclosure).length,
  }), [homeBaseArticles]);
  const homeSentimentCounts = useStickyCounts(homeCounts, sentimentFilter,
    ['home', channelFilter, articlePeriod, onlyWatchlistArticles, homeQuery].join('|'));

  // ---- 종목: "이 종목이 주인공인 글만", 정렬은 최신순 / 주인공 먼저 ----
  const stockBaseArticles = useMemo(
    () =>
      stockArticles
        .filter(notSns)
        .filter((art) => art.relatedStocks.some((r) => r.code === selectedStockCode))
        .filter((art) => matchesChannel(art, channelFilter))
        .filter(inPeriod(articlePeriod))
        .filter((art) => !onlyMainRole || isMainFor(art, [selectedStockCode])),
    [stockArticles, selectedStockCode, channelFilter, articlePeriod, onlyMainRole]
  );
  const stockFeedArticles = useMemo(
    () => sortArticles(stockBaseArticles.filter((art) => matchesSentiment(art, sentimentFilter)), articleSort, [selectedStockCode]),
    [stockBaseArticles, sentimentFilter, articleSort, selectedStockCode]
  );
  const stockCounts = useMemo(() => countSentiments(stockBaseArticles), [stockBaseArticles]);
  const stockSentimentCounts = useStickyCounts(stockCounts, sentimentFilter,
    ['stock', selectedStockCode, channelFilter, articlePeriod, onlyMainRole].join('|'));

  // ---- 관심 종목: "관심 종목이 주인공인 글만" ----
  const watchlistBaseArticles = useMemo(
    () =>
      watchArticles
        .filter(notSns)
        .filter((art) => art.relatedStocks.some((r) => watchlistCodes.includes(r.code)))
        .filter((art) => matchesChannel(art, channelFilter))
        .filter(inPeriod(articlePeriod))
        .filter((art) => !onlyMainRole || isMainFor(art, watchlistCodes)),
    [watchArticles, watchlistCodes, channelFilter, articlePeriod, onlyMainRole]
  );
  const watchlistFeedArticles = useMemo(
    () => sortArticles(watchlistBaseArticles.filter((art) => matchesSentiment(art, sentimentFilter)), articleSort, watchlistCodes),
    [watchlistBaseArticles, sentimentFilter, articleSort, watchlistCodes]
  );
  const watchCounts = useMemo(() => countSentiments(watchlistBaseArticles), [watchlistBaseArticles]);
  const watchSentimentCounts = useStickyCounts(watchCounts, sentimentFilter,
    ['watch', watchlistCodes.join(','), channelFilter, articlePeriod, onlyMainRole].join('|'));

  return {
    allArticles, feedBooted, feedErrors, reloadFeeds,
    homeHitIds, homeSearchPending, homeFeedArticles, homeSentimentCounts,
    homeTotal,
    homeHasMore: Boolean(more.home?.next), homeLoadingMore: Boolean(more.home?.loading),
    loadMoreHome: () => loadMore('home', homeRequest, setHomeArticles),
    stockHasMore: Boolean(more.stock?.next), stockLoadingMore: Boolean(more.stock?.loading),
    loadMoreStock: () => loadMore('stock', stockRequest, setStockArticles),
    watchHasMore: Boolean(more.watchlist?.next), watchLoadingMore: Boolean(more.watchlist?.loading),
    loadMoreWatch: () => loadMore('watchlist', watchRequest, setWatchArticles),
    stockFeedArticles, stockSentimentCounts,
    watchlistFeedArticles, watchSentimentCounts,
  };
}
