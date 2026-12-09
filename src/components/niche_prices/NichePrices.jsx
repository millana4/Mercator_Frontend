// ---------- Цены ниши на маркетплейсе: три цены по товарам-аналогам, расчёт раз в сутки ----------
// Заголовок с датой расчёта: «Цены на маркетплейсе на 8 декабря». Три цены - как в группах по
// запросам: Низкая (25-й процентиль), Средняя (медиана), Средне-высокая (75-й процентиль);
// пояснение - во всплывающей подсказке ⓘ у заголовка.
import { useEffect, useRef, useState } from 'react';
import { getNichePrices } from '../../services/api';
import {
  NICHE_PRICES_LABELS as L, QUERY_GROUPS_LABELS as G, nichePricesTitle,
} from '../../constants/labels';
import { fmtDayMonthLong, fmtRub } from '../../utils/format';
import InfoTooltip from '../info_tooltip/InfoTooltip';
import styles from './NichePrices.module.css';

function NichePrices({ nicheId }) {
  // Ответ привязан к нише: при смене ниши старый не совпадает по ключу - без setState в эффекте
  const [loaded, setLoaded] = useState({ nicheId: null, row: undefined });
  const requestIdRef = useRef(0);

  useEffect(() => {
    const requestId = ++requestIdRef.current;
    getNichePrices(nicheId)
      .then((row) => { if (requestIdRef.current === requestId) setLoaded({ nicheId, row }); })
      .catch(() => { if (requestIdRef.current === requestId) setLoaded({ nicheId, row: null }); });
  }, [nicheId]);

  const row = loaded.nicheId === nicheId ? loaded.row : undefined;   // undefined - ещё грузится
  const priced = Boolean(row && row.price_median !== null);

  return (
    <div className={styles.root}>
      <div className={styles.head}>
        <span className={styles.label}>
          {row ? nichePricesTitle(fmtDayMonthLong(row.price_date)) : L.title}
        </span>
        {priced && <InfoTooltip text={L.note(row.n_cards)} />}
      </div>

      {row === undefined && <p className={styles.muted}>{L.loading}</p>}
      {row === null && <p className={styles.muted}>{L.notCalculated}</p>}
      {row && !priced && <p className={styles.muted}>{L.tooFew}</p>}

      {priced && (
        <div className={styles.prices}>
          {[[G.low, row.price_p25], [G.mid, row.price_median], [G.high, row.price_p75]].map(
            ([caption, value]) => (
              <div key={caption} className={styles.price}>
                <span className={styles.caption}>{caption}</span>
                <span className={styles.value}>{fmtRub(value)}</span>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}

export default NichePrices;
