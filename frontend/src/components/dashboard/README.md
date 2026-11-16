# 대시보드 조각 (2026-11-11 나눔, 2026-11-16 V8 에서 한 번 더)

V7 한 파일(4,762줄)을 11/11 에 화면별로 나눴고, 11/16 V8 에서 남은 상태·서버 부르기(1,992줄)를 `src/hooks/` 로 옮겼습니다.
`pages/DashboardPageV8.jsx` 는 훅과 조각을 모으고 화면 이동만 맡습니다 (593줄, useState 12·useEffect 3).

| 파일 | 내용 |
|---|---|
| `HomeView.jsx` | 홈: 글 목록·필터·오늘의 이슈 종목·소식 요약 |
| `StockView.jsx` | 종목: 종목 탐색 목록, 요약·감성 / 뉴스·공시 / 언급량 추이 / 종목 토론 탭 |
| `WatchlistView.jsx` | 관심 종목: 왼쪽 목록 + 글 모아 보기 |
| `ArticleList.jsx`, `ArticleDetail.jsx` | 글 목록 카드, 오른쪽 글 상세(연결 이유·근거 문장) |
| `StockPriceChart.jsx`, `MentionTrendChart.jsx` | 시세 차트, 언급량 그래프 (SVG) |
| `StockComments.jsx`, `Pagination.jsx`, `Badges.jsx` | 토론, 페이지 버튼, 감성·역할·시세 배지 |
| `SearchBox.jsx`, `SideNav.jsx`, `QuickSwitch.jsx` | 상단 통합 검색(검색 상태는 이 안에만), 왼쪽 메뉴, 관심 종목 빠른 전환 (11/16) |
| `Modal.jsx`, `AuthModal.jsx`, `WatchModal.jsx`, `Methodology.jsx` | 창 공통 틀(바깥 누르기·Esc 닫기), 로그인, 관심 종목 관리, 판단 방법 (11/16) |
| `constants.js`, `utils.js` | 메뉴·기간·안내 문구, 감성 세기·정렬·숫자 표기 |

훅 (`src/hooks/`, 11/16)

| 파일 | 내용 |
|---|---|
| `useUrlNav.js` | 지금 화면(메뉴·종목·탭·글) ↔ 주소, 탭 제목 |
| `useStockDirectory.js` | 화면에 나온 종목과 현재가, 현재가 여러 개 받기 |
| `useArticleFeeds.js` | 거르기 조건·쪽 번호, 홈·종목·관심 종목 글 목록과 감성 칩 숫자 |
| `useArticleDetails.js` | 글 상세(연결 이유·근거) |
| `useWatchlist.js` | 관심 종목 목록·추가·삭제·추가 후보·새 소식 |
| `useDashboardData.js` | 다크 모드·메뉴 접기·알림·로그인 사용자·요약·언급량·토론 (11/13) |

- 확인 (11/16): 나누기 전 V7 과 V8 을 실제 서버로 띄워 화면 11개 × 밝은/다크 22장면에서 모든 요소의 계산된 스타일(색·여백·배치 등 44개 속성)이 같음. 다른 것은 그사이 새로 모인 기사로 목록이 바뀐 것뿐. `npm test` 39/39
- 화면 하나를 고칠 때 그 파일만 열면 됩니다. 새 상태는 관련 훅에 만들고, 화면 사이에 오가는 것만 `DashboardPageV8.jsx` 에서 넘깁니다
