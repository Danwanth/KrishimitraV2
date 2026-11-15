import { useState } from "react";

const LEVEL_STYLE = {
  Central: "bg-blue-50 text-blue-700",
  Kerala: "bg-green-50 text-green-700",
  "Commodity Board": "bg-amber-50 text-amber-700",
};

function Section({ title, children }) {
  return (
    <div className="mb-4">
      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">{title}</p>
      {children}
    </div>
  );
}

function SchemeCard({ scheme, open, onToggle }) {
  const crops = scheme.crops?.length ? scheme.crops.join(", ") : "All crops";
  const districts = scheme.districts?.length ? scheme.districts.join(", ") : "All districts";
  const link = scheme.application_url || scheme.source_url;

  return (
    <div className={`bg-white rounded-xl border ${open ? "border-green-300" : "border-gray-200"} km-lift`}>
      {/* Summary: always visible; click to expand */}
      <button type="button" onClick={onToggle} aria-expanded={open}
        className="w-full text-left p-5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            {scheme.level && (
              <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${LEVEL_STYLE[scheme.level] || "bg-gray-100 text-gray-600"}`}>
                {scheme.level}
              </span>
            )}
            {scheme.category && <span className="text-[11px] text-gray-500">{scheme.category}</span>}
          </div>
          <h3 className="text-lg font-semibold text-gray-800">{scheme.name}</h3>
          {scheme.department && <p className="text-xs text-gray-500 mt-0.5">{scheme.department}</p>}
          {(scheme.purpose || scheme.description) && (
            <p className={`text-sm text-gray-600 leading-relaxed mt-2 ${open ? "" : "line-clamp-2"}`}>
              {scheme.purpose || scheme.description}
            </p>
          )}
          {!open && scheme.benefit && (
            <p className="text-sm font-semibold text-green-700 mt-2 line-clamp-1">{scheme.benefit}</p>
          )}
          {!open && scheme.reasons?.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {scheme.reasons.filter((r) => r !== "Meant for other crops").map((r) => (
                <span key={r} className="text-[11px] bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">{r}</span>
              ))}
            </div>
          )}
        </div>
        <span className="text-sm text-green-700 font-medium shrink-0 mt-1">{open ? "Close" : "Details"}</span>
      </button>

      {/* Details: why, benefits, eligibility, how to apply, documents, then the link */}
      {open && (
        <div className="px-5 pb-5 border-t border-gray-100 pt-4">
          {scheme.purpose && scheme.description && (
            <Section title="What it is">
              <p className="text-sm text-gray-600 leading-relaxed">{scheme.description}</p>
            </Section>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
            <div className="bg-gray-50 rounded-lg p-3">
              <p className="text-xs text-gray-500 mb-1">Crop</p>
              <p className="text-sm font-medium text-gray-800">{crops}</p>
            </div>
            <div className="bg-gray-50 rounded-lg p-3">
              <p className="text-xs text-gray-500 mb-1">District</p>
              <p className="text-sm font-medium text-gray-800">{districts}</p>
            </div>
          </div>

          {scheme.benefit && (
            <Section title="Benefits">
              <p className="text-sm font-semibold text-green-700 leading-relaxed">{scheme.benefit}</p>
            </Section>
          )}

          {scheme.eligibility && (
            <Section title="Who can apply">
              <p className="text-sm text-gray-600 leading-relaxed">{scheme.eligibility}</p>
            </Section>
          )}

          {scheme.how_to_apply?.length > 0 && (
            <Section title="How to apply">
              <ol className="space-y-2">
                {scheme.how_to_apply.map((step, i) => (
                  <li key={i} className="text-sm text-gray-600 flex gap-3">
                    <span className="shrink-0 w-5 h-5 rounded-full bg-green-100 text-green-800 text-xs font-semibold flex items-center justify-center">{i + 1}</span>
                    <span className="leading-relaxed">{step}</span>
                  </li>
                ))}
              </ol>
            </Section>
          )}

          {scheme.documents?.length > 0 && (
            <Section title="Documents to keep ready">
              <ul className="space-y-1">
                {scheme.documents.map((d, i) => (
                  <li key={i} className="text-sm text-gray-600 flex items-start gap-2">
                    <span className="text-gray-400">•</span><span>{d}</span>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <div className="flex flex-wrap gap-3 pt-3 border-t border-gray-100">
            {link && (
              <a href={link} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center justify-center bg-green-700 hover:bg-green-800 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors">
                {scheme.application_url ? "Apply / official site" : "Official page"}
              </a>
            )}
            {scheme.application_url && scheme.source_url && scheme.source_url !== scheme.application_url && (
              <a href={scheme.source_url} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center justify-center border border-gray-300 hover:bg-gray-50 text-gray-700 text-sm font-medium px-4 py-2 rounded-lg transition-colors">
                Scheme details source
              </a>
            )}
          </div>

          {scheme.last_verified && (
            <p className="text-xs text-gray-400 mt-3">
              Last verified: {new Date(scheme.last_verified).toLocaleDateString("en-IN")}
              {scheme.link_status === "broken" && " · the official link may be down"}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default function SchemeCards({ schemes }) {
  const [openId, setOpenId] = useState(null);

  if (!schemes || schemes.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
        <h3 className="text-lg font-semibold text-gray-700">No schemes found</h3>
        <p className="text-sm text-gray-500 mt-1">Try other words, for example "loan", "insurance", "elephant damage" or "replanting".</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {schemes.map((scheme) => (
        <SchemeCard key={scheme.id} scheme={scheme} open={openId === scheme.id}
          onToggle={() => setOpenId(openId === scheme.id ? null : scheme.id)} />
      ))}
    </div>
  );
}
