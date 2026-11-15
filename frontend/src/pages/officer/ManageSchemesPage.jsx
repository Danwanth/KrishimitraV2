import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createScheme, deactivateScheme, listSchemes, updateScheme } from "../../api";
import { EmptyState, ErrorState, LoadingState } from "../../components/common/StateViews";
import { optionLabel } from "../../lib/constants";

const INPUT = "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm";
const EMPTY = {
  name: "", level: "", description: "", purpose: "", department: "", category: "", benefit: "", eligibility: "",
  how_to_apply: "", crops: "", districts: "", documents: "", keywords: "", application_url: "", source_url: "",
};
const toList = (s) => s.split(",").map((x) => x.trim()).filter(Boolean);
const toLines = (s) => s.split("\n").map((x) => x.trim()).filter(Boolean);
const TEXT_FIELDS = ["level", "description", "purpose", "department", "category", "benefit", "eligibility", "application_url", "source_url"];
const fromScheme = (scheme) => ({
  ...EMPTY,
  ...Object.fromEntries(Object.entries(scheme).map(([k, v]) => [k, Array.isArray(v) ? v.join(k === "how_to_apply" ? "\n" : ", ") : v ?? ""])),
});

function SchemeForm({ scheme, onSaved, onCancel }) {
  const { t } = useTranslation();
  const [form, setForm] = useState(() => scheme ? fromScheme(scheme) : EMPTY);
  const set = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: form.name, is_active: form.is_active ?? true,
        crops: toList(form.crops), districts: toList(form.districts), documents: toList(form.documents),
        keywords: toList(form.keywords), how_to_apply: toLines(form.how_to_apply),
      };
      for (const k of TEXT_FIELDS) body[k] = form[k] || null;
      return scheme ? updateScheme(scheme.id, body) : createScheme(body);
    },
    onSuccess: onSaved,
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
      <h2 className="font-semibold text-gray-800">{scheme ? t("manageSchemes.editTitle") : t("manageSchemes.add")}</h2>
      <input name="name" value={form.name} onChange={set} required minLength={3} placeholder={t("manageSchemes.name")} className={INPUT} />
      <textarea name="description" value={form.description} onChange={set} rows={2} placeholder={t("manageSchemes.description")} className={INPUT} />
      <textarea name="purpose" value={form.purpose} onChange={set} rows={2} placeholder={t("manageSchemes.purpose")} className={INPUT} />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <select name="level" value={form.level} onChange={set} className={INPUT}>
          <option value="">{t("manageSchemes.level")}</option>
          {["Central", "Kerala", "Commodity Board"].map((l) => <option key={l} value={l}>{optionLabel("schemeLevel", l)}</option>)}
        </select>
        <input name="department" value={form.department} onChange={set} placeholder={t("manageSchemes.department")} className={INPUT} />
        <input name="category" value={form.category} onChange={set} placeholder={t("users.category")} className={INPUT} />
      </div>
      <textarea name="benefit" value={form.benefit} onChange={set} rows={2} placeholder={t("schemeCard.benefits")} className={INPUT} />
      <textarea name="eligibility" value={form.eligibility} onChange={set} rows={2} placeholder={t("schemeCard.whoCanApply")} className={INPUT} />
      <textarea name="how_to_apply" value={form.how_to_apply} onChange={set} rows={4} placeholder={t("manageSchemes.steps")} className={INPUT} />
      <input name="documents" value={form.documents} onChange={set} placeholder={t("manageSchemes.documents")} className={INPUT} />
      <input name="keywords" value={form.keywords} onChange={set} placeholder={t("manageSchemes.keywords")} className={INPUT} />
      <input name="crops" value={form.crops} onChange={set} placeholder={t("manageSchemes.crops")} className={INPUT} />
      <input name="districts" value={form.districts} onChange={set} placeholder={t("manageSchemes.districts")} className={INPUT} />
      <input name="application_url" value={form.application_url} onChange={set} placeholder={t("manageSchemes.applicationUrl")} className={INPUT} />
      <input name="source_url" value={form.source_url} onChange={set} placeholder={t("manageSchemes.sourceUrl")} className={INPUT} />
      {save.isError && <ErrorState message={save.error.message} />}
      <div className="flex gap-2">
        <button disabled={save.isPending} className="bg-green-700 hover:bg-green-800 disabled:opacity-60 text-white text-sm font-medium px-4 py-2 rounded-lg">{save.isPending ? t("common.saving") : t("common.save")}</button>
        <button type="button" onClick={onCancel} className="border border-gray-300 text-sm px-4 py-2 rounded-lg">{t("common.cancel")}</button>
      </div>
    </form>
  );
}

export default function ManageSchemesPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(null);       // null = closed, {} = new, scheme = edit
  const query = useQuery({ queryKey: ["schemes"], queryFn: listSchemes });
  const refresh = () => { setEditing(null); queryClient.invalidateQueries({ queryKey: ["schemes"] }); };
  const deactivate = useMutation({ mutationFn: deactivateScheme, onSuccess: refresh });

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">{t("nav.manageSchemes")}</h1>
          <p className="text-sm text-gray-500 mt-1">{t("manageSchemes.subtitle")}</p>
        </div>
        <button onClick={() => setEditing({})} className="bg-green-700 hover:bg-green-800 text-white text-sm font-medium px-4 py-2 rounded-lg shrink-0">{t("manageSchemes.add")}</button>
      </div>
      {editing && <SchemeForm key={editing.id || "new"} scheme={editing.id ? editing : null} onSaved={refresh} onCancel={() => setEditing(null)} />}
      {deactivate.isError && <ErrorState message={deactivate.error.message} />}
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState message={query.error.message} onRetry={query.refetch} />}
      {query.isSuccess && query.data.schemes.length === 0 && <EmptyState title={t("manageSchemes.empty")} />}
      {query.isSuccess && query.data.schemes.map((s) => (
        <div key={s.id} className="bg-white border border-gray-200 rounded-xl p-4 flex items-start justify-between gap-3">
          <div>
            <p className="font-semibold text-gray-800">{s.name}</p>
            <p className="text-xs text-gray-500">{s.department || "-"} · {s.category || "-"}</p>
            {s.benefit && <p className="text-sm text-gray-600 mt-1">{s.benefit}</p>}
          </div>
          <div className="flex gap-2 shrink-0">
            <button onClick={() => setEditing(s)} className="border border-gray-300 text-sm px-3 py-1.5 rounded-lg hover:bg-gray-50">{t("common.edit")}</button>
            <button onClick={() => window.confirm(t("manageSchemes.confirmHide")) && deactivate.mutate(s.id)}
              className="border border-red-300 text-red-700 text-sm px-3 py-1.5 rounded-lg hover:bg-red-50">{t("manageSchemes.hide")}</button>
          </div>
        </div>
      ))}
    </div>
  );
}
