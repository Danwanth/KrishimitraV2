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
