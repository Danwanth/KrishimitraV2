import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { getAdvisoryHistory, getFarmAdvisory } from "../api";
import { EmptyState, ErrorState, LoadingState } from "../components/common/StateViews";
import { useFarm } from "../context/FarmContext";
import { SEVERITY_STYLES, cropLabel, districtLabel, optionLabel } from "../lib/constants";
import { formatDate } from "../i18n";

function AdvisoryCard({ a }) {
  useTranslation();
  return (
    <div className={`border rounded-xl p-4 ${SEVERITY_STYLES[a.severity] || "bg-white border-gray-200"}`}>
      <p className="text-xs font-semibold uppercase tracking-wide opacity-70">{optionLabel("advisoryType", a.type)} · {optionLabel("severity", a.severity)}</p>
      <p className="text-sm mt-1">{a.message}</p>
      {a.created_at && <p className="text-xs opacity-60 mt-2">{formatDate(a.created_at)}</p>}
    </div>
  );
}

export default function AdvisoryPage() {
  const { t } = useTranslation();
  const { farm } = useFarm();
  const now = useQuery({ queryKey: ["farm-advisory", farm.id], queryFn: () => getFarmAdvisory(farm.id) });
  const history = useQuery({ queryKey: ["farm-advisories", farm.id], queryFn: () => getAdvisoryHistory(farm.id) });

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">{t("advisory.title")}</h1>
        <p className="text-sm text-gray-500 mt-1">{t("advisory.subtitle", { name: farm.name, crop: cropLabel(farm.crop_type), district: districtLabel(farm.district) })}</p>
      </div>

      <section className="space-y-3">
        <h2 className="font-semibold text-gray-800">{t("advisory.now")}</h2>
        {now.isLoading && <LoadingState />}
        {now.isError && <ErrorState message={now.error.message} onRetry={now.refetch} />}
        {now.isSuccess && !now.data.weather_available && (
          <p className="text-sm text-yellow-700 bg-yellow-50 border border-yellow-200 rounded-lg p-3">{t("advisory.noWeather")}</p>
        )}
        {now.isSuccess && now.data.advisories.length === 0 && <EmptyState title={t("advisory.emptyTitle")} hint={t("advisory.emptyHint")} />}
        {now.isSuccess && now.data.advisories.map((a) => <AdvisoryCard key={a.rule_id} a={a} />)}
        <p className="text-xs text-gray-400">{t("advisory.draftNote")}</p>
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold text-gray-800">{t("advisory.earlier")}</h2>
        {history.isLoading && <LoadingState />}
        {history.isError && <ErrorState message={history.error.message} onRetry={history.refetch} />}
        {history.isSuccess && history.data.advisories.length === 0 && <p className="text-sm text-gray-500">{t("advisory.noHistory")}</p>}
        {history.isSuccess && history.data.advisories.map((a) => <AdvisoryCard key={a.id} a={a} />)}
      </section>
    </div>
  );
}
