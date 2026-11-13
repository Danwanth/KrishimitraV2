import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFarm, deleteFarm, updateFarm } from "../api";
import FarmForm from "../components/FarmForm";
import { EmptyState, ErrorState, LoadingState } from "../components/common/StateViews";
import { useFarm } from "../context/FarmContext";
import { cropLabel } from "../lib/constants";

export default function FarmsPage() {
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
          <h1 className="text-2xl font-bold text-gray-800">My Farms</h1>
          <p className="text-sm text-gray-500 mt-1">Weather, advisory, disease history and wildlife alerts follow the selected farm.</p>
        </div>
        {!editing && <button onClick={() => { save.reset(); setEditing("new"); }} className="bg-green-700 hover:bg-green-800 text-white text-sm font-medium px-4 py-2 rounded-lg shrink-0">Add farm</button>}
      </div>

      {editing && (
        <FarmForm key={editing === "new" ? "new" : editing.id} farm={editing === "new" ? null : editing}
          onSubmit={(body) => save.mutate(body)} onCancel={() => setEditing(null)} saving={save.isPending} error={save.error?.message} />
      )}

      {loading && <LoadingState label="Loading farms" />}
      {error && <ErrorState message={error.message} />}
      {remove.isError && <ErrorState message={remove.error.message} />}
      {!loading && !error && farms.length === 0 && !editing && (
        <EmptyState title="No farms yet" hint="Add your first farm to get weather alerts, advisories and scheme recommendations for it." />
      )}

      <div className="space-y-3">
        {farms.map((f) => (
          <div key={f.id} className={`bg-white border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3 ${selected?.id === f.id ? "border-green-600" : "border-gray-200"}`}>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-gray-800">{f.name} {selected?.id === f.id && <span className="ml-2 text-xs font-medium bg-green-100 text-green-800 px-2 py-0.5 rounded-full">Selected</span>}</p>
              <p className="text-sm text-gray-500">
                {cropLabel(f.crop_type)} · {f.area_ha} ha · {f.location_name ? `${f.location_name}, ` : ""}{f.district}
                {f.altitude_m != null && ` · ${Math.round(f.altitude_m)} m`}
              </p>
            </div>
            <div className="flex gap-2 shrink-0">
              {selected?.id !== f.id && <button onClick={() => selectFarm(f.id)} className="border border-gray-300 text-sm px-3 py-1.5 rounded-lg hover:bg-gray-50">Select</button>}
              <button onClick={() => { save.reset(); setEditing(f); }} className="border border-gray-300 text-sm px-3 py-1.5 rounded-lg hover:bg-gray-50">Edit</button>
              <button onClick={() => { if (window.confirm(`Delete ${f.name}? Its alerts, reports and cameras are deleted too.`)) remove.mutate(f.id); }}
                className="border border-red-200 text-red-700 text-sm px-3 py-1.5 rounded-lg hover:bg-red-50">Delete</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
