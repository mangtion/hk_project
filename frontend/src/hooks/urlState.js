// 주소(URL) ↔ 화면 상태 (2026-11-13). 즐겨찾기·링크 공유·뒤로 가기가 되게
//   /                        홈            /?article=123          홈 + 글 상세
//   /?stock=005930&tab=news  종목 상세(탭)  /?view=stocks          종목 탐색 목록
//   /?view=watchlist         관심 종목
//   /?view=me                내 정보 (11/18)
// 주소는 누구나 손으로 고칠 수 있음 → 모양이 맞는 값만 받고 나머지는 버림 (기본 화면으로)
import { STOCK_TABS } from '../components/dashboard/constants';

const TABS = STOCK_TABS.map((t) => t.key);
const STOCK_CODE = /^[0-9A-Z]{6}$/; // 종목코드 6자리 (숫자, 일부 신규 종목은 영문 포함)
const ARTICLE_ID = /^\d{1,12}$/;

/** location.search → { activeNav, selectedStockCode?, stockViewMode, stockTab, selectedArticleId } (없는 칸은 기본값) */
export function readUrlState(search) {
  const p = new URLSearchParams(search);
  const stock = (p.get('stock') || '').toUpperCase();
  const article = p.get('article') || '';
  const view = p.get('view');
  const state = {
    activeNav: 'home',
    stockViewMode: 'detail',
    stockTab: TABS.includes(p.get('tab')) ? p.get('tab') : 'summary',
    selectedArticleId: ARTICLE_ID.test(article) ? article : null,
  };
  if (STOCK_CODE.test(stock)) {
    state.activeNav = 'stock';
    state.selectedStockCode = stock;
  } else if (view === 'stocks') {
    state.activeNav = 'stock';
    state.stockViewMode = 'list';
    state.selectedArticleId = null;
  } else if (view === 'watchlist') {
    state.activeNav = 'watchlist';
  } else if (view === 'me') {
    state.activeNav = 'me';
  }
  return state;
}

/** 화면 상태 → "?stock=…" (홈이면 "") */
export function buildSearch({ activeNav, selectedStockCode, stockViewMode, stockTab, selectedArticleId }) {
  const p = new URLSearchParams();
  const stockList = activeNav === 'stock' && stockViewMode === 'list';
  if (stockList) {
    p.set('view', 'stocks');
  } else if (activeNav === 'stock' && selectedStockCode) {
    p.set('stock', selectedStockCode);
    if (stockTab && stockTab !== 'summary') p.set('tab', stockTab);
  } else if (activeNav === 'watchlist') {
    p.set('view', 'watchlist');
  } else if (activeNav === 'me') {
    p.set('view', 'me');
  }
  if (selectedArticleId && !stockList) p.set('article', String(selectedArticleId));
  const s = p.toString();
  return s ? `?${s}` : '';
}
