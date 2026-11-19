import { useEffect, useRef, useState } from 'react';
import { quoteApi } from '../../api';
import { useApi } from '../../hooks/useApi';

/**
 * 시장 지도 (2026-11-17): 시총 상위 종목을 업종별로 묶은 판. 칸 넓이 = 시가총액, 칸 색 = 오늘 등락률
 * (빨강 오름 · 파랑 내림, DESIGN.md: 빨강·파랑은 주가 등락에만). 데이터는 /api/quotes/market-map (코스피·코스닥 시총 상위 각 30개,
 * 업종은 거래소 업종, marketCap 억 원 — 11/18 팀 API 로 맞춤), 1분마다
 * 배치: squarified treemap (Bruls 외 2000)를 두 번 — 업종 판을 먼저 나누고, 업종 안에서 종목을 다시 나눔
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

// 등락률(%) → 칸 단계. 0 이면 보합
export const changeTone = (rate) => {
  const r = Number(rate) || 0;
  if (r >= 3) return 'up-3';
  if (r >= 1) return 'up-2';
  if (r > 0) return 'up-1';
  if (r <= -3) return 'down-3';
  if (r <= -1) return 'down-2';
  if (r < 0) return 'down-1';
  return 'flat';
};

// 업종으로 묶음. 업종 순서 = 업종 시총 합 큰 순, 업종 안 = 시총 큰 순. 업종을 모르면 '기타'
export function groupBySector(items) {
  const groups = new Map();
  items
    .filter((it) => it.marketCap > 0)
    .forEach((it) => {
      const key = it.sector || '기타';
      if (!groups.has(key)) groups.set(key, { sector: key, total: 0, items: [] });
      const g = groups.get(key);
      g.total += it.marketCap;
      g.items.push(it);
    });
  return [...groups.values()]
    .map((g) => ({ ...g, items: g.items.sort((a, b) => b.marketCap - a.marketCap) }))
    .sort((a, b) => b.total - a.total);
}

const SECTOR_LABEL_H = 18; // 업종 이름 띠 높이
const NARROW_LIMIT = 15; // 폰 폭(판 560px 미만)에서는 상위 15종목만

const signed = (r) => `${r > 0 ? '+' : ''}${Number(r).toFixed(2)}%`;

// 칸 넓이는 값의 제곱근에 비례 (11/18: 그대로 쓰면 삼성전자 한 칸이 판 절반을 먹어 나머지가 글씨도 안 들어감)
export const tileWeight = (v) => Math.sqrt(Math.max(Number(v) || 0, 0));

export function MarketMap({ onSelect, toggle = null, onQuoteOff }) {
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

  const map = useApi((signal) => quoteApi.marketMap({ signal }), [], { refreshMs: 60_000 });
  // 코스피 30 + 코스닥 30 이 시장별로 오므로 시총 큰 순으로 다시 세움 (폰에서 앞 15개만 쓸 때 코스닥 대형주가 빠지지 않게)
  const all = [...(map.data?.items || [])].sort((a, b) => b.marketCap - a.marketCap);
  const items = size.w > 0 && size.w < 560 ? all.slice(0, NARROW_LIMIT) : all;
  const groups = groupBySector(items);
  const groupRects = squarify(groups.map((g) => g.items.reduce((s, it) => s + tileWeight(it.marketCap), 0)), 0, 0, size.w, size.h);

  const quoteOff = map.error?.code === 'QUOTE_DISABLED';
  // 시세가 꺼져 있으면 부모가 기사 지도로 바꾸게 알림 (11/18: 첫 화면이 빈 상자로 뜨던 문제)
  useEffect(() => {
    if (quoteOff) onQuoteOff?.();
  }, [quoteOff, onQuoteOff]);
  let empty = null;
  if (quoteOff) empty = '실시간 시세 연동 전입니다. 시세가 연결되면 시가총액 상위 종목이 업종별로 표시됩니다.';
  else if (map.error) empty = '시장 지도를 불러오지 못했습니다. 잠시 뒤 다시 시도합니다.';
  else if (map.loading && !map.data) empty = '시장 지도를 불러오는 중입니다.';
  else if (groups.length === 0) empty = '표시할 종목이 없습니다.';

  return (
    <section className="content-card issue-map-card" aria-label="시장 지도">
      <div className="card-header">
        <div className="card-title">
          시장 지도 <span className="count-badge num">{items.length}</span>
        </div>
        {toggle}
        <div className="issue-map-legend" aria-hidden="true">
          <span>코스피·코스닥 시총 상위 · 업종별 · 넓이 = 시가총액(√)</span>
          <i className="chg-down-3" />
          <i className="chg-down-1" />
          <i className="chg-flat" />
          <i className="chg-up-1" />
          <i className="chg-up-3" />
          <span>내림 → 오름</span>
        </div>
      </div>
      <div className="issue-map" ref={ref}>
        {empty && <p className="issue-map-empty">{empty}</p>}
        {!empty &&
          groups.map((g, gi) => {
            const gr = groupRects[gi];
            if (!gr || gr.w < 2 || gr.h < 2) return null;
            const labelH = gr.h > 60 && gr.w > 60 ? SECTOR_LABEL_H : 0;
            const rects = squarify(g.items.map((it) => tileWeight(it.marketCap)), gr.x, gr.y + labelH, gr.w, gr.h - labelH);
            return (
              <div key={g.sector} className="map-sector-group">
                {labelH > 0 && (
                  <div className="map-sector" style={{ left: gr.x, top: gr.y, width: gr.w, height: labelH }} title={g.sector}>
                    {g.sector}
                  </div>
                )}
                {g.items.map((it, k) => {
                  const r = rects[k];
                  if (!r || r.w < 2 || r.h < 2) return null;
                  const big = r.w > 90 && r.h > 52;
                  const price = Number(it.price).toLocaleString('ko-KR');
                  const limit = it.priceLimit === 'UPPER' ? ' · 상한가' : it.priceLimit === 'LOWER' ? ' · 하한가' : '';
                  const where = [it.market, g.sector].filter(Boolean).join(' · ');
                  return (
                    <button
                      key={it.stockCode}
                      type="button"
                      className={`issue-tile chg-${changeTone(it.changeRate)}`}
                      style={{ left: r.x, top: r.y, width: r.w, height: r.h }}
                      title={`${it.stockName} · ${where} · ${price}원 (${signed(it.changeRate)}${limit})`}
                      aria-label={`${it.stockName}, ${where}, 현재가 ${price}원, 등락률 ${signed(it.changeRate)}${limit}. 종목 상세로 이동`}
                      onClick={() => onSelect(it.stockCode)}
                    >
                      {r.w > 56 && r.h > 22 && <strong className={big ? 'big' : ''}>{it.stockName}</strong>}
                      {r.w > 56 && r.h > 36 && <span className="num">{signed(it.changeRate)}</span>}
                    </button>
                  );
                })}
              </div>
            );
          })}
      </div>
    </section>
  );
}
