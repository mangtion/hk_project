// V7 대시보드에서 나눈 파일 (2026-11-11). 동작은 나누기 전과 같음
import { useState, useMemo, useEffect } from 'react';
import { quoteApi } from '../../api';

export function StockPriceChart({ stockCode, stockName }) {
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

  const width = 800;
  const height = 310;
  const left = 75;
  const right = 20;
  const top = 25;
  const bottom = 55;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;

  const prices = visibleData.map((d) => Number(d.close));
  const minPrice = prices.length ? Math.min(...prices) : 0;
  const maxPrice = prices.length ? Math.max(...prices) : 0;
  const range = Math.max(maxPrice - minPrice, 1);

  const xAt = (i) =>
    left + (i / Math.max(visibleData.length - 1, 1)) * plotWidth;

  const yAt = (price) =>
    top + (1 - (Number(price) - minPrice) / range) * plotHeight;

  const points = visibleData
    .map((d, i) => `${xAt(i)},${yAt(d.close)}`)
    .join(' ');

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

            <polyline
              points={points}
              fill="none"
              stroke="var(--ink)"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
            />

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

                const index = Math.round(
                  ratio * (visibleData.length - 1)
                );

                setHoveredIndex(index);
              }}
            />

            {selected && (
              <g>
                <line
                  x1={xAt(hoveredIndex)}
                  y1={top}
                  x2={xAt(hoveredIndex)}
                  y2={top + plotHeight}
                  stroke="var(--text-muted)"
                  strokeDasharray="4 4"
                />
                <circle
                  cx={xAt(hoveredIndex)}
                  cy={yAt(selected.close)}
                  r="5"
                  fill="var(--sel-color)"
                  stroke="var(--ink)"
                  strokeWidth="2"
                />
              </g>
            )}
          </svg>

          <div style={{ padding: '8px 20px 20px' }}>
            {selected ? (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 14,
                  fontSize: 13,
                }}
              >
                <strong>{String(selected.time).slice(0, 10)}</strong>
                <span>시가 {fmt(selected.open)}원</span>
                <span>고가 {fmt(selected.high)}원</span>
                <span>저가 {fmt(selected.low)}원</span>
                <span>종가 {fmt(selected.close)}원</span>
                <span>거래량 {fmt(selected.volume)}주</span>
              </div>
            ) : (
              <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>
                그래프에 마우스를 올리면 날짜별 상세 시세가 표시됩니다.
              </span>
            )}
            <div style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 8 }}>
              조회된 {unit === 'day' ? '일봉' : unit === 'week' ? '주봉' : '월봉'}
              {' '}데이터 기준 · {visibleData.length}개 봉
              {' '}· {String(visibleData[0].time).slice(0, 10)}
              {' '}~ {String(visibleData[visibleData.length - 1].time).slice(0, 10)}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
