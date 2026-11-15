import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { listDiseaseReports } from "../api";
import { EmptyState, ErrorState, LoadingState } from "../components/common/StateViews";
import { useFarm } from "../context/FarmContext";
import { optionLabel, titleCase } from "../lib/constants";
import { formatDateTime } from "../i18n";

const STATUS = {
  confident: "bg-green-100 text-green-800", referred: "bg-yellow-100 text-yellow-800", reviewed: "bg-blue-100 text-blue-800",
};

export default function DiseaseHistoryPage() {
  const { t } = useTranslation();
  const { farm } = useFarm();
  const query = useQuery({ queryKey: ["disease-reports", farm.id], queryFn: () => listDiseaseReports(farm.id) });

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">{t("diseaseHistory.title")}</h1>
          <p className="text-sm text-gray-500 mt-1">{t("diseaseHistory.subtitle", { name: farm.name })}</p>
        </div>
        <Link to="/app/disease" className="bg-green-700 hover:bg-green-800 text-white text-sm font-medium px-4 py-2 rounded-lg shrink-0">{t("diseaseHistory.checkLeaf")}</Link>
      </div>
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState message={query.error.message} onRetry={query.refetch} />}
      {query.isSuccess && query.data.reports.length === 0 && <EmptyState title={t("diseaseHistory.emptyTitle")} hint={t("diseaseHistory.emptyHint")} />}
      {query.isSuccess && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {query.data.reports.map((r) => (
            <div key={r.id} className="bg-white border border-gray-200 rounded-xl overflow-hidden">
              {r.image_url && <img src={r.image_url} alt={t("diseaseHistory.leaf")} loading="lazy" className="w-full h-40 object-cover bg-gray-100" />}
              <div className="p-4 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-gray-800">{titleCase(r.predicted_class)}</p>
                  <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${STATUS[r.status] || "bg-gray-100"}`}>{optionLabel("reportStatus", r.status)}</span>
                </div>
                <p className="text-xs text-gray-500">{t("diseaseHistory.confidence", { pct: Math.round(r.confidence) })} · {formatDateTime(r.created_at)}</p>
                {r.officer_notes && <p className="text-sm text-gray-700 bg-blue-50 rounded-lg p-2 mt-2"><span className="font-medium">{t("diseaseHistory.officer")}:</span> {r.officer_notes}</p>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
