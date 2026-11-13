import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { RequireAuth, RequireFarm, RequireRole } from "./components/common/Guards";
import DashboardLayout from "./layouts/DashboardLayout";
import LandingPage from "./pages/LandingPage";
import HomePage from "./pages/HomePage";
import FarmsPage from "./pages/FarmsPage";
import AdvisoryPage from "./pages/AdvisoryPage";
import CropRecommendationPage from "./pages/CropRecommendationPage";
import SchemesPage from "./pages/SchemesPage";
import WeatherPage from "./pages/WeatherPage";
import DiseasePredictionPage from "./pages/DiseasePredictionPage";
import DiseaseHistoryPage from "./pages/DiseaseHistoryPage";
import WildlifePage from "./pages/WildlifePage";
import CamerasPage from "./pages/CamerasPage";
import ForumPage from "./pages/ForumPage";
import ForumPostPage from "./pages/ForumPostPage";
import EquipmentPage from "./pages/EquipmentPage";
import MyEquipmentPage from "./pages/MyEquipmentPage";
import NewsPage from "./pages/NewsPage";
import NotificationsPage from "./pages/NotificationsPage";
import ProfilePage from "./pages/ProfilePage";
import ReviewQueuePage from "./pages/officer/ReviewQueuePage";
import ManageSchemesPage from "./pages/officer/ManageSchemesPage";
import UsersPage from "./pages/admin/UsersPage";

const STAFF = ["officer", "admin"];
const withFarm = (page) => <RequireFarm>{page}</RequireFarm>;

export default function App() {
  return (
    <BrowserRouter>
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
    </BrowserRouter>
  );
}
