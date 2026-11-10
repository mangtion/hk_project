# 프론트 ↔ 백엔드 연결 (`src/api`)

화면(`DashboardPage.jsx`)은 이 폴더를 통해 백엔드 API 를 부릅니다. 가짜 데이터(`mocks/mockData.js`)는 2026-11-04 에 지웠습니다.

## 파일

| 파일 | 하는 일 |
|---|---|
| `client.js` | 공용 호출 함수 (`apiGet`·`apiPost`·`apiDelete`), 오류(`ApiError`), 로그인 토큰 보관(`tokenStore`) |
| `index.js` | API 목록 (`stockApi`, `articleApi`, `searchApi`, `authApi`, `watchlistApi`, `boardApi`, `statusApi`, `quoteApi`). 주소·조건은 `docs/api.md`와 같음 |
| `adapters.js` | 백엔드 응답 → 화면 모양 (`toUiStock`, `toUiArticle`, `toUiSummary`, `toUiMentionSeries`) |

## 실행

1. 백엔드 켜기 (`docs/setup.md`). 진짜 뉴스·공시·종목 연결(AI 데이터, 본문 없음)이 기본으로 들어감 (setup.md 2절)
2. `cd frontend && npm run dev` → <http://localhost:5173>
3. `/api` 요청은 `vite.config.js` 프록시가 `localhost:8080`으로 넘김 (코드에 서버 주소를 쓰지 않음)
   - 배포할 때만 `frontend/.env`에 `VITE_API_BASE_URL=https://백엔드주소`

## 연결 현황

| 화면 | API | 상태 |
|---|---|---|
| 통합 검색 (종목 + 글) | `searchApi.all` | ✅ |
| 종목 찾기, 관심 종목 추가 검색 | `stockApi.search` | ✅ 서버가 찾은 순서 그대로 |
| 홈·종목·관심 종목 글 목록 | `articleApi.list`, `watchlistApi.articles` + `toUiArticle` | ✅ 감성 필터만 화면에서 거름 (API 조건 없음) |
| 글 상세 (연결 이유·근거 문장·가까운 SNS) | `articleApi.get` | ✅ 뉴스만. SNS 글은 원문으로 바로 이동 (네이버 약관 특약 2.1, `docs/api.md`) |
| 이슈 순위 | `stockApi.issues` | ✅ 뉴스 기준. 급상승·급하락 탭은 시세가 켜져야 의미 있음 |
| 종목 요약·감성 비율 | `stockApi.summary` + `toUiSummary` | ✅ 없으면 "준비 중" |
| 요약 다시 생성 | `stockApi.regenerate` | ✅ 로그인 필요, LLM 비용 발생. 글 상세의 재생성 버튼은 글이 아니라 종목 요약을 다시 만드는 것이라 뺌 |
| 언급량 추이 | `stockApi.mentions` + `toUiMentionSeries` | ✅ |
| 로그인·회원가입 | `authApi` | ✅ |
| 관심 종목 | `watchlistApi` | ✅ 로그인했을 때만. 로그아웃 상태는 빈 목록 |
| 종목 토론 | `boardApi` | 🧪 게시판 글 1건 = 화면 의견 1건으로 맞춤. 제목은 의견 앞 200자. 글마다 상세를 불러서 최근 20건만. 내 공감 여부는 API 가 안 줘서 새로 열면 안 보임. 화면을 어떻게 할지 프론트 확인 필요 |
| 마지막 갱신 시각 | `statusApi.get` | ✅ |
| 현재가 | `quoteApi` | ✅ 서버에서 시세가 꺼져 있으면 503 → 시세 칸 "-", 다시 안 부름 |
| 시장 지수 (코스피·코스닥·환율) | 없음 | ⬜ API 가 없어 "지수 준비 중" |

## 지킬 것

- **화면마다 맞는 API를 부릅니다.** 종목 검색 API(`/api/stocks`)는 이름·코드·시장·업종만 줍니다.
  시세·매칭 수·감성은 다른 API에 있으니, 검색 결과로 다른 화면을 채우지 않습니다.
- **없는 값은 지어내지 않습니다.** 감성 %나 연결 이유를 기본값으로 채우면 진짜 결과처럼 보입니다.
  비워 두고 "준비 중"으로 표시합니다 (`adapters.js` 원칙).
- 전체 종목(2,655개)을 미리 받아 두지 않습니다. 검색어가 있을 때만 서버에 묻습니다.
- 목록 응답은 `{ items, totalCount }`입니다 (`docs/api.md` 1절).
- 화면 파일은 서준님(프론트) 담당입니다. 화면을 바꾸는 PR은 서준님 리뷰를 받고 합칩니다.
- 실제로 눌러 보고 올립니다. 예: "삼전" → 삼성전자, "현대차" → 현대자동차.
- 포트 5173 을 Windows 가 예약한 PC 도 있습니다 (`netsh interface ipv4 show excludedportrange protocol=tcp`). 다른 포트로 띄우면 백엔드 `APP_CORS_ALLOWEDORIGINS` 에 그 주소를 넣어야 POST 가 됩니다.
- 올리기 전에 `npm run lint`, `npm run build`. PR에서도 `frontend-ci`가 같은 검사를 돌려 ✅/❌를 보여 줍니다.
- 서버 주소(`http://localhost:8080`)를 코드에 쓰지 않습니다. `/api/...`로 부르면 개발 땐 프록시가, 배포 땐 `VITE_API_BASE_URL`이 맞춰 줍니다.
