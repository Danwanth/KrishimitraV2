# KrishiMitra v2 Build Plan: 10 Frontend (web app, PWA)

Read `00-overview.md` first. This file holds the frontend foundation steps (F-01 to F-08) and every page step (P-01 to P-20). The module files (05 to 08) tell you when to do each page step. Backend steps for a page's endpoints must be done before the page.

The foundation files and the five pages printed in full (Farms, Weather, Disease Detection, Wildlife Alerts, Home) were compiled with `npm run build` and checked with `npm run lint` against the repository's own dependency versions (React 19, Vite 8, React Router 7, Tailwind 4).

**Run commands from `frontend\`.**

## 1. Approach

| Topic | Decision |
|---|---|
| Stack | Unchanged: Vite, React 19, React Router 7, Tailwind 4, Axios, Supabase JS, lucide-react. One new package: `@tanstack/react-query`. JavaScript, not TypeScript. |
| API access | One Axios instance in `src/lib/apiClient.js` (base URL from `VITE_API_BASE_URL`, adds the Supabase token, turns errors into `Error(message)`). One function per endpoint in `src/api/index.js`. **Pages never call `axios` or `fetch` directly and never contain a URL.** |
| Server data | React Query: `useQuery` to load, `useMutation` to change, then `queryClient.invalidateQueries({ queryKey: [...] })`. Query keys are fixed in section 4. |
| App state | `AuthContext` (session, profile, role, `signOut`) and `FarmContext` (farms, selected farm, `selectFarm`). Nothing else is global. No Redux. |
| Supabase JS in the browser | Only: sign-in, sign-up, sign-out, session, and the Realtime subscription in `useNotifications`. Never `supabase.from(...)` (guardrail 11). |
| States | Every page shows `LoadingState` while loading, `ErrorState` (with "Try again") on failure, `EmptyState` when a list is empty. These three components are the only way to show those states. |
| Forms | Controlled inputs with `useState`. Validate in the browser before sending; show the server's message when it refuses. Disable the submit button while saving. |
| Styling | Tailwind classes only, same look as the existing pages: page title `text-2xl font-bold text-gray-800`, cards `bg-white border border-gray-200 rounded-xl p-5`, primary button `bg-green-700 hover:bg-green-800 text-white text-sm font-medium px-4 py-2 rounded-lg`, secondary button `border border-gray-300 text-sm font-medium px-4 py-2 rounded-lg hover:bg-gray-50`, inputs `w-full rounded-lg border border-gray-300 px-3 py-2 text-sm`. |
| Responsive | Mobile first. Single column below `md`; grids use `grid-cols-1 md:grid-cols-2 lg:grid-cols-3`. Tables sit in `overflow-x-auto`. Touch targets at least 40 px high. The sidebar is already a drawer below `lg`. Test every page at 360 px width. |
| Language | English labels (Malayalam is open question Q8). Simple words; no technical terms in farmer-facing text. |
| Roles | Sidebar sections are filtered by role (`layouts/navItems.js`). Officer and admin routes are wrapped in `RequireRole`. The backend enforces the same rules, so hiding a link is only for convenience. |

## 2. Routes

| Path | Page component | Needs farm | Roles |
|---|---|---|---|
| `/` | `LandingPage` | | public |
| `/app` | redirects to `/app/home` | | signed in |
| `/app/home` | `HomePage` | uses it when present | all |
| `/app/farms` | `FarmsPage` | | all |
| `/app/advisory` | `AdvisoryPage` | yes | all |
| `/app/crops` | `CropRecommendationPage` | | all |
| `/app/schemes` | `SchemesPage` | uses it when present | all |
| `/app/weather` | `WeatherPage` | yes | all |
| `/app/disease` | `DiseasePredictionPage` | uses it when present | all |
| `/app/disease/history` | `DiseaseHistoryPage` | yes | all |
| `/app/wildlife` | `WildlifePage` | yes | all |
| `/app/wildlife/cameras` | `CamerasPage` | yes | all |
| `/app/forum` | `ForumPage` | | all |
| `/app/forum/:postId` | `ForumPostPage` | | all |
| `/app/equipment` | `EquipmentPage` | | all |
| `/app/equipment/mine` | `MyEquipmentPage` | | all |
| `/app/news` | `NewsPage` | | all |
| `/app/notifications` | `NotificationsPage` | | all |
| `/app/profile` | `ProfilePage` | | all |
| `/app/officer/reviews` | `officer/ReviewQueuePage` | | officer, admin |
| `/app/officer/schemes` | `officer/ManageSchemesPage` | | officer, admin |
| `/app/admin/users` | `admin/UsersPage` | | admin |

"Needs farm = yes" pages are wrapped in `RequireFarm`, which shows "Add your farm first" when the user has no farm; inside them `useFarm().farm` is never null.

## 3. Shared pieces

| File | Exports | Use |
|---|---|---|
| `src/lib/constants.js` | `API_BASE_URL`, `DISTRICTS`, `CROPS`, `SOIL_TYPES`, `FARMER_CATEGORIES`, `ANIMALS`, `EQUIPMENT_TYPES`, `FORUM_CATEGORIES`, `NEWS_CATEGORIES`, `RISK_STYLES`, `SEVERITY_STYLES`, `cropLabel`, `titleCase` | the only place for option lists and colour classes |
| `src/lib/apiClient.js` | `api`, `get`, `post`, `patch`, `del`, `postForm` | used only by `src/api/index.js` |
| `src/api/index.js` | one function per endpoint (names in the file) | imported by pages as `from "../api"` |
| `src/context/AuthContext.jsx` | `AuthProvider`, `useAuth()` returning `{session, profile, role, loading, refreshProfile, signOut}` | |
| `src/context/FarmContext.jsx` | `FarmProvider`, `useFarm()` returning `{farms, farm, selectFarm, loading, error}` | |
| `src/hooks/useNotifications.js` | `useNotifications()` returning `{notifications, unreadCount, loading, refresh}` | Realtime + 60 s poll |
| `src/components/common/StateViews.jsx` | `LoadingState`, `ErrorState`, `EmptyState` | |
| `src/components/common/Guards.jsx` | `RequireAuth`, `RequireRole`, `RequireFarm` | |
| `src/components/common/FarmSwitcher.jsx` | default | header dropdown |
| `src/components/common/NotificationBell.jsx` | default | header bell with unread count |
| `src/layouts/navItems.js` | `NAV_SECTIONS`, `navForRole(role)` | sidebar |

## 4. Query keys (use exactly these)

| Key | Loaded by |
|---|---|
| `["farms"]` | `listFarms` |
| `["dashboard", farmId]` | `getFarmDashboard` |
| `["farm-advisory", farmId]`, `["advisory-history", farmId]` | `getFarmAdvisory`, `getAdvisoryHistory` |
| `["schemes"]`, `["schemes-recommended", farmId, query]` | `listSchemes`, `recommendSchemes` |
| `["forecast", farmId]`, `["risk", farmId]`, `["weather-alerts", farmId]` | weather functions |
| `["disease-reports", farmId]`, `["disease-report", reportId]`, `["disease-catalog", cropType]` | disease functions |
| `["reviews", status]`, `["officer-summary"]` | officer functions |
| `["cameras", farmId]`, `["wildlife-events", farmId, animal]` | wildlife functions |
| `["notifications"]` | `listNotifications` |
| `["forum-posts", category]`, `["forum-post", postId]`, `["forum-search", q]`, `["forum-experts", q]` | forum functions |
| `["equipment", filters]`, `["my-equipment"]`, `["equipment-bookings", equipmentId]`, `["my-bookings"]` | equipment functions |
| `["news", category]` | `listNews` |
| `["users", role]` | `listUsers` |

---

## 5. Foundation steps

### Step F-01: Package, environment and constants

- **Goal:** remove hard-coded hosts (known issue 10); one list of districts with all 14 (issue 17).
- **Files:** `frontend/package.json`, `package-lock.json` (CHANGED by npm), `frontend/src/lib/constants.js` (NEW), `frontend/.env` (human).
- **Do:**
  ```powershell
  npm install @tanstack/react-query
  ```
  Create `frontend/src/lib/constants.js`:

```js
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "http://localhost:8000").replace(/\/$/, "");

export const DISTRICTS = [
  "Thiruvananthapuram", "Kollam", "Pathanamthitta", "Alappuzha", "Kottayam", "Idukki", "Ernakulam",
  "Thrissur", "Palakkad", "Malappuram", "Kozhikode", "Wayanad", "Kannur", "Kasaragod",
];

// value = what the API stores, label = what the user sees
export const CROPS = [
  { value: "rubber", label: "Rubber" }, { value: "pepper", label: "Black Pepper" },
  { value: "cardamom", label: "Cardamom" }, { value: "coffee", label: "Coffee" },
  { value: "tea", label: "Tea" }, { value: "nutmeg", label: "Nutmeg" }, { value: "coconut", label: "Coconut" },
];
export const SOIL_TYPES = ["laterite", "loamy", "clay", "sandy"];
export const FARMER_CATEGORIES = [
  { value: "marginal", label: "Marginal (below 1 ha)" }, { value: "small", label: "Small (1 to 2 ha)" },
  { value: "other", label: "Other (above 2 ha)" },
];
export const ANIMALS = [
  { value: "elephant", label: "Elephant" }, { value: "wild_boar", label: "Wild boar" },
  { value: "monkey", label: "Monkey" }, { value: "deer", label: "Deer" },
];
export const EQUIPMENT_TYPES = ["sprayer", "brush_cutter", "tiller", "tractor", "pump", "dryer", "ladder", "chainsaw", "transport", "other"];
export const FORUM_CATEGORIES = ["question", "discussion", "faq", "market", "pest_disease", "wildlife", "weather"];
export const NEWS_CATEGORIES = ["weather", "wildlife", "scheme", "market", "pest", "general"];

export const RISK_STYLES = {
  low: "bg-green-100 text-green-800", moderate: "bg-yellow-100 text-yellow-800",
  high: "bg-orange-100 text-orange-800", severe: "bg-red-100 text-red-800",
};
export const SEVERITY_STYLES = {
  info: "bg-blue-50 text-blue-800 border-blue-200", warning: "bg-yellow-50 text-yellow-800 border-yellow-200",
  critical: "bg-red-50 text-red-800 border-red-200",
};
export const cropLabel = (value) => CROPS.find((c) => c.value === value)?.label || value;
export const titleCase = (s) => String(s || "").replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
```

  **HUMAN TASK H-02:** fill `frontend\.env` with `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (the publishable key, never the secret key) and `VITE_API_BASE_URL=http://localhost:8000`.
- **Verify:** `npm run build` ends with `built in`.

### Step F-02: API client and endpoint functions

- **Files:** `frontend/src/lib/apiClient.js` (NEW), `frontend/src/api/index.js` (NEW), `frontend/src/api.js` (DELETED).
- **Do:** create `frontend/src/lib/apiClient.js`:

```js
import axios from "axios";
import { API_BASE_URL } from "./constants";
import { supabase } from "./supabaseClient";

// The ONLY axios instance in the app. Every file in src/api/ imports this.
export const api = axios.create({ baseURL: `${API_BASE_URL}/api`, timeout: 30000 });

// Attach the Supabase access token to every request.
api.interceptors.request.use(async (config) => {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Turn any failure into an Error with a readable .message and a .status.
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error.response?.status;
    const detail = error.response?.data?.detail;
    let message = "Something went wrong. Please try again.";
    if (typeof detail === "string") message = detail;
    else if (Array.isArray(detail) && detail[0]?.msg) message = detail[0].msg.replace(/^Value error, /, "");
    else if (!error.response) message = "Cannot reach the server. Check your internet connection.";
    if (status === 401) await supabase.auth.signOut();          // token expired or invalid: back to login
    const err = new Error(message);
    err.status = status;
    return Promise.reject(err);
  }
);

export const get = (url, params) => api.get(url, { params }).then((r) => r.data);
export const post = (url, body) => api.post(url, body).then((r) => r.data);
export const patch = (url, body) => api.patch(url, body).then((r) => r.data);
export const del = (url) => api.delete(url).then((r) => r.data);
export const postForm = (url, fields) => {
  const form = new FormData();
  Object.entries(fields).forEach(([k, v]) => { if (v !== null && v !== undefined) form.append(k, v); });
  return api.post(url, form, { timeout: 60000 }).then((r) => r.data);
};
```

  Create `frontend/src/api/index.js`:

```js
// One function per backend endpoint. Pages never call axios or fetch directly.
import { del, get, patch, post, postForm } from "../lib/apiClient";

// profile
export const getMe = () => get("/me");
export const updateMe = (body) => patch("/me", body);
export const createNtfyTopic = () => post("/me/ntfy-topic");
export const listUsers = (role) => get("/admin/users", { role });
export const setUserRole = (userId, role) => patch(`/admin/users/${userId}/role`, { role });

// farms
export const listFarms = () => get("/farms");
export const createFarm = (body) => post("/farms", body);
export const updateFarm = (farmId, body) => patch(`/farms/${farmId}`, body);
export const deleteFarm = (farmId) => del(`/farms/${farmId}`);
export const getFarmDashboard = (farmId) => get(`/farms/${farmId}/dashboard`);

// advisory
export const getAdvisory = ({ soil_type, rainfall, altitude }) =>
  post("/advisory", { soil_type, rainfall: Number(rainfall), altitude: Number(altitude) });
export const getFarmAdvisory = (farmId) => get(`/farms/${farmId}/advisory`);
export const getAdvisoryHistory = (farmId) => get(`/farms/${farmId}/advisories`);

// schemes
export const listSchemes = () => get("/schemes/");
export const recommendSchemes = ({ query = "", farmId, topN = 10 }) =>
  get("/schemes/recommend", { query, farm_id: farmId, top_n: topN });
export const createScheme = (body) => post("/schemes/", body);
export const updateScheme = (id, body) => patch(`/schemes/${id}`, body);
export const deactivateScheme = (id) => del(`/schemes/${id}`);

// weather
export const getForecast = (farmId) => get("/weather/forecast", { farm_id: farmId });
export const getRisk = (farmId) => get("/weather/risk", { farm_id: farmId });
export const getWeatherAlerts = (farmId) => get("/weather/alerts", { farm_id: farmId });

// disease
export const predictDisease = (file, farmId) => postForm("/disease/predict", { file, farm_id: farmId });
export const listDiseaseReports = (farmId) => get("/disease/reports", { farm_id: farmId });
export const getDiseaseReport = (reportId) => get(`/disease/reports/${reportId}`);
export const listDiseaseCatalog = (cropType) => get("/disease/catalog", { crop_type: cropType });

// officer
export const listReviews = (status = "referred") => get("/officer/reviews", { status });
export const submitReview = (reportId, body) => post(`/officer/reviews/${reportId}`, body);
export const getOfficerSummary = () => get("/officer/summary");

// wildlife
export const listCameras = (farmId) => get("/wildlife/cameras", { farm_id: farmId });
export const registerCamera = (body) => post("/wildlife/cameras", body);
export const updateCamera = (cameraId, body) => patch(`/wildlife/cameras/${cameraId}`, body);
export const rotateCameraKey = (cameraId) => post(`/wildlife/cameras/${cameraId}/rotate-key`);
export const deleteCamera = (cameraId) => del(`/wildlife/cameras/${cameraId}`);
export const listWildlifeEvents = (farmId, animal) => get("/wildlife/events", { farm_id: farmId, animal });
export const acknowledgeEvent = (eventId) => post(`/wildlife/events/${eventId}/acknowledge`);
export const detectWildlifeImage = (file, cameraId) => postForm("/wildlife/detect-image", { file, camera_id: cameraId });

// notifications
export const listNotifications = (unreadOnly = false) => get("/notifications", { unread_only: unreadOnly });
export const markNotificationRead = (id) => post(`/notifications/${id}/read`);
export const markAllNotificationsRead = () => post("/notifications/read-all");

// forum
export const listPosts = (params) => get("/forum/posts", params);
export const createPost = (body) => post("/forum/posts", body);
export const getPost = (postId) => get(`/forum/posts/${postId}`);
export const addReply = (postId, body) => post(`/forum/posts/${postId}/replies`, { body });
export const deletePost = (postId) => del(`/forum/posts/${postId}`);
export const searchPosts = (q) => get("/forum/search", { q });
export const recommendExperts = (q) => get("/forum/experts", { q });

// equipment and bookings
export const listEquipment = (params) => get("/equipment", params);
export const listMyEquipment = () => get("/equipment/mine");
export const createEquipment = (body) => post("/equipment", body);
export const updateEquipment = (id, body) => patch(`/equipment/${id}`, body);
export const retireEquipment = (id) => del(`/equipment/${id}`);
export const requestBooking = (equipmentId, body) => post(`/equipment/${equipmentId}/bookings`, body);
export const listEquipmentBookings = (equipmentId) => get(`/equipment/${equipmentId}/bookings`);
export const allocateBookings = (equipmentId) => post(`/equipment/${equipmentId}/allocate`);
export const listMyBookings = () => get("/bookings/mine");
export const decideBooking = (bookingId, decision) => post(`/bookings/${bookingId}/decision`, { decision });
export const cancelBooking = (bookingId) => post(`/bookings/${bookingId}/cancel`);

// news
export const listNews = (category) => get("/news", { category });
```

  Delete the old file: `git rm src/api.js`. The existing import `from "../api"` in `CropRecommendationPage.jsx` now resolves to `src/api/index.js`; do not change it.
- **Verify:** `npm run build` ends with `built in`. `Select-String -Path src\api\index.js -Pattern "localhost"` prints nothing.

### Step F-03: Auth and farm contexts

- **Goal:** one source of truth for the signed-in user (known issues 14, 15, 16) and the selected farm.
- **Files (NEW):** `frontend/src/context/AuthContext.jsx`, `frontend/src/context/FarmContext.jsx`.
- **Do:** create `frontend/src/context/AuthContext.jsx`:

```jsx
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getMe } from "../api";
import { supabase } from "../lib/supabaseClient";

const AuthContext = createContext(null);

// session: Supabase session or null. profile: the row from GET /api/me (has .role) or null.
export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const queryClient = useQueryClient();

  const refreshProfile = useCallback(async () => {
    try {
      const data = await getMe();
      setProfile(data.user);
    } catch (err) {
      console.error("Could not load profile:", err.message);
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data?.session ?? null);
      if (!data?.session) setLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (!next) { setProfile(null); setLoading(false); }
    });
    return () => subscription.unsubscribe();
  }, []);

  const userId = session?.user?.id;
  useEffect(() => {
    if (!userId) return;
    setLoading(true);
    refreshProfile().finally(() => setLoading(false));
  }, [userId, refreshProfile]);

  const signOut = useCallback(async () => {
    localStorage.removeItem("krishimitra_selected_farm");
    if ("caches" in window) {                      // remove API responses cached by the service worker
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    await supabase.auth.signOut();
    queryClient.clear();                           // forget the previous user's data
  }, [queryClient]);

  const value = { session, profile, role: profile?.role || "farmer", loading, refreshProfile, signOut };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
```

  Create `frontend/src/context/FarmContext.jsx`:

```jsx
import { createContext, useContext, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { listFarms } from "../api";
import { useAuth } from "./AuthContext";

const FarmContext = createContext(null);
const STORAGE_KEY = "krishimitra_selected_farm";

// farms: the user's farms. farm: the selected farm object or null. selectFarm(id) changes it.
export function FarmProvider({ children }) {
  const { session } = useAuth();
  const [selectedId, setSelectedId] = useState(() => localStorage.getItem(STORAGE_KEY));
  const query = useQuery({ queryKey: ["farms"], queryFn: listFarms, enabled: !!session });
  const farms = useMemo(() => query.data?.farms || [], [query.data]);

  const farm = farms.find((f) => f.id === selectedId) || farms[0] || null;   // default: first farm
  const selectFarm = (id) => {
    setSelectedId(id);
    localStorage.setItem(STORAGE_KEY, id);
  };

  const value = {
    farms,
    farm,
    selectFarm,
    loading: query.isLoading,
    error: query.error,
  };
  return <FarmContext.Provider value={value}>{children}</FarmContext.Provider>;
}

// eslint-disable-next-line react/only-export-components
export function useFarm() {
  const ctx = useContext(FarmContext);
  if (!ctx) throw new Error("useFarm must be used inside <FarmProvider>");
  return ctx;
}
```

- **Verify:** `npm run lint` shows no errors (one warning `set-state-in-effect` in `AuthContext.jsx` is expected and accepted).

### Step F-04: State views and guards

- **Files (NEW):** `frontend/src/components/common/StateViews.jsx`, `frontend/src/components/common/Guards.jsx`.
- **Do:** create `frontend/src/components/common/StateViews.jsx`:

```jsx
// The three standard states. Every page uses these instead of inventing its own.
export function LoadingState({ label = "Loading..." }) {
  return (
    <div className="space-y-3" role="status" aria-label={label}>
      {[1, 2, 3].map((i) => (
        <div key={i} className="bg-white border border-gray-200 rounded-xl p-5 animate-pulse">
          <div className="h-4 bg-gray-200 rounded w-1/3 mb-3" />
          <div className="h-3 bg-gray-200 rounded w-full mb-2" />
          <div className="h-3 bg-gray-200 rounded w-2/3" />
        </div>
      ))}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm flex items-center justify-between gap-3">
      <span>{message || "Something went wrong."}</span>
      {onRetry && (
        <button onClick={onRetry} className="shrink-0 bg-white border border-red-300 rounded-lg px-3 py-1.5 font-medium hover:bg-red-100">
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, hint, action }) {
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-10 text-center">
      <h3 className="font-semibold text-gray-700 mb-1">{title}</h3>
      {hint && <p className="text-sm text-gray-500">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
```

  Create `frontend/src/components/common/Guards.jsx`:

```jsx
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
```

- **Verify:** `npm run lint` shows no errors.

### Step F-05: Notifications hook, bell and farm switcher

- **Files (NEW):** `frontend/src/hooks/useNotifications.js`, `frontend/src/components/common/NotificationBell.jsx`, `frontend/src/components/common/FarmSwitcher.jsx`.
- **Do:** create `frontend/src/hooks/useNotifications.js`:

```js
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { listNotifications } from "../api";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabaseClient";

// Near-real-time alerts: Supabase Realtime pushes new rows; a 60 s poll is the safety net.
export function useNotifications() {
  const { session } = useAuth();
  const userId = session?.user?.id;
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["notifications"],
    queryFn: () => listNotifications(false),
    enabled: !!userId,
    refetchInterval: 60000,
  });

  useEffect(() => {
    if (!userId) return undefined;
    const channel = supabase
      .channel(`notifications-${userId}`)
      .on("postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        (payload) => {
          queryClient.invalidateQueries({ queryKey: ["notifications"] });
          const n = payload.new;
          if (n.severity !== "info" && "Notification" in window && Notification.permission === "granted") {
            new Notification(n.title, { body: n.body, icon: "/icons/icon-192.png" });
          }
        })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [userId, queryClient]);

  return {
    notifications: query.data?.notifications || [],
    unreadCount: query.data?.unread_count || 0,
    loading: query.isLoading,
    refresh: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  };
}
```

  Create `frontend/src/components/common/NotificationBell.jsx`:

```jsx
import { Bell } from "lucide-react";
import { Link } from "react-router-dom";
import { useNotifications } from "../../hooks/useNotifications";

export default function NotificationBell() {
  const { unreadCount } = useNotifications();
  return (
    <Link to="/app/notifications" aria-label={`Notifications, ${unreadCount} unread`} className="relative p-2 rounded-lg hover:bg-green-700">
      <Bell className="w-5 h-5" />
      {unreadCount > 0 && (
        <span className="absolute -top-0.5 -right-0.5 bg-red-600 text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1">
          {unreadCount > 9 ? "9+" : unreadCount}
        </span>
      )}
    </Link>
  );
}
```

  Create `frontend/src/components/common/FarmSwitcher.jsx`:

```jsx
import { useFarm } from "../../context/FarmContext";
import { cropLabel } from "../../lib/constants";

// Dropdown in the header. Changing it changes the farm used by every page.
export default function FarmSwitcher() {
  const { farms, farm, selectFarm } = useFarm();
  if (farms.length === 0) {
    return <a href="/app/farms" className="text-xs font-medium bg-green-700 hover:bg-green-600 px-3 py-2 rounded-lg">Add farm</a>;
  }
  return (
    <select
      aria-label="Selected farm"
      value={farm?.id || ""}
      onChange={(e) => selectFarm(e.target.value)}
      className="bg-green-700 text-white text-xs font-medium rounded-lg px-2 py-2 max-w-[11rem] border-0"
    >
      {farms.map((f) => (
        <option key={f.id} value={f.id}>{f.name} ({cropLabel(f.crop_type)})</option>
      ))}
    </select>
  );
}
```

- **Verify:** `npm run lint` shows no errors.

### Step F-06: Role-based layout

- **Files:** `frontend/src/layouts/navItems.js` (NEW), `frontend/src/layouts/DashboardLayout.jsx` (CHANGED: replace the whole file).
- **Do:** create `frontend/src/layouts/navItems.js`:

```js
// Sidebar content. roles: who sees the item. Order here = order on screen.
const ALL = ["farmer", "officer", "cooperative", "admin"];
const STAFF = ["officer", "admin"];

export const NAV_SECTIONS = [
  { title: "My Farm", items: [
    { to: "/app/home", label: "Dashboard", roles: ALL },
    { to: "/app/farms", label: "My Farms", roles: ALL },
    { to: "/app/advisory", label: "Farm Advisory", roles: ALL },
    { to: "/app/crops", label: "Crop Recommendation", roles: ALL },
    { to: "/app/schemes", label: "Government Schemes", roles: ALL },
  ]},
  { title: "Weather and Protection", items: [
    { to: "/app/weather", label: "Weather and Risk", roles: ALL },
    { to: "/app/disease", label: "Disease Detection", roles: ALL },
    { to: "/app/wildlife", label: "Wildlife Alerts", roles: ALL },
  ]},
  { title: "Community", items: [
    { to: "/app/forum", label: "Community Forum", roles: ALL },
    { to: "/app/equipment", label: "Equipment Rental", roles: ALL },
    { to: "/app/news", label: "News", roles: ALL },
  ]},
  { title: "Officer", items: [
    { to: "/app/officer/reviews", label: "Review Queue", roles: STAFF },
    { to: "/app/officer/schemes", label: "Manage Schemes", roles: STAFF },
    { to: "/app/admin/users", label: "Users and Roles", roles: ["admin"] },
  ]},
];

export const navForRole = (role) =>
  NAV_SECTIONS.map((s) => ({ ...s, items: s.items.filter((i) => i.roles.includes(role)) })).filter((s) => s.items.length > 0);
```

  Replace `frontend/src/layouts/DashboardLayout.jsx` with:

```jsx
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useState } from "react";
import FarmSwitcher from "../components/common/FarmSwitcher";
import NotificationBell from "../components/common/NotificationBell";
import { useAuth } from "../context/AuthContext";
import { navForRole } from "./navItems";

export default function DashboardLayout() {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const { profile, role, signOut } = useAuth();
  const user = { name: profile?.name || "Farmer", region: profile?.district || profile?.region };

  const handleLogout = async () => {
    await signOut();
    navigate("/");
  };

  return (
    <div className="min-h-screen bg-gray-50">

      {/* Top Header */}
      <header className="h-16 bg-green-800 text-white flex items-center justify-between px-5 lg:px-7">

        {/* Brand */}
        <div className="flex items-center gap-3">

          {/* Mobile menu */}
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="lg:hidden p-2 rounded-lg hover:bg-green-700 transition"
            aria-label="Toggle menu"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              {sidebarOpen ? (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              ) : (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 6h16M4 12h16M4 18h16"
                />
              )}
            </svg>
          </button>

          <div>
            <h1 className="text-lg font-semibold tracking-tight">
              KrishiMitra
            </h1>

            <p className="text-xs text-green-300 hidden sm:block">
              Plantation Intelligence Platform
            </p>
          </div>

        </div>


        {/* User */}
        <div className="flex items-center gap-2 sm:gap-4">

          <FarmSwitcher />
          <NotificationBell />

          <NavLink to="/app/profile" className="text-right hidden sm:block hover:opacity-80">
            <p className="text-sm font-medium">{user.name}</p>
            {user.region && <p className="text-xs text-green-300">{user.region}</p>}
          </NavLink>

          <button
            onClick={handleLogout}
            className="text-xs font-medium bg-green-700 hover:bg-green-600 px-3 py-2 rounded-lg transition"
          >
            Log out
          </button>

        </div>

      </header>


      {/* Main Application */}
      <div className="flex min-h-[calc(100vh-4rem)]">

        {/* Mobile overlay */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 bg-black/30 z-30 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}


        {/* Sidebar */}
        <aside
          className={`
            fixed lg:static
            top-16 lg:top-auto
            left-0
            z-40
            h-[calc(100vh-4rem)] lg:h-auto
            w-64
            bg-white
            border-r border-gray-200
            flex flex-col
            transition-transform duration-200
            ${
              sidebarOpen
                ? "translate-x-0"
                : "-translate-x-full lg:translate-x-0"
            }
          `}
        >

          {/* Navigation */}
          <nav className="flex-1 px-4 py-6 overflow-y-auto">

            {navForRole(role).map((section) => (
              <div key={section.title} className="mb-5">
                <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                  {section.title}
                </p>
                <div className="space-y-1">
                  {section.items.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => setSidebarOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                          isActive
                            ? "bg-green-50 text-green-800 border-l-4 border-green-700"
                            : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                        }`
                      }
                    >
                      {item.label}
                    </NavLink>
                  ))}
                </div>
              </div>
            ))}

          </nav>


          {/* Sidebar Bottom */}
          <div className="border-t border-gray-100 p-4">

            <div className="bg-gray-50 rounded-lg px-3 py-3">

              <p className="text-xs font-medium text-gray-700">
                KrishiMitra
              </p>

              <p className="text-[11px] text-gray-400 mt-0.5">
                Plantation Intelligence Platform
              </p>

            </div>

          </div>

        </aside>


        {/* Main Content */}
        <main className="flex-1 min-w-0 overflow-y-auto">

          <div className="w-full px-5 sm:px-7 lg:px-10 py-7">
            <Outlet />
          </div>

        </main>

      </div>

    </div>
  );
}
```

- **Verify:** `Select-String -Path src\layouts\DashboardLayout.jsx -Pattern "krishimitra_user"` prints nothing.

### Step F-07: Stub pages, routes and providers

- **Goal:** every route exists and the app compiles; pages are filled in later, one step each.
- **Files:** 15 stub pages (NEW), `frontend/src/App.jsx` (CHANGED: replace), `frontend/src/main.jsx` (CHANGED: replace), `frontend/src/pages/LandingPage.jsx` (CHANGED: small).
- **Do:**
  1. Create these 15 files. Each contains exactly the three lines shown, with `NAME` replaced by the file's base name:
     `src/pages/HomePage.jsx`, `FarmsPage.jsx`, `AdvisoryPage.jsx`, `DiseaseHistoryPage.jsx`, `CamerasPage.jsx`, `ForumPage.jsx`, `ForumPostPage.jsx`, `EquipmentPage.jsx`, `MyEquipmentPage.jsx`, `NewsPage.jsx`, `NotificationsPage.jsx`, `ProfilePage.jsx`, `src/pages/officer/ReviewQueuePage.jsx`, `src/pages/officer/ManageSchemesPage.jsx`, `src/pages/admin/UsersPage.jsx`.
     ```jsx
     export default function NAME() {
       return <h1 className="text-2xl font-bold text-gray-800">NAME</h1>;
     }
     ```
  2. Replace `frontend/src/App.jsx` with:

```jsx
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
```

  3. Replace `frontend/src/main.jsx` with:

```jsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./index.css";
import App from "./App.jsx";
import { AuthProvider } from "./context/AuthContext";
import { FarmProvider } from "./context/FarmContext";

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60000, retry: 1, refetchOnWindowFocus: false } },
});

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <FarmProvider>
          <App />
        </FarmProvider>
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>
);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js"));
}
```

  4. In `frontend/src/pages/LandingPage.jsx` make two small edits and nothing else:
     - change the existing first line `import { useState } from "react";` to `import { useEffect, useState } from "react";`
     - directly after the line `const navigate = useNavigate();` add:
       ```jsx
       useEffect(() => {
         supabase.auth.getSession().then(({ data }) => {
           if (data?.session) navigate("/app", { replace: true });
         });
       }, [navigate]);
       ```
- **Verify:** `npm run build` ends with `built in`; `npm run lint` shows no errors. Then with backend and `npm run dev` running: sign in; the browser goes to `/app/home`; the header shows the user's name from the profile, the farm switcher (or "Add farm") and the bell; the sidebar shows three sections for a farmer and a fourth "Officer" section for the officer account; opening `/app/officer/reviews` as a farmer redirects to `/app/home`; "Log out" returns to `/` and pressing Back does not reopen the dashboard.

### Step F-08: Installable PWA

- **Files:** `frontend/public/manifest.webmanifest` (NEW), `frontend/public/sw.js` (NEW), `frontend/index.html` (CHANGED), `frontend/public/icons/icon-192.png`, `icon-512.png` (HUMAN).
- **Do:** create `frontend/public/manifest.webmanifest`:

```json
{
  "name": "KrishiMitra - Plantation Intelligence",
  "short_name": "KrishiMitra",
  "description": "Advisory, weather risk, wildlife alerts and farmer services for Kerala plantation farmers.",
  "start_url": "/app",
  "scope": "/",
  "display": "standalone",
  "background_color": "#f4f7f4",
  "theme_color": "#166534",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
```

  Create `frontend/public/sw.js`:

```js
// KrishiMitra service worker. Hand-written on purpose (no build plugin).
// - App shell (HTML, JS, CSS, icons): cache first, refreshed in the background.
// - GET /api/ responses: network first, fall back to the last cached copy when offline.
// - Everything else (POST, Supabase, other sites): not touched.
const VERSION = "km-v1";
const SHELL = ["/", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (url.pathname.startsWith("/api/")) {
    if (request.headers.has("X-Camera-Key")) return;
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) caches.open(VERSION).then((cache) => cache.put(request, response.clone()));
          return response;
        })
        .catch(() => caches.match(request).then((hit) => hit || Response.error()))
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match("/")));
    return;
  }

  event.respondWith(
    caches.match(request).then((hit) => {
      const refresh = fetch(request).then((response) => {
        if (response.ok) caches.open(VERSION).then((cache) => cache.put(request, response.clone()));
        return response;
      });
      return hit || refresh;
    })
  );
});
```

  Replace `frontend/index.html` with:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#166534" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <link rel="apple-touch-icon" href="/icons/icon-192.png" />
    <title>KrishiMitra — Plantation Intelligence</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet" />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
```

  **HUMAN TASK H-13:** provide two square PNG icons (192x192 and 512x512, the KrishiMitra logo on a plain background with margin) at `frontend/public/icons/icon-192.png` and `icon-512.png`.
- **How it behaves:** the service worker is registered only in production builds (`main.jsx`). Static files are served from cache and refreshed in the background. `GET` API answers are fetched from the network and the last copy is used when offline, so the last forecast, advisories and alerts stay readable without connectivity. Uploads and other `POST` calls need a connection. Signing out deletes the caches.
- **Verify:**
  ```powershell
  npm run build
  npm run preview
  ```
  Open the printed address in Chrome. DevTools, Application, Manifest shows the name and both icons with no errors; Application, Service workers shows `sw.js` activated; the address bar offers "Install". Load `/app/weather` once, then DevTools, Network, "Offline", reload: the page still shows the last forecast.

---

## 6. Page steps

For each page: **Data** = functions from `src/api` and query keys; **Layout** = what is on screen, top to bottom; **Rules** = behaviour and validation; **Verify** = manual check in the browser with the backend running. Every page also must pass `npm run lint` (no errors) and `npm run build`.

Pages printed in full are copied exactly. Pages given as a specification are written by the builder following the full pages as the pattern (same imports, same state components, same class names).

### Step P-01: Farms page

- **Files:** `frontend/src/components/FarmForm.jsx` (NEW), `frontend/src/pages/FarmsPage.jsx` (replace stub).
- **Do:** create `frontend/src/components/FarmForm.jsx`:

```jsx
import { useState } from "react";
import { CROPS, DISTRICTS, SOIL_TYPES, titleCase } from "../lib/constants";

const EMPTY = { name: "", crop_type: "rubber", area_ha: "", district: "Idukki", location_name: "", soil_type: "", latitude: "", longitude: "", altitude_m: "" };
const INPUT = "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm";

// Used for both "add" (farm = null) and "edit". onSubmit receives a body ready for the API.
export default function FarmForm({ farm, onSubmit, onCancel, saving, error }) {
  const [form, setForm] = useState(() => (farm ? { ...EMPTY, ...Object.fromEntries(Object.entries(farm).map(([k, v]) => [k, v ?? ""])) } : EMPTY));
  const [locating, setLocating] = useState(false);
  const [localError, setLocalError] = useState("");
  const set = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const useMyLocation = () => {
    if (!navigator.geolocation) { setLocalError("This device cannot share its location."); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((f) => ({ ...f, latitude: pos.coords.latitude.toFixed(5), longitude: pos.coords.longitude.toFixed(5), altitude_m: "" }));
        setLocating(false);
      },
      () => { setLocalError("Could not read your location. The district centre will be used."); setLocating(false); },
      { timeout: 10000 }
    );
  };

  const submit = (e) => {
    e.preventDefault();
    setLocalError("");
    if (!form.name.trim()) { setLocalError("Enter a name for the farm."); return; }
    if (!(Number(form.area_ha) > 0)) { setLocalError("Area must be more than 0 hectares."); return; }
    const num = (v) => (v === "" ? null : Number(v));
    onSubmit({
      name: form.name.trim(), crop_type: form.crop_type, area_ha: Number(form.area_ha), district: form.district,
      location_name: form.location_name.trim() || null, soil_type: form.soil_type || null,
      latitude: num(form.latitude), longitude: num(form.longitude), altitude_m: num(form.altitude_m),
    });
  };

  return (
    <form onSubmit={submit} className="bg-white border border-gray-200 rounded-xl p-5 space-y-4">
      <h2 className="text-lg font-semibold text-gray-800">{farm ? "Edit farm" : "Add a farm"}</h2>
      {(localError || error) && <p className="text-sm text-red-600">{localError || error}</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="text-sm text-gray-700">Farm name
          <input name="name" value={form.name} onChange={set} maxLength={100} className={INPUT} placeholder="Hill Plot" />
        </label>
        <label className="text-sm text-gray-700">Main crop
          <select name="crop_type" value={form.crop_type} onChange={set} className={INPUT}>
            {CROPS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </label>
        <label className="text-sm text-gray-700">Area (hectares)
          <input name="area_ha" type="number" min="0.01" step="0.01" value={form.area_ha} onChange={set} className={INPUT} />
        </label>
        <label className="text-sm text-gray-700">District
          <select name="district" value={form.district} onChange={set} className={INPUT}>
            {DISTRICTS.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </label>
        <label className="text-sm text-gray-700">Village or town (optional)
          <input name="location_name" value={form.location_name} onChange={set} maxLength={150} className={INPUT} />
        </label>
        <label className="text-sm text-gray-700">Soil type (optional)
          <select name="soil_type" value={form.soil_type} onChange={set} className={INPUT}>
            <option value="">Not sure</option>
            {SOIL_TYPES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
          </select>
        </label>
      </div>
      <div className="bg-gray-50 rounded-lg p-3 text-sm text-gray-600">
        <p className="mb-2">
          Location: {form.latitude && form.longitude ? `${form.latitude}, ${form.longitude}` : "centre of the district (default)"}
          {form.altitude_m !== "" && ` · ${Math.round(form.altitude_m)} m above sea level`}
        </p>
        <button type="button" onClick={useMyLocation} disabled={locating} className="border border-gray-300 bg-white rounded-lg px-3 py-1.5 text-sm font-medium hover:bg-gray-100">
          {locating ? "Finding location..." : "Use my current location"}
        </button>
        <span className="ml-2 text-xs text-gray-400">Tap this while standing on the farm. Altitude is filled in automatically.</span>
      </div>
      <div className="flex gap-3">
        <button type="submit" disabled={saving} className="bg-green-700 hover:bg-green-800 disabled:bg-green-400 text-white text-sm font-medium px-4 py-2 rounded-lg">
          {saving ? "Saving..." : farm ? "Save changes" : "Add farm"}
        </button>
        {onCancel && <button type="button" onClick={onCancel} className="border border-gray-300 text-sm font-medium px-4 py-2 rounded-lg hover:bg-gray-50">Cancel</button>}
      </div>
    </form>
  );
}
```

  Replace `frontend/src/pages/FarmsPage.jsx` with:

```jsx
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFarm, deleteFarm, updateFarm } from "../api";
import FarmForm from "../components/FarmForm";
import { EmptyState, ErrorState, LoadingState } from "../components/common/StateViews";
import { useFarm } from "../context/FarmContext";
import { cropLabel } from "../lib/constants";

export default function FarmsPage() {
  const { farms, farm: selected, selectFarm, loading, error } = useFarm();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(null);            // null = closed, "new" = add form, farm object = edit form
  const done = () => { queryClient.invalidateQueries({ queryKey: ["farms"] }); setEditing(null); };

  const save = useMutation({
    mutationFn: (body) => (editing === "new" ? createFarm(body) : updateFarm(editing.id, body)),
    onSuccess: (data) => { if (editing === "new") selectFarm(data.farm.id); done(); },
  });
  const remove = useMutation({ mutationFn: deleteFarm, onSuccess: done });

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">My Farms</h1>
          <p className="text-sm text-gray-500 mt-1">Weather, advisory, disease history and wildlife alerts follow the selected farm.</p>
        </div>
        {!editing && <button onClick={() => { save.reset(); setEditing("new"); }} className="bg-green-700 hover:bg-green-800 text-white text-sm font-medium px-4 py-2 rounded-lg shrink-0">Add farm</button>}
      </div>

      {editing && (
        <FarmForm key={editing === "new" ? "new" : editing.id} farm={editing === "new" ? null : editing}
          onSubmit={(body) => save.mutate(body)} onCancel={() => setEditing(null)} saving={save.isPending} error={save.error?.message} />
      )}

      {loading && <LoadingState label="Loading farms" />}
      {error && <ErrorState message={error.message} />}
      {remove.isError && <ErrorState message={remove.error.message} />}
      {!loading && !error && farms.length === 0 && !editing && (
        <EmptyState title="No farms yet" hint="Add your first farm to get weather alerts, advisories and scheme recommendations for it." />
      )}

      <div className="space-y-3">
        {farms.map((f) => (
          <div key={f.id} className={`bg-white border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3 ${selected?.id === f.id ? "border-green-600" : "border-gray-200"}`}>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-gray-800">{f.name} {selected?.id === f.id && <span className="ml-2 text-xs font-medium bg-green-100 text-green-800 px-2 py-0.5 rounded-full">Selected</span>}</p>
              <p className="text-sm text-gray-500">
                {cropLabel(f.crop_type)} · {f.area_ha} ha · {f.location_name ? `${f.location_name}, ` : ""}{f.district}
                {f.altitude_m != null && ` · ${Math.round(f.altitude_m)} m`}
              </p>
            </div>
            <div className="flex gap-2 shrink-0">
              {selected?.id !== f.id && <button onClick={() => selectFarm(f.id)} className="border border-gray-300 text-sm px-3 py-1.5 rounded-lg hover:bg-gray-50">Select</button>}
              <button onClick={() => { save.reset(); setEditing(f); }} className="border border-gray-300 text-sm px-3 py-1.5 rounded-lg hover:bg-gray-50">Edit</button>
              <button onClick={() => { if (window.confirm(`Delete ${f.name}? Its alerts, reports and cameras are deleted too.`)) remove.mutate(f.id); }}
                className="border border-red-200 text-red-700 text-sm px-3 py-1.5 rounded-lg hover:bg-red-50">Delete</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
```

- **Verify:** add a farm (name, Black Pepper, 0.8, Idukki): it appears as "Selected" and in the header dropdown, with an altitude. Edit the area: the card updates. Add a second farm, select it in the header: the "Selected" badge moves. Enter area 0: the message "Area must be more than 0 hectares." appears and nothing is sent. Delete the second farm after confirming.

### Step P-02: Profile page

- **File:** `frontend/src/pages/ProfilePage.jsx` (replace stub).
- **Data:** `useAuth()` for `profile` and `refreshProfile`; `updateMe(body)`; `createNtfyTopic()`.
- **Layout:**
  1. Title "My Profile".
  2. Card "Details": read-only email and role (role shown with `titleCase`); inputs Name (required, max 100), Phone (optional, max 20), District (select from `DISTRICTS`, with a first option "Select district"), Farmer category (select from `FARMER_CATEGORIES`, first option "Not set"). For roles `officer` and `cooperative` also a textarea "What can you help farmers with?" bound to `expertise` (max 1000) with the hint "Shown to farmers who search the forum. Example: pepper diseases, soil testing, subsidy applications." Button "Save".
  3. Card "Phone alerts (optional)": text "Get wildlife and weather alerts as push notifications through the free ntfy app." If `profile.ntfy_topic` is empty: button "Turn on phone alerts" calling `createNtfyTopic()` then `refreshProfile()`. If set: numbered instructions "1. Install the ntfy app (Android or iPhone). 2. Tap + and subscribe to this topic:" then the topic in a `font-mono` box with a "Copy" button (`navigator.clipboard.writeText`) and a link "Open in browser" to `https://ntfy.sh/<topic>`; a note "Keep this topic private. Anyone who knows it can read your alerts."; a button "Create a new topic" (calls `createNtfyTopic()` again after `window.confirm`).
  4. Card "Browser alerts": button "Allow alerts in this browser" calling `Notification.requestPermission()`; show the current `Notification.permission` value. Hide the card when `"Notification" in window` is false.
- **Rules:** send only changed fields to `updateMe`; after success call `refreshProfile()` and show "Saved." for 3 seconds; show the server message on error.
- **Verify:** change the name and save: the header shows the new name without reload. Turn on phone alerts: a topic starting with `km-` appears.

### Step P-03: Notifications page

- **File:** `frontend/src/pages/NotificationsPage.jsx` (replace stub).
- **Data:** `useNotifications()`; `markNotificationRead(id)`, `markAllNotificationsRead()`, then `refresh()`.
- **Layout:** title "Notifications" with a secondary button "Mark all as read" (hidden when `unreadCount` is 0). List of cards, newest first: left border colour by severity (`info` blue, `warning` yellow, `critical` red; use `SEVERITY_STYLES`), bold title when unread, body text, time (`toLocaleString("en-IN")`), a small label with the kind (`titleCase(kind)`). Clicking a card marks it read and navigates by kind: `weather` to `/app/weather`, `wildlife` to `/app/wildlife`, `disease` to `/app/disease/history` (for officers when `ref_table` is `disease_reports` and their role is officer or admin: `/app/officer/reviews`), `booking` to `/app/equipment/mine` when the title starts with "New booking request", else `/app/equipment`, `forum` to `/app/forum/<ref_id>`, `system` to `/app/officer/schemes`.
- **States:** `LoadingState`; `EmptyState` title "No notifications" hint "Weather, wildlife, disease and booking alerts will appear here."
- **Verify:** create a wildlife event with the curl command of step M-06 (after M-06 exists) or run the weather risk call: within 2 seconds the bell count rises without reloading; the page lists the alert; clicking it lowers the count.

### Step P-04: Weather page (do when step W-07 says so)

- **File:** `frontend/src/pages/WeatherPage.jsx` (replace the placeholder).
- **Do:**

```jsx
import { useQuery } from "@tanstack/react-query";
import { getForecast, getRisk, getWeatherAlerts } from "../api";
import { EmptyState, ErrorState, LoadingState } from "../components/common/StateViews";
import { useFarm } from "../context/FarmContext";
import { RISK_STYLES, titleCase } from "../lib/constants";

const CONFIDENCE_STYLES = { high: "text-green-700", medium: "text-yellow-700", low: "text-red-700" };
const dayName = (iso) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });

export default function WeatherPage() {
  const { farm } = useFarm();
  const forecast = useQuery({ queryKey: ["forecast", farm.id], queryFn: () => getForecast(farm.id) });
  const risk = useQuery({ queryKey: ["risk", farm.id], queryFn: () => getRisk(farm.id) });
  const alerts = useQuery({ queryKey: ["weather-alerts", farm.id], queryFn: () => getWeatherAlerts(farm.id), enabled: risk.isSuccess });

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Weather and Risk</h1>
        <p className="text-sm text-gray-500 mt-1">7-day forecast and flood risk for {farm.name}, {farm.district}.</p>
      </div>

      {forecast.isLoading && <LoadingState label="Loading forecast" />}
      {forecast.isError && <ErrorState message={forecast.error.message} onRetry={forecast.refetch} />}
      {forecast.isSuccess && (
        <>
          {forecast.data.stale && (
            <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 rounded-xl p-3 text-sm">
              Live weather is unavailable. Showing the last saved forecast from {new Date(forecast.data.fetched_at).toLocaleString("en-IN")}.
            </div>
          )}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              ["Temperature", forecast.data.current.temperature_c, "°C"],
              ["Humidity", forecast.data.current.humidity_pct, "%"],
              ["Rain now", forecast.data.current.rain_mm, "mm"],
              ["Wind", forecast.data.current.wind_kmh, "km/h"],
            ].map(([label, value, unit]) => (
              <div key={label} className="bg-white border border-gray-200 rounded-xl p-4">
                <p className="text-xs text-gray-500 uppercase tracking-wide">{label}</p>
                <p className="text-xl font-bold text-gray-800 mt-1">{value ?? "–"} <span className="text-sm font-medium text-gray-500">{unit}</span></p>
              </div>
            ))}
          </div>

          <div className="bg-white border border-gray-200 rounded-xl overflow-x-auto">
            <table className="w-full text-sm min-w-[560px]">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">Day</th><th className="px-4 py-3">Rain (mm)</th><th className="px-4 py-3">LSTM (mm)</th>
                  <th className="px-4 py-3">Max / Min °C</th><th className="px-4 py-3">Wind km/h</th><th className="px-4 py-3">Confidence</th>
                </tr>
              </thead>
              <tbody>
                {forecast.data.daily.map((d) => (
                  <tr key={d.date} className="border-t border-gray-100">
                    <td className="px-4 py-3 font-medium text-gray-800">{dayName(d.date)}</td>
                    <td className="px-4 py-3">{d.blended_rain_mm}</td>
                    <td className="px-4 py-3 text-gray-500">{d.lstm_rain_mm ?? "–"}</td>
                    <td className="px-4 py-3">{d.tmax_c ?? "–"} / {d.tmin_c ?? "–"}</td>
                    <td className="px-4 py-3">{d.wind_kmh ?? "–"}</td>
                    <td className={`px-4 py-3 font-medium ${CONFIDENCE_STYLES[d.confidence_label]}`}>
                      {titleCase(d.confidence_label)} ({Math.round(d.confidence * 100)}%)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-gray-400">
            Source: {forecast.data.provider}. Method: {forecast.data.forecast_method === "api+lstm" ? "weather service blended with the KrishiMitra LSTM model" : "weather service only"}.
            Weather data by Open-Meteo.com (CC BY 4.0).
          </p>
        </>
      )}

      <section>
        <h2 className="text-lg font-semibold text-gray-800 mb-3">Flood and monsoon risk</h2>
        {risk.isLoading && <LoadingState label="Loading risk" />}
        {risk.isError && <ErrorState message={risk.error.message} onRetry={risk.refetch} />}
        {risk.isSuccess && (
          <div className="bg-white border border-gray-200 rounded-xl p-5">
            <div className="flex items-center gap-3 mb-3">
              <span className={`text-sm font-semibold px-3 py-1 rounded-full ${RISK_STYLES[risk.data.risk_level]}`}>{titleCase(risk.data.risk_level)} risk</span>
              <span className="text-sm text-gray-500">Score {risk.data.risk_score} / 100</span>
            </div>
            {risk.data.reasons.length > 0 ? (
              <ul className="list-disc pl-5 text-sm text-gray-600 space-y-1">{risk.data.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
            ) : (
              <p className="text-sm text-gray-500">No risk factors found for the next 7 days.</p>
            )}
          </div>
        )}
      </section>

      <section>
        <h2 className="text-lg font-semibold text-gray-800 mb-3">Alerts for this farm</h2>
        {alerts.isLoading && <LoadingState label="Loading alerts" />}
        {alerts.isError && <ErrorState message={alerts.error.message} onRetry={alerts.refetch} />}
        {alerts.isSuccess && alerts.data.alerts.length === 0 && <EmptyState title="No weather alerts" hint="Alerts appear here when heavy rain, flood risk, heat, strong wind or a dry spell is forecast." />}
        {alerts.isSuccess && alerts.data.alerts.length > 0 && (
          <div className="space-y-2">
            {alerts.data.alerts.map((a) => (
              <div key={a.id} className="bg-white border border-gray-200 rounded-xl p-4 flex items-start gap-3">
                <span className={`text-xs font-semibold px-2.5 py-1 rounded-full shrink-0 ${RISK_STYLES[a.risk_level]}`}>{titleCase(a.risk_level)}</span>
                <div>
                  <p className="text-sm font-medium text-gray-800">{titleCase(a.alert_type)} · {dayName(a.valid_for)}</p>
                  <p className="text-sm text-gray-600">{a.message}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
```

- **Verify:** `/app/weather` shows four current-condition tiles, a 7-row table with a confidence column, a risk badge with reasons, and the alert list or its empty state. Stop the backend and press "Try again": the red error box stays; start it: data returns. At 360 px width the table scrolls sideways inside its card.

### Step P-05: Crop Recommendation page (do when step A-03 says so)

- **Files:** `frontend/src/components/AdvisoryForm.jsx` (CHANGED), `frontend/src/pages/CropRecommendationPage.jsx` (unchanged unless the check fails).
- **Do:** in `AdvisoryForm.jsx`:
  1. Delete the local constants `SOIL_TYPES`, `REGIONS` and `FARMER_CATEGORIES`.
  2. Add `import { SOIL_TYPES } from "../lib/constants";`.
  3. Remove `region` and `farmer_category` from the initial `form` state and delete the two form blocks labelled "Region / District" and "Farmer Category" (the API does not use them; scheme matching now uses the farm and profile).
  4. Add `max={2700}` to the altitude input and `max={10000}` to the rainfall input.
  Leave `AdvisoryResults.jsx` and `CropRecommendationPage.jsx` as they are: the API returns exactly the fields they read.
- **Verify:** `/app/crops`, soil Laterite, rainfall 2500, altitude 400, "Get Recommendations": cards for Rubber and Black Pepper with 100% match, then others in falling order, each with notes and varieties. Altitude 1200: Rubber disappears; Tea, Cardamom and Coffee appear.

### Step P-06: Farm Advisory page

- **Files:** `frontend/src/components/AdvisoryList.jsx` (NEW), `frontend/src/pages/AdvisoryPage.jsx` (replace stub).
- **`AdvisoryList` props:** `items` (array of `{rule_id or id, type, severity, message, created_at?}`). Renders each as a bordered block using `SEVERITY_STYLES[severity]`, with a small label (`titleCase(type)`, and the date when `created_at` exists) above the message.
- **Data:** `getFarmAdvisory(farm.id)` key `["farm-advisory", farm.id]`; `getAdvisoryHistory(farm.id)` key `["advisory-history", farm.id]`.
- **Layout:** title "Farm Advisory", subtitle "What to do on <farm name> (<crop>) this week." If `weather_available` is false: yellow note "Weather is unavailable, so only calendar advice is shown." Section "Today" with `AdvisoryList` of `advisories` (critical first; the API already sorts). A small grey line with the context: "Next 3 days: <rain_3d_mm> mm rain, up to <tmax_c> °C, wind up to <wind_kmh> km/h. Risk: <risk_level>." (show "–" for missing values). Section "Earlier advice" with `AdvisoryList` of the history (collapsed behind a button "Show earlier advice").
- **States:** `LoadingState`, `ErrorState`; `EmptyState` title "No advice for today" hint "Advice appears when the season or the weather calls for action."
- **Verify:** with the pepper farm in the monsoon months or heavy forecast rain, at least one item appears; reopening the page does not duplicate items in "Earlier advice".

### Step P-07: Schemes page with recommendations

- **Files:** `frontend/src/pages/SchemesPage.jsx` (CHANGED), `frontend/src/components/SchemeCards.jsx` (CHANGED).
- **Do in `SchemesPage.jsx`:**
  1. Delete `const API_URL = ...`, the local `CROPS` and `DISTRICTS` arrays and the `useEffect` that uses `fetch`.
  2. Import `useQuery` from `@tanstack/react-query`, `listSchemes` and `recommendSchemes` from `../api`, `useFarm` from `../context/FarmContext`, `DISTRICTS` from `../lib/constants`. Build the district options as `["All Districts", ...DISTRICTS]` and the crop options as `["All Crops", "Rubber", "Black Pepper", "Cardamom", "Coffee", "Tea", "Nutmeg", "Coconut"]`.
  3. Add state `tab` with values `"recommended"` and `"all"` (default `"recommended"`), shown as two pill buttons "Recommended for me" and "All schemes" above the filters.
  4. Tab "all": load with `useQuery({ queryKey: ["schemes"], queryFn: listSchemes })` and keep the existing client-side filter logic and filter controls unchanged, reading `data.schemes`.
  5. Tab "recommended": hide the crop and district selects; keep the search box (placeholder "What do you need help with? e.g. irrigation, replanting"). Use a debounced copy of the search text (300 ms, with `useEffect` + `setTimeout`). Load with `useQuery({ queryKey: ["schemes-recommended", farm?.id, debounced], queryFn: () => recommendSchemes({ query: debounced, farmId: farm?.id, topN: 10 }) })`. Above the list show "Ranked for <farm name> (<crop>, <district>)" or, without a farm, "Add a farm to get schemes ranked for your crop and district." with a link to `/app/farms`.
  6. Replace the hand-written loading and error blocks with `LoadingState` and `ErrorState`.
- **Do in `SchemeCards.jsx`:** inside the header block, after the department line, add: when `scheme.score !== undefined`, a row with a green pill `"<score>% match"` (round the score) and each string of `scheme.reasons` as a small grey pill. Add, next to "Last verified", a red note "Source link needs checking" when `scheme.link_status === "broken"`.
- **Verify:** "Recommended for me" with the pepper farm lists pepper and all-crop schemes first, each with a match pill and reasons; typing "insurance" reorders the list after a short pause; "All schemes" behaves as before and the district filter now contains Kozhikode.

### Step P-08: Manage Schemes page (officer, admin)

- **Files:** `frontend/src/components/SchemeForm.jsx` (NEW), `frontend/src/pages/officer/ManageSchemesPage.jsx` (replace stub).
- **Data:** `listSchemes()` key `["schemes"]`; `createScheme`, `updateScheme`, `deactivateScheme`; invalidate `["schemes"]` after each.
- **`SchemeForm` fields:** Name (required, min 3), Department, Category, Description (textarea), Benefit (textarea), Eligibility (textarea), Crops (checkboxes with the 7 display names `Rubber`, `Black Pepper`, `Cardamom`, `Coffee`, `Tea`, `Nutmeg`, `Coconut`), Districts (a checkbox "All districts of Kerala" that, when ticked, sends `["All districts of Kerala"]` and disables the 14 district checkboxes), Documents (textarea, one per line, split on newlines, empty lines dropped), Application link, Source link (both must start with `http://` or `https://` when filled). Buttons "Save" and "Cancel".
- **Layout:** title "Manage Schemes", button "Add scheme". Table (inside `overflow-x-auto`): Name, Crops, Last verified, Link status (`ok` green, `broken` red, empty "not checked"), actions "Edit" and "Deactivate" (`window.confirm`). The form opens above the table like in `FarmsPage`.
- **Verify:** as officer add a scheme for Cardamom in Idukki; it appears in `/app/schemes` for a farmer. As farmer, `/app/officer/schemes` redirects to home.

### Step P-09: Disease Detection page (do when step M-04 says so)

- **Files:** `frontend/src/components/DiseaseResult.jsx` (was empty: fill), `frontend/src/pages/DiseasePredictionPage.jsx` (replace the whole file).
- **Do:** fill `frontend/src/components/DiseaseResult.jsx`:

```jsx
// Result card for one disease prediction. `result` is the body of POST /api/disease/predict.
export default function DiseaseResult({ result }) {
  const referred = result.status === "referred";
  const tone = referred ? "border-yellow-300 bg-yellow-50" : result.is_healthy ? "border-green-300 bg-green-50" : "border-orange-300 bg-orange-50";
  return (
    <div className="space-y-4">
      <div className={`border rounded-xl p-5 ${tone}`}>
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{referred ? "Sent for officer review" : "Diagnosis"}</p>
        <h2 className="text-xl font-bold text-gray-800 mt-1">{referred ? "Not sure yet" : result.prediction}</h2>
        <p className="text-sm text-gray-600 mt-2">{result.message}</p>
        {!referred && (
          <div className="mt-3">
            <div className="flex justify-between text-sm text-gray-600 mb-1"><span>Confidence</span><span className="font-semibold">{result.confidence}%</span></div>
            <div className="w-full bg-white rounded-full h-2"><div className="h-2 rounded-full bg-green-600" style={{ width: `${result.confidence}%` }} /></div>
          </div>
        )}
      </div>

      {result.treatment && (
        <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
          {[["Symptoms", result.treatment.symptoms], ["Treatment", result.treatment.treatment], ["Prevention", result.treatment.prevention]].map(
            ([label, text]) => text && (
              <div key={label}>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</p>
                <p className="text-sm text-gray-700 mt-1">{text}</p>
              </div>
            )
          )}
          <p className="text-xs text-gray-400 border-t border-gray-100 pt-3">Confirm with your Krishi Bhavan before applying any chemical.</p>
        </div>
      )}

      <div className="bg-white border border-gray-200 rounded-xl p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-3">{referred ? "What the model considered" : "Other possibilities"}</p>
        <div className="space-y-2">
          {result.top_predictions.map((p) => (
            <div key={p.class_key} className="flex items-center gap-3 text-sm">
              <span className="flex-1 text-gray-700">{p.class_name}</span>
              <div className="w-24 bg-gray-100 rounded-full h-1.5"><div className="h-1.5 rounded-full bg-gray-400" style={{ width: `${p.confidence}%` }} /></div>
              <span className="w-14 text-right text-gray-500">{p.confidence}%</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
```

  Replace `frontend/src/pages/DiseasePredictionPage.jsx` with:

```jsx
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { predictDisease } from "../api";
import DiseaseResult from "../components/DiseaseResult";
import { ErrorState } from "../components/common/StateViews";
import { useFarm } from "../context/FarmContext";
import { cropLabel } from "../lib/constants";

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

export default function DiseasePredictionPage() {
  const { farm } = useFarm();
  const queryClient = useQueryClient();
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [fileError, setFileError] = useState("");

  const predict = useMutation({
    mutationFn: () => predictDisease(file, farm?.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["disease-reports"] }),
  });

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const choose = (e) => {
    const picked = e.target.files?.[0];
    predict.reset();
    setFileError("");
    if (!picked) return;
    if (!TYPES.includes(picked.type)) { setFileError("Choose a JPG, PNG or WEBP photo."); return; }
    if (picked.size > MAX_BYTES) { setFileError("The photo is larger than 5 MB. Choose a smaller one."); return; }
    setFile(picked);
    setPreview(URL.createObjectURL(picked));
  };

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex items-start justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Disease Detection</h1>
          <p className="text-sm text-gray-500 mt-1">
            {farm ? `Photograph one affected leaf from ${farm.name} (${cropLabel(farm.crop_type)}).` : "Photograph one affected leaf. Add a farm to save results and reach an officer."}
          </p>
        </div>
        {farm && <Link to="/app/disease/history" className="border border-gray-300 text-sm font-medium px-3 py-2 rounded-lg hover:bg-gray-50 shrink-0">History</Link>}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4 self-start">
          <label className="block border-2 border-dashed border-gray-300 rounded-xl p-6 text-center cursor-pointer hover:border-green-500">
            {preview ? <img src={preview} alt="Selected leaf" className="max-h-72 mx-auto rounded-lg" /> : (
              <span className="text-sm text-gray-500">Tap to take a photo or choose one<br /><span className="text-xs text-gray-400">JPG, PNG or WEBP, up to 5 MB</span></span>
            )}
            <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={choose} className="hidden" />
          </label>
          {fileError && <p className="text-sm text-red-600">{fileError}</p>}
          <ul className="text-xs text-gray-500 list-disc pl-5 space-y-1">
            <li>One leaf, filling most of the picture, in daylight.</li>
            <li>Hold the phone steady; avoid shadows and blur.</li>
          </ul>
          <button onClick={() => predict.mutate()} disabled={!file || predict.isPending}
            className="w-full bg-green-700 hover:bg-green-800 disabled:bg-gray-300 text-white font-medium rounded-lg px-4 py-2.5">
            {predict.isPending ? "Checking the leaf..." : "Check this leaf"}
          </button>
        </div>

        <div>
          {predict.isError && <ErrorState message={predict.error.message} onRetry={() => predict.mutate()} />}
          {predict.isSuccess && <DiseaseResult result={predict.data} />}
          {predict.isIdle && (
            <div className="bg-white border border-gray-200 rounded-xl p-10 text-center text-sm text-gray-500">
              The diagnosis, confidence and treatment advice appear here.
            </div>
          )}
          {predict.isPending && <div className="bg-white border border-gray-200 rounded-xl p-10 text-center text-sm text-gray-500 animate-pulse">Analysing the photo...</div>}
        </div>
      </div>
    </div>
  );
}
```

- **Verify:** choose a leaf photo and press "Check this leaf": a diagnosis card with confidence, treatment text and the line about the Krishi Bhavan appears, or the yellow "Sent for officer review" card. A 6 MB file shows "The photo is larger than 5 MB." without calling the server. A `.txt` file cannot be chosen. On a phone the file input opens the camera.

### Step P-10: Disease History page

- **File:** `frontend/src/pages/DiseaseHistoryPage.jsx` (replace stub).
- **Data:** `listDiseaseReports(farm.id)` key `["disease-reports", farm.id]`; on opening one report `getDiseaseReport(id)` key `["disease-report", id]`.
- **Layout:** title "Disease History", subtitle with the farm name, link "Check a new leaf" to `/app/disease`. Grid of cards: thumbnail (`image_url`, `h-40 object-cover`), disease name (`titleCase(predicted_class.split("__").pop())`), confidence, date, and a status pill: `diagnosed` green "Diagnosed", `referred` yellow "Waiting for officer", `reviewed` blue "Reviewed by officer". Clicking a card opens a detail panel below the grid (or a modal): large image, top predictions, and from `catalog_entry` the symptoms, treatment and prevention; for `reviewed` reports a blue box "Officer's note" with `officer_notes` and the reviewed date, and the catalogue entry shown is the officer's choice (the API already returns it).
- **States:** `LoadingState`, `ErrorState`, `EmptyState` title "No leaf photos yet".
- **Verify:** reports made in P-09 are listed with working thumbnails; a referred report shows "Waiting for officer".

### Step P-11: Officer Review Queue page

- **File:** `frontend/src/pages/officer/ReviewQueuePage.jsx` (replace stub).
- **Data:** `getOfficerSummary()` key `["officer-summary"]`; `listReviews(status)` key `["reviews", status]`; `listDiseaseCatalog(cropType)` key `["disease-catalog", cropType]` (loaded when a case is opened, with the case's `farms.crop_type`); `submitReview(reportId, {disease_id, notes})`, then invalidate `["reviews"]` and `["officer-summary"]`.
- **Layout:** title "Review Queue". Row of four tiles from the summary: Pending reviews, Reviewed, Farms, Farmers. Two pill tabs "Waiting" (`referred`) and "Done" (`reviewed`). List of cases: thumbnail, farm name, crop, district, date, the model's top 3 guesses with percentages. Button "Review" opens a panel: large image; select "Diagnosis" with options from the catalogue of that crop (`disease_name`) plus a first option "Cannot identify from this photo" (sends `disease_id: null`); textarea "Notes for the farmer" (required, at least 3 characters, max 2000) with the placeholder "What you see, what to do, whether to bring a sample to the Krishi Bhavan"; buttons "Send review" and "Cancel".
- **Rules:** a 409 answer means another officer already reviewed it: show the message and refresh the list.
- **Verify:** as officer the referred case from P-09 is listed; submit a review; it moves to "Done"; the farmer account receives the notification "Officer reviewed your leaf photo" and sees the note in Disease History.

### Step P-12: Cameras page (do when step M-08 says so)

- **Files:** `frontend/src/components/CameraForm.jsx` (NEW), `frontend/src/pages/CamerasPage.jsx` (replace stub).
- **Data:** `listCameras(farm.id)` key `["cameras", farm.id]`; `registerCamera({farm_id, name, stream_url})`, `updateCamera`, `rotateCameraKey`, `deleteCamera`; `detectWildlifeImage(file, cameraId)`.
- **`CameraForm` fields:** Name (required, for example "North gate"), Stream address (optional; hint "RTSP or HTTP address of the camera. Used only by the detector on your own device.").
- **Layout:** title "Cameras", link back to `/app/wildlife`, button "Add camera". After registering or rotating, show a green box **once**: "Camera key (shown only now)", the `api_key` in a `font-mono` box, a "Copy" button, and the text "Put this key in the file edge/.env as KM_CAMERA_KEY on the device that runs the detector." The key is kept only in component state and disappears on navigation. List of cameras: name, status pill (as in `WildlifePage`), "Last signal: <last_seen_at or never>", buttons "Switch off" / "Switch on" (`updateCamera` with `status` `inactive` / `active`), "New key" (`rotateCameraKey` after confirm "The old key stops working."), "Delete" (after confirm). Card "Check a photo": file input and a camera select; calls `detectWildlifeImage`; shows each detection as "<animal> <percent>%" or "No animal found"; if the server answers 503 show its message.
- **Verify:** add a camera: the key box appears once; reload: the key is gone and the camera is listed as active with "never". Send an event with the curl command from M-06 using that key: "Last signal" shows a time.

### Step P-13: Wildlife Alerts page

- **File:** `frontend/src/pages/WildlifePage.jsx` (replace the placeholder).
- **Do:**

```jsx
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { acknowledgeEvent, listCameras, listWildlifeEvents } from "../api";
import { EmptyState, ErrorState, LoadingState } from "../components/common/StateViews";
import { useFarm } from "../context/FarmContext";
import { ANIMALS } from "../lib/constants";

const animalLabel = (v) => ANIMALS.find((a) => a.value === v)?.label || v;
const DANGEROUS = ["elephant", "wild_boar"];
const STATUS_STYLES = { active: "bg-green-100 text-green-800", offline: "bg-red-100 text-red-800", inactive: "bg-gray-100 text-gray-600" };

export default function WildlifePage() {
  const { farm } = useFarm();
  const queryClient = useQueryClient();
  const [animal, setAnimal] = useState("");
  const cameras = useQuery({ queryKey: ["cameras", farm.id], queryFn: () => listCameras(farm.id) });
  const events = useQuery({
    queryKey: ["wildlife-events", farm.id, animal],
    queryFn: () => listWildlifeEvents(farm.id, animal || undefined),
    refetchInterval: 30000,                                   // history refreshes by itself every 30 s
  });
  const acknowledge = useMutation({
    mutationFn: acknowledgeEvent,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["wildlife-events", farm.id] }),
  });

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Wildlife Alerts</h1>
          <p className="text-sm text-gray-500 mt-1">Animals detected by the cameras of {farm.name}.</p>
        </div>
        <Link to="/app/wildlife/cameras" className="bg-green-700 hover:bg-green-800 text-white text-sm font-medium px-4 py-2 rounded-lg shrink-0">Cameras</Link>
      </div>

      {cameras.isSuccess && (
        <div className="flex flex-wrap gap-2">
          {cameras.data.cameras.length === 0 && <p className="text-sm text-gray-500">No camera registered for this farm yet.</p>}
          {cameras.data.cameras.map((c) => (
            <span key={c.id} className={`text-xs font-medium px-3 py-1 rounded-full ${STATUS_STYLES[c.status]}`}>{c.name}: {c.status}</span>
          ))}
        </div>
      )}

      <div className="flex gap-2 overflow-x-auto">
        {[{ value: "", label: "All animals" }, ...ANIMALS].map((a) => (
          <button key={a.value} onClick={() => setAnimal(a.value)}
            className={`text-sm px-3 py-1.5 rounded-full border shrink-0 ${animal === a.value ? "bg-green-700 text-white border-green-700" : "bg-white text-gray-600 border-gray-300"}`}>
            {a.label}
          </button>
        ))}
      </div>

      {events.isLoading && <LoadingState label="Loading detections" />}
      {events.isError && <ErrorState message={events.error.message} onRetry={events.refetch} />}
      {events.isSuccess && events.data.events.length === 0 && (
        <EmptyState title="No animals detected" hint="When a camera confirms an elephant, wild boar, monkey or deer, the snapshot appears here and you get an alert." />
      )}
      {events.isSuccess && events.data.events.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {events.data.events.map((e) => (
            <div key={e.id} className={`bg-white border rounded-xl overflow-hidden ${!e.acknowledged && DANGEROUS.includes(e.animal) ? "border-red-400" : "border-gray-200"}`}>
              {e.image_url ? <img src={e.image_url} alt={`${animalLabel(e.animal)} snapshot`} loading="lazy" className="w-full h-44 object-cover bg-gray-100" />
                : <div className="w-full h-44 bg-gray-100 flex items-center justify-center text-xs text-gray-400">No snapshot</div>}
              <div className="p-4">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-gray-800">{animalLabel(e.animal)}</p>
                  <span className="text-xs text-gray-500">{Math.round(e.confidence * 100)}% · {e.frames_confirmed} frames</span>
                </div>
                <p className="text-xs text-gray-500 mt-1">{new Date(e.detected_at).toLocaleString("en-IN")} · {e.cameras?.name || "Camera"}</p>
                {e.acknowledged ? <p className="text-xs text-green-700 mt-3">Seen</p> : (
                  <button onClick={() => acknowledge.mutate(e.id)} disabled={acknowledge.isPending}
                    className="mt-3 w-full border border-gray-300 text-sm font-medium py-1.5 rounded-lg hover:bg-gray-50">Mark as seen</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
```

- **Verify:** events sent in M-06 or by the edge detector appear within 30 seconds with snapshot, confidence and camera name; unacknowledged elephant events have a red border; "Mark as seen" changes to "Seen"; the animal filter works.

### Step P-14: Forum page (do when step S-08 says so)

- **Files:** `frontend/src/components/PostForm.jsx` (NEW), `frontend/src/pages/ForumPage.jsx` (replace stub).
- **Data:** `listPosts({category})` key `["forum-posts", category]`; `searchPosts(q)` key `["forum-search", q]` (enabled when the debounced text has at least 2 characters); `recommendExperts(q)` key `["forum-experts", q]` (same condition); `createPost(body)` then invalidate `["forum-posts"]`.
- **`PostForm` fields:** Title (5 to 200 characters), Details (textarea, 10 to 5000), Category (select from `FORUM_CATEGORIES` with `titleCase`), Crop (select from `CROPS`, first option "Any crop", sends `null`).
- **Layout:** title "Community Forum", button "Ask a question" (opens `PostForm` above the list). Search box "Search questions, e.g. pepper leaves turning yellow". Category pills ("All" + categories). When the search has fewer than 2 characters: the post list. Otherwise: heading "Search results" with a small grey label "Smart search" when `method` is `sentence-bert` or "Keyword search" when `tfidf`, the results with their `score` as a percent, and beside or below them a card "People who can help" listing experts (name, role, district, expertise).
- Post card: title (link to `/app/forum/<id>`), first 160 characters of the body, author name with a pill "Officer" or "Cooperative" when the role is not farmer, category, crop, reply count, date.
- **States:** `LoadingState`, `ErrorState`, `EmptyState` title "No posts yet" hint "Be the first to ask a question."; for an empty search "No matching posts. Ask it as a new question."
- **Verify:** post "Pepper vines wilting suddenly"; search "why is my pepper plant drying": the post is found with "Smart search" (or with shared words under "Keyword search"); the officer with pepper expertise is listed under "People who can help".

### Step P-15: Forum post page

- **File:** `frontend/src/pages/ForumPostPage.jsx` (replace stub).
- **Data:** `useParams()` for `postId`; `getPost(postId)` key `["forum-post", postId]`; `addReply(postId, body)` then invalidate that key; `deletePost(postId)` then navigate to `/app/forum`.
- **Layout:** link "Back to forum"; the post (title, author with role pill, date, category, body with `whitespace-pre-wrap`); "Delete" button only when `post.user_id === session.user.id` or the role is officer or admin; list of replies, each with author, role pill, date, and a green label "Expert answer" when `is_expert_answer`; reply textarea (2 to 5000 characters) and button "Reply".
- **States:** a 404 shows `EmptyState` "This post no longer exists."
- **Verify:** reply as officer: the reply shows "Expert answer" and the author receives a notification.

### Step P-16: Equipment page

- **Files:** `frontend/src/components/BookingForm.jsx` (NEW), `frontend/src/pages/EquipmentPage.jsx` (replace stub).
- **Data:** `listEquipment({type, district, from_date, to_date})` key `["equipment", filters]` (send only filled filters; send dates only when both are filled); `requestBooking(equipmentId, {from_date, to_date, note})`; `listMyBookings()` key `["my-bookings"]`; `cancelBooking(id)`.
- **`BookingForm`:** From date and To date (`type="date"`, `min` = today), Note (optional, max 500); shows "X days, about Rs <days * rate_per_day>" while the dates are valid; validates To on or after From and at most 30 days.
- **Layout:** title "Equipment Rental", link button "My equipment" to `/app/equipment/mine`. Filters: Type (select from `EQUIPMENT_TYPES` with `titleCase`, first option "All types"), District (first option "All districts"), From, To. Grid of cards: name, type, district, "Rs <rate_per_day> per day", description, owner name and phone (`profiles.name`, `profiles.phone`), and when dates are set a pill "Free on these dates" (green) or "Booked on these dates" (red, button disabled). Button "Request booking" opens `BookingForm` for that item (hidden on the user's own equipment: `owner_id === session.user.id`). Section "My requests": table of `listMyBookings()` with equipment name, dates, cost, status pill, and "Cancel" for `pending` and `approved`.
- **Rules:** show the server message for 409 ("already booked for some of these dates").
- **Verify:** as farmer request the officer's sprayer for five days: it appears under "My requests" as Pending with the cost.

### Step P-17: My Equipment page

- **Files:** `frontend/src/components/EquipmentForm.jsx` (NEW), `frontend/src/pages/MyEquipmentPage.jsx` (replace stub).
- **Data:** `listMyEquipment()` key `["my-equipment"]`; `createEquipment`, `updateEquipment`, `retireEquipment`; per item `listEquipmentBookings(id)` key `["equipment-bookings", id]`; `allocateBookings(id)`; `decideBooking(bookingId, "approve" | "reject")`.
- **`EquipmentForm` fields:** Name (required), Type (select), District (select), Rate per day in rupees (number, 0 or more), Description (optional).
- **Layout:** title "My Equipment", button "List equipment". For each item a card: name, type, rate, status select (`available`, `maintenance`; "Remove listing" calls `retireEquipment` after confirm), and a table of its booking requests ordered by from date: renter name, phone, district, dates, priority score, status. For `pending` rows: buttons "Approve" and "Reject". Above the table when at least one row is pending: primary button "Allocate fairly" with the hint "Approves requests in priority order (smaller farmers and longer-waiting requests first) and rejects requests that clash." It calls `allocateBookings(id)` and then shows "<n> approved, <m> rejected".
- **Verify:** with two overlapping pending requests (farmer and second farmer from step D-06), "Allocate fairly" approves the marginal farmer's request and rejects the other; both renters get notifications.

### Step P-18: News page

- **File:** `frontend/src/pages/NewsPage.jsx` (replace stub).
- **Data:** `listNews(category)` key `["news", category]`.
- **Layout:** title "Agriculture News", category pills ("All" + `NEWS_CATEGORIES`). List of cards: title as an external link (`target="_blank" rel="noopener noreferrer"`), source, date, category pill, summary (3 lines, `line-clamp-3`).
- **States:** `EmptyState` title "No news yet" hint "News is refreshed several times a day."
- **Verify:** after the `news_refresh` job ran (step S-05), items are listed and open in a new tab.

### Step P-19: Home dashboard

- **File:** `frontend/src/pages/HomePage.jsx` (replace stub).
- **Do:**

```jsx
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { getFarmDashboard } from "../api";
import { EmptyState, ErrorState, LoadingState } from "../components/common/StateViews";
import { useAuth } from "../context/AuthContext";
import { useFarm } from "../context/FarmContext";
import { RISK_STYLES, SEVERITY_STYLES, cropLabel, titleCase } from "../lib/constants";

function Card({ title, to, children }) {
  return (
    <section className="bg-white border border-gray-200 rounded-xl p-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-semibold text-gray-800">{title}</h2>
        <Link to={to} className="text-sm font-medium text-green-700 hover:underline">Open</Link>
      </div>
      {children}
    </section>
  );
}
const Muted = ({ children }) => <p className="text-sm text-gray-500">{children}</p>;

export default function HomePage() {
  const { profile, role } = useAuth();
  const { farm, loading: farmsLoading } = useFarm();
  const dash = useQuery({ queryKey: ["dashboard", farm?.id], queryFn: () => getFarmDashboard(farm.id), enabled: !!farm, refetchInterval: 120000 });

  if (farmsLoading) return <LoadingState />;
  if (!farm) {
    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <h1 className="text-2xl font-bold text-gray-800">Welcome{profile?.name ? `, ${profile.name}` : ""}</h1>
        <EmptyState title="Add your farm to start" hint="KrishiMitra shows weather risk, advisories, disease history and wildlife alerts for your farm."
          action={<Link to="/app/farms" className="inline-block bg-green-700 text-white text-sm font-medium px-4 py-2 rounded-lg">Add a farm</Link>} />
        {["officer", "admin"].includes(role) && <Link to="/app/officer/reviews" className="inline-block text-sm font-medium text-green-700 hover:underline">Go to the review queue</Link>}
      </div>
    );
  }
  const d = dash.data;

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">{farm.name}</h1>
        <p className="text-sm text-gray-500 mt-1">{cropLabel(farm.crop_type)} · {farm.area_ha} ha · {farm.district}</p>
      </div>
      {dash.isLoading && <LoadingState label="Loading dashboard" />}
      {dash.isError && <ErrorState message={dash.error.message} onRetry={dash.refetch} />}
      {d && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card title="Weather and risk" to="/app/weather">
            {d.weather?.today ? (
              <div className="flex items-center gap-4">
                <div>
                  <p className="text-3xl font-bold text-gray-800">{d.weather.current.temperature_c ?? "–"}°C</p>
                  <p className="text-sm text-gray-500">Rain today {d.weather.today.rain_mm} mm · {d.weather.today.tmax_c}° / {d.weather.today.tmin_c}°</p>
                </div>
                {d.risk && <span className={`ml-auto text-sm font-semibold px-3 py-1 rounded-full ${RISK_STYLES[d.risk.risk_level]}`}>{titleCase(d.risk.risk_level)} risk</span>}
              </div>
            ) : <Muted>Weather is unavailable right now.</Muted>}
            {d.weather?.stale && <p className="text-xs text-yellow-700 mt-2">Showing the last saved forecast.</p>}
            {d.weather_alerts.slice(0, 2).map((a) => <p key={a.id} className="text-sm text-gray-600 mt-2 border-t border-gray-100 pt-2">{a.message}</p>)}
          </Card>

          <Card title="Advisory for today" to="/app/advisory">
            {d.advisories.length === 0 ? <Muted>No advisory for today.</Muted> : (
              <div className="space-y-2">
                {d.advisories.map((a) => <p key={a.rule_id} className={`text-sm border rounded-lg px-3 py-2 ${SEVERITY_STYLES[a.severity]}`}>{a.message}</p>)}
              </div>
            )}
          </Card>

          <Card title="Wildlife" to="/app/wildlife">
            <p className="text-sm text-gray-600 mb-2">{d.wildlife.events_last_24h} detection(s) in the last 24 hours</p>
            {d.wildlife.recent.length === 0 ? <Muted>No animals detected.</Muted> : (
              <div className="flex gap-2">
                {d.wildlife.recent.map((e) => (
                  <div key={e.id} className="w-1/3">
                    {e.image_url && <img src={e.image_url} alt={e.animal} className="w-full h-20 object-cover rounded-lg bg-gray-100" />}
                    <p className="text-xs text-gray-600 mt-1">{titleCase(e.animal)} · {new Date(e.detected_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="Disease checks" to="/app/disease">
            {d.disease_reports.length === 0 ? <Muted>No leaf photos checked yet.</Muted> : (
              <ul className="space-y-2">
                {d.disease_reports.map((r) => (
                  <li key={r.id} className="flex items-center justify-between text-sm">
                    <span className="text-gray-700">{titleCase(r.predicted_class.split("__").pop())}</span>
                    <span className="text-xs text-gray-500">{titleCase(r.status)} · {new Date(r.created_at).toLocaleDateString("en-IN")}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[["/app/schemes", "Schemes for me"], ["/app/forum", "Ask the community"], ["/app/equipment", "Rent equipment"], ["/app/news", "News"]].map(([to, label]) => (
          <Link key={to} to={to} className="bg-white border border-gray-200 rounded-xl p-4 text-sm font-medium text-gray-700 hover:border-green-600 text-center">{label}</Link>
        ))}
      </div>
    </div>
  );
}
```

- **Verify:** `/app/home` shows four cards (weather and risk, advisory, wildlife, disease checks) for the selected farm and four quick links; switching the farm in the header reloads the cards; a user without a farm sees "Add your farm to start".

### Step P-20: Users and Roles page (admin; do with P-01 to P-03)

- **File:** `frontend/src/pages/admin/UsersPage.jsx` (replace stub).
- **Data:** `listUsers(role)` key `["users", role]`; `setUserRole(userId, role)` then invalidate `["users"]`.
- **Layout:** title "Users and Roles"; role filter pills (All, Farmer, Officer, Cooperative, Admin); table: Name, District, Phone, Joined, Role (a select with the four roles; changing it asks `window.confirm("Change role of <name> to <role>?")` then saves). The admin's own row has the select disabled.
- **Verify:** as admin change the second farmer to `cooperative` and back; as farmer the page redirects to home.
