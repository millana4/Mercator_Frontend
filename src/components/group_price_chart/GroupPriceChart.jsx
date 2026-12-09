// ---------- График группы: три линии цен по пересчётам и цены всех карточек группы ----------
// Линии группы: «Низкая» (25-й процентиль), «Средняя» (медиана), «Средне-высокая» (75-й
// процентиль) - по точке на каждый пересчёт. Цены карточек - тонкие серые линии замеров;
// при наведении карточка выделяется, подсказка называет её.
import { useState } from 'react';
import { QUERY_GROUPS_LABELS as L } from '../../constants/labels';
import { fmtRub } from '../../utils/format';
import ChartTooltip from '../chart_tooltip/ChartTooltip';
import styles from './GroupPriceChart.module.css';

const W = 1100;
const H = 360;
const PAD_L = 76;
const PAD_R = 16;
const PAD_T = 14;
const PAD_B = 30;
const X_TICKS = 6;
const Y_TICKS = 4;
const POINT_R = 3.5;
const HIT_R = 9;

const LINES = [
  { key: 'price_p25', label: L.low, color: '#2fb36d' },
  { key: 'price_median', label: L.mid, color: 'var(--accent)' },
  { key: 'price_p75', label: L.high, color: '#f08c00' },
];

const pad2 = (n) => String(n).padStart(2, '0');
const fmtDay = (ms) => {
  const d = new Date(ms);
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}`;
};
const fmtDayTime = (ms) => {
  const d = new Date(ms);
  return `${fmtDay(ms)}.${String(d.getFullYear()).slice(-2)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

// «Круглый» верх шкалы цен: 1, 2, 2.5, 5 или 10 x 10^n
function niceTop(value) {
  if (!(value > 0)) return 100;
  const exp = 10 ** Math.floor(Math.log10(value));
  const f = value / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * exp;
}

// history - ответ /history; series - [{ sku, name, points: [{ ms, price }] }]
function GroupPriceChart({ history, series, periodFrom, periodTo }) {
  const [tooltip, setTooltip] = useState(null);
  const [hovered, setHovered] = useState(null);

  const from = periodFrom.getTime();
  const to = periodTo.getTime();
  const inRange = (ms) => ms >= from && ms <= to;

  const groupPoints = history
    .map((h) => ({ ...h, ms: new Date(h.calculated_at).getTime() }))
    .filter((h) => inRange(h.ms));
  const cards = series
    .map((s) => ({ ...s, points: s.points.filter((p) => inRange(p.ms)) }))
    .filter((s) => s.points.length > 0);

  const prices = [
    ...cards.flatMap((s) => s.points.map((p) => p.price)),
    ...groupPoints.flatMap((h) => LINES.map((l) => h[l.key]).filter((v) => v !== null && v !== undefined)),
  ];
  if (prices.length === 0 || to <= from) {
    return <p className={styles.muted}>{L.chartEmpty}</p>;
  }

  const topV = niceTop(Math.max(...prices));
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;
  const x = (ms) => PAD_L + ((ms - from) / (to - from)) * plotW;
  const y = (v) => PAD_T + plotH - (v / topV) * plotH;

  const show = (e, color, content) => setTooltip({ x: e.clientX, y: e.clientY, color, content });
  const hide = () => setTooltip(null);

  const groupTooltip = (h) => (
    <>
      <div><b>{fmtDayTime(h.ms)}</b></div>
      {LINES.map((l) => (
        <div key={l.key}>{l.label}: {fmtRub(h[l.key])}</div>
      ))}
      <div>Карточек с ценой: {h.priced_cards}</div>
    </>
  );

  return (
    <div
      className={styles.wrap}
      onMouseMove={(e) => {
        if (tooltip) setTooltip((t) => t && { ...t, x: e.clientX, y: e.clientY });
      }}
    >
      <div className={styles.legend}>
        {LINES.map((l) => (
          <span key={l.key} className={styles.legendItem}>
            <span className={styles.legendLine} style={{ background: l.color }} />{l.label}
          </span>
        ))}
        <span className={styles.legendItem}>
          <span className={`${styles.legendLine} ${styles.legendCard}`} />{L.cardLines}
        </span>
      </div>

      <svg className={styles.svg} viewBox={`0 0 ${W} ${H}`}>
        <defs>
          <clipPath id="group-chart-clip">
            <rect x={PAD_L} y={0} width={plotW} height={H} />
          </clipPath>
        </defs>

        {Array.from({ length: Y_TICKS + 1 }, (_, i) => (topV / Y_TICKS) * i).map((v) => (
          <g key={`y${v}`}>
            <line x1={PAD_L} y1={y(v)} x2={W - PAD_R} y2={y(v)} className={styles.grid} />
            <text x={PAD_L - 8} y={y(v) + 4} textAnchor="end" className={styles.axisLabel}>
              {fmtRub(v)}
            </text>
          </g>
        ))}
        {Array.from({ length: X_TICKS + 1 }, (_, i) => from + ((to - from) / X_TICKS) * i).map((ms) => (
          <text key={`x${ms}`} x={x(ms)} y={H - 8} textAnchor="middle" className={styles.axisLabel}>
            {fmtDay(ms)}
          </text>
        ))}

        <g clipPath="url(#group-chart-clip)">
          {cards.map((s) => {
            const pts = s.points.map((p) => `${x(p.ms).toFixed(1)},${y(p.price).toFixed(1)}`).join(' ');
            return (
              <g key={s.sku}>
                <polyline points={pts}
                  className={hovered === s.sku ? styles.cardLineActive : styles.cardLine} />
                <polyline points={pts} className={styles.cardHit}
                  onMouseEnter={(e) => {
                    setHovered(s.sku);
                    show(e, '--text-muted', <div>{s.name || s.sku}</div>);
                  }}
                  onMouseLeave={() => { setHovered(null); hide(); }} />
              </g>
            );
          })}

          {LINES.map((l) => {
            const pts = groupPoints.filter((h) => h[l.key] !== null && h[l.key] !== undefined);
            return (
              <g key={l.key}>
                <polyline fill="none" stroke={l.color} strokeWidth="2.5" strokeLinejoin="round"
                  points={pts.map((h) => `${x(h.ms).toFixed(1)},${y(h[l.key]).toFixed(1)}`).join(' ')} />
                {pts.map((h) => (
                  <g key={h.calculated_at}>
                    <circle cx={x(h.ms)} cy={y(h[l.key])} r={POINT_R} fill={l.color}
                      stroke="var(--bg-card)" strokeWidth="1" />
                    <circle cx={x(h.ms)} cy={y(h[l.key])} r={HIT_R} fill="transparent"
                      onMouseEnter={(e) => show(e, l.color, groupTooltip(h))} onMouseLeave={hide} />
                  </g>
                ))}
              </g>
            );
          })}
        </g>
      </svg>

      {tooltip && (
        <ChartTooltip x={tooltip.x} y={tooltip.y} color={tooltip.color}>
          {tooltip.content}
        </ChartTooltip>
      )}
    </div>
  );
}

export default GroupPriceChart;
