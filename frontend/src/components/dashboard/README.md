# V7 대시보드 조각 (2026-11-11 나눔)

`pages/DashboardPageV7.jsx` 한 파일(4,762줄)을 동작은 그대로 두고 나눴습니다. 상태(useState)와 API 부르기·처리 함수는 여전히 `DashboardPageV7.jsx` 에 있고, 아래 화면들은 받은 값으로 그리기만 합니다.

| 파일 | 내용 |
|---|---|
| `HomeView.jsx` | 홈: 글 목록·필터·오늘의 이슈 종목·소식 요약 |
| `StockView.jsx` | 종목: 종목 탐색 목록, 요약·감성 / 뉴스·공시 / 언급량 추이 / 종목 토론 탭 |
| `WatchlistView.jsx` | 관심 종목: 왼쪽 목록 + 글 모아 보기 |
| `ArticleList.jsx`, `ArticleDetail.jsx` | 글 목록 카드, 오른쪽 글 상세(연결 이유·근거 문장) |
| `StockPriceChart.jsx`, `MentionTrendChart.jsx` | 시세 차트, 언급량 그래프 (SVG) |
| `StockComments.jsx`, `Pagination.jsx`, `Badges.jsx` | 토론, 페이지 버튼, 감성·역할·시세 배지 |
| `constants.js`, `utils.js` | 메뉴·기간·안내 문구, 감성 세기·정렬·숫자 표기 |

- 확인: 나누기 전과 후를 가짜 API 로 띄워 홈·필터·다크 모드·로그인·종목 4개 탭·관심 종목 22개 장면의 화면 HTML 이 글자 하나까지 같음
- 화면 하나를 고칠 때 그 파일만 열면 됩니다. 새 상태가 필요하면 `DashboardPageV7.jsx` 에 만들고 props 로 넘깁니다
