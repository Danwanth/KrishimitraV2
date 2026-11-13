# KrishiMitra v2 Build Plan: 13 Phase 2, React Native (Expo) App

Read `00-overview.md` first. **Start this file only after step X-06 is done and the web app passed the demo rehearsal.** The mobile app is a second client of the same FastAPI backend and the same Supabase project. No backend endpoint is added or changed for it (`PATCH /api/me` already accepts `expo_push_token`, and `notify.py` already sends Expo pushes).

Nothing in this file was compiled in the plan's environment. Expo SDK versions change several times a year; step E-01 uses the versions that `npx create-expo-app` and `npx expo install` choose, and the builder must not pin others.

## 1. Scope

| In the first mobile release | Left to the web app |
|---|---|
| Sign in, sign up, sign out | Officer review queue, Manage Schemes, Users and Roles |
| Farm switcher, Home dashboard | Camera registration and key management |
| Weather and Risk | Equipment owner screens (list, allocate) |
| Farm Advisory | Forum posting with long text (reading, searching and replying are included) |
| Disease Detection with the phone camera, Disease History | |
| Wildlife Alerts (history, acknowledge) | |
| Schemes (recommended), News, Notifications | |
| Push notifications for wildlife, weather and disease alerts | |

Role: the mobile app is for farmers. Officers and admins who sign in see the same farmer screens and a notice "Officer tools are available in the web app."

## 2. What is reused from phase 1

| Reused as is | How |
|---|---|
| The whole API contract (`03-api-spec.md`) | same paths, same JSON |
| `frontend/src/api/index.js` | copy to `mobile/src/api/index.js` unchanged |
| `frontend/src/lib/apiClient.js` | copy; change three things only: the base URL comes from `process.env.EXPO_PUBLIC_API_BASE_URL`; the Supabase import points at the mobile client; `postForm` appends files as `{ uri, name, type }` objects (React Native's FormData) |
| `frontend/src/lib/constants.js` | copy; replace the first line with `export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL || "").replace(/\/$/, "");`; the Tailwind class maps (`RISK_STYLES`, `SEVERITY_STYLES`) are replaced by colour maps |
| `AuthContext.jsx`, `FarmContext.jsx` | copy; replace `localStorage` with `AsyncStorage` (async) and remove the `caches` block |
| React Query usage and query keys | identical (section 4 of `10-frontend.md`) |
| `useNotifications` | copy; the Realtime subscription works in React Native; remove the browser `Notification` lines |
| Business rules, thresholds, texts | all on the server; nothing to port |

Not reusable: JSX markup and Tailwind classes (React Native uses `View`, `Text`, `StyleSheet`), React Router (Expo Router is used), the service worker.

## 3. Folder layout

```
mobile/
  app.json                      Expo config (name KrishiMitra, slug krishimitra, scheme krishimitra, plugins expo-router, expo-notifications, expo-image-picker)
  .env                          EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, EXPO_PUBLIC_API_BASE_URL   (not committed)
  .env.example
  app/
    _layout.jsx                 providers: QueryClientProvider, AuthProvider, FarmProvider; redirects by session
    index.jsx                   sign in / sign up
    (tabs)/_layout.jsx          bottom tabs: Home, Weather, Disease, Wildlife, More
    (tabs)/home.jsx
    (tabs)/weather.jsx
    (tabs)/disease.jsx
    (tabs)/wildlife.jsx
    (tabs)/more.jsx             links: Advisory, Schemes, Forum, News, Notifications, Farms, Profile, Sign out
    advisory.jsx  schemes.jsx  news.jsx  notifications.jsx  farms.jsx  profile.jsx
    disease-history.jsx
    forum/index.jsx  forum/[postId].jsx
  src/
    api/index.js                copy
    lib/apiClient.js  constants.js  supabaseClient.js  theme.js
    context/AuthContext.jsx  FarmContext.jsx
    hooks/useNotifications.js  usePushRegistration.js
    components/StateViews.jsx  FarmSwitcher.jsx  Card.jsx  Pill.jsx  DiseaseResult.jsx
```

## 4. Screens

| Screen | API functions | Content |
|---|---|---|
| Sign in / sign up | Supabase Auth | email, password; sign-up also name and district (sent as `name` and `region` metadata, same as the web form) |
| Home | `getFarmDashboard` | farm switcher at the top; cards for weather and risk, advisory, wildlife, disease; pull to refresh |
| Weather | `getForecast`, `getRisk`, `getWeatherAlerts` | current tiles; 7 day rows (day, rain, max/min, confidence label); risk badge and reasons; alerts; stale banner; Open-Meteo credit |
| Advisory | `getFarmAdvisory` | list coloured by severity |
| Disease | `predictDisease` | two buttons "Take photo" and "Choose from gallery"; preview; "Check this leaf"; result card (same fields as the web `DiseaseResult`) |
| Disease history | `listDiseaseReports`, `getDiseaseReport` | list with thumbnails and status; detail with treatment and officer note |
| Wildlife | `listWildlifeEvents`, `acknowledgeEvent` | cards with snapshot, animal, time, camera; "Mark as seen"; refresh every 30 s while focused |
| Schemes | `recommendSchemes` | search box; ranked list with match percent and reasons; "Apply" opens the link in the browser |
| Forum | `listPosts`, `searchPosts`, `getPost`, `addReply` | list, search, post detail with replies and a reply box |
| News | `listNews` | list; tap opens the browser |
| Notifications | `useNotifications`, `markNotificationRead`, `markAllNotificationsRead` | same behaviour as the web page |
| Farms | `listFarms`, `createFarm`, `updateFarm`, `deleteFarm` | list and form; "Use my current location" with `expo-location` |
| Profile | `getMe`, `updateMe` | name, phone, district, farmer category; sign out |

Every screen uses the same three states (loading, error with retry, empty) through `src/components/StateViews.jsx`.

## 5. Camera and image upload

```jsx
import * as ImagePicker from "expo-image-picker";

async function pickLeaf(fromCamera) {
  const permission = fromCamera
    ? await ImagePicker.requestCameraPermissionsAsync()
    : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return null;
  const options = { mediaTypes: ["images"], quality: 0.7, allowsEditing: true, aspect: [1, 1] };
  const result = fromCamera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled) return null;
  const asset = result.assets[0];
  return { uri: asset.uri, name: "leaf.jpg", type: asset.mimeType || "image/jpeg" };   // this object is the `file` for postForm
}
```

`quality: 0.7` with a square crop keeps uploads well under the 5 MB server limit and matches the model's square input. In `postForm`, do **not** set the `Content-Type` header by hand; React Native adds the multipart boundary. The server code is unchanged: it sees a normal multipart upload.

## 6. Push notifications

1. `usePushRegistration` (runs once after sign-in on a physical device): ask permission with `expo-notifications`; get the token with `Notifications.getExpoPushTokenAsync({ projectId })` (the `projectId` comes from `app.json` `extra.eas.projectId` after `npx eas init`); send it with `updateMe({ expo_push_token: token })`.
2. Server: `notify.py` already posts to `https://exp.host/--/api/v2/push/send` for `warning` and `critical` notifications when `ENABLE_PUSH=true` and the profile has a token. No change.
3. Tapping a notification opens the Notifications screen (`Notifications.addNotificationResponseReceivedListener`).
4. On sign-out call `updateMe({ expo_push_token: null })` first, so the next user of the phone does not get the previous user's alerts. (The API treats an explicit `null` as "clear the field".)
5. Limits to know: remote push does not work in the iOS simulator; on Android, recent Expo SDKs do not deliver remote push inside **Expo Go**, only in a development build. Until a development build exists, the app still shows alerts through the same Realtime subscription while it is open. **HUMAN TASK H-18:** check the current Expo documentation for push support in Expo Go for the installed SDK, and if needed create a development build with EAS (free tier, cloud build, no Android Studio needed).

## 7. Testing on a physical phone with Expo Go (no emulator)

1. Install **Expo Go** from the Play Store or App Store on the phone.
2. Laptop and phone on the same Wi-Fi. Backend started with `--host 0.0.0.0`; `EXPO_PUBLIC_API_BASE_URL=http://<laptop IPv4>:8000` in `mobile\.env` (or the Render or tunnel address, which avoids all network problems).
3. `cd mobile` then `npx expo start`. Scan the QR code with Expo Go (Android) or the Camera app (iPhone).
4. If the phone cannot reach the laptop (college Wi-Fi often blocks device-to-device traffic): `npx expo start --tunnel`, and use the Cloudflare tunnel or Render address for the API.
5. Plain `http://` addresses work in Expo Go during development; a store build needs `https`.

## 8. Steps

| Step | Goal | Files | Verify |
|---|---|---|---|
| E-01 | Create the project | `cd` to the repo root; `npx create-expo-app@latest mobile --template blank`; `cd mobile`; `npx expo install expo-router expo-linking expo-constants expo-status-bar react-native-safe-area-context react-native-screens expo-image-picker expo-notifications expo-device expo-location @react-native-async-storage/async-storage react-native-url-polyfill`; `npm install @supabase/supabase-js @tanstack/react-query axios`; set `"main": "expo-router/entry"` in `package.json` and `"scheme": "krishimitra"` in `app.json`; create `.env.example` and `.env` | `npx expo start` shows a QR code; the blank app opens in Expo Go |
| E-02 | Supabase client and API layer | `src/lib/supabaseClient.js` (`createClient(url, key, { auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false } })` with `import "react-native-url-polyfill/auto"` first), `src/lib/constants.js`, `src/lib/apiClient.js`, `src/api/index.js` | a temporary button calling `listNews()` logs news items |
| E-03 | Providers and auth screens | `src/context/*`, `app/_layout.jsx`, `app/index.jsx` | sign in on the phone; closing and reopening the app keeps the session; sign out returns to the sign-in screen |
| E-04 | Tabs, theme, shared components, farm switcher | `app/(tabs)/_layout.jsx`, `src/lib/theme.js`, `src/components/*` | five tabs; farm switcher lists the farms created on the web |
| E-05 | Home and Weather | `app/(tabs)/home.jsx`, `weather.jsx` | same numbers as the web app for the same farm |
| E-06 | Disease with camera, history | `app/(tabs)/disease.jsx`, `app/disease-history.jsx`, `src/components/DiseaseResult.jsx` | photo taken on the phone returns a result; the report appears in the web app's history |
| E-07 | Wildlife, notifications, Realtime | `app/(tabs)/wildlife.jsx`, `app/notifications.jsx`, `src/hooks/useNotifications.js` | an event sent by the edge detector appears on the phone within seconds while the app is open |
| E-08 | Advisory, schemes, forum, news, farms, profile | remaining screens | each lists the same data as the web app; a forum reply made on the phone appears on the web |
| E-09 | Push | `src/hooks/usePushRegistration.js`; HUMAN TASK H-18 | with the app closed, a wildlife event produces a system notification on the phone (development build) |

Each E step ends with a commit. Use the web pages as the specification for fields, texts and states; do not add features the web app does not have.
