import { useTranslation } from "react-i18next";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFarm, deleteFarm, updateFarm } from "../api";
import FarmForm from "../components/FarmForm";
import { EmptyState, ErrorState, LoadingState } from "../components/common/StateViews";
import { useFarm } from "../context/FarmContext";
import { cropLabel, districtLabel } from "../lib/constants";

export default function FarmsPage() {
  const { t } = useTranslation();
  const { farms, farm: selected, selectFarm, loading, error } = useFarm();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(null);            // null = closed, "new" = add form, farm object = edit form
  const done = () => { queryClient.invalidateQueries({ queryKey: ["farms"] }); setEditing(null); };

  const save = useMutation({
    mutationFn: (body) => (editing === "new" ? createFarm(body) : updateFarm(editing.id, body)),
    onSuccess: (data) => { if (editing === "new") selectFarm(data.farm.id); done(); },
  });
  const remove = useMutation({ mutationFn: deleteFarm, onSuccess: done });

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">{t("nav.farms")}</h1>
          <p className="text-sm text-gray-500 mt-1">{t("farms.subtitle")}</p>
        </div>
        {!editing && <button onClick={() => { save.reset(); setEditing("new"); }} className="bg-green-700 hover:bg-green-800 text-white text-sm font-medium px-4 py-2 rounded-lg shrink-0">{t("farmSwitcher.addFarm")}</button>}
      </div>

      {editing && (
        <FarmForm key={editing === "new" ? "new" : editing.id} farm={editing === "new" ? null : editing}
          onSubmit={(body) => save.mutate(body)} onCancel={() => setEditing(null)} saving={save.isPending} error={save.error?.message} />
      )}

      {loading && <LoadingState label={t("farms.loading")} />}
      {error && <ErrorState message={error.message} />}
      {remove.isError && <ErrorState message={remove.error.message} />}
      {!loading && !error && farms.length === 0 && !editing && (
        <EmptyState title={t("farms.emptyTitle")} hint={t("farms.emptyHint")} />
      )}

      <div className="space-y-3 km-list">
        {farms.map((f) => (
          <div key={f.id} className={`bg-white border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3 transition-colors ${selected?.id === f.id ? "border-green-600" : "border-gray-200"}`}>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-gray-800">{f.name} {selected?.id === f.id && <span className="ml-2 text-xs font-medium bg-green-100 text-green-800 px-2 py-0.5 rounded-full">{t("farms.selected")}</span>}</p>
              <p className="text-sm text-gray-500">
                {cropLabel(f.crop_type)} · {f.area_ha} {t("common.ha")} · {f.location_name ? `${f.location_name}, ` : ""}{districtLabel(f.district)}
                {f.altitude_m != null && ` · ${Math.round(f.altitude_m)} ${t("common.m")}`}
              </p>
            </div>
            <div className="flex gap-2 shrink-0">
              {selected?.id !== f.id && <button onClick={() => selectFarm(f.id)} className="border border-gray-300 text-sm px-3 py-1.5 rounded-lg hover:bg-gray-50">{t("common.select")}</button>}
              <button onClick={() => { save.reset(); setEditing(f); }} className="border border-gray-300 text-sm px-3 py-1.5 rounded-lg hover:bg-gray-50">{t("common.edit")}</button>
              <button onClick={() => { if (window.confirm(t("farms.confirmDelete", { name: f.name }))) remove.mutate(f.id); }}
                className="border border-red-200 text-red-700 text-sm px-3 py-1.5 rounded-lg hover:bg-red-50">{t("common.delete")}</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
