// ---------- Роутинг: Маркетплейсы (/), Мой ассортимент, Настройки, разделы администратора ----------
import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import MarketplacesPage from './pages/marketplaces_page/MarketplacesPage';
import AssortmentPage from './pages/assortment_page/AssortmentPage';
import SettingsPage from './pages/settings_page/SettingsPage';
import AdminPage from './pages/admin_page/AdminPage';
import AdminAccessPage from './pages/admin_access_page/AdminAccessPage';
import { restoreSession } from './store/slices/authSlice';
import './App.css';

function App() {
  const dispatch = useDispatch();
  const theme = useSelector((state) => state.theme.value);
  const token = useSelector((state) => state.auth.token);
  const username = useSelector((state) => state.auth.username);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // Токен сохранился с прошлого раза, а имени нет - восстанавливаем сессию
  useEffect(() => {
    if (token && !username) dispatch(restoreSession());
  }, [token, username, dispatch]);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<MarketplacesPage />} />
        <Route path="/assortment" element={<AssortmentPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/admin/access" element={<AdminAccessPage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;