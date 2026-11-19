// 지금 보는 화면(메뉴·종목·탭·글)과 주소 맞추기 (2026-11-13 주소로 열기, 2026-11-16 V8 에서 화면 파일 밖으로 뗌)
import { useEffect, useRef, useState } from 'react';
import { buildSearch, readUrlState } from './urlState';

export function useUrlNav() {
  // 첫 화면은 주소에서 (링크 공유·즐겨찾기). 주소가 없으면 예전과 같은 기본 화면
  const [init] = useState(() => readUrlState(window.location.search));
  const [selectedStockCode, setSelectedStockCode] = useState(init.selectedStockCode || '005930');
  const [activeNav, setActiveNav] = useState(init.activeNav);
  const [stockViewMode, setStockViewMode] = useState(init.stockViewMode);
  const [stockTab, setStockTab] = useState(init.stockTab);
  const [selectedArticleId, setSelectedArticleId] = useState(init.selectedArticleId);

  // 화면이 바뀌면 주소도 바꿈 (뒤로 가기 한 칸 = 화면 이동 한 번). 처음 한 번은 바꿔치기만 (기록을 늘리지 않게)
  const ready = useRef(false);
  useEffect(() => {
    const search = buildSearch({ activeNav, selectedStockCode, stockViewMode, stockTab, selectedArticleId });
    if (search !== window.location.search) {
      const url = `${window.location.pathname}${search}${window.location.hash}`;
      if (ready.current) window.history.pushState(null, '', url);
      else window.history.replaceState(null, '', url);
    }
    ready.current = true;
  }, [activeNav, selectedStockCode, stockViewMode, stockTab, selectedArticleId]);

  // 뒤로·앞으로 가기: 주소를 읽어 화면을 맞춤 (주소가 이미 같으므로 위 효과가 다시 기록하지 않음)
  useEffect(() => {
    const onPop = () => {
      const st = readUrlState(window.location.search);
      setActiveNav(st.activeNav);
      if (st.selectedStockCode) setSelectedStockCode(st.selectedStockCode);
      setStockViewMode(st.stockViewMode);
      setStockTab(st.stockTab);
      setSelectedArticleId(st.selectedArticleId);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  return {
    selectedStockCode, setSelectedStockCode,
    activeNav, setActiveNav,
    stockViewMode, setStockViewMode,
    stockTab, setStockTab,
    selectedArticleId, setSelectedArticleId,
  };
}

// 탭 제목: 종목 화면이면 종목 이름 (즐겨찾기·탭 여러 개일 때 구분)
export function useDocumentTitle({ activeNav, stockViewMode, selectedStockCode }, stockName) {
  const titleStockName = activeNav === 'stock' && stockViewMode !== 'list' ? stockName : null;
  useEffect(() => {
    const page = { watchlist: '관심 종목', me: '내 정보', stock: stockViewMode === 'list' ? '종목 탐색' : null }[activeNav];
    const head = titleStockName ? `${titleStockName}(${selectedStockCode})` : page;
    document.title = head ? `${head} · StockNews` : 'StockNews · 오늘의 뉴스·공시';
  }, [activeNav, stockViewMode, titleStockName, selectedStockCode]);
}
