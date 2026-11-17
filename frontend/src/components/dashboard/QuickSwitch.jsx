// 종목 화면 위 관심 종목 빠른 전환 칩 (2026-11-16 V8 에서 화면 파일 밖으로 뗌)
import { formatRate, rateTone } from './utils';

export function QuickSwitch({ selectedStock, watchlistStocks, isInWatchlist, onSelect, onManage }) {
  const extraStock = isInWatchlist(selectedStock.code) ? null : selectedStock;
  return (
    <nav className="quick-switch" aria-label="관심종목 빠른 전환">
      {/* 관심 종목이 아닌 종목을 보고 있으면 따로 표시 (관심 종목처럼 보이던 문제, 2026-11-17) */}
      {extraStock && (
        <>
          <span className="quick-label">보고 있는 종목</span>
          <div className="quick-chips">
            <button type="button" className="quick-chip active" onClick={() => onSelect(extraStock.code, false)}>
              <span>{extraStock.name}</span>
              {extraStock.changeRate !== null && (
                <span className={`quick-chip-rate num ${rateTone(extraStock.changeRate)}`}>{formatRate(extraStock.changeRate)}</span>
              )}
            </button>
          </div>
        </>
      )}
      <span className="quick-label">관심 종목</span>
      <div className="quick-chips">
        {watchlistStocks.length === 0 && <span className="quick-empty">아직 없습니다</span>}
        {watchlistStocks.map((st) => (
          <button
            key={st.code}
            type="button"
            className={`quick-chip ${st.code === selectedStock.code ? 'active' : ''}`}
            onClick={() => onSelect(st.code, true)}
          >
            <span>{st.name}</span>
            {st.hasNews && <span className="news-dot" title="마지막으로 본 뒤 새 글" aria-label="새 소식" />}
            {st.changeRate !== null ? (
              <span className={`quick-chip-rate num ${rateTone(st.changeRate)}`}>{formatRate(st.changeRate)}</span>
            ) : (
              <span className="quick-chip-rate num">{st.todayMatchedCount}건</span>
            )}
          </button>
        ))}
        <button type="button" className="more-link2" onClick={onManage} aria-label="관심종목 관리 열기">
          + 관심종목 관리
        </button>
      </div>
    </nav>
  );
}
