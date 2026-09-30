export default function WeatherPage() {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Rainfall / Weather</h1>
        <p className="text-sm text-gray-500 mt-1">
          LSTM-based rainfall forecasting and weather intelligence for Kerala.
        </p>
      </div>

      <div className="bg-white rounded-2xl shadow p-10 text-center">
        <p className="text-6xl mb-5">🌧️</p>
        <h2 className="text-xl font-semibold text-gray-700 mb-2">
          Coming Soon
        </h2>
        <p className="text-gray-500 text-sm max-w-md mx-auto mb-6">
          This module will provide district-level rainfall predictions, monsoon
          trend analysis, and weather-based plantation alerts using LSTM
          time-series forecasting.
        </p>

        {/* Mock preview cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-lg mx-auto">
          {[
            { label: "Avg Rainfall", value: "2,800 mm", sub: "Wayanad (2024)" },
            { label: "Monsoon Onset", value: "Jun 1", sub: "Predicted" },
            { label: "Risk Level", value: "Moderate", sub: "Flood alert" },
          ].map((card) => (
            <div
              key={card.label}
              className="bg-blue-50 rounded-xl p-4 border border-blue-100"
            >
              <p className="text-xs text-blue-500 font-medium uppercase tracking-wide">
                {card.label}
              </p>
              <p className="text-lg font-bold text-blue-800 mt-1">{card.value}</p>
              <p className="text-[11px] text-blue-400 mt-0.5">{card.sub}</p>
            </div>
          ))}
        </div>

        <div className="mt-8 inline-flex items-center gap-2 text-xs text-gray-400 bg-gray-100 px-3 py-1.5 rounded-full">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
          </span>
          Under development by teammate
        </div>
      </div>
    </>
  );
}
