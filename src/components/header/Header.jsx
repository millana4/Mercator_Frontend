// ---------- Шапка: лого, меню страниц (по тарифу и правам), тема, Войти/Выйти ----------
import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import { setTheme } from '../../store/slices/themeSlice';
import { logOut, selectIsLoggedIn } from '../../store/slices/authSlice';
import { ACCESS_LABELS, ADMIN_LABELS, NAV_LABELS } from '../../constants/labels';
import TempLoginForm from './TempLoginForm';
import styles from './Header.module.css';

function Header() {
  const theme = useSelector((state) => state.theme.value);
  const isLoggedIn = useSelector(selectIsLoggedIn);
  const isAdmin = useSelector((state) => state.auth.isAdmin);
  const myAssortment = useSelector((state) => state.auth.myAssortment);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [showLoginForm, setShowLoginForm] = useState(false);

  // пункты меню: «Мой ассортимент» - только на тарифе с этой функцией; админу вместо настроек - его разделы
  const items = [
    { path: '/', label: NAV_LABELS.marketplaces, show: true },
    { path: '/assortment', label: NAV_LABELS.assortment, show: myAssortment },
    { path: '/settings', label: NAV_LABELS.settings, show: !isAdmin },
    { path: '/admin', label: ADMIN_LABELS.navButton, show: Boolean(isAdmin) },
    { path: '/admin/access', label: ACCESS_LABELS.navButton, show: Boolean(isAdmin) },
  ].filter((item) => item.show);

  return (
    <div className={styles.headerWrap}>
      <div className={styles.headerBar}>
        <button className={styles.logo} onClick={() => navigate('/')}>
          Mercator
        </button>

        <nav className={styles.nav}>
          {items.map((item) => (
            <button
              key={item.path}
              className={`${styles.navBtn} ${location.pathname === item.path ? styles.navActive : ''}`}
              onClick={() => navigate(item.path)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className={styles.headerRight}>
          <div className={styles.themeSwitch}>
            <button
              className={`${styles.segBtn} ${theme === 'light' ? styles.active : ''}`}
              onClick={() => dispatch(setTheme('light'))}
            >
              Светлая
            </button>
            <button
              className={`${styles.segBtn} ${theme === 'dark' ? styles.active : ''}`}
              onClick={() => dispatch(setTheme('dark'))}
            >
              Тёмная
            </button>
          </div>

          {isLoggedIn ? (
            <button className={styles.btnSecondary} onClick={() => dispatch(logOut())}>
              Выйти
            </button>
          ) : (
            <button
              className={styles.btnPrimary}
              onClick={() => setShowLoginForm((v) => !v)}
            >
              Войти
            </button>
          )}
        </div>
      </div>

      {showLoginForm && !isLoggedIn && (
        <TempLoginForm onSuccess={() => setShowLoginForm(false)} />
      )}
    </div>
  );
}

export default Header;
