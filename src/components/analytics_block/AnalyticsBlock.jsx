// ---------- Один блок аналитики: шапка + Тренд/Событие + график + участники ----------
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { getLevels, getPreviousSnapshots, getSnapshot } from '../../services/api';
import { CHANGES_TITLE, SET_LEGEND_LABELS as SL, seasonSetLabel } from '../../constants/labels';
import { getCardPeriodRange, getCurrentEvent, getParticipantsTitle, getPeriodRange } from '../../utils/analytics';
import { fmtLevelKey } from '../../utils/format';
import { collapseSmoothly } from '../../utils/collapse';
import TrendCard from '../trend_card/TrendCard';
import EventCard from '../event_card/EventCard';
import MarketChart from '../market_chart/MarketChart';
import ParticipantsPanel from '../participants_panel/ParticipantsPanel';
import Dropdown from '../dropdown/Dropdown';
import styles from './AnalyticsBlock.module.css';

const EMPTY_SNAPSHOT = { meta: { sufficient: false }, events: [], curve: [] };

// Список срезов по умолчанию: уровни с готовым результатом EWMA или MACD из /levels.
// Загрузчик объявлен вне компонента - ссылка постоянная, эффект не перезапускается зря.
const loadLevelOptions = ({ category, marketplace, geo, level }) =>
  getLevels({ category, marketplace, geo, level }).then((rows) => {
    const relevant = rows.filter((r) => r.algorithm === 'EWMA' || r.algorithm === 'MACD');
    const keys = [...new Set(relevant.filter((r) => r.sufficient).map((r) => r.level_key))];
    return keys.map((k) => ({ value: k, label: fmtLevelKey(k) }));
  });

function AnalyticsBlock({
  level, headerLabel, fixedLevelKey, fixedLevelKeyLabel,
  loadOptions = loadLevelOptions,   // (params) => Promise<[{ value, label, ... }]>
  renderDetails,                    // (option, periodRange) => содержимое, всегда видимое под шапкой
  pendingText,                      // текст вместо аналитики, когда у выбранного варианта ready === false
}) {
  const { category, marketplace, geo, period, customFrom, customTo } = useSelector((s) => s.dashboard);
  const isFixed = Boolean(fixedLevelKey);
  const blockRef = useRef(null);   // корень блока: плавное скрытие панели участников

  // Состояние хранится вместе с ключом запроса. При смене связки или среза ключ
  // не совпадает - значение считается сброшенным без setState внутри эффекта.
  const optionsKey = `${level}|${category}|${marketplace}|${geo}`;
  const [optionsState, setOptionsState] = useState({ key: null, options: [] });
  const [selectedKey, setSelectedKey] = useState(null);   // выбор пользователя в списке

  const levelsLoaded = optionsState.key === optionsKey;
  const availableOptions = levelsLoaded ? optionsState.options : [];
  const chosenKey = availableOptions.some((o) => o.value === selectedKey)
    ? selectedKey
    : (availableOptions[0]?.value ?? null);
  const levelKey = isFixed ? fixedLevelKey : chosenKey;
  const selectedOption = availableOptions.find((o) => o.value === levelKey) || null;
  // Расчёта по варианту ещё нет (ниша: подбор завершён, замеры копятся) - снепшоты не запрашиваются
  const isPending = Boolean(selectedOption && selectedOption.ready === false);

  const snapshotKey = levelKey ? `${optionsKey}|${levelKey}` : null;
  const [snapshots, setSnapshots] = useState({ key: null, EWMA: null, MACD: null });
  const [panelState, setPanelState] = useState({ key: null, panel: null });

  // Прежние (выведенные) сеты: только для категории и подкатегории, ниши сетов не имеют
  const withPrevious = level === 'category' || level === 'subcategory';
  const [previousSnaps, setPreviousSnaps] = useState({ key: null, EWMA: null, MACD: null });

  const snapshotsFresh = snapshots.key === snapshotKey;
  const ewmaSnapshot = snapshotsFresh ? snapshots.EWMA : null;
  const macdSnapshot = snapshotsFresh ? snapshots.MACD : null;
  const panel = panelState.key === snapshotKey ? panelState.panel : null; // { kind, event } | null

  useEffect(() => {
    if (isFixed || !category || !marketplace || !geo) return;
    let cancelled = false;
    loadOptions({ category, marketplace, geo, level })
      .then((options) => { if (!cancelled) setOptionsState({ key: optionsKey, options }); })
      .catch(() => { if (!cancelled) setOptionsState({ key: optionsKey, options: [] }); });
    return () => { cancelled = true; };
  }, [isFixed, level, category, marketplace, geo, optionsKey, loadOptions]);

  useEffect(() => {
    if (!withPrevious || !category || !marketplace || !geo || !levelKey || isPending) return;
    let cancelled = false;
    const params = { category, marketplace, geo, level, level_key: levelKey };
    ['EWMA', 'MACD'].forEach((algorithm) => {
      getPreviousSnapshots({ ...params, algorithm })
        .catch(() => null)
        .then((answer) => {
          if (cancelled) return;
          setPreviousSnaps((cur) => ({
            ...(cur.key === snapshotKey ? cur : { key: snapshotKey, EWMA: null, MACD: null }),
            [algorithm]: answer,
          }));
        });
    });
    return () => { cancelled = true; };
  }, [withPrevious, category, marketplace, geo, level, levelKey, snapshotKey, isPending]);

  useEffect(() => {
    if (!category || !marketplace || !geo || !levelKey || isPending) return;
    let cancelled = false;
    const params = { category, marketplace, geo, level, level_key: levelKey };
    ['EWMA', 'MACD'].forEach((algorithm) => {
      getSnapshot({ ...params, algorithm })
        .catch(() => EMPTY_SNAPSHOT)
        .then((snapshot) => {
          if (cancelled) return;
          setSnapshots((cur) => ({
            ...(cur.key === snapshotKey ? cur : { key: snapshotKey, EWMA: null, MACD: null }),
            [algorithm]: snapshot,
          }));
        });
    });
    return () => { cancelled = true; };
  }, [category, marketplace, geo, level, levelKey, snapshotKey, isPending]);

  // Прежний сет рисуется на графике рядом с текущим: своя кривая и свои сигналы
  const previousFresh = previousSnaps.key === snapshotKey;
  const previousEwma = previousFresh ? previousSnaps.EWMA : null;
  const previousMacd = previousFresh ? previousSnaps.MACD : null;
  const previousSets = useMemo(() => (previousEwma?.previous ?? [])
    .filter((p) => p.snapshot.meta.sufficient)
    .map((p) => {
      const macd = (previousMacd?.previous ?? []).find((m) => m.set.set_id === p.set.set_id);
      return {
        label: seasonSetLabel(p.set, SL.previousFallback),
        curve: p.snapshot.curve,
        trendEvents: p.snapshot.events,
        eventEvents: macd && macd.snapshot.meta.sufficient ? macd.snapshot.events : [],
      };
    }), [previousEwma, previousMacd]);
  const currentSetLabel = seasonSetLabel(previousEwma?.current, SL.currentFallback);

  const trendEvent = ewmaSnapshot && ewmaSnapshot.meta.sufficient ? getCurrentEvent(ewmaSnapshot.events) : null;
  const eventEvent = macdSnapshot && macdSnapshot.meta.sufficient ? getCurrentEvent(macdSnapshot.events) : null;

  const trendStatus = !ewmaSnapshot
    ? { state: 'loading' }
    : !ewmaSnapshot.meta.sufficient
      ? { state: 'hidden' }
      : { state: 'ready', event: trendEvent };

  const eventStatus = !macdSnapshot
    ? { state: 'loading' }
    : !macdSnapshot.meta.sufficient
      ? { state: 'hidden' }
      : { state: 'ready', event: eventEvent };

  const chartReady = ewmaSnapshot && ewmaSnapshot.meta.sufficient;

  const periodRange = useMemo(() => {
    // Расчёта нет - кривой нет: период от текущего момента (нужен графикам цены аналогов)
    if (isPending) return getPeriodRange(period, customFrom, customTo, []);
    if (!chartReady) return null;
    return getPeriodRange(period, customFrom, customTo, ewmaSnapshot.curve);
  }, [isPending, chartReady, period, customFrom, customTo, ewmaSnapshot]);

  // Графикам цены карточек - до текущего момента; кривая рынка - до точки снепшота
  const cardPeriodRange = useMemo(
    () => getCardPeriodRange(periodRange, period), [periodRange, period]);

  // Подробности (ниша: описание, референс, аналоги) видны всегда, ещё до загрузки расчётов:
  // пока кривой нет, период графиков цены считается от текущего момента.
  const fallbackPeriod = useMemo(
    () => getCardPeriodRange(getPeriodRange(period, customFrom, customTo, []), period),
    [period, customFrom, customTo]);
  const detailsPeriod = cardPeriodRange || fallbackPeriod;

  // Панель участников привязана к текущему срезу
  const updatePanel = (fn) => setPanelState((cur) => ({
    key: snapshotKey, panel: fn(cur.key === snapshotKey ? cur.panel : null),
  }));
  const handleSelectChartEvent = (kind, event) => updatePanel(() => ({ kind, event }));
  // Закрытие панели - плавное (collapseSmoothly), открытие - сразу
  const togglePanel = (kind, event) => {
    if (panel !== null && panel.kind === kind) {
      collapseSmoothly(blockRef.current, () => updatePanel(() => null));
    } else {
      updatePanel(() => ({ kind, event }));
    }
  };
  const toggleTrendButton = () => togglePanel('trend', trendEvent);
  const toggleEventButton = () => togglePanel('event', eventEvent);
  const closePanel = () => updatePanel(() => null);

  if (!isFixed && !levelsLoaded) return null;
  if (!isFixed && availableOptions.length === 0) return null;
  if (levelKey && !isPending && trendStatus.state === 'hidden' && eventStatus.state === 'hidden') return null;

  const hasDetails = Boolean(renderDetails && selectedOption);

  return (
    <div className={styles.block} ref={blockRef} data-collapse-root>
      <div className={styles.header}>
        <span className={styles.headerLabel}>{headerLabel}</span>
        {isFixed ? (
          <span className={styles.headerValue}>{fixedLevelKeyLabel}</span>
        ) : (
          <Dropdown
            value={levelKey}
            options={availableOptions.map((o) => ({ value: o.value, label: o.label }))}
            onChange={setSelectedKey}
          />
        )}
      </div>

      {hasDetails && (
        <div className={styles.details}>{renderDetails(selectedOption, detailsPeriod)}</div>
      )}

      {isPending ? (
        <p className={styles.muted}>{pendingText}</p>
      ) : (
      <>
      <h3 className={styles.sectionTitle}>{CHANGES_TITLE}</h3>
      <div className={styles.body}>
        <div className={styles.data}>
          <TrendCard
            status={trendStatus}
            isPanelOpen={panel !== null && panel.kind === 'trend'}
            onToggleParticipants={toggleTrendButton}
          />
          <EventCard
            status={eventStatus}
            isPanelOpen={panel !== null && panel.kind === 'event'}
            onToggleParticipants={toggleEventButton}
          />
        </div>
        <div className={styles.chart}>
          {chartReady && periodRange ? (
            <MarketChart
              curve={ewmaSnapshot.curve}
              trendEvents={ewmaSnapshot.events}
              eventEvents={macdSnapshot && macdSnapshot.meta.sufficient ? macdSnapshot.events : []}
              previousSets={previousSets}
              currentLabel={currentSetLabel}
              periodFrom={periodRange.from}
              periodTo={periodRange.to}
              onSelectEvent={handleSelectChartEvent}
            />
          ) : (
            <p className={styles.muted}>Недостаточно точек для графика.</p>
          )}
        </div>
      </div>
      </>
      )}

      {panel && cardPeriodRange && (
        <div className={styles.panel}>
          <ParticipantsPanel
            title={getParticipantsTitle(panel.kind, panel.event)}
            colorVar={
              panel.kind === 'trend'
                ? (panel.event.direction === 'up' ? '--trend-up' : '--trend-down')
                : (panel.event.direction === 'up' ? '--event-up' : '--event-down')
            }
            eventId={panel.event.id}
            periodFrom={cardPeriodRange.from}
            periodTo={cardPeriodRange.to}
            onClose={closePanel}
          />
        </div>
      )}
    </div>
  );
}

export default AnalyticsBlock;