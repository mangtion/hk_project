---
version: 1
slug: "frontend-src"
primary_target: "frontend/src"
related_targets: []
---

# 대시보드 (홈·종목·관심 종목)

Scope: frontend/src 전체 화면. Mode: operate.
Audience/task: 장중 PC 앞 개인 투자자가 관심 종목의 새 뉴스·공시를 짧게 여러 번 훑어봄. 기능·화면 구성 유지, 생김새만 교체. 빨강 상승/파랑 하락 유지.

## Direction contract

THESIS: 장 하루를 지하철 노선 한 줄로 읽는 소식판. 흰 카드 격자 위 알약 배지 대시보드(카테고리 기본값)를 거부한다.
OWN-WORLD: 흰 바탕, 먹색(#14171c) 굵은 고딕, 먹색 사이드 메뉴, 노선 막대와 역 원(4px 테두리), 노란 '현재 위치'(#f5b800)는 선택·지금에만. 감성은 초록/주황 점, 판단 보류는 점선 원. 카드·그림자·이모지·알약 대신 괘선과 표.
STORY: 들어오면 오늘 장 노선에서 소식이 몰린 시간대가 보이고, 노선 구간을 눌러 그 시간대 글만 보고, 표에서 주인공 종목과 기사 내용을 바로 읽는다.
FIRST VIEWPORT: 왼쪽 먹색 메뉴(208px), 가운데 위 제목+검색, 그 아래 장전·정규장·장후 노선(글=역, 노란 점=지금), 그 아래 감성 필터 줄과 촘촘한 글 표, 오른쪽 회색 패널에 이슈 종목 순위·소식 요약.
FORM: 지하철 안내 사인, 내 목록 4번째. seed:e2ca5c54995df798. 신호 동작: 장 노선 = 시간 필터. 판단 보류·시세 연동 전은 점선(분광 레일에서), 노랑은 선택에만(오리엔티어링에서), 파랑은 누를 수 있는 것에만(소비자 앱에서).
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
