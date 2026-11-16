// 관심 종목 관리 창: 검색해서 추가, 목록에서 등록·해제 (2026-11-16 V8 에서 화면 파일 밖으로 뗌)
import { Modal } from './Modal';

export function WatchModal({ count, query, setQuery, candidates, isInWatchlist, onToggle, onSubmit, onClose }) {
  return (
    <Modal
      titleId="watch-modal-title"
      title={`⭐ 나의 관심 종목 관리 (${count})`}
      closeLabel="관심종목 관리 모달 닫기"
      onClose={onClose}
      className="modal-wide"
    >
      <form className="watch-add-inline" onSubmit={onSubmit}>
        <input
          type="text"
          className="watch-inline-input"
          placeholder="종목명, 종목코드(6자리), 별칭 검색..."
          aria-label="모달 내 관심종목 검색"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="submit" className="btn-primary">
          + 관심 추가
        </button>
      </form>

      <div className="watch-modal-list">
        {candidates.map((s) => {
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
              <button type="button" className={`more-link2 ${added ? '' : 'active'}`} onClick={() => onToggle(s.code, s)}>
                {added ? '★ 등록됨 (해제)' : '+ 관심종목 추가'}
              </button>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
