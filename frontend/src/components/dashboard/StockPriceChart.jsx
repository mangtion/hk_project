// 종목 주가 캔들 차트 (2026-11-17: 종가 선 → 봉). 오르면 빨강, 내리면 파랑 (DESIGN.md: 빨강·파랑은 주가 등락에만)
// 11/18: 하루 ±5% 넘게 움직인 날(/big-moves)에 ▲▼ 표시 + 그날 연결된 글 → "주가가 움직인 날 ↔ 그날 뉴스"를 차트에서 바로
import { useState, useMemo, useEffect } from 'react';
import { quoteApi } from '../../api';
import { useApi } from '../../hooks/useApi';

const BIG_MOVE_THRESHOLD = 5;

export function StockPriceChart({ stockCode, stockName, onOpenArticle }) {
  const [period, setPeriod] = useState('3m');
  const [unit, setUnit] = useState('day');
  const [candles, setCandles] = useState([]);
  const [loading, setLoading] = useState(false);
  // 실패 종류: null(없음) · 'off'(서버 시세 기능 꺼짐 = 장애 아님) · 'error'(그 밖의 실패)
  const [error, setError] = useState(null);
  const [hoveredIndex, setHoveredIndex] = useState(null);

  const periods = [
    { key: '1m', label: '1개월' },
    { key: '3m', label: '3개월' },
    { key: '6m', label: '6개월' },
    { key: '1y', label: '1년' },
  ];

  const units = [
    { key: 'day', label: '일봉' },
    { key: 'week', label: '주봉' },
    { key: 'month', label: '월봉' },
  ];

  useEffect(() => {
    if (!stockCode) return undefined;

    const controller = new AbortController();

    setLoading(true);
    setError(null);
    setHoveredIndex(null);
    setCandles([]);

    quoteApi.chart(stockCode, unit, {}, {
      signal: controller.signal,
    })
      .then((res) => {
        if (!controller.signal.aborted) {
          setCandles(res.items || []);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          if (err?.code === 'QUOTE_DISABLED') {
            setError('off');
          } else {
            console.error('차트 조회 실패:', err);
            setError('error');
          }
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [stockCode, unit]);

  const visibleData = useMemo(() => {
    if (!candles.length) return [];

    const latest = new Date(candles[candles.length - 1].time);
    const cutoff = new Date(latest);

    if (period === '1m') cutoff.setMonth(cutoff.getMonth() - 1);
    if (period === '3m') cutoff.setMonth(cutoff.getMonth() - 3);
    if (period === '6m') cutoff.setMonth(cutoff.getMonth() - 6);
    if (period === '1y') cutoff.setFullYear(cutoff.getFullYear() - 1);

    return candles.filter((item) => new Date(item.time) >= cutoff);
  }, [candles, period]);

  // 급등·급락일 (일봉 기준이라 일봉일 때만 봉 위에 표시). 날짜 → 그날
  const bigMoves = useApi(
    (signal) => quoteApi.bigMoves(stockCode, { threshold: BIG_MOVE_THRESHOLD }, { signal }),
    [stockCode],
    { enabled: Boolean(stockCode) }
  );
  // 종목을 바꾼 직후 받기 전에는 앞 종목 답이 남아 있으므로 종목코드를 맞춰 봄
  const moveItems = bigMoves.data?.stockCode === stockCode ? bigMoves.data.items || [] : [];
  const moveByDate = useMemo(
    () => new Map(moveItems.map((m) => [String(m.date).slice(0, 10), m])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bigMoves.data, stockCode]
  );
  const [pickedMove, setPickedMove] = useState(null);
  useEffect(() => setPickedMove(null), [stockCode]);
  const visibleMoves = unit === 'day'
    ? visibleData.map((d, i) => ({ i, move: moveByDate.get(String(d.time).slice(0, 10)) })).filter((x) => x.move)
    : [];

  const width = 800;
  const height = 310;
  const left = 75;
  const right = 20;
  const top = 25;
  const bottom = 55;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;

  // 세로 범위는 고가·저가까지 (종가만 보면 꼬리가 판 밖으로 나감)
  const minPrice = visibleData.length ? Math.min(...visibleData.map((d) => Number(d.low))) : 0;
  const maxPrice = visibleData.length ? Math.max(...visibleData.map((d) => Number(d.high))) : 0;
  const range = Math.max(maxPrice - minPrice, 1);

  // 봉 하나가 차지하는 칸. 봉 몸통은 칸의 60%, 최소 1px
  const slot = plotWidth / Math.max(visibleData.length, 1);
  const bodyWidth = Math.max(1, slot * 0.6);
  const xAt = (i) => left + slot * (i + 0.5);

  const yAt = (price) =>
    top + (1 - (Number(price) - minPrice) / range) * plotHeight;

  const selected =
    hoveredIndex != null ? visibleData[hoveredIndex] : null;

  const fmt = (value) => Number(value || 0).toLocaleString('ko-KR');
  const dateLabel = (time) => String(time).slice(5, 10);

  const changePeriod = (nextPeriod) => {
    setPeriod(nextPeriod);
    setHoveredIndex(null);
    setUnit(
      nextPeriod === '6m' || nextPeriod === '1y'
        ? 'week'
        : 'day'
    );
  };

  return (
    <div className="content-card stock-chart-card">
      <div className="card-header chart-card-header">
        <div className="card-title">
          {stockName} 주식 가격 차트
        </div>

        <div className="header-btn-group chart-controls-group">
          <div className="chart-btn-subgroup" role="group" aria-label="차트 조회 기간">
            {periods.map((p) => (
              <button
                key={p.key}
                type="button"
                className={`more-link2 ${period === p.key ? 'active' : ''}`}
                disabled={error === 'off'}
                onClick={() => changePeriod(p.key)}
              >
                {p.label}
              </button>
            ))}
          </div>
          <span className="chart-controls-divider" aria-hidden="true">|</span>
          <div className="chart-btn-subgroup" role="group" aria-label="차트 봉 단위">
            {units.map((u) => (
              <button
                key={u.key}
                type="button"
                className={`more-link2 ${unit === u.key ? 'active' : ''}`}
                disabled={error === 'off'}
                onClick={() => setUnit(u.key)}
              >
                {u.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="chart-empty-box num">차트 불러오는 중...</div>
      ) : error === 'off' ? (
        <div className="chart-empty-box num">실시간 시세 연동 전입니다. 시세가 연결되면 이곳에 주가 차트가 표시됩니다.</div>
      ) : error ? (
        <div className="chart-empty-box num">
          주가 차트를 불러오지 못했습니다. 잠시 후 새로고침해 주세요.
        </div>
      ) : visibleData.length === 0 ? (
        <div className="chart-empty-box num">
          표시할 주가 데이터가 없습니다.
        </div>
      ) : (
        <>
          <svg
            viewBox={`0 0 ${width} ${height}`}
            style={{ width: '100%', display: 'block' }}
            role="img"
            aria-label={`${stockName} ${period} 주가 추이`}
            onMouseLeave={() => setHoveredIndex(null)}
          >
            {Array.from({ length: 5 }, (_, i) => {
              const price = maxPrice - (range * i) / 4;
              const y = yAt(price);

              return (
                <g key={i}>
                  <line
                    x1={left}
                    y1={y}
                    x2={width - right}
                    y2={y}
                    stroke="var(--line-soft)"
                    strokeDasharray="4 4"
                  />
                  <text
                    x={left - 10}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="12"
                    fill="var(--text-muted)"
                  >
                    {fmt(Math.round(price))}
                  </text>
                </g>
              );
            })}

            {Array.from({ length: 5 }, (_, i) => {
              const index = Math.round(
                (i / 4) * (visibleData.length - 1)
              );

              return (
                <text
                  key={i}
                  x={xAt(index)}
                  y={height - 20}
                  textAnchor="middle"
                  fontSize="12"
                  fill="var(--text-muted)"
                >
                  {dateLabel(visibleData[index].time)}
                </text>
              );
            })}

            {visibleData.map((d, i) => {
              const open = Number(d.open);
              const close = Number(d.close);
              const color = close > open ? 'var(--up-color)' : close < open ? 'var(--down-color)' : 'var(--text-muted)';
              const bodyTop = yAt(Math.max(open, close));
              const bodyHeight = Math.max(1, yAt(Math.min(open, close)) - bodyTop);
              return (
                <g key={d.time}>
                  <line x1={xAt(i)} x2={xAt(i)} y1={yAt(d.high)} y2={yAt(d.low)} stroke={color} strokeWidth="1" />
                  <rect x={xAt(i) - bodyWidth / 2} y={bodyTop} width={bodyWidth} height={bodyHeight} fill={color} />
                </g>
              );
            })}

            <rect
              x={left}
              y={top}
              width={plotWidth}
              height={plotHeight}
              fill="transparent"
              onMouseMove={(e) => {
                const rect =
                  e.currentTarget.ownerSVGElement.getBoundingClientRect();

                const relativeX =
                  ((e.clientX - rect.left) / rect.width) * width;

                const ratio = Math.max(
                  0,
                  Math.min(1, (relativeX - left) / plotWidth)
                );

                const index = Math.min(
                  visibleData.length - 1,
                  Math.floor(ratio * visibleData.length)
                );

                setHoveredIndex(index);
              }}
            />

            {visibleMoves.map(({ i, move }) => {
              const up = move.direction === 'UP';
              const d = visibleData[i];
              const base = up ? yAt(d.high) - 4 : yAt(d.low) + 4; // 오름은 봉 위 ▲, 내림은 봉 아래 ▼
              const x = xAt(i);
              const label = `${String(move.date).slice(0, 10)} ${up ? '급등' : '급락'} ${Number(move.changeRate).toFixed(2)}% · 그날 글 ${move.articleCount}건`;
              return (
                <path
                  key={`m-${move.date}`}
                  className="big-move-mark"
                  d={up ? `M${x} ${base - 8} l5 8 h-10 z` : `M${x} ${base + 8} l5 -8 h-10 z`}
                  fill={up ? 'var(--up-color)' : 'var(--down-color)'}
                  role="button"
                  tabIndex={0}
                  aria-label={`${label}. 그날 글 보기`}
                  onClick={() => setPickedMove(move)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setPickedMove(move);
                    }
                  }}
                >
                  <title>{label}</title>
                </path>
              );
            })}

            {selected && (
              <g>
                <line
                  x1={xAt(hoveredIndex)}
                  y1={top}
                  x2={xAt(hoveredIndex)}
                  y2={top + plotHeight}
                  stroke="var(--text-muted)"
                  strokeDasharray="4 4"
                  pointerEvents="none"
                />
                <rect
                  x={xAt(hoveredIndex) - slot / 2}
                  y={top}
                  width={slot}
                  height={plotHeight}
                  fill="var(--sel-color)"
                  opacity="0.18"
                  pointerEvents="none"
                />
              </g>
            )}
          </svg>

          <div className="chart-info">
            {selected ? (
              <div className="chart-ohlc num">
                <strong>{String(selected.time).slice(0, 10)}</strong>
                <span>시가 {fmt(selected.open)}원</span>
                <span>고가 {fmt(selected.high)}원</span>
                <span>저가 {fmt(selected.low)}원</span>
                <span>종가 {fmt(selected.close)}원</span>
                <span>거래량 {fmt(selected.volume)}주</span>
              </div>
            ) : (
              <span className="chart-hint">봉에 마우스를 올리면 그날 시가·고가·저가·종가가 표시됩니다.</span>
            )}
            {pickedMove && (
              <div className="big-move-panel">
                <div className="big-move-head">
                  <strong className={pickedMove.direction === 'UP' ? 'up' : 'down'}>
                    {String(pickedMove.date).slice(0, 10)} {pickedMove.direction === 'UP' ? '급등' : '급락'}{' '}
                    <span className="num">{Number(pickedMove.changeRate) > 0 ? '+' : ''}{Number(pickedMove.changeRate).toFixed(2)}%</span>
                  </strong>
                  <span className="stock-meta num">그날 연결된 글 {pickedMove.articleCount}건</span>
                  <button type="button" className="more-link2" onClick={() => setPickedMove(null)} aria-label="급등락일 글 닫기">닫기</button>
                </div>
                {pickedMove.articles.length === 0 ? (
                  <p className="stock-meta">그날 이 종목과 연결된 뉴스·공시가 없습니다. 시장 전체 흐름일 수 있습니다.</p>
                ) : (
                  <ul className="big-move-articles">
                    {pickedMove.articles.map((a) => (
                      <li key={a.articleId}>
                        <button type="button" className="big-move-article" onClick={() => onOpenArticle?.(String(a.articleId))}>
                          {a.title}
                        </button>
                        <span className="stock-meta">{a.press}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="stock-meta">같은 날 나온 글일 뿐, 주가가 움직인 이유라고 단정할 수 없습니다.</p>
              </div>
            )}
            <div className="chart-range num">
              조회된 {unit === 'day' ? '일봉' : unit === 'week' ? '주봉' : '월봉'}
              {' '}데이터 기준 · {visibleData.length}개 봉
              {' '}· {String(visibleData[0].time).slice(0, 10)}
              {' '}~ {String(visibleData[visibleData.length - 1].time).slice(0, 10)}
              {unit === 'day' && moveByDate.size > 0 && ` · ▲▼ = 하루 ±${bigMoves.data?.threshold ?? BIG_MOVE_THRESHOLD}% 넘게 움직인 날 (눌러서 그날 글 보기)`}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
