// ---------- Блок "Событие" — результат алгоритма MACD ----------
import { CI_LABELS, EVENT_LABEL, TREND_EVENT_TOOLTIP } from '../../constants/labels';
import { fmtArrow, fmtCi, fmtDate, fmtPct } from '../../utils/format';
import InfoTooltip from '../info_tooltip/InfoTooltip';
import styles from './EventCard.module.css';

function EventCard({ status, isPanelOpen, onToggleParticipants }) {
  if (status.state === 'loading') {
    return (
      <div className={styles.section}>
        <p className={styles.muted}>Загрузка…</p>
      </div>
    );
  }

  if (status.state === 'hidden') return null;

  const event = status.event;
  const direction = event ? event.direction : 'none';
  const participationCi = event ? fmtCi(event.participation_ci, '%') : null;
  const magnitudeCi = event ? fmtCi(event.magnitude_ci_pct, '%') : null;
  const speedCi = event ? fmtCi(event.speed_ci_pct_per_day, '%/сутки') : null;
  const hasCi = Boolean(participationCi || magnitudeCi || speedCi);
  const colorVar = direction === 'up' ? '--event-up' : direction === 'down' ? '--event-down' : '--event-none';
  const headerText = direction === 'none' ? 'не зарегистрировано' : EVENT_LABEL[direction];

  return (
    <div className={styles.section} style={{ color: `var(${colorVar})` }}>
      <div className={styles.title}>
        Событие: {headerText}
         <InfoTooltip text={TREND_EVENT_TOOLTIP} />
      </div>
      {event && (
        <>
          <div className={styles.row}><span>Дата события</span><b>{fmtDate(event.start_at)}</b></div>
          <div className={styles.row}><span>Доля участвующих</span><b>
            {fmtPct(event.participation_pct)}
            {participationCi && <span className={styles.ci} title={CI_LABELS.tooltip}> ({participationCi})</span>}
          </b></div>
          <div className={styles.row}>
            <span>Средняя величина изменения</span>
            <b>
              {fmtArrow(direction, event.magnitude_pct, '%')}
              {magnitudeCi && <span className={styles.ci} title={CI_LABELS.tooltip}> ({magnitudeCi})</span>}
            </b>
          </div>
          <div className={styles.row}>
            <span>Средняя скорость изменения</span>
            <b>
              {fmtArrow(direction, event.speed_pct_per_day, '%/сутки')}
              {speedCi && <span className={styles.ci} title={CI_LABELS.tooltip}> ({speedCi})</span>}
            </b>
          </div>
          {hasCi && <div className={styles.ciNote}>{CI_LABELS.note}</div>}
          <button className={styles.btnToggle} onClick={onToggleParticipants}>
            {isPanelOpen ? 'Скрыть участников' : 'Посмотреть участников'}
          </button>
        </>
      )}
    </div>
  );
}

export default EventCard;