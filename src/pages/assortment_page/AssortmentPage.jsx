// ---------- Страница «Мой ассортимент» (тариф corporate): товарные группы и ниши по референсу ----------
import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import Header from '../../components/header/Header';
import ProtectedRoute from '../../components/protected_route/ProtectedRoute';
import EmptyDashboardBanner from '../../components/empty_dashboard_banner/EmptyDashboardBanner';
import DashboardControls from '../../components/dashboard_controls/DashboardControls';
import AnalyticsBlock from '../../components/analytics_block/AnalyticsBlock';
import NicheDetails from '../../components/niche_details/NicheDetails';
import QueryGroupsTable from '../../components/query_groups_table/QueryGroupsTable';
import {
  ASSORTMENT_LABELS, NICHES_BY_REFERENCE_TITLE, NICHE_PENDING_ANALYTICS_TEXT,
} from '../../constants/labels';
import { getDashboardNiches } from '../../services/api';
import { selectDashboardCombos } from '../../store/slices/dashboardSlice';
import { fetchCatalog, fetchSubscriptions } from '../../store/slices/settingsSlice';
import { capitalize } from '../../utils/text';
import styles from './AssortmentPage.module.css';

// Ниши с готовым результатом, видимые пользователю. Подпись - запрос нейросети,
// пока его нет - описание или ссылка. Объявлен вне компонента: ссылка постоянная.
const loadNicheOptions = ({ category, marketplace, geo }) =>
  getDashboardNiches({ category, marketplace, geo }).then((niches) => niches.map((n) => ({
    value: n.id,
    label: capitalize(n.search_query || n.description) || n.reference_url,
    niche: n,
    ready: n.ready,   // false - расчёта ещё нет, в блоке заглушка вместо аналитики
  })));

function AssortmentPage() {
  const dispatch = useDispatch();
  const isAdmin = useSelector((s) => s.auth.isAdmin);
  const username = useSelector((s) => s.auth.username);
  const myAssortment = useSelector((s) => s.auth.myAssortment);
  const combos = useSelector(selectDashboardCombos);
  const category = useSelector((s) => s.dashboard.category);

  useEffect(() => {
    if (!username) return;
    dispatch(isAdmin ? fetchCatalog() : fetchSubscriptions());
  }, [username, isAdmin, dispatch]);

  // имя приходит из /auth/me вместе с тарифом: пока его нет, права ещё неизвестны
  const profileLoaded = Boolean(username);

  return (
    <div>
      <Header />
      <ProtectedRoute>
        {!profileLoaded && <p className={styles.muted}>{ASSORTMENT_LABELS.loading}</p>}
        {profileLoaded && !myAssortment && (
          <p className={styles.muted}>{ASSORTMENT_LABELS.noAccess}</p>
        )}
        {profileLoaded && myAssortment && combos.length === 0 && <EmptyDashboardBanner />}
        {profileLoaded && myAssortment && combos.length > 0 && (
          <>
            <DashboardControls />
            {category && (
              <>
                <QueryGroupsTable />
                <AnalyticsBlock
                  level="niche"
                  headerLabel={NICHES_BY_REFERENCE_TITLE}
                  loadOptions={loadNicheOptions}
                  pendingText={NICHE_PENDING_ANALYTICS_TEXT}
                  renderDetails={(option, periodRange) => (
                    <NicheDetails niche={option.niche} periodRange={periodRange} />
                  )}
                />
              </>
            )}
          </>
        )}
      </ProtectedRoute>
    </div>
  );
}

export default AssortmentPage;
