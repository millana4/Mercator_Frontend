// ---------- Тарифы и доступы (только администратор): тариф и лимиты пользователей, бесплатные подкатегории ----------
import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import Header from '../../components/header/Header';
import ProtectedRoute from '../../components/protected_route/ProtectedRoute';
import Dropdown from '../../components/dropdown/Dropdown';
import {
  ACCESS_LABELS as L, CATEGORY_LABELS, TARIFF_LABELS,
} from '../../constants/labels';
import {
  getAccessUsers, getFreeSubcategories, patchAccessUser, putFreeSubcategories,
} from '../../services/api';
import { fetchCatalog } from '../../store/slices/settingsSlice';
import { apiErrorText } from '../../utils/errors';
import styles from './AdminAccessPage.module.css';

const TARIFFS = Object.keys(TARIFF_LABELS);

// Лимит из поля: пусто - null (по умолчанию), число - число, иначе undefined (ошибка ввода)
function parseLimit(text) {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  return /^\d+$/.test(trimmed) ? Number(trimmed) : undefined;
}

const limitText = (value) => (value === null || value === undefined ? '' : String(value));

// Одна строка пользователя: тариф и два лимита, «Сохранить» отправляет только изменённое
function UserRow({ user, onSaved }) {
  const [tariff, setTariff] = useState(user.tariff);
  const [nicheLimit, setNicheLimit] = useState(limitText(user.niche_limit));
  const [groupLimit, setGroupLimit] = useState(limitText(user.query_group_limit));
  const [state, setState] = useState({ busy: false, error: null, saved: false });

  const niche = parseLimit(nicheLimit);
  const group = parseLimit(groupLimit);
  const invalid = niche === undefined || group === undefined;
  const changes = {};
  if (tariff !== user.tariff) changes.tariff = tariff;
  if (!invalid && niche !== user.niche_limit) changes.niche_limit = niche;
  if (!invalid && group !== user.query_group_limit) changes.query_group_limit = group;
  const dirty = Object.keys(changes).length > 0;

  const save = async () => {
    setState({ busy: true, error: null, saved: false });
    try {
      const updated = await patchAccessUser(user.username, changes);
      setState({ busy: false, error: null, saved: true });
      onSaved(updated);
    } catch (err) {
      setState({ busy: false, error: apiErrorText(err, L.saveError), saved: false });
    }
  };

  return (
    <tr>
      <td>
        {user.username}
        {user.is_admin && <span className={styles.badge}>{L.admin}</span>}
      </td>
      <td>
        <select className={styles.select} value={tariff}
          onChange={(e) => { setTariff(e.target.value); setState((s) => ({ ...s, saved: false })); }}>
          {TARIFFS.map((t) => <option key={t} value={t}>{TARIFF_LABELS[t]}</option>)}
        </select>
      </td>
      <td>
        <input className={styles.limitInput} value={nicheLimit} inputMode="numeric"
          placeholder={String(user.niche_limit_effective)}
          onChange={(e) => { setNicheLimit(e.target.value); setState((s) => ({ ...s, saved: false })); }} />
        <span className={styles.used}>{L.used}: {user.niches_used}</span>
      </td>
      <td>
        <input className={styles.limitInput} value={groupLimit} inputMode="numeric"
          placeholder={String(user.query_group_limit_effective)}
          onChange={(e) => { setGroupLimit(e.target.value); setState((s) => ({ ...s, saved: false })); }} />
        <span className={styles.used}>{L.used}: {user.query_groups_used}</span>
      </td>
      <td className={styles.actionCell}>
        <button type="button" className={styles.btnPrimary} disabled={!dirty || invalid || state.busy}
          onClick={save}>{L.save}</button>
        {state.saved && <span className={styles.ok}>✓ {L.saved}</span>}
        {invalid && <span className={styles.error}>{L.limitInvalid}</span>}
        {state.error && <span className={styles.error}>{state.error}</span>}
      </td>
    </tr>
  );
}

function UsersBlock() {
  const [state, setState] = useState({ users: null, failed: false });

  useEffect(() => {
    let cancelled = false;
    getAccessUsers()
      .then((users) => { if (!cancelled) setState({ users, failed: false }); })
      .catch(() => { if (!cancelled) setState({ users: [], failed: true }); });
    return () => { cancelled = true; };
  }, []);

  const replace = (updated) => setState((cur) => ({
    ...cur, users: cur.users.map((u) => (u.username === updated.username ? updated : u)),
  }));

  return (
    <div className={styles.block}>
      <h2 className={styles.sectionTitle}>{L.usersTitle}</h2>
      <p className={styles.muted}>{L.limitHint}</p>
      {state.users === null && <p className={styles.muted}>{L.loading}</p>}
      {state.failed && <p className={styles.error}>{L.loadError}</p>}
      {state.users && state.users.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>{L.user}</th><th>{L.tariff}</th><th>{L.nicheLimit}</th><th>{L.groupLimit}</th><th />
              </tr>
            </thead>
            <tbody>
              {state.users.map((u) => (
                // key меняется после сохранения: поля перечитываются из ответа сервера
                <UserRow key={`${u.username}|${u.tariff}|${u.niche_limit}|${u.query_group_limit}`}
                  user={u} onSaved={replace} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// Бесплатные подкатегории выбранной категории: администратор отмечает не больше limit
function FreeSubcategoriesBlock() {
  const catalog = useSelector((s) => s.settings.catalog);
  const categories = [...new Set(catalog.map((c) => c.category))];
  const [selectedCategory, setSelectedCategory] = useState(null);
  const category = categories.includes(selectedCategory) ? selectedCategory : (categories[0] || null);

  const [loaded, setLoaded] = useState({ category: null, data: null, chosen: [] });
  const [state, setState] = useState({ busy: false, error: null, saved: false });

  useEffect(() => {
    if (!category) return undefined;
    let cancelled = false;
    getFreeSubcategories(category)
      .then((data) => { if (!cancelled) setLoaded({ category, data, chosen: data.chosen }); })
      .catch(() => { if (!cancelled) setLoaded({ category, data: false, chosen: [] }); });
    return () => { cancelled = true; };
  }, [category]);

  const ready = loaded.category === category;
  const data = ready ? loaded.data : null;
  const chosen = ready ? loaded.chosen : [];

  const toggle = (name) => {
    setState({ busy: false, error: null, saved: false });
    setLoaded((cur) => ({
      ...cur,
      chosen: cur.chosen.includes(name) ? cur.chosen.filter((n) => n !== name) : [...cur.chosen, name],
    }));
  };

  const save = async () => {
    setState({ busy: true, error: null, saved: false });
    try {
      const res = await putFreeSubcategories({ category, subcategories: chosen });
      setLoaded({ category, data: res, chosen: res.chosen });
      setState({ busy: false, error: null, saved: true });
    } catch (err) {
      setState({ busy: false, error: apiErrorText(err, L.saveError), saved: false });
    }
  };

  const limit = data ? data.limit : 0;
  const overLimit = data && chosen.length > limit;

  return (
    <div className={styles.block}>
      <h2 className={styles.sectionTitle}>{L.freeTitle}</h2>
      <p className={styles.muted}>{L.freeNote}</p>
      <div className={styles.comboRow}>
        <span className={styles.muted}>{L.freeCategory}</span>
        <Dropdown value={category}
          options={categories.map((c) => ({ value: c, label: CATEGORY_LABELS[c] || c }))}
          onChange={setSelectedCategory} />
      </div>

      {!ready && category && <p className={styles.muted}>{L.loading}</p>}
      {ready && data === false && <p className={styles.error}>{L.loadError}</p>}
      {data && data.available.length === 0 && <p className={styles.muted}>{L.freeEmpty}</p>}
      {data && data.available.length > 0 && (
        <>
          <p className={styles.muted}>{L.freeLimit(limit)}</p>
          <div className={styles.checks}>
            {data.available.map((name) => (
              <label key={name} className={styles.check}>
                <input type="checkbox" checked={chosen.includes(name)} onChange={() => toggle(name)} />
                {name}
              </label>
            ))}
          </div>
          <div>
            <button type="button" className={styles.btnPrimary} disabled={state.busy || overLimit}
              onClick={save}>{L.save}</button>
            {state.saved && <span className={styles.ok}>✓ {L.saved}</span>}
            {overLimit && <span className={styles.error}>{L.freeLimit(limit)}</span>}
            {state.error && <span className={styles.error}>{state.error}</span>}
          </div>
        </>
      )}
    </div>
  );
}

function AdminAccessPage() {
  const dispatch = useDispatch();
  const isAdmin = useSelector((s) => s.auth.isAdmin);

  useEffect(() => {
    if (isAdmin) dispatch(fetchCatalog());
  }, [isAdmin, dispatch]);

  return (
    <div>
      <Header />
      <ProtectedRoute>
        <div className={styles.pageWrap}>
          {isAdmin === true ? (
            <>
              <h1 className={styles.pageTitle}>{L.pageTitle}</h1>
              <UsersBlock />
              <FreeSubcategoriesBlock />
            </>
          ) : (
            isAdmin === false && <p className={styles.muted}>{L.noAccess}</p>
          )}
        </div>
      </ProtectedRoute>
    </div>
  );
}

export default AdminAccessPage;
