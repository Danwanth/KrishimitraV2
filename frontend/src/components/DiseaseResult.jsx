import { useTranslation } from "react-i18next";
// Result card for one disease prediction. `result` is the body of POST /api/disease/predict.
export default function DiseaseResult({ result }) {
  const { t } = useTranslation();
  const referred = result.status === "referred";
  const tone = referred ? "border-yellow-300 bg-yellow-50" : result.is_healthy ? "border-green-300 bg-green-50" : "border-orange-300 bg-orange-50";
  return (
    <div className="space-y-4 km-list">
      <div className={`border rounded-xl p-5 ${tone}`}>
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{referred ? t("diseaseResult.referred") : t("diseaseResult.diagnosis")}</p>
        <h2 className="text-xl font-bold text-gray-800 mt-1">{referred ? t("diseaseResult.notSure") : result.prediction}</h2>
        <p className="text-sm text-gray-600 mt-2">{result.message}</p>
        {!referred && (
          <div className="mt-3">
            <div className="flex justify-between text-sm text-gray-600 mb-1"><span>{t("weather.confidence")}</span><span className="font-semibold">{result.confidence}%</span></div>
            <div className="w-full bg-white rounded-full h-2"><div className="h-2 rounded-full bg-green-600" style={{ width: `${result.confidence}%` }} /></div>
          </div>
        )}
      </div>

      {result.treatment && (
        <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
          {[[t("diseaseResult.symptoms"), result.treatment.symptoms], [t("diseaseResult.treatment"), result.treatment.treatment], [t("diseaseResult.prevention"), result.treatment.prevention]].map(
            ([label, text]) => text && (
              <div key={label}>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</p>
                <p className="text-sm text-gray-700 mt-1">{text}</p>
              </div>
            )
          )}
          <p className="text-xs text-gray-400 border-t border-gray-100 pt-3">{t("diseaseResult.confirmNote")}</p>
        </div>
      )}

      <div className="bg-white border border-gray-200 rounded-xl p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-3">{referred ? t("diseaseResult.considered") : t("diseaseResult.others")}</p>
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
