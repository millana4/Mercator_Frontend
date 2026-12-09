// ---------- Блок «Товарные группы»: таблица групп пользователя с ценами и раскрытием ----------
// Колонки: 2, 3 и 4 уровень, дата пересчёта цен, три цены - Низкая (25-й процентиль),
// Средняя (медиана), Средне-высокая (75-й процентиль). «Подробнее» раскрывает график
// (три линии группы по пересчётам и цены всех карточек) и список карточек группы.
import { Fragment, useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import {
  getCardMeasurements, getQueryGroupCards, getQueryGroupHistory, getQueryGroups,
} from '../../services/api';
import { QUERY_GROUPS_LABELS as L } from '../../constants/labels';
import { getCardPeriodRange, getPeriodRange } from '../../utils/analytics';
import { fmtDateTimeShort, fmtRub } from '../../utils/format';
import { collapseSmoothly } from '../../utils/collapse';
import GroupPriceChart from '../group_price_chart/GroupPriceChart';
import styles from './QueryGroupsTable.module.css';

const NO_GROUPS = [];
const MEASUREMENTS_PARALLEL = 6;   // карточек, по которым замеры запрашиваются одновременно

// Замеры цен каждой карточки за период: [{ sku, name, points: [{ ms, price }] }]
async function loadSeries(cards, from, to) {
  const out = [];
  for (let i = 0; i < cards.length; i += MEASUREMENTS_PARALLEL) {
    const chunk = cards.slice(i, i + MEASUREMENTS_PARALLEL);
    const parts = await Promise.all(chunk.map((c) => getCardMeasurements(c.sku, from, to).catch(() => [])));
    chunk.forEach((c, j) => out.push({
      sku: c.sku,
      name: c.name,
      points: parts[j]
        .filter((m) => m.price !== null && m.price !== undefined)
        .map((m) => ({ ms: new Date(m.parsed_at).getTime(), price: m.price }))
        .sort((a, b) => a.ms - b.ms),
    }));
  }
  return out;
}

// Раскрытая группа: график и список карточек
function GroupDetails({ group, periodFrom, periodTo, onHide }) {
  const requestKey = `${group.id}|${periodFrom.getTime()}|${periodTo.getTime()}`;
  const [loaded, setLoaded] = useState({ key: null, data: null });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [history, cards] = await Promise.all([
          getQueryGroupHistory(group.id), getQueryGroupCards(group.id),
        ]);
        const series = await loadSeries(cards, periodFrom, periodTo);
        if (!cancelled) setLoaded({ key: requestKey, data: { history, cards, series } });
      } catch {
        if (!cancelled) setLoaded({ key: requestKey, data: false });
      }
    })();
    return () => { cancelled = true; };
  }, [group.id, periodFrom, periodTo, requestKey]);

  const ready = loaded.key === requestKey;
  if (!ready) return <p className={styles.muted}>{L.loading}</p>;
  if (!loaded.data) return <p className={styles.muted}>{L.error}</p>;
  const { history, cards, series } = loaded.data;

  return (
    <div className={styles.details}>
      <GroupPriceChart history={history} series={series} periodFrom={periodFrom} periodTo={periodTo} />
      <h4 className={styles.cardsTitle}>{L.cardsTitle}</h4>
      {cards.length === 0 && <p className={styles.muted}>{L.noCards}</p>}
      <ul className={styles.cards}>
        {cards.map((c) => (
          <li key={c.sku} className={styles.card}>
            {c.url ? (
              <a href={c.url} target="_blank" rel="noopener noreferrer">{c.name || c.sku}</a>
            ) : (
              <span>{c.name || c.sku}</span>
            )}
            <b className={styles.cardPrice}>{fmtRub(c.last_price)}</b>
          </li>
        ))}
      </ul>
      <button type="button" className={styles.btnSecondary}
        onClick={(e) => collapseSmoothly(e.currentTarget, onHide)}>
        {L.hideDetails}
      </button>
    </div>
  );
}

function QueryGroupsTable() {
  const { category, marketplace, geo, period, customFrom, customTo } = useSelector((s) => s.dashboard);
  const requestKey = `${category}|${marketplace}|${geo}`;
  const [list, setList] = useState({ key: null, groups: NO_GROUPS, failed: false });
  const [openId, setOpenId] = useState(null);

  useEffect(() => {
    if (!category || !marketplace || !geo) return undefined;
    let cancelled = false;
    getQueryGroups({ category, marketplace, geo })
      .then((groups) => { if (!cancelled) setList({ key: requestKey, groups, failed: false }); })
      .catch(() => { if (!cancelled) setList({ key: requestKey, groups: NO_GROUPS, failed: true }); });
    return () => { cancelled = true; };
  }, [category, marketplace, geo, requestKey]);

  // Период графиков - общий с дашбордом, правая граница - текущий момент (как у ниш).
  // Мемоизирован: новые объекты дат на каждой отрисовке перезапускали бы загрузку замеров.
  const cardPeriod = useMemo(
    () => getCardPeriodRange(getPeriodRange(period, customFrom, customTo, []), period),
    [period, customFrom, customTo]);

  const fresh = list.key === requestKey;
  const groups = fresh ? list.groups : NO_GROUPS;

  return (
    <div className={styles.block} data-collapse-root>
      <div className={styles.header}>
        <span className={styles.headerLabel}>{L.title}</span>
      </div>

      {!fresh && <p className={styles.muted}>{L.loading}</p>}
      {fresh && list.failed && <p className={styles.muted}>{L.error}</p>}
      {fresh && !list.failed && groups.length === 0 && (
        <p className={styles.muted}>
          {L.emptyBefore}<Link to="/settings" className={styles.link}>{L.emptyLink}</Link>{L.emptyAfter}
        </p>
      )}

      {groups.length > 0 && (
        <>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>{L.level2}</th>
                  <th>{L.level3}</th>
                  <th>{L.level4}</th>
                  <th>{L.calculated}</th>
                  <th className={styles.num}>{L.low}</th>
                  <th className={styles.num}>{L.mid}</th>
                  <th className={styles.num}>{L.high}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => {
                  const open = openId === g.id;
                  return (
                    <Fragment key={g.id}>
                      <tr className={open ? styles.rowOpen : undefined}>
                        <td>{g.level2}</td>
                        <td>{g.level3}</td>
                        <td>{g.level4}</td>
                        <td>{g.calculated_at ? fmtDateTimeShort(g.calculated_at) : L.notCalculated}</td>
                        <td className={styles.num}>{fmtRub(g.price_p25)}</td>
                        <td className={styles.num}>{fmtRub(g.price_median)}</td>
                        <td className={styles.num}>{fmtRub(g.price_p75)}</td>
                        <td className={styles.actionCell}>
                          <button type="button" className={styles.btnSecondary}
                            onClick={(e) => (open
                              ? collapseSmoothly(e.currentTarget, () => setOpenId(null))
                              : setOpenId(g.id))}>
                            {open ? L.hideDetails : L.details}
                          </button>
                        </td>
                      </tr>
                      {open && cardPeriod && (
                        <tr className={styles.detailsRow}>
                          <td colSpan={8}>
                            <GroupDetails group={g} periodFrom={cardPeriod.from} periodTo={cardPeriod.to}
                              onHide={() => setOpenId(null)} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className={styles.note}>{L.pricesNote}</p>
        </>
      )}
    </div>
  );
}

export default QueryGroupsTable;
