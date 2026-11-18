---
name: StockNews
description: 장 하루를 지하철 노선 한 줄로 읽는 종목 뉴스·공시 소식판
colors:
  ink: "#14171c"
  ink-hover: "#2b3038"
  signal-yellow: "#f5b800"
  signal-yellow-soft: "#fff4cc"
  price-up: "#d6213a"
  price-up-soft: "#fde8eb"
  price-down: "#1e5bd8"
  price-down-soft: "#e3ecfd"
  sentiment-pos: "#0f7b52"
  sentiment-pos-soft: "#e2f3ea"
  sentiment-neg: "#c2410c"
  sentiment-neg-soft: "#fdebdf"
  paper: "#ffffff"
  surface-sub: "#f7f8f9"
  surface-muted: "#f1f2f4"
  text-sub: "#474c55"
  text-muted: "#5b616b"
  line-light: "#eceef1"
  line-soft: "#dfe2e6"
  line-strong: "#b9bec6"
  nav-text: "#c9ced6"
typography:
  headline:
    fontFamily: "'Pretendard', 'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 900
    letterSpacing: "-0.5px"
  title:
    fontFamily: "'Pretendard', 'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 900
    letterSpacing: "-0.3px"
  article-title:
    fontFamily: "'Pretendard', 'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', system-ui, sans-serif"
    fontSize: "15.5px"
    fontWeight: 700
  body:
    fontFamily: "'Pretendard', 'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', system-ui, sans-serif"
    fontSize: "13.5px"
    fontWeight: 400
    lineHeight: 1.48
  label:
    fontFamily: "'Pretendard', 'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 700
    fontFeature: "tnum"
rounded:
  hairline: "2px"
  sm: "4px"
  full: "50%"
spacing:
  row-y: "12px"
  gutter: "14px"
  page-x: "20px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.sm}"
  button-primary-hover:
    backgroundColor: "{colors.ink-hover}"
  button-outline:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
  segment-active:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.sm}"
  nav-rail:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.nav-text}"
    width: "200px"
  nav-item:
    textColor: "{colors.nav-text}"
    typography: "{typography.label}"
    padding: "11px 12px"
  article-row:
    backgroundColor: "transparent"
    typography: "{typography.article-title}"
    padding: "12px 8px 12px 36px"
  article-row-selected:
    backgroundColor: "{colors.signal-yellow-soft}"
  input-search:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.sm}"
  day-line-segment-on:
    backgroundColor: "{colors.signal-yellow-soft}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
---

# Design System: StockNews

## Overview

**Creative North Star: "지하철 안내 사인"**

장 하루를 노선 한 줄로 읽는 소식판이다. 흰 바탕에 먹색 굵은 고딕, 먹색 사이드 메뉴, 굵은 노선 막대와 테두리 원(역)이 화면의 뼈대다. 정보는 상자와 그림자가 아니라 괘선과 표로 나눈다. 소식이 몰린 시간대는 노선 위 역의 크기로 보이고, 노선 구간을 누르면 그 시간대 글만 남는다.

색은 뜻이 하나씩 정해진 신호다. 노랑은 '지금 고른 것'과 '지금 시각'에만, 빨강·파랑은 주가 등락에만, 초록·주황은 기사 내용(감성)에만 쓴다. 모르는 것(판단 보류, 시세 연동 전)은 점선으로 보인다. 금융 서비스답게 진지하고, 장식보다 중심 종목과 원문이 먼저다.

밀도는 높다. 장중에 짧게 여러 번 들어와 훑는 화면이므로 행 간격이 촘촘하고 본문은 13.5px다. 다크 모드는 같은 토큰 이름을 뒤집어 쓴다(먹색이 밝은 글자 색이 됨).

**Key Characteristics:**
- 흰 바탕 + 먹색(#14171c) 굵은 고딕, 먹색 메뉴 띠
- 카드·그림자·알약 대신 괘선, 굵은 먹색 머리 선, 표
- 노선 막대와 4px 테두리 역 원이 시그니처
- 한 색 한 뜻: 노랑=선택·지금, 빨강/파랑=주가, 초록/주황=기사 내용, 점선=모름
- 모서리는 거의 직각(2~4px), 둥근 것은 역·점·순위 원뿐

## Colors

먹색과 흰색이 대부분을 차지하고, 색은 의미가 정해진 신호로만 들어온다.

### Primary
- **먹색 (Ink)**: 글자, 누를 수 있는 기본 버튼, 활성 세그먼트, 표·판 머리의 2px 굵은 선, 사이드 메뉴 바탕, 노선의 정규장 구간. 다크 모드에서는 밝은 회백(#eef0f2)으로 뒤집혀 같은 역할을 한다.
- **안내 노랑 (Signal Yellow)**: 지금 고른 것과 지금 시각에만. 선택한 메뉴의 왼쪽 띠와 아이콘, 선택한 글의 역, 노선의 '지금' 점, 선택한 노선 구간, 텍스트 선택, 키보드 포커스 링. 옅은 노랑은 선택한 행·구간의 바탕과 수집 지연 경고 띠.

### Secondary
- **상승 빨강 / 하락 파랑 (Price Up / Down)**: 주가 등락률과 가격 변화에만. 한국 관례이며 제품 제약이다.

### Tertiary
- **긍정 초록 / 부정 주황 (Sentiment Pos / Neg)**: 기사 내용 감성의 점, 역 원 테두리, 감성 글자. 주가 색과 섞지 않는다. 중립은 보조 글자 회색.

### Neutral
- **흰 종이 (Paper)**: 바탕과 판.
- **옅은 면 (Surface Sub / Muted)**: 행 hover, 인용 바탕, 오른쪽 패널.
- **보조·흐린 글자 (Text Sub / Muted)**: 메타 정보, 시각, 표 머리 글자, 판단 보류 표시.
- **괘선 세 단계 (Line Light / Soft / Strong)**: 행 구분선 / 머리줄·입력 구분 / 노선 막대·외곽선 버튼 테두리.
- **메뉴 글자 (Nav Text)**: 먹색 메뉴 띠 위 비활성 메뉴 글자.

### Named Rules
**한 색 한 뜻 규칙.** 같은 화면에서 같은 색은 같은 뜻이다. 노랑은 선택·지금, 빨강/파랑은 주가, 초록/주황은 기사 내용. 셋을 서로 빌려 쓰지 않는다.

**노랑은 지금 규칙.** 노랑이 장식·강조·브랜드 색으로 쓰이면 '지금 고른 것'의 뜻이 무너진다. 고른 것이 없으면 화면에 노랑도 없다.

**점선은 모름 규칙.** 판단 보류 기사, 시세 연동 전 값, 모두 판단 보류인 역은 점선 테두리로 그린다. 색을 칠해 아는 척하지 않는다.

## Typography

**Display Font:** Pretendard 가변 글꼴 v1.3.9, 프로젝트에 직접 넣어 씀 (fallback: Malgun Gothic, Apple SD Gothic Neo, Noto Sans KR, system-ui)
**Body Font:** 같은 글꼴 하나

**Character:** 안내 사인처럼 굵은(700~900) 고딕 한 벌로 위계를 무게와 크기로만 만든다. 숫자는 tabular-nums로 자릿수를 맞춘다.

**글꼴 출처:** `/fonts/PretendardVariable.woff2` (가변 굵기 45~920, font-display: swap, SIL OFL 1.1, 라이선스 `frontend/public/fonts/Pretendard-OFL.txt`). 외부 CDN에서 불러오지 않는다.

### Hierarchy
- **Headline** (900, 22~23px, -0.5px): 종목 상세의 종목명과 현재가.
- **Title** (900, 16px, -0.3px): 판·구역 제목. 아래에 2px 먹색 선이 붙는다.
- **Article title** (700, 15.5px): 글 목록의 기사 제목. 목록에서 가장 먼저 읽히는 글자.
- **Body** (400, 13.5px, 1.48): 요약, 설명.
- **Label** (700, 11.5~12px, tabular-nums): 노선 구간 이름·시각 눈금, 감성 글자, 표 머리, 메타.

### Named Rules
**무게로 말하기 규칙.** 위계는 굵기(400/700/900)와 크기로만 만든다. 색 글자나 대문자 장식으로 위계를 만들지 않는다.

## Layout

왼쪽에 먹색 메뉴 띠(펼침 200px, 접힘 64px), 오른쪽 본문은 최대 1260px, 좌우 20px 여백, 구역 사이 14px. 홈은 2:1 격자(글 목록 : 오른쪽 회색 패널)로, 위에서 아래로 제목+검색 → 오늘 장 노선 → 감성 필터 줄 → 글 목록이다. 행은 위아래 12px의 촘촘한 간격이다.

640px 이하에서는 메뉴가 위쪽 48px 가로 띠로 바뀌고(브랜드명·접기 버튼·갱신 시각·다크 모드 글자 숨김), 검색이 머리줄 아래 한 줄을 다 쓰며, 노선 구간 이름은 짧은 이름(장전/정규장/장후)으로, 역 원은 0.7배로 줄어든다.

## Elevation & Depth

평면이다. 판과 행에는 그림자가 없고(`--shadow-card: none`), 깊이는 괘선 굵기(1px 구분선 / 2px 먹색 머리 선)와 옅은 면 색으로 만든다. 유일한 그림자는 떠 있는 층(자동완성 목록 같은 팝오버)에만 쓴다.

### Shadow Vocabulary
- **팝오버** (`box-shadow: 0 8px 24px rgba(20, 23, 28, 0.16)`, 다크 `0 10px 28px rgba(0,0,0,0.6)`): 화면 위에 떠서 다른 내용을 가리는 목록에만.

### Named Rules
**괘선이 깊이 규칙.** 구역은 그림자나 상자가 아니라 선으로 나눈다. 판 머리는 2px 먹색 선, 행 사이는 1px 옅은 선.

## Shapes

거의 직각이다. 버튼·입력·세그먼트·판은 4px, 글자 테두리 표시(공시·업종 등 남은 표시)는 2px, 행·띠·탭은 0이다. 둥근 것은 의미가 있는 원뿐이다: 노선의 역(4px 테두리), 순위 원(2px 테두리, 22px, 1위만 먹색 채움), 감성 점(8px). 노선 막대는 8px 두께의 둥근 끝 띠, 세로 글 노선은 4px 띠다.

아이콘은 직접 그린 24px 격자, 2px 선, 둥근 끝·이음의 SVG 한 벌이며 글자 크기(1em)를 따른다.

## Components

### Buttons
- **Shape:** 거의 직각 (4px)
- **Primary:** 먹색 바탕, 흰 글자, 그림자 없음. hover는 한 단계 밝은 먹색. 비활성은 투명도 0.55.
- **Outline:** 투명 바탕, 진한 괘선 테두리, hover에서 테두리만 먹색.
- **Focus:** 노랑 2px 외곽선, 2px 띄움.

### Chips (감성 필터)
- **Style:** 4px 사각 칸, 앞에 8px 감성 점(판단 보류는 점선 원).
- **State:** 고른 칸은 먹색 바탕·흰 글자. 감성 색으로 칠하지 않는다.

### Cards / Containers
- **Corner Style:** 0 (판 상자 자체를 없앰)
- **Background:** 투명 위 흰 바탕
- **Shadow Strategy:** 없음
- **Border:** 상자 테두리 대신 판 제목 아래 2px 먹색 선
- **Internal Padding:** 좌우 4px

### Inputs / Fields
- **Style:** 흰 바탕, 진한 괘선 1px, 4px 모서리.
- **Focus:** 테두리가 먹색으로, 그림자 없음.

### Navigation
- **Style:** 먹색 띠, 메뉴마다 선 아이콘(뉴스·차트·별). 번호 원은 단계 순서처럼 읽혀서 뺌 (2026-11-17). 글자 700/14px.
- **States:** hover는 흰 6% 덧칠, 활성은 흰 8% 덧칠 + 왼쪽 3px 노랑 띠(좁은 화면은 아래 띠) + 아이콘이 노랑.
- **Mobile:** 위쪽 48px 가로 띠, 가로 스크롤.

### Tables
- **Head:** 2px 먹색 아래 선, 흐린 700 글자, 바탕 없음.
- **Rows:** 1px 옅은 선, hover는 옅은 면.

### 오늘 장 노선 (DayLine, 시그니처)
하루를 장 시작 전(18%) · 정규장 09:00–15:30(64%) · 장 마감 후(18%) 세 구간의 8px 노선으로 그린다. 정규장 구간만 먹색, 나머지는 진한 회색. 오늘 글은 시간대 묶음(정규장 30분, 그 밖 1시간)마다 역 하나가 되고, 역 크기는 글 수, 역 테두리 색은 가장 많은 기사 내용(모두 판단 보류면 점선 회색). 지금 시각은 노랑 원(16px, 3px 먹색 테두리). 구간은 누르는 버튼이다: 고르면 옅은 노랑 바탕 + 구간 막대가 노랑, 다시 누르면 풀린다. 전환은 0.18s ease-out, 동작 줄이기 설정에서는 꺼진다.

### 세로 글 노선 (글 목록)
글 목록 왼쪽에 4px 회색 세로 노선, 글마다 14px 역 원(3px 테두리, 기사 내용 색). 고른 글은 역이 노랑으로 채워지고 행 바탕이 옅은 노랑이 된다.

### 상태 표시
- **감성 글자:** 8px 점 + 700 글자, 알약 바탕 없음.
- **메타 정보:** 상자 없는 흐린 글자를 '·'로 잇는다.
- **시세 연동 전:** 점선 2px 모서리 표시.
- **수집 지연 경고:** 옅은 노랑 띠 + 아래 2px 노랑 선, 먹색 글자.

## Do's and Don'ts

### Do:
- **Do** 노랑(#f5b800)은 선택한 것과 지금 시각에만 쓴다.
- **Do** 주가 등락은 빨강 상승 / 파랑 하락, 기사 내용은 초록 긍정 / 주황 부정으로 따로 쓴다.
- **Do** 판단 보류·시세 연동 전처럼 모르는 것은 점선으로 그린다.
- **Do** 구역은 2px 먹색 머리 선과 1px 괘선으로 나눈다.
- **Do** 아이콘은 24px 격자 2px 선의 직접 그린 SVG 한 벌에서 가져온다.
- **Do** 숫자는 tabular-nums로 자릿수를 맞춘다.

### Don't:
- **Don't** 이모지 아이콘, 알약 배지, 카드 상자, 그림자 남발을 쓰지 않는다 (PRODUCT.md 확인 사항).
- **Don't** 감성 색으로 주가를, 주가 색으로 감성을 칠하지 않는다.
- **Don't** 노랑을 장식·강조·브랜드 색으로 쓰지 않는다.
- **Don't** 팝오버가 아닌 곳에 그림자를 쓰지 않는다.
- **Don't** 장난스러운 은유·게임 요소를 넣지 않는다. 노선은 시간 필터이지 놀이가 아니다.
