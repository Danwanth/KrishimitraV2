import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { listNews } from "../api";
import { EmptyState, ErrorState, LoadingState } from "../components/common/StateViews";
import { NEWS_CATEGORIES, optionLabel } from "../lib/constants";
import { formatDate } from "../i18n";

export default function NewsPage() {
  const { t } = useTranslation();
  const [category, setCategory] = useState("");
  const query = useQuery({ queryKey: ["news", category], queryFn: () => listNews(category || undefined) });

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">{t("news.title")}</h1>
        <p className="text-sm text-gray-500 mt-1">{t("news.subtitle")}</p>
      </div>
      <div className="flex gap-2 overflow-x-auto">
        {["", ...NEWS_CATEGORIES].map((c) => (
          <button key={c} onClick={() => setCategory(c)}
            className={`text-sm px-3 py-1.5 rounded-full border shrink-0 ${category === c ? "bg-green-700 text-white border-green-700" : "bg-white text-gray-600 border-gray-300"}`}>
            {c ? optionLabel("newsCategory", c) : t("common.all")}
          </button>
        ))}
      </div>
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState message={query.error.message} onRetry={query.refetch} />}
      {query.isSuccess && query.data.news.length === 0 && <EmptyState title={t("news.emptyTitle")} hint={t("news.emptyHint")} />}
      {query.isSuccess && t("news.englishNote") && <p className="text-xs text-gray-400">{t("news.englishNote")}</p>}
      {query.isSuccess && query.data.news.map((n) => (
        <a key={n.id} href={n.url} target="_blank" rel="noopener noreferrer" className="block bg-white border border-gray-200 hover:border-green-400 rounded-xl p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-gray-800">{n.title}</p>
            <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full shrink-0">{optionLabel("newsCategory", n.category)}</span>
          </div>
          {n.summary && <p className="text-sm text-gray-600 mt-1 line-clamp-3">{n.summary}</p>}
          <p className="text-xs text-gray-400 mt-2">{n.source}{n.published_at ? ` · ${formatDate(n.published_at)}` : ""}</p>
        </a>
      ))}
    </div>
  );
}
