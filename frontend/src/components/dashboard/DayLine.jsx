// 오늘 장 노선: 하루를 장 시작 전 · 정규장(09:00~15:30) · 장 마감 후 세 구간의 노선으로 그리고,
// 오늘 글을 시간대별 역으로 찍음. 구간을 누르면 그 시간대 글만 봄 (같은 구간을 다시 누르면 풂) (2026-11-16)
import { sentimentKeyOf } from './utils';
import { toKst } from '../../api/adapters';

const OPEN = 9 * 60;
const CLOSE = 15 * 60 + 30;
// 구간별 화면 폭 (정규장을 넓게). 0~1 사이 위치
const PRE_W = 0.18;
const OPEN_W = 0.64;

export const DAY_SEGMENTS = [
  { key: 'PRE', label: '장 시작 전', short: '장전', from: 0, to: PRE_W },
  { key: 'OPEN', label: '정규장 09:00–15:30', short: '정규장', from: PRE_W, to: PRE_W + OPEN_W },
  { key: 'AFTER', label: '장 마감 후', short: '장후', from: PRE_W + OPEN_W, to: 1 },
];

/** 한국 시각의 하루 중 분 (모르면 null) */
export function kstMinutes(iso) {
  if (!iso) return null;
  const t = toKst(iso);
  if (Number.isNaN(t.getTime())) return null;
  return t.getUTCHours() * 60 + t.getUTCMinutes();
}

/** 하루 중 분 → 노선 위 위치(0~1) */
export function linePos(min) {
  if (min < OPEN) return (min / OPEN) * PRE_W;
  if (min < CLOSE) return PRE_W + ((min - OPEN) / (CLOSE - OPEN)) * OPEN_W;
  return PRE_W + OPEN_W + ((min - CLOSE) / (24 * 60 - CLOSE)) * (1 - PRE_W - OPEN_W);
}

// 역 하나 = 정규장은 30분, 그 밖은 1시간 묶음. 역 색은 가장 많은 기사 내용, 모두 판단 보류면 점선
function stationsOf(articles) {
  const byBucket = new Map();
  articles.forEach((art) => {
    const min = kstMinutes(art.publishedAtIso);
    if (min === null || min === 0) return; // 00:00 = 시각을 모르는 공시
    const size = min >= OPEN && min < CLOSE ? 30 : 60;
    const start = min >= OPEN && min < CLOSE ? OPEN + Math.floor((min - OPEN) / size) * size : Math.floor(min / size) * size;
    const b = byBucket.get(start) || { start, size, count: 0, POSITIVE: 0, NEGATIVE: 0, NEUTRAL: 0, NONE: 0 };
    b.count += 1;
    b[sentimentKeyOf(art.sentiment)] += 1;
    byBucket.set(start, b);
  });
  return [...byBucket.values()].map((b) => {
    const top = ['POSITIVE', 'NEGATIVE', 'NEUTRAL'].reduce((best, k) => (b[k] > b[best] ? k : best), 'NEUTRAL');
    const tone = b.NONE === b.count ? 'hold' : b[top] === 0 ? 'neu' : { POSITIVE: 'pos', NEGATIVE: 'neg', NEUTRAL: 'neu' }[top];
    return { ...b, tone, pos: linePos(b.start + b.size / 2) };
  });
}

/** 하루 중 분 → 속한 구간 key */
export const segmentOf = (min) => (min < OPEN ? 'PRE' : min < CLOSE ? 'OPEN' : 'AFTER');

const hhmm = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

export function DayLine({ articles, session, onSession, now = new Date() }) {
  const today = articles.filter((a) => a.daysAgo === 0);
  const stations = stationsOf(today);
  const nowMin = kstMinutes(now.toISOString());
  const max = Math.max(1, ...stations.map((s) => s.count));
  return (
    <div className="day-line" role="group" aria-label="오늘 장 시간대별 글">
      <div className="day-line-track">
        {DAY_SEGMENTS.map((seg) => (
          <button
            key={seg.key}
            type="button"
            className={`day-seg day-seg-${seg.key.toLowerCase()} ${session === seg.key ? 'on' : ''}`}
            style={{ left: `${seg.from * 100}%`, width: `${(seg.to - seg.from) * 100}%` }}
            aria-pressed={session === seg.key}
            onClick={() => onSession(session === seg.key ? null : seg.key)}
          >
            <span className="day-seg-label">
              <span className="day-seg-long">{seg.label}</span>
              <span className="day-seg-short">{seg.short}</span>
            </span>
          </button>
        ))}
        <div className="day-bar" aria-hidden="true" />
        {stations.map((st) => (
          <span
            key={st.start}
            className={`day-station ${st.tone}`}
            style={{ left: `${st.pos * 100}%`, '--r': `${10 + Math.round((st.count / max) * 10)}px` }}
            title={`${hhmm(st.start)}–${hhmm(Math.min(st.start + st.size, 24 * 60))} · 글 ${st.count}건`}
            onClick={() => onSession(segmentOf(st.start))}
          />
        ))}
        {nowMin !== null && (
          <span className="day-now" style={{ left: `${linePos(nowMin) * 100}%` }} title={`지금 ${hhmm(nowMin)}`} />
        )}
        {[OPEN, 11 * 60, 13 * 60, CLOSE].map((m) => (
          <span key={m} className="day-tick num" style={{ left: `${linePos(m) * 100}%` }} aria-hidden="true">
            {hhmm(m)}
          </span>
        ))}
      </div>
      <div className="day-line-caption">
        {today.length > 0
          ? `오늘 글 ${today.length}건 · 원이 클수록 글이 많은 시간대 · 원에 마우스를 올리면 글 수, 구간이나 원을 누르면 그 시간대 글만 봅니다`
          : '오늘 나온 글이 아직 없습니다'}
        {session && (
          <button type="button" className="day-clear" onClick={() => onSession(null)}>
            시간대 거르기 풀기
          </button>
        )}
      </div>
    </div>
  );
}
