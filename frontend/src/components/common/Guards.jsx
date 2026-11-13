import { Navigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useFarm } from "../../context/FarmContext";
import { EmptyState } from "./StateViews";

function FullScreenLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-green-50">
      <div className="text-green-800 text-lg font-medium">Loading KrishiMitra...</div>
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
  const { farm, loading } = useFarm();
  if (loading) return null;
  if (!farm) {
    return (
      <EmptyState
        title="Add your farm first"
        hint="Weather, advisory, disease history and wildlife alerts are shown for one farm at a time."
        action={<a href="/app/farms" className="inline-block bg-green-700 text-white text-sm font-medium px-4 py-2 rounded-lg">Add a farm</a>}
      />
    );
  }
  return children;
}
