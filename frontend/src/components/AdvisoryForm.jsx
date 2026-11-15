import { useState } from "react";
import { useTranslation } from "react-i18next";
import { districtLabel, optionLabel } from "../lib/constants";

const SOIL_TYPES = ["laterite", "loamy", "clay", "sandy"];
const REGIONS = [
  "All Kerala",
  "Idukki",
  "Wayanad",
  "Ernakulam",
  "Thrissur",
  "Kottayam",
  "Kannur",
  "Kasaragod",
  "Malappuram",
  "Palakkad",
];
const FARMER_CATEGORIES = ["all", "small", "marginal", "SC/ST"];

export default function AdvisoryForm({ onSubmit, loading }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({
    soil_type: "laterite",
    rainfall: 2500,
    altitude: 400,
    region: "All Kerala",
    farmer_category: "small",
  });

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(form);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-2xl shadow-lg p-6 md:p-8 space-y-5"
    >
      <h2 className="text-xl font-semibold text-green-800 flex items-center gap-2">
        <span>🌱</span> {t("cropForm.title")}
      </h2>

      {/* Soil Type */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          {t("cropForm.soil")}
        </label>
        <select
          name="soil_type"
          value={form.soil_type}
          onChange={handleChange}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
        >
          {SOIL_TYPES.map((s) => (
            <option key={s} value={s}>
              {optionLabel("soil", s)}
            </option>
          ))}
        </select>
      </div>

      {/* Rainfall */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          {t("cropForm.rainfall")}
        </label>
        <input
          type="number"
          name="rainfall"
          value={form.rainfall}
          onChange={handleChange}
          min={0}
          step={100}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
        />
      </div>

      {/* Altitude */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          {t("cropForm.altitude")}
        </label>
        <input
          type="number"
          name="altitude"
          value={form.altitude}
          onChange={handleChange}
          min={0}
          step={50}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
        />
      </div>

      {/* Region */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          {t("cropForm.region")}
        </label>
        <select
          name="region"
          value={form.region}
          onChange={handleChange}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
        >
          {REGIONS.map((r) => (
            <option key={r} value={r}>
              {r === "All Kerala" ? t("cropForm.allKerala") : districtLabel(r)}
            </option>
          ))}
        </select>
      </div>

      {/* Farmer Category */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          {t("cropForm.category")}
        </label>
        <select
          name="farmer_category"
          value={form.farmer_category}
          onChange={handleChange}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
        >
          {FARMER_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c === "all" ? t("cropForm.allCategories") : optionLabel("farmerCategory", c)}
            </option>
          ))}
        </select>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full bg-green-700 hover:bg-green-800 disabled:bg-green-400 text-white font-medium rounded-lg px-4 py-2.5 transition-colors cursor-pointer"
      >
        {loading ? (
          <span className="flex items-center justify-center gap-2">
            <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
                fill="none"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
              />
            </svg>
            {t("cropForm.analysing")}
          </span>
        ) : (
          t("cropForm.submit")
        )}
      </button>
    </form>
  );
}
