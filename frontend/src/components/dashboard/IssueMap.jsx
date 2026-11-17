import { useEffect, useRef, useState } from 'react';

/**
 * 이슈 맵 (2026-11-17): 오늘 많이 나온 종목을 한 판에. 칸 넓이 = 뉴스 글 수, 칸 색 = 그 종목에 대한 기사 감성
 * (긍정 수 - 부정 수) / 글 수. 색은 감성 초록·주황만 (주가 빨강·파랑은 시세 연동 뒤에 따로). 판단한 글이 없으면 점선 = 모름
 * 배치: squarified treemap (Bruls 외 2000). ponytail: 종목 50개 기준, 수백 개면 업종으로 한 번 묶기
 */
export function squarify(values, x, y, w, h) {
  const total = values.reduce((s, v) => s + v, 0);
  if (!total || w <= 0 || h <= 0) return values.map(() => ({ x, y, w: 0, h: 0 }));
  const scale = (w * h) / total;
  const areas = values.map((v) => v * scale);
  const out = [];
  let i = 0;
  let box = { x, y, w, h };
  const worst = (row, side) => {
    const sum = row.reduce((s, a) => s + a, 0);
    const max = Math.max(...row);
    const min = Math.min(...row);
    return Math.max((side * side * max) / (sum * sum), (sum * sum) / (side * side * min));
  };
  while (i < areas.length) {
    const side = Math.min(box.w, box.h);
    const row = [areas[i]];
    let j = i + 1;
    while (j < areas.length && worst([...row, areas[j]], side) <= worst(row, side)) row.push(areas[j++]);
    const sum = row.reduce((s, a) => s + a, 0);
    const wide = box.w >= box.h; // 넓으면 왼쪽에 세로 줄, 높으면 위에 가로 줄
    const thick = sum / side;
    let pos = wide ? box.y : box.x;
    row.forEach((a, k) => {
      const len = a / thick;
      out[i + k] = wide ? { x: box.x, y: pos, w: thick, h: len } : { x: pos, y: box.y, w: len, h: thick };
      pos += len;
    });
    box = wide
      ? { x: box.x + thick, y: box.y, w: box.w - thick, h: box.h }
      : { x: box.x, y: box.y + thick, w: box.w, h: box.h - thick };
    i = j;
  }
  return out;
}

// 감성 점수 → 칸 단계. 0.15 안쪽은 엇갈림(중립)
const tone = (pos, neg, n) => {
  if (!pos && !neg) return 'unknown';
  const net = (pos - neg) / Math.max(n, 4); // 글이 적으면 옅게: 1건 긍정이 13건 중 4건 긍정보다 진하지 않게
  if (net >= 0.5) return 'pos-3';
  if (net >= 0.3) return 'pos-2';
  if (net >= 0.15) return 'pos-1';
  if (net <= -0.5) return 'neg-3';
  if (net <= -0.3) return 'neg-2';
  if (net <= -0.15) return 'neg-1';
  return 'mixed';
};

export function IssueMap({ items, day, onSelect }) {
  const ref = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    // 처음 크기는 바로 잼 (ResizeObserver 는 창이 가려져 그리기가 멈추면 첫 알림이 늦음)
    const box = el.getBoundingClientRect();
    setSize({ w: box.width, h: box.height });
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const rows = items.filter((it) => it.articleCount > 0);
  const rects = squarify(rows.map((it) => it.articleCount), 0, 0, size.w, size.h);

  return (
    <section className="content-card issue-map-card" aria-label="이슈 맵">
      <div className="card-header">
        <div className="card-title">
          {day === '오늘' ? '오늘' : `${day} 기준`} 이슈 맵 <span className="count-badge num">{rows.length}</span>
        </div>
        <div className="issue-map-legend" aria-hidden="true">
          <span>넓이 = 뉴스 글 수 · 색 = 기사 내용</span>
          <i className="tone-neg-3" />
          <i className="tone-neg-1" />
          <i className="tone-mixed" />
          <i className="tone-pos-1" />
          <i className="tone-pos-3" />
          <span>부정 → 긍정</span>
          <i className="tone-unknown" />
          <span>판단 없음</span>
        </div>
      </div>
      <div className="issue-map" ref={ref}>
        {rows.length === 0 && <p className="issue-map-empty">아직 종목과 연결된 뉴스가 없습니다</p>}
        {rows.map((it, k) => {
          const r = rects[k];
          if (!r || r.w < 2 || r.h < 2) return null;
          const big = r.w > 90 && r.h > 52;
          const pos = it.positiveCount || 0;
          const neg = it.negativeCount || 0;
          return (
            <button
              key={it.stockCode}
              type="button"
              className={`issue-tile tone-${tone(pos, neg, it.articleCount)}`}
              style={{ left: r.x, top: r.y, width: r.w, height: r.h }}
              title={`${it.stockName} · 글 ${it.articleCount}건 (긍정 ${pos} · 부정 ${neg})${it.disclosureCount ? ` · 공시 ${it.disclosureCount}건` : ''}`}
              aria-label={`${it.stockName} 글 ${it.articleCount}건, 긍정 ${pos}건, 부정 ${neg}건. 종목 상세로 이동`}
              onClick={() => onSelect(it.stockCode)}
            >
              {r.w > 40 && r.h > 22 && <strong className={big ? 'big' : ''}>{it.stockName}</strong>}
              {big && (
                <span className="num">
                  글 {it.articleCount} · +{pos} −{neg}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
