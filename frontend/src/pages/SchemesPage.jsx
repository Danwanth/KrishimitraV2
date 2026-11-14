import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { recommendSchemes } from "../api";
import SchemeCards from "../components/SchemeCards";
import { ErrorState, LoadingState } from "../components/common/StateViews";
import { useFarm } from "../context/FarmContext";
import { cropLabel } from "../lib/constants";

// Schemes ranked for the selected farm (crop, district, size) and an optional free-text need.
export default function SchemesPage() {
  const { farm } = useFarm();
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const result = useQuery({
    queryKey: ["scheme-recommend", farm?.id || null, query],
    queryFn: () => recommendSchemes({ query, farmId: farm?.id, topN: 20 }),
  });

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Government schemes</h1>
        <p className="text-sm text-gray-500 mt-1">
          {farm ? `Ranked for ${farm.name} (${cropLabel(farm.crop_type)}, ${farm.district}).` : "Add a farm to rank schemes for your crop and district."}
        </p>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); setQuery(text.trim()); }} className="flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder="What do you need? For example subsidy for replanting or insurance"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        <button className="bg-green-700 hover:bg-green-800 text-white text-sm font-medium px-4 rounded-lg">Search</button>
      </form>
      {result.isLoading && <LoadingState />}
      {result.isError && <ErrorState message={result.error.message} onRetry={result.refetch} />}
      {result.isSuccess && <SchemeCards schemes={result.data.schemes} />}
      <p className="text-xs text-gray-400">Check eligibility and the latest rules with your Krishi Bhavan before applying.</p>
    </div>
  );
}
