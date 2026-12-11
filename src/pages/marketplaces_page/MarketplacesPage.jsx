// ---------- Страница «Маркетплейсы»: категория, подкатегория, признаки товаров-маячков, анализ выдачи ----------
// Доступна всем тарифам; какие подкатегории видны, решает сервер (бесплатный тариф - две выбранные).
// Блок «Категория» (динамика по категории) - только тарифам с этой функцией (saas, corporate).
import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import Header from '../../components/header/Header';
import EmptyDashboardBanner from '../../components/empty_dashboard_banner/EmptyDashboardBanner';
import DashboardControls from '../../components/dashboard_controls/DashboardControls';
import AnalyticsBlock from '../../components/analytics_block/AnalyticsBlock';
import SearchDynamicsBlock from '../../components/search_dynamics_block/SearchDynamicsBlock';
import ProdSpecsBlock from '../../components/prod_specs_block/ProdSpecsBlock';
import { CATEGORY_LABELS } from '../../constants/labels';
import { selectIsLoggedIn } from '../../store/slices/authSlice';
import { selectDashboardCombos } from '../../store/slices/dashboardSlice';
import { fetchCatalog, fetchSubscriptions } from '../../store/slices/settingsSlice';

function MarketplacesPage() {
  const dispatch = useDispatch();
  const isLoggedIn = useSelector(selectIsLoggedIn);
  const isAdmin = useSelector((s) => s.auth.isAdmin);
  const categoryDynamics = useSelector((s) => s.auth.categoryDynamics);
  // связки: у администратора - весь каталог, у пользователя - подписки
  const combos = useSelector(selectDashboardCombos);
  const category = useSelector((s) => s.dashboard.category);

  useEffect(() => {
    if (!isLoggedIn) return;
    dispatch(isAdmin ? fetchCatalog() : fetchSubscriptions());
  }, [isLoggedIn, isAdmin, dispatch]);

  const hasAccess = isLoggedIn && combos.length > 0;

  return (
    <div>
      <Header />
      {!hasAccess && <EmptyDashboardBanner />}
      {hasAccess && (
        <>
          <DashboardControls />
          {category && (
            <>
              {categoryDynamics && (
                <AnalyticsBlock
                  level="category"
                  headerLabel="Категория"
                  fixedLevelKey={category}
                  fixedLevelKeyLabel={CATEGORY_LABELS[category] || category}
                />
              )}
              <AnalyticsBlock level="subcategory" headerLabel="Подкатегория" />
              <ProdSpecsBlock />
              <SearchDynamicsBlock />
            </>
          )}
        </>
      )}
    </div>
  );
}

export default MarketplacesPage;
