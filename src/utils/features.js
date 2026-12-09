// ---------- Какие признаки показывать на графике динамики по умолчанию ----------
// Правила, признаки собираются по порядку и не дублируются (правило 3 пока выключено, WITH_TRENDS):
//  1. в каждой группе (Вид изделия, Фасон, Длина...) - самый частый признак;
//  2. в той же группе - признаки, частота которых не меньше половины частоты самого частого
//     (Застёжка: пуговицы 10, без застёжки 6, резинка 1 - берутся пуговицы и без застёжки),
//     но всего не больше трёх признаков на группу;
//  3. (выключено) сильные тренды: доля признака за окно выросла или упала больше чем на 25%
//     от начальной.
// Группа «Прочее» (extra) по умолчанию не выбирается: там одиночные признаки без частоты.
// Частота - доля признака в последней точке истории.

export const HALF_OF_TOP = 0.5;          // правило 2: доля от частоты самого частого признака группы
export const TREND_CHANGE = 0.25;        // правило 3: изменение доли за окно, в долях от начальной
export const TREND_WINDOW_DAYS = 183;    // правило 3: окно - полгода
export const TREND_MIN_SHARE = 5;        // правило 3: признаки, не доходившие в окне до 5%, - шум
export const MAX_PER_GROUP = 3;          // правила 1-2: самый частый и ещё не больше двух близких
export const SKIP_FIELDS = ['extra'];    // группы, которые по умолчанию не выбираются
export const WITH_TRENDS = false;        // правило 3 (тренды) пока не считаем

const DAY_MS = 24 * 60 * 60 * 1000;

const keyOf = (f) => `${f.field}|${f.value}`;
const lastOf = (f) => f.shares[f.shares.length - 1] ?? 0;

// Сильный тренд признака: первая и последняя точки окна (ряд shares идёт по датам weeks)
export function hasStrongTrend(feature, weeks) {
  if (weeks.length < 2) return false;
  const last = weeks.length - 1;
  const windowStart = new Date(`${weeks[last]}T00:00:00`).getTime() - TREND_WINDOW_DAYS * DAY_MS;
  const idx = weeks.map((_, i) => i).filter((i) => (
    new Date(`${weeks[i]}T00:00:00`).getTime() >= windowStart && feature.shares[i] !== null));
  if (idx.length < 2) return false;
  const inWindow = idx.map((i) => feature.shares[i]);
  if (Math.max(...inWindow) < TREND_MIN_SHARE) return false;
  const first = inWindow[0];
  const end = inWindow[inWindow.length - 1];
  if (first === 0) return end > 0;
  return Math.abs(end - first) / first > TREND_CHANGE;
}

// features - все линии подкатегории, weeks - даты точек. Возвращает ключи в порядке правил.
export function defaultFeatureKeys(features, weeks) {
  const groups = new Map();
  const candidates = features.filter((f) => !SKIP_FIELDS.includes(f.field));
  candidates.forEach((f) => {
    if (!groups.has(f.field)) groups.set(f.field, []);
    groups.get(f.field).push(f);
  });

  const tops = [];
  const halves = [];
  groups.forEach((items) => {
    const sorted = [...items].sort((a, b) => lastOf(b) - lastOf(a));
    const topShare = lastOf(sorted[0]);
    if (!(topShare > 0)) return;                       // в группе сейчас нет ни одного признака
    tops.push(sorted[0]);
    sorted.slice(1, MAX_PER_GROUP).forEach((f) => {
      if (lastOf(f) >= HALF_OF_TOP * topShare) halves.push(f);
    });
  });
  const trends = WITH_TRENDS ? candidates.filter((f) => hasStrongTrend(f, weeks)) : [];

  const out = [];
  [tops, halves, trends].forEach((list) => {
    [...list].sort((a, b) => lastOf(b) - lastOf(a)).forEach((f) => {
      if (!out.includes(keyOf(f))) out.push(keyOf(f));
    });
  });
  return out;
}
