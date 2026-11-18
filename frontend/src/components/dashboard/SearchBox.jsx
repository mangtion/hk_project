// 상단 통합 검색 + 자동완성 (2026-11-16 V8 에서 화면 파일 밖으로 뗌). 검색어·기간·결과 상태는 이 안에만
import { useEffect, useMemo, useState } from 'react';
import { searchApi } from '../../api';
import { toUiArticle, toUiStock } from '../../api/adapters';
import { basicInfo, useQuoteFetch } from '../../hooks/useStockDirectory';
import { ARTICLE_PERIODS, PERIOD_PARAM } from './constants';
import { formatRate, rateTone, sourceLabelOf } from './utils';
import { Icon } from './Icon';

const matchStockByQuery = (stock, q) =>
  stock.name.toLowerCase().includes(q) ||
  stock.code.includes(q) ||
  stock.aliases.some((al) => al.toLowerCase().includes(q)) ||
  stock.themes.some((th) => th.toLowerCase().includes(q));

export function SearchBox({ allStocks, liveQuotes, addQuotes, rememberStocks, isInWatchlist, onToggleWatchlist, onSelectStock, onSelectArticle }) {
  const [query, setQuery] = useState('');
  const [period, setPeriod] = useState('ALL');
  const [open, setOpen] = useState(false);
  // 서버 검색 결과 { q, period, items(종목), articles }
  const [remote, setRemote] = useState(null);

  useEffect(() => {
    const q = query.trim();
    if (!q) return undefined;
    const controller = new AbortController();
    // 통합 검색 API 한 번으로 종목(이름·코드·별칭·테마) 5개 + 글(제목·요약·키워드) 5개
    const timer = setTimeout(() => {
      searchApi
        // SNS는 1차에서 모으지 않음(#93) → 글은 뉴스·공시만
        .all(q, { period: PERIOD_PARAM[period], source: 'NEWS', size: 5 }, { signal: controller.signal })
        .then((res) => {
          rememberStocks((res.stocks?.items || []).map(basicInfo));
          setRemote({
            q,
            period,
            items: res.stocks?.items || [],
            articles: (res.articles?.items || []).map(toUiArticle),
          });
        })
        .catch((err) => {
          if (err.name !== 'AbortError') setRemote(null);
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, period, rememberStocks]);

  // 검색 결과 종목 중 현재가를 아직 모르는 것만 받음
  useQuoteFetch(
    (remote?.items || []).map((it) => it.stockCode).filter((code) => !liveQuotes[code]).join(','),
    addQuotes
  );

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const { matchedStocks, matchedArticles } = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return { matchedStocks: [], matchedArticles: [] };
    const items = remote && remote.q.toLowerCase() === q ? remote.items : null;
    const stocks = items
      ? items.map((item) => {
        // 테마로만 찾은 종목이면 그 테마 ("테마: 반도체"). 이 검색에만 붙임 (종목 정보에 남기지 않음)
        const stock = {
          ...(allStocks.find((st) => st.code === item.stockCode) || toUiStock(item)),
          matchedTheme: item.matchedTheme || null,
        };
        const quote = liveQuotes[item.stockCode];
        return quote ? { ...stock, price: quote.price, changeRate: quote.changeRate, changeAmount: quote.changeAmount } : stock;
      })
      : allStocks.filter((st) => matchStockByQuery(st, q)).slice(0, 5);
    // 글은 서버 검색 결과 (전체 글 대상). 검색어·기간이 바뀐 직후 응답 전에는 비워 둠
    const articles = items && remote.period === period ? remote.articles : [];
    return { matchedStocks: stocks, matchedArticles: articles };
  }, [query, period, allStocks, remote, liveQuotes]);

  const close = () => {
    setQuery('');
    setOpen(false);
  };

  // 방향키로 결과를 고르고 Enter 로 엶 (11/18: 마우스로만 고를 수 있었음). 순서 = 종목 다음 글
  const [active, setActive] = useState(-1);
  useEffect(() => setActive(-1), [query, period]);
  const choices = [
    ...matchedStocks.map((s) => ({ key: `s-${s.code}`, pick: () => onSelectStock(s) })),
    ...matchedArticles.map((art) => ({ key: `a-${art.id}`, pick: () => onSelectArticle(art) })),
  ];
  const onKeyDown = (e) => {
    if (!open || choices.length === 0) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (i + step + choices.length) % choices.length);
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault();
      const chosen = choices[active];
      close();
      chosen.pick();
    }
  };
  const optionProps = (key) => {
    const on = choices[active]?.key === key;
    return { id: `search-opt-${key}`, role: 'option', 'aria-selected': on, className: `auto-item ${on ? 'active' : ''}` };
  };

  return (
    <div className="header-search-compact">
      <input
        type="text"
        className="search-input compact"
        placeholder="종목명·코드·별칭 또는 뉴스 키워드 통합 검색..."
        aria-label="상단 컴팩트 통합 검색"
        role="combobox"
        aria-expanded={open && Boolean(query.trim())}
        aria-controls="searchResult"
        aria-activedescendant={active >= 0 && choices[active] ? `search-opt-${choices[active].key}` : undefined}
        onKeyDown={onKeyDown}
        value={query}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
      />
      {query && (
        <button
          type="button"
          className="clear-search-btn"
          aria-label="검색어 지우기"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setQuery('')}
        >
          <Icon name="close" />
        </button>
      )}
      {open && query.trim() && (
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
                  className={`more-link2 ${period === p.key ? 'active' : ''}`}
                  onClick={() => setPeriod(p.key)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="auto-section-label">종목</div>
          {matchedStocks.length === 0 ? (
            <div className="auto-empty">일치하는 종목이 없습니다.</div>
          ) : (
            matchedStocks.map((s) => (
              <div key={s.code} className="auto-row">
                <button
                  type="button"
                  {...optionProps(`s-${s.code}`)}
                  onClick={() => {
                    close();
                    onSelectStock(s);
                  }}
                >
                  <span>
                    <strong>{s.name}</strong>{' '}
                    <span className="stock-code num">
                      ({s.code} · {s.market})
                    </span>
                    {s.matchedTheme && <span className="theme-tag">테마: {s.matchedTheme}</span>}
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
                  className={`star-btn ${isInWatchlist(s.code) ? 'active' : ''}`}
                  title={isInWatchlist(s.code) ? '관심종목 해제' : '관심종목 추가'}
                  aria-label={`${s.name} ${isInWatchlist(s.code) ? '관심종목 해제' : '관심종목 추가'}`}
                  onClick={() => onToggleWatchlist(s.code)}
                >
                  <Icon name="star" filled={isInWatchlist(s.code)} />
                </button>
              </div>
            ))
          )}

          <div className="auto-section-label">뉴스·공시</div>
          {matchedArticles.length === 0 ? (
            <div className="auto-empty">조건에 일치하는 뉴스·공시가 없습니다.</div>
          ) : (
            matchedArticles.map((art) => (
              <button
                key={art.id}
                type="button"
                {...optionProps(`a-${art.id}`)}
                onClick={() => {
                  close();
                  onSelectArticle(art);
                }}
              >
                <span className="auto-article-title">
                  <span className={`source-pill ${art.isDisclosure ? 'disclosure' : 'news'}`}>{sourceLabelOf(art)}</span>
                  <span>{art.title}</span>
                </span>
                <span className="stock-meta num">{art.publishedAt.slice(5)}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
