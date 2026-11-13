import { useQuery } from "@tanstack/react-query";
import { getForecast, getRisk, getWeatherAlerts } from "../api";
import { EmptyState, ErrorState, LoadingState } from "../components/common/StateViews";
import { useFarm } from "../context/FarmContext";
import { RISK_STYLES, titleCase } from "../lib/constants";

const CONFIDENCE_STYLES = { high: "text-green-700", medium: "text-yellow-700", low: "text-red-700" };
const dayName = (iso) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });

export default function WeatherPage() {
  const { farm } = useFarm();
  const forecast = useQuery({ queryKey: ["forecast", farm.id], queryFn: () => getForecast(farm.id) });
  const risk = useQuery({ queryKey: ["risk", farm.id], queryFn: () => getRisk(farm.id) });
  const alerts = useQuery({ queryKey: ["weather-alerts", farm.id], queryFn: () => getWeatherAlerts(farm.id), enabled: risk.isSuccess });

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Weather and Risk</h1>
        <p className="text-sm text-gray-500 mt-1">7-day forecast and flood risk for {farm.name}, {farm.district}.</p>
      </div>

      {forecast.isLoading && <LoadingState label="Loading forecast" />}
      {forecast.isError && <ErrorState message={forecast.error.message} onRetry={forecast.refetch} />}
      {forecast.isSuccess && (
        <>
          {forecast.data.stale && (
            <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 rounded-xl p-3 text-sm">
              Live weather is unavailable. Showing the last saved forecast from {new Date(forecast.data.fetched_at).toLocaleString("en-IN")}.
            </div>
          )}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              ["Temperature", forecast.data.current.temperature_c, "°C"],
              ["Humidity", forecast.data.current.humidity_pct, "%"],
              ["Rain now", forecast.data.current.rain_mm, "mm"],
              ["Wind", forecast.data.current.wind_kmh, "km/h"],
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
                  <th className="px-4 py-3">Day</th><th className="px-4 py-3">Rain (mm)</th><th className="px-4 py-3">LSTM (mm)</th>
                  <th className="px-4 py-3">Max / Min °C</th><th className="px-4 py-3">Wind km/h</th><th className="px-4 py-3">Confidence</th>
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
                      {titleCase(d.confidence_label)} ({Math.round(d.confidence * 100)}%)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-gray-400">
            Source: {forecast.data.provider}. Method: {forecast.data.forecast_method === "api+lstm" ? "weather service blended with the KrishiMitra LSTM model" : "weather service only"}.
            Weather data by Open-Meteo.com (CC BY 4.0).
          </p>
        </>
      )}

      <section>
        <h2 className="text-lg font-semibold text-gray-800 mb-3">Flood and monsoon risk</h2>
        {risk.isLoading && <LoadingState label="Loading risk" />}
        {risk.isError && <ErrorState message={risk.error.message} onRetry={risk.refetch} />}
        {risk.isSuccess && (
          <div className="bg-white border border-gray-200 rounded-xl p-5">
            <div className="flex items-center gap-3 mb-3">
              <span className={`text-sm font-semibold px-3 py-1 rounded-full ${RISK_STYLES[risk.data.risk_level]}`}>{titleCase(risk.data.risk_level)} risk</span>
              <span className="text-sm text-gray-500">Score {risk.data.risk_score} / 100</span>
            </div>
            {risk.data.reasons.length > 0 ? (
              <ul className="list-disc pl-5 text-sm text-gray-600 space-y-1">{risk.data.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
            ) : (
              <p className="text-sm text-gray-500">No risk factors found for the next 7 days.</p>
            )}
          </div>
        )}
      </section>

      <section>
        <h2 className="text-lg font-semibold text-gray-800 mb-3">Alerts for this farm</h2>
        {alerts.isLoading && <LoadingState label="Loading alerts" />}
        {alerts.isError && <ErrorState message={alerts.error.message} onRetry={alerts.refetch} />}
        {alerts.isSuccess && alerts.data.alerts.length === 0 && <EmptyState title="No weather alerts" hint="Alerts appear here when heavy rain, flood risk, heat, strong wind or a dry spell is forecast." />}
        {alerts.isSuccess && alerts.data.alerts.length > 0 && (
          <div className="space-y-2">
            {alerts.data.alerts.map((a) => (
              <div key={a.id} className="bg-white border border-gray-200 rounded-xl p-4 flex items-start gap-3">
                <span className={`text-xs font-semibold px-2.5 py-1 rounded-full shrink-0 ${RISK_STYLES[a.risk_level]}`}>{titleCase(a.risk_level)}</span>
                <div>
                  <p className="text-sm font-medium text-gray-800">{titleCase(a.alert_type)} · {dayName(a.valid_for)}</p>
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
