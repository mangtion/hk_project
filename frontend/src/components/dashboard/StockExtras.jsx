// 종목 줄에 붙는 작은 보조 정보 (2026-11-18, 팀원 test/fe-ours 의 Sparkline·IntradaySpark·buzz 를 옮김)
// - Sparkline: 최근 20거래일 종가 흐름 (종목 탐색 표)
// - IntradaySpark: 오늘 5분 흐름, 어제 종가 점선 위 빨강·아래 파랑 (홈 많이 나온 종목)
// - BuzzNote: 평소 대비 보도량 (종목 상세 머리)
// KIS 초당 한도: 차트는 줄을 세워 한 번에 몇 개만 부르고, 받은 값은 메모리에 두고 다시 씀. 시세가 꺼진 서버면 안 그림
import { useEffect, useId, useRef, useState } from 'react';
import { quoteApi, stockApi } from '../../api';
import { useApi } from '../../hooks/useApi';
import { buzzOf, BUZZ_TIP } from './insights';

/** 같은 종목은 한 번만 부르는 작은 줄 (freshMs 가 지나면 다시 부름) */
function makeLoader(load, maxActive, freshMs) {
  const cache = new Map(); // code → { status, data, at, listeners }
  const queue = [];
  let active = 0;
  const pump = () => {
    while (active < maxActive && queue.length) {
      const code = queue.shift();
      const e = cache.get(code);
      if (!e || e.status !== 'queued') continue;
      if (!e.listeners.size) {
        cache.delete(code); // 아무도 안 보면 부르지 않음
        continue;
      }
      e.status = 'loading';
      active += 1;
      load(code)
        .then((data) => {
          if (data) e.data = data;
        })
        .catch(() => {})
        .finally(() => {
          e.status = e.data ? 'done' : 'failed';
          e.at = Date.now();
          active -= 1;
          e.listeners.forEach((fn) => fn(e));
          pump();
        });
    }
  };
  return (code, onChange) => {
    let e = cache.get(code);
    if (e && (e.status === 'done' || e.status === 'failed') && Date.now() - e.at > freshMs) {
      e.status = 'queued';
      queue.push(code);
    }
    if (!e) {
      e = { status: 'queued', data: null, at: 0, listeners: new Set() };
      cache.set(code, e);
      queue.push(code);
    }
    e.listeners.add(onChange);
    if (e.data || e.status === 'failed') onChange(e);
    pump();
    return () => e.listeners.delete(onChange);
  };
}

const wantDaily = makeLoader(
  (code) => quoteApi.chart(code, 'day').then((res) => {
    const rows = (res?.items || []).slice(-20);
    return rows.length >= 2 ? rows.map((r) => r.close) : null;
  }),
  4,
  10 * 60_000
);

const wantIntraday = makeLoader(
  (code) => quoteApi.chart(code, '5m').then((res) => {
    const rows = res?.items || [];
    return rows.length >= 2 ? { date: res.date, rows: rows.map((r) => ({ t: new Date(r.time).getTime(), o: r.open, c: r.close })) } : null;
  }),
  2,
  120_000
);

/** 화면에 보일 때만 true (표 아래쪽 종목까지 한꺼번에 부르지 않게) */
function useSeen(ref) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setSeen(true);
      return undefined;
    }
    const io = new IntersectionObserver(([en]) => en.isIntersecting && setSeen(true), { rootMargin: '120px' });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, seen]);
  return seen;
}

const W = 72;
const H = 24;

/** 최근 20거래일 종가 흐름. 20일 전보다 올랐으면 빨강, 내렸으면 파랑 */
export function Sparkline({ code, name }) {
  const ref = useRef(null);
  const seen = useSeen(ref);
  const [vals, setVals] = useState(null);
  useEffect(() => (seen ? wantDaily(code, (e) => setVals(e.data)) : undefined), [code, seen]);

  if (!vals) return <span className="mini-spark" ref={ref} aria-hidden="true" />;
  const min = Math.min(...vals);
  const span = Math.max(...vals) - min || 1;
  const pts = vals.map((v, i) => [(i / (vals.length - 1)) * W, H - 3 - ((v - min) / span) * (H - 6)]);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const rate = ((vals[vals.length - 1] - vals[0]) / vals[0]) * 100;
  const dir = rate > 0 ? 'up' : rate < 0 ? 'down' : 'flat';
  const label = `${name} 최근 ${vals.length}거래일 종가 흐름, 처음보다 ${rate > 0 ? '+' : ''}${rate.toFixed(1)}%`;
  return (
    <span className={`mini-spark ${dir}`} ref={ref} title={label}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        <path d={`${line} L${W},${H} L0,${H} Z`} className="mini-spark-area" />
        <path d={line} className="mini-spark-line" />
      </svg>
    </span>
  );
}

const IH = 22;
const IW = 88;
const SESSION_MS = 390 * 60_000; // 09:00~15:30 = 6시간 30분. 가로축을 장 시간 전체로 고정해 지금까지 움직인 만큼만 그림

/** 오늘 5분 흐름. 기준선 = 어제 종가(지금가 ÷ (1+등락률)), 시세가 없으면 첫 봉 시가 */
export function IntradaySpark({ code, name, price, changeRate }) {
  const ref = useRef(null);
  const seen = useSeen(ref);
  const [data, setData] = useState(null);
  const [tick, setTick] = useState(0);
  const clip = useId().replace(/:/g, '');
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 120_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => (seen ? wantIntraday(code, (e) => setData(e.data)) : undefined), [code, seen, tick]);

  if (!data) return <span className="mini-ispark" ref={ref} aria-hidden="true" />;
  const { rows, date = '' } = data;
  const today = date === new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
  const hasQuote = today && price != null && changeRate != null;
  const prev = hasQuote ? price / (1 + changeRate / 100) : rows[0].o;
  const pts = rows.map((r) => ({ t: r.t, v: r.c }));
  if (hasQuote) pts[pts.length - 1] = { ...pts[pts.length - 1], v: price };
  const vals = pts.map((p) => p.v).concat(prev);
  const hi = Math.max(...vals);
  const span = hi - Math.min(...vals) || 1;
  const t0 = rows[0].t;
  const x = (t) => 1 + Math.min(1, (t - t0) / SESSION_MS) * (IW - 4);
  const y = (v) => 2 + ((hi - v) / span) * (IH - 4);
  const by = Math.round(y(prev)) + 0.5;
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];
  const md = date ? `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}` : '';
  const label = `${name} ${today ? '오늘' : md} 5분 흐름 (점선: ${today ? '어제 종가' : '그날 시가'})`;
  return (
    <span className="mini-ispark" ref={ref} title={label}>
      <svg width={IW} height={IH} viewBox={`0 0 ${IW} ${IH}`} role="img" aria-label={label}>
        <defs>
          <clipPath id={`${clip}u`}><rect x="0" y="-2" width={IW} height={by + 2} /></clipPath>
          <clipPath id={`${clip}d`}><rect x="0" y={by} width={IW} height={IH - by + 2} /></clipPath>
        </defs>
        <line x1="0" x2={IW} y1={by} y2={by} className="mini-ispark-base" />
        <path d={line} className="mini-ispark-line up" clipPath={`url(#${clip}u)`} />
        <path d={line} className="mini-ispark-line down" clipPath={`url(#${clip}d)`} />
        <circle cx={x(last.t)} cy={y(last.v)} r="2" className={`mini-ispark-dot ${last.v >= prev ? 'up' : 'down'}`} />
      </svg>
      {!today && md && <span className="mini-ispark-date num">{md}</span>}
    </span>
  );
}

/** 평소 대비 보도량 (눈에 띄게 많을 때만 보임). 앞에 붙일 구분점은 부르는 쪽 모양에 맞춰 sep 으로 */
export function BuzzNote({ code, sep = null }) {
  const m = useApi((signal) => stockApi.mentions(code, '7d', { signal }), [code], { enabled: Boolean(code) });
  const buzz = buzzOf(m.data);
  if (!buzz) return null;
  return (
    <>
      {sep}
      <span className="buzz-note" title={BUZZ_TIP}>보도량 {buzz.text}</span>
    </>
  );
}
