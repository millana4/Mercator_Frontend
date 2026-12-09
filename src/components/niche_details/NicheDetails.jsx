// ---------- Подробности товарной ниши: описание и референс (название товара ссылкой), как их задал пользователь,
// цены ниши на маркетплейсе и товары-аналоги по степени схожести ----------
import { ASSORTMENT_LABELS } from '../../constants/labels';
import { referenceTitle } from '../../utils/reference';
import NicheAnalogs from '../niche_analogs/NicheAnalogs';
import NichePrices from '../niche_prices/NichePrices';
import styles from './NicheDetails.module.css';

function NicheDetails({ niche, periodRange }) {
  return (
    <div className={styles.root}>
      <div className={styles.row}>
        <span className={styles.label}>Описание</span>
        <span>{niche.description || '—'}</span>
      </div>
      <div className={styles.row}>
        <span className={styles.label}>{ASSORTMENT_LABELS.referenceTitle}</span>
        {niche.reference_url ? (
          <a className={styles.link} href={niche.reference_url} target="_blank" rel="noopener noreferrer">
            {referenceTitle(niche)}
          </a>
        ) : (
          <span>—</span>
        )}
      </div>
      <NichePrices nicheId={niche.id} />
      <NicheAnalogs nicheId={niche.id} periodRange={periodRange} />
    </div>
  );
}

export default NicheDetails;