// ---------- График: линия EWMA (цвет по тренду) + линии/точки MACD, оси, всплывающие подсказки ----------
// Рядом с текущим сетом рисуются прежние (выведенные) сеты: у каждого своя кривая и свои сигналы,
// они бледнее и лежат под текущим; ось времени общая.
import { useState } from 'react';
import { assignEventToPoints, buildRuns } from '../../utils/analytics';
import { fmtShortDate, fmtDate, fmtArrow, fmtCi, fmtPct } from '../../utils/format';
import {
  TREND_LABEL, EVENT_LABEL, EVENT_TOOLTIP_LABELS as T, CHART_TRAJECTORY_TOOLTIP,
} from '../../constants/labels';
import ChartTooltip from '../chart_tooltip/ChartTooltip';
import InfoTooltip from '../info_tooltip/InfoTooltip';
import styles from './MarketChart.module.css';

const W = 660;
const H = 250;
const PAD_L = 46;
const PAD_R = 14;
const PAD_T = 20;
const PAD_B = 28;
const VERTICAL_SCALE_FACTOR = 3;   // шкала по вертикали шире размаха данных в 3 раза

// Три ступени толщины: участки без тренда - самые тонкие, тренды - средние,
// события (линии и точки) - самые заметные
const NONE_LINE_WIDTH = 1.5;
const TREND_LINE_WIDTH = 3;
const MACD_LINE_WIDTH = 6;
const MACD_POINT_RADIUS = 6;

// Разрыв между соседними трендами противоположных направлений, в единицах viewBox (~px)
const TREND_GAP = 2;

const PREVIOUS_OPACITY = 0.45;   // прежние сеты бледнее текущего

// Точка на отрезке a→b на расстоянии dist от a; null, если отрезок короче dist
function pointAlong(ax, ay, bx, by, dist) {
  const len = Math.hypot(bx - ax, by - ay);
  if (len <= dist) return null;
  const t = dist / len;
  return [ax + (bx - ax) * t, ay + (by - ay) * t];
}

function findClosestIndex(curve, targetDate) {
  const t = new Date(targetDate).getTime();
  let bestIdx = -1;
  let bestDiff = Infinity;
  curve.forEach((p, i) => {
    const diff = Math.abs(new Date(p.parsed_at).getTime() - t);
    if (diff < bestDiff) { bestDiff = diff; bestIdx = i; }
  });
  return bestIdx;
}

const timeOf = (iso) => new Date(iso).getTime();

// Кривая сета за период: точки по времени, раскраска по трендам, отрезки; null - точек мало
function prepareSet(curve, trendEvents, eventEvents, periodFrom, periodTo) {
  const slice = [...curve]
    .sort((a, b) => timeOf(a.parsed_at) - timeOf(b.parsed_at))
    .filter((p) => timeOf(p.parsed_at) >= periodFrom.getTime() && timeOf(p.parsed_at) <= periodTo.getTime());
  if (slice.length < 2) return null;
  const points = assignEventToPoints(slice, trendEvents);
  return { slice, points, runs: buildRuns(points), eventEvents };
}

// Плашка показывает только доверительный интервал: «15...19%», у изменения цены и скорости
// перед ним треугольник направления. Интервала нет - остаётся само значение.
const ARROW = { up: '▲', down: '▼' };
const ciOrValue = (ci, value, direction) => {
  if (!ci) return value;
  const arrow = ARROW[direction];
  return arrow ? `${arrow} ${ci}` : ci;
};

// Три строки плашки события и тренда: доля участников, изменение цены, скорость
const statLines = (ev) => (
  <>
    <div>{T.participation}: {fmtCi(ev.participation_ci, '%') ?? fmtPct(ev.participation_pct)}</div>
    <div>
      {T.change}: {ciOrValue(fmtCi(ev.magnitude_ci_pct, '%'), fmtArrow(ev.direction, ev.magnitude_pct, '%'), ev.direction)}
    </div>
    <div>
      {T.speed}: {ciOrValue(fmtCi(ev.speed_ci_pct_per_day, '%/сутки'), fmtArrow(ev.direction, ev.speed_pct_per_day, '%/сутки'), ev.direction)}
    </div>
  </>
);

function MarketChart({
  curve, trendEvents, eventEvents, periodFrom, periodTo, onSelectEvent,
  previousSets = [], currentLabel = '',
}) {
  const [tooltip, setTooltip] = useState(null);

  const current = prepareSet(curve, trendEvents, eventEvents, periodFrom, periodTo);
  if (current === null) {
    return <p className={styles.muted}>Недостаточно точек для графика за выбранный период.</p>;
  }
  // прежние сеты, у которых за период есть кривая
  const previous = previousSets
    .map((p) => ({ label: p.label, ...prepareSet(p.curve, p.trendEvents, p.eventEvents, periodFrom, periodTo) }))
    .filter((p) => p.points);
  const allSets = [...previous, { label: currentLabel, ...current }];
  const several = previous.length > 0;

  // Общая ось времени и общая вертикальная шкала для всех сетов
  const allPoints = allSets.flatMap((st) => st.points);
  const times = allPoints.map((p) => timeOf(p.parsed_at));
  const tMin = Math.min(...times);
  const tMax = Math.max(...times);
  const values = allPoints.map((p) => p.level_log);
  const minV = Math.min(...values);
  const maxV = Math.max(...values);
  const dataSpanV = (maxV - minV) || 1;
  // Вертикальная шкала в VERTICAL_SCALE_FACTOR раз шире размаха данных, кривая по центру:
  // график того же размера, но кривая заметно положе
  const midV = (minV + maxV) / 2;
  const axisMin = midV - (dataSpanV * VERTICAL_SCALE_FACTOR) / 2;
  const axisMax = midV + (dataSpanV * VERTICAL_SCALE_FACTOR) / 2;
  const spanV = axisMax - axisMin;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const xAt = (t) => PAD_L + ((t - tMin) / ((tMax - tMin) || 1)) * plotW;
  const y = (v) => PAD_T + plotH - ((v - axisMin) / spanV) * plotH;

  const showTooltip = (clientX, clientY, colorVar, content) => {
    setTooltip({ x: clientX, y: clientY, color: colorVar, content });
  };
  const hideTooltip = () => setTooltip(null);

  const eventTooltipContent = (ev) => (
    <>
      <div><b>Событие: {EVENT_LABEL[ev.direction]}</b></div>
      <div>{fmtDate(ev.start_at)}{ev.start_at !== ev.end_at ? ` — ${fmtDate(ev.end_at)}` : ''}</div>
      {statLines(ev)}
    </>
  );

  // Один сет: цветные участки трендов и линии/точки событий. Прежние сеты бледнее.
  const drawSet = (st, si, isPrevious) => {
    const { points, runs, slice: sliceCurve } = st;
    const x = (k) => xAt(timeOf(points[k].parsed_at));
    return (
      <g key={`set${si}`} opacity={isPrevious ? PREVIOUS_OPACITY : 1}>
        {runs.map((run, ri) => {
          const colorVar = run.direction === 'up' ? '--trend-up' : run.direction === 'down' ? '--trend-down' : '--trend-none';

          // тренд сразу после тренда противоположного направления - начинаем с отступом
          const prev = ri > 0 ? runs[ri - 1] : null;
          const gapBefore = prev !== null && run.to > run.from
            && prev.direction !== 'none' && run.direction !== 'none'
            && prev.direction !== run.direction;

          let d = '';
          let firstK = run.from;
          if (gapBefore) {
            const start = pointAlong(
              x(run.from), y(points[run.from].level_log),
              x(run.from + 1), y(points[run.from + 1].level_log),
              TREND_GAP,
            );
            if (start) {
              d = `M ${start[0].toFixed(1)} ${start[1].toFixed(1)} `;
            } else {
              d = `M ${x(run.from + 1).toFixed(1)} ${y(points[run.from + 1].level_log).toFixed(1)} `;
            }
            firstK = run.from + 1;
          }
          for (let k = firstK; k <= run.to; k++) {
            const cmd = d === '' && k === firstK ? 'M' : 'L';
            d += `${cmd} ${x(k).toFixed(1)} ${y(points[k].level_log).toFixed(1)} `;
          }
          const hasEvent = run.event !== null;
          return (
            <g key={ri}>
              <path
                d={d}
                fill="none"
                stroke={`var(${colorVar})`}
                strokeWidth={run.direction === 'none' ? NONE_LINE_WIDTH : TREND_LINE_WIDTH}
              />
              {hasEvent && (
                <rect
                  x={x(run.from)}
                  y={PAD_T}
                  width={Math.max(2, x(run.to) - x(run.from))}
                  height={plotH}
                  fill="transparent"
                  style={{ cursor: 'pointer' }}
                  onClick={() => onSelectEvent('trend', run.event)}
                  onMouseEnter={(e) => showTooltip(e.clientX, e.clientY, colorVar, (
                    <>
                      <div><b>Тренд: {TREND_LABEL[run.event.direction]}</b></div>
                      <div>{fmtDate(run.event.start_at)} — {run.event.is_open && !isPrevious ? 'по настоящее время' : fmtDate(run.event.end_at)}</div>
                      {statLines(run.event)}
                    </>
                  ))}
                  onMouseLeave={hideTooltip}
                />
              )}
            </g>
          );
        })}

        {st.eventEvents.map((ev, ei) => {
          const startT = new Date(ev.start_at).getTime();
          const endT = new Date(ev.end_at).getTime();
          if (endT < periodFrom.getTime() || startT > periodTo.getTime()) return null;

          const colorVar = ev.direction === 'up' ? '--event-up' : '--event-down';
          const isSinglePoint = ev.start_at === ev.end_at;

          if (isSinglePoint) {
            const idx = findClosestIndex(sliceCurve, ev.start_at);
            if (idx === -1) return null;
            return (
              <circle
                key={ei}
                cx={x(idx)}
                cy={y(points[idx].level_log)}
                r={MACD_POINT_RADIUS}
                fill={`var(${colorVar})`}
                stroke="var(--bg-card)"
                strokeWidth="0.75"
                style={{ cursor: 'pointer' }}
                onClick={() => onSelectEvent('event', ev)}
                onMouseEnter={(e) => showTooltip(e.clientX, e.clientY, colorVar, eventTooltipContent(ev))}
                onMouseLeave={hideTooltip}
              />
            );
          }

          const startIdx = findClosestIndex(sliceCurve, ev.start_at);
          const endIdx = findClosestIndex(sliceCurve, ev.end_at);
          if (startIdx === -1 || endIdx === -1) return null;
          const fromIdx = Math.min(startIdx, endIdx);
          const toIdx = Math.max(startIdx, endIdx);

          let d = '';
          for (let k = fromIdx; k <= toIdx; k++) {
            d += `${k === fromIdx ? 'M' : 'L'} ${x(k).toFixed(1)} ${y(points[k].level_log).toFixed(1)} `;
          }

          return (
            <g key={ei}>
              <path d={d} fill="none" stroke="var(--bg-card)" strokeWidth={MACD_LINE_WIDTH + 1.5} strokeLinecap="round" />
              <path d={d} fill="none" stroke={`var(${colorVar})`} strokeWidth={MACD_LINE_WIDTH} strokeLinecap="round" />
              <rect
                x={x(fromIdx)}
                y={PAD_T}
                width={Math.max(2, x(toIdx) - x(fromIdx))}
                height={plotH}
                fill="transparent"
                style={{ cursor: 'pointer' }}
                onClick={() => onSelectEvent('event', ev)}
                onMouseEnter={(e) => showTooltip(e.clientX, e.clientY, colorVar, eventTooltipContent(ev))}
                onMouseLeave={hideTooltip}
              />
            </g>
          );
        })}
      </g>
    );
  };

  return (
    <div
      className={styles.wrap}
      onMouseMove={(e) => {
        if (tooltip) setTooltip((t) => t && { ...t, x: e.clientX, y: e.clientY });
      }}
    >
      <div className={styles.caption}>
        <span>Траектория рынка</span>
        <InfoTooltip text={CHART_TRAJECTORY_TOOLTIP} />
        {/* названия сетов - только если в выбранном периоде есть прежний сет рядом с текущим */}
        {several && (
          <span className={styles.legend}>
            <span className={styles.legendItem}>
              <span className={styles.legendLine} />{currentLabel}
            </span>
            {previous.map((p, i) => (
              <span key={i} className={styles.legendItem}>
                <span className={`${styles.legendLine} ${styles.legendPrevious}`} />{p.label}
              </span>
            ))}
          </span>
        )}
      </div>

      <svg className={styles.svg} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        {[axisMin, midV, axisMax].map((v, idx) => (
          <g key={idx}>
            <line x1={PAD_L} y1={y(v)} x2={W - PAD_R} y2={y(v)} stroke="var(--border)" strokeWidth="1" />
            <text x={PAD_L - 8} y={y(v) + 3} textAnchor="end" className={styles.axisLabel}>
              {v.toFixed(2)}
            </text>
          </g>
        ))}

        {[0, 1, 2, 3, 4].map((k) => {
          const t = tMin + ((tMax - tMin) * k) / 4;
          return (
            <text key={k} x={xAt(t)} y={H - 8} textAnchor="middle" className={styles.axisLabel}>
              {fmtShortDate(new Date(t))}
            </text>
          );
        })}

        {previous.map((st, si) => drawSet(st, si, true))}
        {drawSet({ label: currentLabel, ...current }, previous.length, false)}
      </svg>

      {tooltip && (
        <ChartTooltip x={tooltip.x} y={tooltip.y} color={tooltip.color}>
          {tooltip.content}
        </ChartTooltip>
      )}
    </div>
  );
}

export default MarketChart;