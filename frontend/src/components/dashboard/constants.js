// V7 대시보드에서 나눈 파일 (2026-11-11). 동작은 나누기 전과 같음

// 1계층: 왼쪽 사이드바 네비게이션 메뉴 (장소 이동 전용)
export const NAV_ITEMS = [
  { key: 'home', icon: 'news', label: '오늘의 소식', title: '오늘의 뉴스·공시' },
  { key: 'stock', icon: 'chart', label: '종목', title: '종목 찾기와 종목 상세' },
  { key: 'watchlist', icon: 'star', label: '관심 종목', title: '내 관심 종목 뉴스·공시' },
];

// 2계층: 개별 종목 상세 내부 가로 탭 (.stock-tabs)
export const STOCK_TABS = [
  { key: 'summary', icon: '', label: '요약·감성' },
  { key: 'news', icon: '', label: '뉴스·공시' },
  { key: 'mention', icon: '', label: '언급량 추이' },
  { key: 'board', icon: '', label: '종목 토론' },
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
  { key: 'NEWS', label: '뉴스' },
  { key: 'DISCLOSURE', label: '공시' },
];

// 기사 내용 감성 (주가 판단 낱말은 쓰지 않음). NONE = 판단 보류 (AI가 판단하지 않은 글, 제목만 연결한 기사 등)
export const SENTIMENT_KEYS = ['POSITIVE', 'NEGATIVE', 'NEUTRAL'];

export const AI_NOTE_TEXT = 'AI가 기사 내용으로 판단 · 주가 예측 아님 · 틀릴 수 있음';

export const PRICE_MOVE_TIP = '제목이 주가가 이미 움직인 뒤 쓴 기사입니다(이미 반영됐을 수 있음)';

export const CORRECTION_TIP = '이미 낸 공시를 고쳐 다시 낸 정정 공시입니다(새 소식이 아닐 수 있음)';

// 시각을 나눈 것일 뿐 주가 반영 여부를 판단하지 않음 (2026-11-13)
export const SESSION_TIP = '글이 나온 시각이 정규장(평일 09:00~15:30) 앞·안·뒤 중 어디인지입니다. 공휴일은 따지지 않습니다';

// 공시 감성을 판단하지 않는 이유 (dart.py CONTEXT_DEPENDENT 와 같은 유형). 호재·악재 같은 판단 낱말은 쓰지 않음 (2026-11-13)
export const CONTEXT_TIP = '자기주식 취득·처분, 유상·무상증자, 공급계약은 목적과 방식(누구에게 증자하는지, 취득한 주식을 소각하는지 등)에 따라 주주에게 미치는 영향이 달라서 AI가 좋고 나쁨을 판단하지 않았습니다. 원문에서 목적과 방식을 확인해 주세요';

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

// 글 목록 한 쪽에 보이는 글 수 (홈·종목·관심 종목 같이, 2026-11-16)
export const ARTICLE_PAGE_SIZE = 10;
