// ---------- Динамика признаков товаров-маячков по неделям: один график, линия на признак ----------
// Доля карточек подкатегории с признаком (%) по дням недельных запусков за год. Линии
// подписаны справа: у последней точки всегда видна подпись «признак - доля», подсказок по
// наведению нет. Признаки отмечаются флажками под графиком; по умолчанию выбраны по правилам
// utils/features.js: самый частый признак каждой группы и близкие к нему по частоте (до трёх
// на группу); тренды пока не учитываются.
import { useEffect, useMemo, useState } from 'react';
import { getProdSpecsHistory } from '../../services/api';
import {
  FEATURES_DYNAMICS_LABELS as L, prodSpecsFeatureLabel,
} from '../../constants/labels';
import { defaultFeatureKeys } from '../../utils/features';
import styles from './FeaturesDynamics.module.css';

const W = 1100;
const H_MIN = 340;
const PAD_L = 48;
const PAD_R = 270;        // справа - место под подписи линий
const PAD_T = 14;
const PAD_B = 30;
const Y_TICKS = 4;
const POINT_R = 3;
const BADGE_W = 250;
const BADGE_H = 18;
const BADGE_GAP = 2;
const BADGE_CHARS = 34;   // длиннее - обрезается с «…»

const COLORS = ['#4c9be8', '#f08c00', '#2fb36d', '#e5484d', '#a78bfa',
  '#14b8a6', '#e879f9', '#facc15', '#fb7185', '#94a3b8'];
// Линий может быть больше десяти: дальше цвета набираются по кругу оттенков
const colorOf = (i) => (i < COLORS.length ? COLORS[i] : `hsl(${(i * 47) % 360} 65% 60%)`);

const fmtDay = (iso) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;
const fmtShare = (v) => `${String(v).replace('.', ',')}%`;
const keyOf = (f) => `${f.field}|${f.value}`;
const labelOf = (f) => `${prodSpecsFeatureLabel(f.field)}: ${f.value}`;
const cut = (text) => (text.length > BADGE_CHARS ? `${text.slice(0, BADGE_CHARS - 1)}…` : text);
const lastShare = (f) => f.shares[f.shares.length - 1] ?? 0;

function niceTop(value) {
  if (!(value > 0)) return 10;
  const exp = 10 ** Math.floor(Math.log10(value));
  const f = value / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return Math.min(nice * exp, 100);
}

// Подписи последней точки не должны налезать друг на друга: сортировка по высоте и сдвиг вниз
function spreadBadges(items, top, bottom) {
  const sorted = [...items].sort((a, b) => a.y - b.y);
  let prev = top - BADGE_H;
  sorted.forEach((it) => {
    it.by = Math.max(it.y - BADGE_H / 2, prev + BADGE_H + BADGE_GAP);
    prev = it.by;
  });
  const overflow = prev + BADGE_H - bottom;     // не влезли внизу - сдвигаем всю стопку вверх
  if (overflow > 0) {
    let next = bottom;
    for (let i = sorted.length - 1; i >= 0; i -= 1) {
      sorted[i].by = Math.min(sorted[i].by, next - BADGE_H);
      next = sorted[i].by - BADGE_GAP;
    }
  }
  return sorted;
}

function Chart({ history, features }) {
  const weeks = history.weeks;
  // линий может быть много: высота графика растёт, чтобы все подписи поместились
  const H = Math.max(H_MIN, PAD_T + PAD_B + features.length * (BADGE_H + BADGE_GAP));
  const times = weeks.map((w) => new Date(`${w}T00:00:00`).getTime());
  const from = times[0];
  const to = times[times.length - 1];
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const maxV = Math.max(...features.flatMap((f) => f.shares.filter((v) => v !== null)), 0);
  const topV = niceTop(maxV * 1.05);
  const x = (i) => PAD_L + (to === from ? plotW / 2 : ((times[i] - from) / (to - from)) * plotW);
  const y = (v) => PAD_T + plotH - (v / topV) * plotH;

  const last = weeks.length - 1;
  const badges = spreadBadges(
    features.map((f, idx) => ({ f, idx, y: y(f.shares[last] ?? 0) })), PAD_T, PAD_T + plotH);
  // подписи оси - через равный шаг, отсчёт от последней недели (она подписана всегда)
  const step = Math.ceil(weeks.length / 8);
  const tickIdx = Array.from({ length: Math.floor(last / step) + 1 }, (_, k) => last - k * step);

  return (
    <div>
      <svg className={styles.svg} viewBox={`0 0 ${W} ${H}`}>
        {Array.from({ length: Y_TICKS + 1 }, (_, i) => (topV / Y_TICKS) * i).map((v) => (
          <g key={`y${v}`}>
            <line x1={PAD_L} y1={y(v)} x2={PAD_L + plotW} y2={y(v)} className={styles.grid} />
            <text x={PAD_L - 8} y={y(v) + 4} textAnchor="end" className={styles.axisLabel}>
              {`${Math.round(v * 10) / 10}%`}
            </text>
          </g>
        ))}
        {[...new Set(tickIdx)].map((i) => (
          <text key={`x${i}`} x={x(i)} y={H - 8} textAnchor="middle" className={styles.axisLabel}>
            {fmtDay(weeks[i])}
          </text>
        ))}

        {features.map((f, idx) => {
          const color = colorOf(idx);
          const pts = f.shares.map((v, i) => (v === null ? null : [x(i), y(v), i])).filter(Boolean);
          return (
            <g key={keyOf(f)}>
              <polyline fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round"
                points={pts.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(' ')} />
              {pts.map(([px, py, i]) => (
                <circle key={i} cx={px} cy={py} r={POINT_R} fill={color}
                  stroke="var(--bg-card)" strokeWidth="1" />
              ))}
            </g>
          );
        })}

        {badges.map(({ f, idx, y: py, by }) => {
          const color = colorOf(idx);
          const bx = x(last) + 18;
          return (
            <g key={`b${keyOf(f)}`} className={styles.badge}>
              <line x1={x(last)} y1={py} x2={bx} y2={by + BADGE_H / 2} stroke={color} strokeWidth="1" />
              <rect x={bx} y={by} width={BADGE_W} height={BADGE_H} rx="4"
                fill="var(--bg-card-alt)" stroke={color} strokeWidth="1.2" />
              <text x={bx + 6} y={by + 13} className={styles.badgeText}>
                {cut(labelOf(f))} - {fmtShare(f.shares[last] ?? 0)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function FeaturesDynamics({ category, marketplace, geo, subcategory }) {
  const requestKey = `${category}|${marketplace}|${geo}|${subcategory}`;
  const [loaded, setLoaded] = useState({ key: null, data: null });
  const [picked, setPicked] = useState({ key: null, keys: null });   // выбор пользователя для этой подкатегории
  const [allChips, setAllChips] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getProdSpecsHistory({ category, marketplace, geo, subcategory })
      .then((data) => { if (!cancelled) setLoaded({ key: requestKey, data }); })
      .catch(() => { if (!cancelled) setLoaded({ key: requestKey, data: null }); });
    return () => { cancelled = true; };
  }, [category, marketplace, geo, subcategory, requestKey]);

  const data = loaded.key === requestKey ? loaded.data : null;

  // Все признаки подкатегории: самые частые сейчас - первыми
  const ranked = useMemo(
    () => (data ? [...data.features].sort((a, b) => lastShare(b) - lastShare(a)) : []),
    [data]);

  if (!data || data.weeks.length === 0 || ranked.length === 0) return null;

  const selectedKeys = picked.key === requestKey && picked.keys
    ? picked.keys
    : defaultFeatureKeys(ranked, data.weeks);
  // активные - в порядке выбора: новый признак встаёт в конец (и получает следующий цвет)
  const byKey = new Map(ranked.map((f) => [keyOf(f), f]));
  const selected = selectedKeys.map((k) => byKey.get(k)).filter(Boolean);

  const toggle = (feature) => {
    const key = keyOf(feature);
    const next = selectedKeys.includes(key)
      ? selectedKeys.filter((k) => k !== key)
      : [...selectedKeys, key];
    setPicked({ key: requestKey, keys: next });
  };

  // Сначала активные признаки (в порядке цветов на графике), под кнопкой «и ещё N» - все неактивные
  const inactive = ranked.filter((f) => !selectedKeys.includes(keyOf(f)));

  const chip = (f) => {
    const on = selectedKeys.includes(keyOf(f));
    const color = on ? colorOf(selected.findIndex((s) => keyOf(s) === keyOf(f))) : null;
    return (
      <label key={keyOf(f)} className={on ? styles.chipOn : styles.chip}
        style={on ? { borderColor: color } : undefined}>
        <input type="checkbox" checked={on} onChange={() => toggle(f)} />
        {on && <span className={styles.dot} style={{ background: color }} />}
        {labelOf(f)}
      </label>
    );
  };

  return (
    <section className={styles.wrap}>
      <h3 className={styles.title}>{L.title}</h3>
      {selected.length > 0 && <Chart history={data} features={selected} />}

      <div className={styles.pick}>{L.pick}</div>
      <div className={styles.chips}>
        {selected.map(chip)}
        {inactive.length > 0 && (
          <button type="button" className={styles.moreBtn} onClick={() => setAllChips((v) => !v)}>
            {allChips ? L.less : L.more(inactive.length)}
          </button>
        )}
      </div>
      {allChips && inactive.length > 0 && (
        <div className={`${styles.chips} ${styles.chipsRest}`}>{inactive.map(chip)}</div>
      )}
    </section>
  );
}

export default FeaturesDynamics;
