import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { recommendSchemes } from "../api";
import SchemeCards from "../components/SchemeCards";
import { ErrorState, LoadingState } from "../components/common/StateViews";
import { useFarm } from "../context/FarmContext";
import { cropLabel, districtLabel } from "../lib/constants";

// Shows how a vague or misspelt search was read, e.g. "insurence" -> insurance, plus related terms.
function Understood({ data }) {
  const { t } = useTranslation();
  const fixes = Object.entries(data.corrected || {});
  const added = (data.added || []).slice(0, 6);
  if (!fixes.length && !added.length) return null;
  return (
    <p className="text-xs text-gray-500">
      {fixes.length > 0 && <>{t("schemes.searchingFor")} <b>{fixes.map(([, to]) => to).join(", ")}</b>. </>}
      {added.length > 0 && <>{t("schemes.alsoLooking")}: {added.join(", ")}.</>}
    </p>
  );
}

// Schemes ranked for the selected farm (crop, district, size) and an optional free-text need.
export default function SchemesPage() {
  const { t } = useTranslation();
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
        <h1 className="text-2xl font-bold text-gray-800">{t("nav.schemes")}</h1>
        <p className="text-sm text-gray-500 mt-1">
          {farm ? t("schemes.rankedFor", { name: farm.name, crop: cropLabel(farm.crop_type), district: districtLabel(farm.district) }) : t("schemes.addFarm")}
        </p>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); setQuery(text.trim()); }} className="flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300}
          placeholder={t("schemes.placeholder")}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        <button className="bg-green-700 hover:bg-green-800 text-white text-sm font-medium px-4 rounded-lg">{t("common.search")}</button>
        {query && (
          <button type="button" onClick={() => { setText(""); setQuery(""); }}
            className="border border-gray-300 text-gray-700 text-sm px-3 rounded-lg hover:bg-gray-50">{t("common.clear")}</button>
        )}
      </form>
      {result.isSuccess && result.data.understood && <Understood data={result.data.understood} />}
      {result.isLoading && <LoadingState />}
      {result.isError && <ErrorState message={result.error.message} onRetry={result.refetch} />}
      {result.isSuccess && <SchemeCards schemes={result.data.schemes} />}
      <p className="text-xs text-gray-400">{t("schemes.checkNote")}</p>
    </div>
  );
}
