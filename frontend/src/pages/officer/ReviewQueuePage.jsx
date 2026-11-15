import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { listDiseaseCatalog, listReviews, submitReview } from "../../api";
import { EmptyState, ErrorState, LoadingState } from "../../components/common/StateViews";
import { cropLabel, districtLabel, titleCase } from "../../lib/constants";
import { formatDateTime } from "../../i18n";

function ReviewCard({ report, onDone }) {
  const { t } = useTranslation();
  const catalog = useQuery({ queryKey: ["disease-catalog", report.farms?.crop_type], queryFn: () => listDiseaseCatalog(report.farms?.crop_type) });
  const [diseaseId, setDiseaseId] = useState("");
  const [notes, setNotes] = useState("");
  const submit = useMutation({
    mutationFn: () => submitReview(report.id, { disease_id: diseaseId || null, notes }),
    onSuccess: onDone,
  });
  const reviewed = report.status === "reviewed";

  return (
    <div className="bg-white border border-gray-200 rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-3">
      {report.image_url ? <img src={report.image_url} alt={t("diseaseHistory.leaf")} loading="lazy" className="w-full h-full min-h-40 object-cover bg-gray-100" />
        : <div className="bg-gray-100 min-h-40" />}
      <div className="sm:col-span-2 p-4 space-y-3">
        <div>
          <p className="font-semibold text-gray-800">{cropLabel(report.farms?.crop_type)} · {districtLabel(report.farms?.district)}</p>
          <p className="text-xs text-gray-500">{formatDateTime(report.created_at)} · {t("reviews.modelGuess", { guess: titleCase(report.predicted_class), pct: Math.round(report.confidence) })}</p>
        </div>
        {reviewed ? (
          <p className="text-sm text-gray-700 bg-blue-50 rounded-lg p-3">{report.officer_notes}</p>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); submit.mutate(); }} className="space-y-3">
            <select value={diseaseId} onChange={(e) => setDiseaseId(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
              <option value="">{t("reviews.cannotIdentify")}</option>
              {(catalog.data?.catalog || []).map((d) => <option key={d.id} value={d.id}>{d.disease_name}</option>)}
            </select>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} required minLength={3} rows={3} placeholder={t("reviews.advicePlaceholder")}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
            {submit.isError && <ErrorState message={submit.error.message} />}
            <button disabled={submit.isPending} className="bg-green-700 hover:bg-green-800 disabled:opacity-60 text-white text-sm font-medium px-4 py-2 rounded-lg">
              {submit.isPending ? t("forum.sending") : t("reviews.send")}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function ReviewQueuePage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState("referred");
  const query = useQuery({ queryKey: ["reviews", status], queryFn: () => listReviews(status) });

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">{t("nav.reviews")}</h1>
        <p className="text-sm text-gray-500 mt-1">{t("reviews.subtitle")}</p>
      </div>
      <div className="flex gap-2">
        {["referred", "reviewed"].map((s) => (
          <button key={s} onClick={() => setStatus(s)}
            className={`text-sm px-3 py-1.5 rounded-full border ${status === s ? "bg-green-700 text-white border-green-700" : "bg-white text-gray-600 border-gray-300"}`}>
            {s === "referred" ? t("reviews.waiting") : t("reviews.reviewed")}
          </button>
        ))}
      </div>
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState message={query.error.message} onRetry={query.refetch} />}
      {query.isSuccess && query.data.reviews.length === 0 && <EmptyState title={status === "referred" ? t("reviews.nothingWaiting") : t("reviews.noReviews")} />}
      {query.isSuccess && query.data.reviews.map((r) => (
        <ReviewCard key={r.id} report={r} onDone={() => queryClient.invalidateQueries({ queryKey: ["reviews"] })} />
      ))}
    </div>
  );
}
