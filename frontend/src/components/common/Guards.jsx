import { useTranslation } from "react-i18next";
import { Navigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useFarm } from "../../context/FarmContext";
import { EmptyState } from "./StateViews";

function FullScreenLoader() {
  const { t } = useTranslation();
  return (
    <div className="min-h-screen flex items-center justify-center bg-green-50">
      <div className="text-green-800 text-lg font-medium">{t("common.loadingApp")}</div>
    </div>
  );
}

export function RequireAuth({ children }) {
  const { session, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!session) return <Navigate to="/" replace />;
  return children;
}

// <RequireRole roles={["officer", "admin"]}> ... </RequireRole>
export function RequireRole({ roles, children }) {
  const { role, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!roles.includes(role)) return <Navigate to="/app" replace />;
  return children;
}

// Wrap pages that need a selected farm.
export function RequireFarm({ children }) {
  const { t } = useTranslation();
  const { farm, loading } = useFarm();
  if (loading) return null;
  if (!farm) {
    return (
      <EmptyState
        title={t("guards.addFarmTitle")}
        hint={t("guards.addFarmHint")}
        action={<a href="/app/farms" className="inline-block bg-green-700 text-white text-sm font-medium px-4 py-2 rounded-lg">{t("guards.addFarm")}</a>}
      />
    );
  }
  return children;
}
