import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { getForecast, getRisk, getWeatherAlerts } from "../api";
import { EmptyState, ErrorState, LoadingState } from "../components/common/StateViews";
import { useFarm } from "../context/FarmContext";
import { RISK_STYLES, districtLabel, optionLabel } from "../lib/constants";
import { dateLocale, formatDateTime } from "../i18n";

const CONFIDENCE_STYLES = { high: "text-green-700", medium: "text-yellow-700", low: "text-red-700" };
const dayName = (iso) => new Date(iso + "T00:00:00").toLocaleDateString(dateLocale(), { weekday: "short", day: "numeric", month: "short" });

export default function WeatherPage() {
  const { t } = useTranslation();
  const { farm } = useFarm();
  const forecast = useQuery({ queryKey: ["forecast", farm.id], queryFn: () => getForecast(farm.id) });
  const risk = useQuery({ queryKey: ["risk", farm.id], queryFn: () => getRisk(farm.id) });
  const alerts = useQuery({ queryKey: ["weather-alerts", farm.id], queryFn: () => getWeatherAlerts(farm.id), enabled: risk.isSuccess });

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">{t("nav.weather")}</h1>
        <p className="text-sm text-gray-500 mt-1">{t("weather.subtitle", { name: farm.name, district: districtLabel(farm.district) })}</p>
      </div>

      {forecast.isLoading && <LoadingState label={t("weather.loadingForecast")} />}
      {forecast.isError && <ErrorState message={forecast.error.message} onRetry={forecast.refetch} />}
      {forecast.isSuccess && (
        <>
          {forecast.data.stale && (
            <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 rounded-xl p-3 text-sm">
              {t("weather.stale", { time: formatDateTime(forecast.data.fetched_at) })}
            </div>
          )}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              [t("weather.temperature"), forecast.data.current.temperature_c, "°C"],
              [t("weather.humidity"), forecast.data.current.humidity_pct, "%"],
              [t("weather.rainNow"), forecast.data.current.rain_mm, t("common.mm")],
              [t("weather.wind"), forecast.data.current.wind_kmh, t("common.kmh")],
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
                  <th className="px-4 py-3">{t("weather.day")}</th><th className="px-4 py-3">{t("weather.rainMm")}</th><th className="px-4 py-3">{t("weather.lstmMm")}</th>
                  <th className="px-4 py-3">{t("weather.maxMin")}</th><th className="px-4 py-3">{t("weather.windKmh")}</th><th className="px-4 py-3">{t("weather.confidence")}</th>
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
                      {optionLabel("confidence", d.confidence_label)} ({Math.round(d.confidence * 100)}%)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-gray-400">
            {t("weather.source", { provider: forecast.data.provider })} {t("weather.method")}: {forecast.data.forecast_method === "api+lstm" ? t("weather.methodBlend") : t("weather.methodApi")}.{" "}
            {t("weather.attribution")}
          </p>
        </>
      )}

      <section>
        <h2 className="text-lg font-semibold text-gray-800 mb-3">{t("weather.riskTitle")}</h2>
        {risk.isLoading && <LoadingState label={t("weather.loadingRisk")} />}
        {risk.isError && <ErrorState message={risk.error.message} onRetry={risk.refetch} />}
        {risk.isSuccess && (
          <div className="bg-white border border-gray-200 rounded-xl p-5">
            <div className="flex items-center gap-3 mb-3">
              <span className={`text-sm font-semibold px-3 py-1 rounded-full ${RISK_STYLES[risk.data.risk_level]}`}>{t("home.riskBadge", { level: optionLabel("risk", risk.data.risk_level) })}</span>
              <span className="text-sm text-gray-500">{t("weather.score", { score: risk.data.risk_score })}</span>
            </div>
            {risk.data.reasons.length > 0 ? (
              <ul className="list-disc pl-5 text-sm text-gray-600 space-y-1">{risk.data.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
            ) : (
              <p className="text-sm text-gray-500">{t("weather.noRisk")}</p>
            )}
          </div>
        )}
      </section>

      <section>
        <h2 className="text-lg font-semibold text-gray-800 mb-3">{t("weather.alertsTitle")}</h2>
        {alerts.isLoading && <LoadingState label={t("weather.loadingAlerts")} />}
        {alerts.isError && <ErrorState message={alerts.error.message} onRetry={alerts.refetch} />}
        {alerts.isSuccess && alerts.data.alerts.length === 0 && <EmptyState title={t("weather.noAlerts")} hint={t("weather.noAlertsHint")} />}
        {alerts.isSuccess && alerts.data.alerts.length > 0 && (
          <div className="space-y-2">
            {alerts.data.alerts.map((a) => (
              <div key={a.id} className="bg-white border border-gray-200 rounded-xl p-4 flex items-start gap-3">
                <span className={`text-xs font-semibold px-2.5 py-1 rounded-full shrink-0 ${RISK_STYLES[a.risk_level]}`}>{optionLabel("risk", a.risk_level)}</span>
                <div>
                  <p className="text-sm font-medium text-gray-800">{optionLabel("alertType", a.alert_type)} · {dayName(a.valid_for)}</p>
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
