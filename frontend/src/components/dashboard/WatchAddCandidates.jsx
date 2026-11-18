// 관심종목 빠른 추가: 검색어가 있으면 입력칸 아래 후보 (11/18: 예전엔 Enter 가 검색 1순위를 묻지 않고 추가)
export function WatchAddCandidates({ query, candidates, isInWatchlist, onPick }) {
  if (!query.trim()) return null;
  const open = candidates.filter((s) => !isInWatchlist(s.code)).slice(0, 5);
  if (open.length === 0) return null;
  return (
    <ul className="watch-add-candidates" aria-label="추가할 종목 후보">
      {open.map((s) => (
        <li key={s.code}>
          <button type="button" className="watch-add-candidate" onClick={() => onPick(s)}>
            <strong>{s.name}</strong> <span className="stock-code num">{s.code}</span>
            <span className="stock-meta">+ 추가</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
