import { lazy, Suspense } from "react";
import { useTranslation } from "react-i18next";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { RequireAuth, RequireFarm, RequireRole } from "./components/common/Guards";
import DashboardLayout from "./layouts/DashboardLayout";
import { LoadingState } from "./components/common/StateViews";
import LandingPage from "./pages/LandingPage";
const HomePage = lazy(() => import("./pages/HomePage"));
const FarmsPage = lazy(() => import("./pages/FarmsPage"));
const AdvisoryPage = lazy(() => import("./pages/AdvisoryPage"));
const CropRecommendationPage = lazy(() => import("./pages/CropRecommendationPage"));
const SchemesPage = lazy(() => import("./pages/SchemesPage"));
const WeatherPage = lazy(() => import("./pages/WeatherPage"));
const DiseasePredictionPage = lazy(() => import("./pages/DiseasePredictionPage"));
const DiseaseHistoryPage = lazy(() => import("./pages/DiseaseHistoryPage"));
const WildlifePage = lazy(() => import("./pages/WildlifePage"));
const CamerasPage = lazy(() => import("./pages/CamerasPage"));
const ForumPage = lazy(() => import("./pages/ForumPage"));
const ForumPostPage = lazy(() => import("./pages/ForumPostPage"));
const EquipmentPage = lazy(() => import("./pages/EquipmentPage"));
const MyEquipmentPage = lazy(() => import("./pages/MyEquipmentPage"));
const NewsPage = lazy(() => import("./pages/NewsPage"));
const NotificationsPage = lazy(() => import("./pages/NotificationsPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const ReviewQueuePage = lazy(() => import("./pages/officer/ReviewQueuePage"));
const ManageSchemesPage = lazy(() => import("./pages/officer/ManageSchemesPage"));
const UsersPage = lazy(() => import("./pages/admin/UsersPage"));

const STAFF = ["officer", "admin"];
const withFarm = (page) => <RequireFarm>{page}</RequireFarm>;

export default function App() {
  const { t } = useTranslation();
  return (
    <BrowserRouter>
      <Suspense fallback={<LoadingState label={t("common.loadingPage")} />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/app" element={<RequireAuth><DashboardLayout /></RequireAuth>}>
          <Route index element={<Navigate to="home" replace />} />
          <Route path="home" element={<HomePage />} />
          <Route path="farms" element={<FarmsPage />} />
          <Route path="advisory" element={withFarm(<AdvisoryPage />)} />
          <Route path="crops" element={<CropRecommendationPage />} />
          <Route path="schemes" element={<SchemesPage />} />
          <Route path="weather" element={withFarm(<WeatherPage />)} />
          <Route path="disease" element={<DiseasePredictionPage />} />
          <Route path="disease/history" element={withFarm(<DiseaseHistoryPage />)} />
          <Route path="wildlife" element={withFarm(<WildlifePage />)} />
          <Route path="wildlife/cameras" element={withFarm(<CamerasPage />)} />
          <Route path="forum" element={<ForumPage />} />
          <Route path="forum/:postId" element={<ForumPostPage />} />
          <Route path="equipment" element={<EquipmentPage />} />
          <Route path="equipment/mine" element={<MyEquipmentPage />} />
          <Route path="news" element={<NewsPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="officer/reviews" element={<RequireRole roles={STAFF}><ReviewQueuePage /></RequireRole>} />
          <Route path="officer/schemes" element={<RequireRole roles={STAFF}><ManageSchemesPage /></RequireRole>} />
          <Route path="admin/users" element={<RequireRole roles={["admin"]}><UsersPage /></RequireRole>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
