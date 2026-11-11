// V7 대시보드에서 나눈 파일 (2026-11-11). 동작은 나누기 전과 같음

// 1계층: 왼쪽 사이드바 네비게이션 메뉴 (장소 이동 전용)
export const NAV_ITEMS = [
  { key: 'home', icon: '🏠', label: '홈', title: '시장 종합 & 실시간 뉴스·공시 매칭' },
  { key: 'stock', icon: '📊', label: '종목', title: '종목 탐색 & 개별 종목 대시보드' },
  { key: 'watchlist', icon: '⭐', label: '관심 종목', title: '내 관심 종목 & 뉴스·공시 모아보기' },
];

// 2계층: 개별 종목 상세 내부 가로 탭 (.stock-tabs)
export const STOCK_TABS = [
  { key: 'summary', icon: '📑', label: '요약·감성' },
  { key: 'news', icon: '📰', label: '뉴스·공시' },
  { key: 'mention', icon: '📈', label: '언급량 추이' },
  { key: 'board', icon: '🗣️', label: '종목 토론' },
];

// 상단 시장 지수 3단 요약 데이터 (복원)
export const MARKET_INDICES_DATA = [
  {
    key: 'KOSPI',
    name: '코스피',
    value: '-',
    changeText: '시세 연동 전',
    tone: 'neu',
  },
  {
    key: 'KOSDAQ',
    name: '코스닥',
    value: '-',
    changeText: '시세 연동 전',
    tone: 'neu',
  },
  {
    key: 'USD_KRW',
    name: '원/달러',
    value: '-',
    changeText: '시세 연동 전',
    tone: 'neu',
  },
];

export const TREND_PERIODS = [
  { key: 'today', label: '오늘 (1시간)' },
  { key: '7d', label: '7일 (1일)' },
  { key: '30d', label: '30일 (1일)' },
];

export const ARTICLE_PERIODS = [
  { key: 'ALL', label: '전체 기간' },
  { key: '0', label: '오늘' },
  { key: '7', label: '7일' },
  { key: '30', label: '30일' },
];

// 출처 탭: SNS는 1차에서 수집하지 않음(#93) → 뉴스와 공시(DART)만
export const CHANNEL_FILTERS = [
  { key: 'ALL', label: '전체' },
  { key: 'NEWS', label: '📰 뉴스' },
  { key: 'DISCLOSURE', label: '📑 공시' },
];

// 기사 내용 감성 (주가 판단 낱말은 쓰지 않음). NONE = 판단 보류 (AI가 판단하지 않은 글, 제목만 연결한 기사 등)
export const SENTIMENT_KEYS = ['POSITIVE', 'NEGATIVE', 'NEUTRAL'];

export const AI_NOTE_TEXT = 'AI가 기사 내용으로 판단 · 주가 예측 아님 · 틀릴 수 있음';

export const PRICE_MOVE_TIP = '제목이 주가가 이미 움직인 뒤 쓴 기사입니다(이미 반영됐을 수 있음)';

export const CORRECTION_TIP = '이미 낸 공시를 고쳐 다시 낸 정정 공시입니다(새 소식이 아닐 수 있음)';

export const SAME_NEWS_TIP = '같은 종목·24시간 안·제목이 비슷한 기사를 같은 소식으로 묶은 수입니다(묶음은 틀릴 수 있음)';

export const COMMENT_TAGS = {
  summary: { label: '뉴스', className: 'tag-news' },
  news: { label: '뉴스', className: 'tag-news' },
  // 예전에 쓴 [SNS] 말머리 의견도 그대로 보이게 남겨 둠 (새로 고르는 말머리에서는 뺌)
  sns: { label: 'SNS', className: 'tag-sns' },
  mention: { label: '언급량', className: 'tag-mention' },
  board: { label: '뉴스', className: 'tag-news' },
};

export const COMMENT_TAG_PATTERN = /^\[(뉴스|SNS|언급량)\]\s*/;

// 의견 하나 = 게시판 글 하나 (서버 게시판 제목 칸이 200자라 그 길이에 맞춤)
export const COMMENT_MAX_LENGTH = 200;

// 오늘의 이슈 종목: 홈 TOP 7, 종목 탐색 기본 목록은 같은 응답의 앞쪽 50개
export const ISSUE_LIMIT = 50;

export const PERIOD_PARAM = { 0: 'today', 7: '7d', 30: '30d' };
