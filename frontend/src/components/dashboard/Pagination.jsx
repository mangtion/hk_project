// V7 대시보드에서 나눈 파일 (2026-11-11). 동작은 나누기 전과 같음
import { Icon } from './Icon';

// [V7] A6: "총 N건 · n / N 페이지"와 번호 버튼을 한 묶음으로 가운데 정렬
export function Pagination({ currentPage, totalPages, totalItems, onPageChange }) {
  if (totalPages <= 1) {
    if (totalItems > 0) {
      return (
        <div className="pagination-bar">
          <div className="pagination-group">
            <span className="pagination-info num">총 {totalItems}건 · 1 / 1 페이지</span>
          </div>
        </div>
      );
    }
    return null;
  }

  const getPageNumbers = () => {
    const pages = [];
    const delta = 2;
    const left = Math.max(1, currentPage - delta);
    const right = Math.min(totalPages, currentPage + delta);

    for (let i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || (i >= left && i <= right)) {
        pages.push(i);
      }
    }

    const result = [];
    let prev = 0;
    for (const p of pages) {
      if (prev && p - prev > 1) {
        result.push('...');
      }
      result.push(p);
      prev = p;
    }
    return result;
  };

  const pageNumbers = getPageNumbers();

  return (
    <nav className="pagination-bar" aria-label="기사 목록 페이지 네비게이션">
      <div className="pagination-group">
        <span className="pagination-info num">
          총 {totalItems}건 · {currentPage} / {totalPages} 페이지
        </span>
        <div className="pagination-buttons">
          <button
            type="button"
            className="more-link2 page-nav-btn"
            disabled={currentPage <= 1}
            onClick={() => onPageChange(currentPage - 1)}
            aria-label="이전 페이지로 이동"
          >
            <Icon name="arrowLeft" /> 이전
          </button>

          <div className="page-number-group">
            {pageNumbers.map((p, idx) => {
              if (p === '...') {
                return (
                  <span key={`ellipsis-${idx}`} className="page-ellipsis" aria-hidden="true">
                    …
                  </span>
                );
              }
              const isCurrent = p === currentPage;
              return (
                <button
                  key={p}
                  type="button"
                  className={`more-link2 page-num-btn num ${isCurrent ? 'active' : ''}`}
                  onClick={() => onPageChange(p)}
                  aria-current={isCurrent ? 'page' : undefined}
                  aria-label={`${p} 페이지로 이동`}
                >
                  {p}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            className="more-link2 page-nav-btn"
            disabled={currentPage >= totalPages}
            onClick={() => onPageChange(currentPage + 1)}
            aria-label="다음 페이지로 이동"
          >
            다음 <Icon name="arrowRight" />
          </button>
        </div>
      </div>
    </nav>
  );
}

// 마지막 쪽에서 서버의 다음 100건 받기 (홈·종목·관심 종목, 11/18). more = { has, loading, onLoad }
export function LoadMoreButton({ more, atLastPage }) {
  if (!more?.has || !atLastPage) return null;
  return (
    <div className="load-more-row">
      <button type="button" className="more-link2" onClick={more.onLoad} disabled={more.loading}>
        {more.loading ? '받는 중…' : '이전 글 100건 더 받기'}
      </button>
    </div>
  );
}
