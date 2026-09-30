export default function WildlifePage() {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Animal Detection</h1>
        <p className="text-sm text-gray-500 mt-1">
          YOLOv8-powered wildlife detection and intrusion alerts for plantations.
        </p>
      </div>

      <div className="bg-white rounded-2xl shadow p-10 text-center">
        <p className="text-6xl mb-5">🐘</p>
        <h2 className="text-xl font-semibold text-gray-700 mb-2">
          Coming Soon
        </h2>
        <p className="text-gray-500 text-sm max-w-md mx-auto mb-6">
          This module will use computer vision (YOLOv8) to detect elephants,
          wild boar, and other animals near plantation boundaries, sending
          real-time alerts to farmers.
        </p>

        {/* Mock preview */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-lg mx-auto">
          {[
            { label: "Species Tracked", value: "6", sub: "Elephant, Boar, Deer…" },
            { label: "Alerts Today", value: "0", sub: "No intrusions" },
            { label: "Camera Feeds", value: "—", sub: "Not connected" },
          ].map((card) => (
            <div
              key={card.label}
              className="bg-orange-50 rounded-xl p-4 border border-orange-100"
            >
              <p className="text-xs text-orange-500 font-medium uppercase tracking-wide">
                {card.label}
              </p>
              <p className="text-lg font-bold text-orange-800 mt-1">{card.value}</p>
              <p className="text-[11px] text-orange-400 mt-0.5">{card.sub}</p>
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
