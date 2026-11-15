import { useTranslation } from "react-i18next";
/**
 * Displays crop advisory results as cards with match quality bars.
 */
export default function AdvisoryResults({ advisories }) {
  const { t } = useTranslation();
  if (!advisories || advisories.length === 0) {
    return (
      <div className="bg-white rounded-2xl shadow-lg p-6 text-center text-gray-500">
        <p className="text-lg">🌾 {t("cropResults.noneTitle")}</p>
        <p className="text-sm mt-1">{t("cropResults.noneHint")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-green-800 flex items-center gap-2">
        <span>🌿</span> {t("cropResults.title", { count: advisories.length })}
      </h2>

      {advisories.map((crop) => (
        <div
          key={crop.crop}
          className="bg-white rounded-xl shadow p-5 border-l-4 border-green-500"
        >
          {/* Header row */}
          <div className="flex items-start justify-between mb-2">
            <h3 className="text-lg font-bold text-gray-800">{crop.crop}</h3>
            <span
              className={`text-sm font-semibold px-2.5 py-0.5 rounded-full ${
                crop.match_quality >= 75
                  ? "bg-green-100 text-green-800"
                  : crop.match_quality >= 50
                  ? "bg-yellow-100 text-yellow-800"
                  : "bg-orange-100 text-orange-800"
              }`}
            >
              {t("cropResults.match", { pct: crop.match_quality })}
            </span>
          </div>

          {/* Match quality bar */}
          <div className="w-full bg-gray-200 rounded-full h-2 mb-3">
            <div
              className={`h-2 rounded-full transition-all duration-500 ${
                crop.match_quality >= 75
                  ? "bg-green-500"
                  : crop.match_quality >= 50
                  ? "bg-yellow-500"
                  : "bg-orange-500"
              }`}
              style={{ width: `${crop.match_quality}%` }}
            />
          </div>

          {/* Notes */}
          <p className="text-sm text-gray-600 mb-3">{crop.suitability_notes}</p>

          {/* Varieties */}
          <div>
            <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">
              {t("cropResults.varieties")}
            </span>
            <div className="flex flex-wrap gap-1.5 mt-1">
              {crop.recommended_varieties.map((v) => (
                <span
                  key={v}
                  className="text-xs bg-green-50 text-green-700 px-2 py-0.5 rounded-md"
                >
                  {v}
                </span>
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
