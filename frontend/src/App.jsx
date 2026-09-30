import { useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import LandingPage from "./pages/LandingPage";
import DashboardLayout from "./layouts/DashboardLayout";
import CropRecommendationPage from "./pages/CropRecommendationPage";
import SchemesPage from "./pages/SchemesPage";
import WeatherPage from "./pages/WeatherPage";
import WildlifePage from "./pages/WildlifePage";
import DiseasePredictionPage from "./pages/DiseasePredictionPage";
import { supabase } from "./lib/supabaseClient";


function RequireAuth({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Check existing Supabase session
    const getSession = async () => {
      const { data, error } = await supabase.auth.getSession();

      if (error) {
        console.error("Session error:", error);
      }

      setSession(data?.session ?? null);
      setLoading(false);
    };

    getSession();

    // Listen for login/logout changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  // Don't redirect while checking Supabase
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-green-50">
        <div className="text-green-800 text-lg font-medium">
          Loading KrishiMitra...
        </div>
      </div>
    );
  }

  // No Supabase session → go back to login
  if (!session) {
    return <Navigate to="/" replace />;
  }

  // Logged in → allow access
  return children;
}


function App() {
  return (
    <BrowserRouter>
      <Routes>

        {/* ==============================
            PUBLIC — LOGIN / SIGNUP
        ============================== */}
        <Route
          path="/"
          element={<LandingPage />}
        />


        {/* ==============================
            PROTECTED — DASHBOARD
        ============================== */}
        <Route
          path="/app"
          element={
            <RequireAuth>
              <DashboardLayout />
            </RequireAuth>
          }
        >
          {/* Default → Crop Recommendation */}
          <Route
            index
            element={<Navigate to="crops" replace />}
          />

          {/* Crop Recommendation */}
          <Route
            path="crops"
            element={<CropRecommendationPage />}
          />

          {/* Government Schemes */}
          <Route
            path="schemes"
            element={<SchemesPage />}
          />

          {/* Disease Prediction */}
          <Route
            path="disease"
            element={<DiseasePredictionPage />}
          />

          {/* Weather */}
          <Route
            path="weather"
            element={<WeatherPage />}
          />

          {/* Wildlife Detection */}
          <Route
            path="wildlife"
            element={<WildlifePage />}
          />
        </Route>


        {/* ==============================
            CATCH-ALL
        ============================== */}
        <Route
          path="*"
          element={<Navigate to="/" replace />}
        />

      </Routes>
    </BrowserRouter>
  );
}

export default App;