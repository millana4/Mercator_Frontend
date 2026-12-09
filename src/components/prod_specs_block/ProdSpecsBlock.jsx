// ---------- Блок «Потребительские характеристики товаров-маячков»: по выбранной товарной нише ----------
// Показывается, только если для связки есть страты с готовым анализом. Товарная ниша - один
// кластер страты; список ниш плоский, без уровня подкатегорий. Для выбранной ниши: описание
// типичного изделия, типичные признаки, признаки с частотами, список карточек с кнопкой
// «Динамика цен»; под ним - график динамики признаков (строится по подкатегории ниши).
// Всё раскрыто сразу, без кнопки «Подробнее».
import { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { getProdSpecsStrata, getProdSpecsStratum } from '../../services/api';
import { getCardPeriodRange, getPeriodRange } from '../../utils/analytics';
import {
  PROD_SPECS_LABELS as L, PROD_SPECS_VALUES_LESS, prodSpecsFeatureLabel, prodSpecsFeaturesIntro,
  prodSpecsMore,
} from '../../constants/labels';
import Dropdown from '../dropdown/Dropdown';
import ProdSpecsCards from '../prod_specs_cards/ProdSpecsCards';
import FeaturesDynamics from '../features_dynamics/FeaturesDynamics';
import styles from './ProdSpecsBlock.module.css';

const VALUES_SHOWN = 8;   // значений признака в списке частот; остальное - «и ещё N»
const NO_STRATA = [];

// expanded - показать все значения признака, а не первые VALUES_SHOWN
function featureLine(feature, expanded) {
  const shown = (expanded ? feature.values : feature.values.slice(0, VALUES_SHOWN))
    .map((v) => `${v.value} (${v.count})`).join(', ');
  const rest = feature.values.length - VALUES_SHOWN;
  return {
    label: prodSpecsFeatureLabel(feature.field),
    shown,
    more: rest > 0 ? prodSpecsMore(rest) : null,
  };
}

// Плоский список товарных ниш (кластеров) в порядке ответа API:
// [{ key: «страта:номер кластера», stratumId, index, title, subcategory }].
// Ответ без названий кластеров (старый сервер) даёт одну нишу на страту с её подписью.
function listNiches(strata) {
  return strata.flatMap((s) => {
    const titles = s.cluster_titles && s.cluster_titles.length > 0 ? s.cluster_titles : [s.label];
    return titles.map((title, index) => ({
      key: `${s.stratum_id}:${index}`,
      stratumId: s.stratum_id,
      index,
      title: title || s.label,
      subcategory: s.subcategory || s.label,
    }));
  });
}

function ProdSpecsBlock() {
  const { category, marketplace, geo, period, customFrom, customTo } = useSelector((s) => s.dashboard);

  // Ответы хранятся вместе с ключом запроса: при смене связки или подкатегории старый ответ
  // не совпадает по ключу и считается сброшенным - без setState внутри эффекта.
  const requestKey = `${category}|${marketplace}|${geo}`;
  const [list, setList] = useState({ key: null, strata: NO_STRATA });
  const [selectedKey, setSelectedKey] = useState(null);
  const [detailState, setDetailState] = useState({ key: null, data: null });
  const [openFeatures, setOpenFeatures] = useState(() => new Set());   // «кластер:признак» с раскрытым списком
  const toggleFeature = (key) => setOpenFeatures((cur) => {
    const next = new Set(cur);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });

  useEffect(() => {
    if (!category || !marketplace || !geo) return;
    let cancelled = false;
    getProdSpecsStrata({ category, marketplace, geo })
      .then((data) => {
        if (!cancelled) setList({ key: requestKey, strata: data.ready ? data.strata : NO_STRATA });
      })
      .catch(() => { if (!cancelled) setList({ key: requestKey, strata: NO_STRATA }); });
    return () => { cancelled = true; };
  }, [category, marketplace, geo, requestKey]);

  const strata = list.key === requestKey ? list.strata : NO_STRATA;
  const niches = useMemo(() => listNiches(strata), [strata]);
  const chosen = niches.find((n) => n.key === selectedKey) || niches[0] || null;
  const stratumId = chosen ? chosen.stratumId : '';

  // Анализ страты грузится один раз и обслуживает все её ниши: смена ниши той же страты
  // не вызывает нового запроса.
  useEffect(() => {
    if (!stratumId) return;
    let cancelled = false;
    getProdSpecsStratum(stratumId)
      .then((data) => { if (!cancelled) setDetailState({ key: stratumId, data }); })
      .catch(() => { if (!cancelled) setDetailState({ key: stratumId, data: null }); });
    return () => { cancelled = true; };
  }, [stratumId]);

  const detailLoaded = detailState.key === stratumId;
  const details = detailLoaded ? detailState.data : null;

  // Период графиков цены - общий с дашбордом, до текущего момента (как у аналогов ниши).
  // Мемоизирован: новые объекты дат на каждой отрисовке перезапускали бы загрузку замеров.
  const cardPeriod = useMemo(
    () => getCardPeriodRange(getPeriodRange(period, customFrom, customTo, []), period),
    [period, customFrom, customTo]);

  // Нет страт с анализом - блок не показывается
  if (niches.length === 0) return null;

  // Выбранная ниша - один кластер страты; id нужен для ключей раскрытия и карточек
  const cluster = details && details.clusters[chosen.index]
    ? { ...details.clusters[chosen.index], id: chosen.key }
    : null;
  const clusters = cluster ? [cluster] : [];

  return (
    <div className={styles.block} data-collapse-root>
      <div className={styles.header}>
        <span className={styles.headerLabel}>{L.header}</span>
      </div>
      <div className={styles.subheader}>
        <span className={styles.subLabel}>{L.niche}</span>
        <Dropdown
          value={chosen.key}
          options={niches.map((n) => ({ value: n.key, label: n.title }))}
          onChange={setSelectedKey}
        />
      </div>

      {!detailLoaded && <p className={styles.muted}>{L.loading}</p>}
      {detailLoaded && !details && <p className={styles.muted}>{L.error}</p>}

      {details && (
        <div className={styles.clusters}>
          {clusters.map((cluster) => (
            <section key={cluster.id} className={styles.cluster}>
              <h3 className={styles.clusterTitle}>{cluster.title}</h3>

              {cluster.summary && (
                <>
                  <h4 className={styles.sectionTitle}>{L.summaryTitle}</h4>
                  <p className={styles.text}>{cluster.summary}</p>
                </>
              )}

              {cluster.typical.length > 0 && (
                <>
                  <h4 className={styles.sectionTitle}>{L.typicalTitle}</h4>
                  <ul className={styles.bullets}>
                    {cluster.typical.map((line) => <li key={line}>{line}</li>)}
                  </ul>
                </>
              )}

              {cluster.features.length > 0 && (
                <>
                  <h4 className={styles.sectionTitle}>{prodSpecsFeaturesIntro(cluster.n_cards)}</h4>
                  <ul className={styles.bullets}>
                    {cluster.features.map((feature) => {
                      const featureKey = `${cluster.id}:${feature.field}`;
                      const expanded = openFeatures.has(featureKey);
                      const line = featureLine(feature, expanded);
                      return (
                        <li key={feature.field}>
                          {line.label}: {line.shown}
                          {line.more && (
                            <>
                              {', '}
                              <button type="button" className={styles.moreBtn}
                                onClick={() => toggleFeature(featureKey)}>
                                {expanded ? PROD_SPECS_VALUES_LESS : line.more}
                              </button>
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}

              <h4 className={styles.sectionTitle}>{L.cardsTitle}</h4>
              <ProdSpecsCards key={cluster.id} cards={cluster.cards}
                periodFrom={cardPeriod?.from} periodTo={cardPeriod?.to} />

              <FeaturesDynamics category={category} marketplace={marketplace} geo={geo}
                subcategory={chosen.subcategory} />
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export default ProdSpecsBlock;