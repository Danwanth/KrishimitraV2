import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { getFarmDashboard } from "../api";
import { EmptyState, ErrorState, LoadingState } from "../components/common/StateViews";
import { useAuth } from "../context/AuthContext";
import { useFarm } from "../context/FarmContext";
import { RISK_STYLES, SEVERITY_STYLES, cropLabel, districtLabel, optionLabel } from "../lib/constants";
import { dateLocale, formatDate } from "../i18n";

function Card({ title, to, children }) {
  const { t } = useTranslation();
  return (
    <section className="bg-white border border-gray-200 rounded-xl p-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-semibold text-gray-800">{title}</h2>
        <Link to={to} className="text-sm font-medium text-green-700 hover:underline">{t("common.open")}</Link>
      </div>
      {children}
    </section>
  );
}
const Muted = ({ children }) => <p className="text-sm text-gray-500">{children}</p>;

export default function HomePage() {
  const { t } = useTranslation();
  const { profile, role } = useAuth();
  const { farm, loading: farmsLoading } = useFarm();
  const dash = useQuery({ queryKey: ["dashboard", farm?.id], queryFn: () => getFarmDashboard(farm.id), enabled: !!farm, refetchInterval: 120000 });

  if (farmsLoading) return <LoadingState />;
  if (!farm) {
    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <h1 className="text-2xl font-bold text-gray-800">{profile?.name ? t("home.welcomeName", { name: profile.name }) : t("home.welcome")}</h1>
        <EmptyState title={t("home.addFarmTitle")} hint={t("home.addFarmHint")}
          action={<Link to="/app/farms" className="inline-block bg-green-700 text-white text-sm font-medium px-4 py-2 rounded-lg">{t("guards.addFarm")}</Link>} />
        {["officer", "admin"].includes(role) && <Link to="/app/officer/reviews" className="inline-block text-sm font-medium text-green-700 hover:underline">{t("home.goReviews")}</Link>}
      </div>
    );
  }
  const d = dash.data;

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">{farm.name}</h1>
        <p className="text-sm text-gray-500 mt-1">{cropLabel(farm.crop_type)} · {farm.area_ha} {t("common.ha")} · {districtLabel(farm.district)}</p>
      </div>
      {dash.isLoading && <LoadingState label={t("home.loading")} />}
      {dash.isError && <ErrorState message={dash.error.message} onRetry={dash.refetch} />}
      {d && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card title={t("home.weatherRisk")} to="/app/weather">
            {d.weather?.today ? (
              <div className="flex items-center gap-4">
                <div>
                  <p className="text-3xl font-bold text-gray-800">{d.weather.current.temperature_c ?? "–"}°C</p>
                  <p className="text-sm text-gray-500">{t("home.rainToday", { mm: d.weather.today.rain_mm })} · {d.weather.today.tmax_c}° / {d.weather.today.tmin_c}°</p>
                </div>
                {d.risk && <span className={`ml-auto text-sm font-semibold px-3 py-1 rounded-full ${RISK_STYLES[d.risk.risk_level]}`}>{t("home.riskBadge", { level: optionLabel("risk", d.risk.risk_level) })}</span>}
              </div>
            ) : <Muted>{t("home.weatherUnavailable")}</Muted>}
            {d.weather?.stale && <p className="text-xs text-yellow-700 mt-2">{t("home.staleForecast")}</p>}
            {d.weather_alerts.slice(0, 2).map((a) => <p key={a.id} className="text-sm text-gray-600 mt-2 border-t border-gray-100 pt-2">{a.message}</p>)}
          </Card>

          <Card title={t("home.advisoryToday")} to="/app/advisory">
            {d.advisories.length === 0 ? <Muted>{t("home.noAdvisory")}</Muted> : (
              <div className="space-y-2">
                {d.advisories.map((a) => <p key={a.rule_id} className={`text-sm border rounded-lg px-3 py-2 ${SEVERITY_STYLES[a.severity]}`}>{a.message}</p>)}
              </div>
            )}
          </Card>

          <Card title={t("home.wildlife")} to="/app/wildlife">
            <p className="text-sm text-gray-600 mb-2">{t("home.detections24h", { count: d.wildlife.events_last_24h })}</p>
            {d.wildlife.recent.length === 0 ? <Muted>{t("home.noAnimals")}</Muted> : (
              <div className="flex gap-2">
                {d.wildlife.recent.map((e) => (
                  <div key={e.id} className="w-1/3">
                    {e.image_url && <img src={e.image_url} alt={optionLabel("animals", e.animal)} className="w-full h-20 object-cover rounded-lg bg-gray-100" />}
                    <p className="text-xs text-gray-600 mt-1">{optionLabel("animals", e.animal)} · {new Date(e.detected_at).toLocaleTimeString(dateLocale(), { hour: "2-digit", minute: "2-digit" })}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title={t("home.diseaseChecks")} to="/app/disease">
            {d.disease_reports.length === 0 ? <Muted>{t("home.noLeafChecks")}</Muted> : (
              <ul className="space-y-2">
                {d.disease_reports.map((r) => (
                  <li key={r.id} className="flex items-center justify-between text-sm">
                    <span className="text-gray-700">{optionLabel("diseaseClass", r.predicted_class.split("__").pop())}</span>
                    <span className="text-xs text-gray-500">{optionLabel("reportStatus", r.status)} · {formatDate(r.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 km-list">
        {[["/app/schemes", "home.linkSchemes"], ["/app/forum", "home.linkForum"], ["/app/equipment", "home.linkEquipment"], ["/app/news", "nav.news"]].map(([to, label]) => (
          <Link key={to} to={to} className="bg-white border border-gray-200 rounded-xl p-4 text-sm font-medium text-gray-700 hover:border-green-600 text-center km-lift km-press">{t(label)}</Link>
        ))}
      </div>
    </div>
  );
}
