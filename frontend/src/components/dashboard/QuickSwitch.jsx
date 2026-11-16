// 종목 화면 위 관심 종목 빠른 전환 칩 (2026-11-16 V8 에서 화면 파일 밖으로 뗌)
import { formatRate, rateTone } from './utils';

export function QuickSwitch({ selectedStock, watchlistStocks, isInWatchlist, onSelect, onManage }) {
  const extraStock = isInWatchlist(selectedStock.code) ? null : selectedStock;
  return (
    <nav className="quick-switch" aria-label="관심종목 빠른 전환">
      <span className="quick-label">⚡ 관심종목 퀵 스위치</span>
      <div className="quick-chips">
        {extraStock && (
          <button type="button" className="quick-chip active" onClick={() => onSelect(extraStock.code, false)}>
            <span className="quick-chip-tag">선택됨</span>
            <span>{extraStock.name}</span>
            {extraStock.changeRate !== null && (
              <span className={`quick-chip-rate num ${rateTone(extraStock.changeRate)}`}>{formatRate(extraStock.changeRate)}</span>
            )}
          </button>
        )}
        {watchlistStocks.map((st) => (
          <button
            key={st.code}
            type="button"
            className={`quick-chip ${st.code === selectedStock.code ? 'active' : ''}`}
            onClick={() => onSelect(st.code, true)}
          >
            <span>★ {st.name}</span>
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
