import i18n from "../i18n";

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
export const titleCase = (s) => String(s || "").replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

// Display labels in the current interface language. The stored/API value never changes.
// group: crops | districts | soil | farmerCategory | animals | equipment | forumCategory | newsCategory | risk | role
export const optionLabel = (group, value) =>
  value ? i18n.t(`options.${group}.${value}`, { defaultValue: titleCase(value) }) : "";
export const cropLabel = (value) =>
  i18n.t(`options.crops.${value}`, { defaultValue: CROPS.find((c) => c.value === value)?.label || value });
export const districtLabel = (value) => optionLabel("districts", value);
