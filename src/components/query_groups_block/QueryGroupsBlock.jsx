// ---------- Блок настроек «Товарные группы по запросам»: список, ввод вручную, загрузка CSV ----------
// Группа - три уровня каталога (2, 3, 4-й); поисковый запрос формирует сервер склейкой 3-го
// и 4-го уровня. Новые группы привязываются к выбранной связке категория + маркетплейс + гео.
import { useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import {
  addQueryGroupRows, deleteQueryGroup, getQueryGroupLimits, getQueryGroups,
  getQueryGroupTemplate, uploadQueryGroupsCsv,
} from '../../services/api';
import {
  CATEGORY_LABELS, MARKETPLACE_LABELS, NICHE_STATUS_LABELS, QUERY_GROUPS_LABELS as L,
  deleteGroupQuestion, queryGroupLimitText, queryGroupsAddedText,
} from '../../constants/labels';
import { apiErrorText } from '../../utils/errors';
import Dropdown from '../dropdown/Dropdown';
import styles from './QueryGroupsBlock.module.css';

const EMPTY_ROW = { level2: '', level3: '', level4: '' };
const comboKey = (c) => `${c.category}|${c.marketplace}|${c.geo}`;
const comboLabel = (c) => `${CATEGORY_LABELS[c.category] || c.category} · `
  + `${MARKETPLACE_LABELS[c.marketplace] || c.marketplace} · ${c.geo}`;
const statusKey = (g) => (g.status === 'pending' ? 'pending' : (g.core_status || 'submitted'));
const isFilled = (r) => r.level2.trim() && r.level3.trim() && r.level4.trim();

function QueryGroupsBlock() {
  const savedSets = useSelector((s) => s.settings.savedSets);
  const fileRef = useRef(null);
  const [data, setData] = useState({ groups: null, limits: null });
  const [version, setVersion] = useState(0);          // растёт после добавления и удаления: перечитать список
  const [selectedKey, setSelectedKey] = useState(null);
  const [rows, setRows] = useState([EMPTY_ROW]);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const combo = savedSets.find((c) => comboKey(c) === selectedKey) || savedSets[0] || null;

  useEffect(() => {
    let cancelled = false;
    Promise.all([getQueryGroups(), getQueryGroupLimits()])
      .then(([groups, limits]) => { if (!cancelled) setData({ groups, limits }); })
      .catch(() => { if (!cancelled) setData({ groups: [], limits: null }); });
    return () => { cancelled = true; };
  }, [version]);

  const refresh = () => setVersion((v) => v + 1);
  const finish = (text) => { setMessage(text); setError(null); setBusy(false); refresh(); };
  const fail = (err, fallback) => { setError(apiErrorText(err, fallback)); setMessage(null); setBusy(false); };

  const updateRow = (index, field, value) =>
    setRows((cur) => cur.map((r, i) => (i === index ? { ...r, [field]: value } : r)));
  const removeRow = (index) =>
    setRows((cur) => (cur.length === 1 ? [EMPTY_ROW] : cur.filter((_, i) => i !== index)));

  const handleAddRows = async () => {
    const filled = rows.filter(isFilled).map((r) => ({
      level2: r.level2.trim(), level3: r.level3.trim(), level4: r.level4.trim(),
    }));
    if (filled.length === 0) {
      setError(L.fillRows);
      setMessage(null);
      return;
    }
    setBusy(true);
    try {
      const res = await addQueryGroupRows({ ...combo, rows: filled });
      setRows([EMPTY_ROW]);
      finish(queryGroupsAddedText(res));
    } catch (err) {
      fail(err, L.saveFailed);
    }
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const res = await uploadQueryGroupsCsv(
        { category: combo.category, marketplace: combo.marketplace, geo: combo.geo }, file);
      finish(queryGroupsAddedText(res));
    } catch (err) {
      fail(err, L.saveFailed);
    }
  };

  const handleTemplate = async () => {
    try {
      const blob = await getQueryGroupTemplate();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'query_groups_template.csv';
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      fail(err, L.saveFailed);
    }
  };

  const handleDelete = async (group) => {
    if (!window.confirm(deleteGroupQuestion(group))) return;
    try {
      await deleteQueryGroup(group.id);
      finish(null);
    } catch (err) {
      fail(err, L.deleteFailed);
    }
  };

  const { groups, limits } = data;
  const limitReached = Boolean(limits) && limits.used >= limits.limit;

  return (
    <div className={styles.block}>
      <h2 className={styles.sectionTitle}>{L.settingsTitle}</h2>
      <p className={styles.muted}>{L.settingsNote}</p>

      {groups === null && <p className={styles.muted}>{L.loading}</p>}
      {groups && groups.length === 0 && <p className={styles.muted}>{L.listEmpty}</p>}
      {groups && groups.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>{L.colLevel2}</th>
                <th>{L.colLevel3}</th>
                <th>{L.colLevel4}</th>
                <th>{L.colQuery}</th>
                <th>{L.colCombo}</th>
                <th>{L.colStatus}</th>
                <th aria-label={L.delete} />
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => {
                const key = statusKey(g);
                const failed = key === 'failed' || g.status === 'rejected';
                return (
                  <tr key={g.id}>
                    <td>{g.level2}</td>
                    <td>{g.level3}</td>
                    <td>{g.level4}</td>
                    <td>{g.search_query}</td>
                    <td>{comboLabel(g)}</td>
                    <td className={failed ? styles.statusFailed : undefined}>
                      {g.status === 'rejected' ? L.rejected : (NICHE_STATUS_LABELS[key] || key)}
                      {g.status === 'rejected' && g.submit_error && (
                        <div className={styles.errorNote}>{g.submit_error}</div>
                      )}
                      {key === 'failed' && g.core_error && <div className={styles.errorNote}>{g.core_error}</div>}
                    </td>
                    <td className={styles.removeCell}>
                      <button className={styles.remove} title={L.delete} onClick={() => handleDelete(g)}>×</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {limits && <p className={styles.limitNote}>{queryGroupLimitText(limits)}</p>}

      {savedSets.length === 0 ? (
        <p className={styles.muted}>{L.noSubscriptions}</p>
      ) : (
        <>
          <div className={styles.comboRow}>
            <span className={styles.label}>{L.combo}</span>
            <Dropdown
              value={combo ? comboKey(combo) : null}
              options={savedSets.map((c) => ({ value: comboKey(c), label: comboLabel(c) }))}
              onChange={setSelectedKey}
            />
          </div>

          <h3 className={styles.subTitle}>{L.manualTitle}</h3>
          <div className={styles.rows}>
            {rows.map((r, i) => (
              <div key={i} className={styles.inputRow}>
                <input className={styles.input} value={r.level2} placeholder={L.placeholder2}
                  onChange={(e) => updateRow(i, 'level2', e.target.value)} />
                <input className={styles.input} value={r.level3} placeholder={L.placeholder3}
                  onChange={(e) => updateRow(i, 'level3', e.target.value)} />
                <input className={styles.input} value={r.level4} placeholder={L.placeholder4}
                  onChange={(e) => updateRow(i, 'level4', e.target.value)} />
                <button type="button" className={styles.remove} title={L.removeRow}
                  onClick={() => removeRow(i)}>×</button>
              </div>
            ))}
          </div>
          <div className={styles.actions}>
            <button type="button" className={styles.btnSecondary}
              onClick={() => setRows((cur) => [...cur, EMPTY_ROW])}>{L.addRow}</button>
            <button type="button" className={styles.btnPrimary} disabled={busy || limitReached}
              onClick={handleAddRows}>{L.addGroups}</button>
          </div>

          <h3 className={styles.subTitle}>{L.csvTitle}</h3>
          <div className={styles.actions}>
            <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={handleUpload} />
            <button type="button" className={styles.btnSecondary} disabled={busy || limitReached}
              onClick={() => fileRef.current?.click()}>{L.uploadCsv}</button>
            <button type="button" className={styles.btnSecondary} onClick={handleTemplate}>
              {L.downloadTemplate}
            </button>
          </div>
        </>
      )}

      {message && <p className={styles.notice}><span className={styles.check}>✓</span>{message}</p>}
      {error && <p className={styles.errorNote}>{error}</p>}
    </div>
  );
}

export default QueryGroupsBlock;
