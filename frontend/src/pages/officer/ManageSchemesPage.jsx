import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createScheme, deactivateScheme, listSchemes, updateScheme } from "../../api";
import { EmptyState, ErrorState, LoadingState } from "../../components/common/StateViews";

const INPUT = "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm";
const EMPTY = { name: "", description: "", department: "", category: "", benefit: "", eligibility: "", crops: "", districts: "", application_url: "", source_url: "" };
const toList = (s) => s.split(",").map((x) => x.trim()).filter(Boolean);

function SchemeForm({ scheme, onSaved, onCancel }) {
  const [form, setForm] = useState(() => scheme ? {
    ...EMPTY, ...Object.fromEntries(Object.entries(scheme).map(([k, v]) => [k, Array.isArray(v) ? v.join(", ") : v ?? ""])),
  } : EMPTY);
  const set = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const save = useMutation({
    mutationFn: () => {
      const body = { ...form, crops: toList(form.crops), districts: toList(form.districts) };
      for (const k of ["description", "department", "category", "benefit", "eligibility", "application_url", "source_url"]) body[k] = body[k] || null;
      return scheme ? updateScheme(scheme.id, body) : createScheme(body);
    },
    onSuccess: onSaved,
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
      <h2 className="font-semibold text-gray-800">{scheme ? "Edit scheme" : "Add scheme"}</h2>
      <input name="name" value={form.name} onChange={set} required minLength={3} placeholder="Scheme name" className={INPUT} />
      <textarea name="description" value={form.description} onChange={set} rows={2} placeholder="Description" className={INPUT} />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <input name="department" value={form.department} onChange={set} placeholder="Department" className={INPUT} />
        <input name="category" value={form.category} onChange={set} placeholder="Category" className={INPUT} />
      </div>
      <textarea name="benefit" value={form.benefit} onChange={set} rows={2} placeholder="Benefit" className={INPUT} />
      <textarea name="eligibility" value={form.eligibility} onChange={set} rows={2} placeholder="Eligibility" className={INPUT} />
      <input name="crops" value={form.crops} onChange={set} placeholder="Crops, comma separated (empty = all)" className={INPUT} />
      <input name="districts" value={form.districts} onChange={set} placeholder="Districts, comma separated (empty = all)" className={INPUT} />
      <input name="application_url" value={form.application_url} onChange={set} placeholder="Application URL" className={INPUT} />
      <input name="source_url" value={form.source_url} onChange={set} placeholder="Official source URL" className={INPUT} />
      {save.isError && <ErrorState message={save.error.message} />}
      <div className="flex gap-2">
        <button disabled={save.isPending} className="bg-green-700 hover:bg-green-800 disabled:opacity-60 text-white text-sm font-medium px-4 py-2 rounded-lg">{save.isPending ? "Saving..." : "Save"}</button>
        <button type="button" onClick={onCancel} className="border border-gray-300 text-sm px-4 py-2 rounded-lg">Cancel</button>
      </div>
    </form>
  );
}

export default function ManageSchemesPage() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(null);       // null = closed, {} = new, scheme = edit
  const query = useQuery({ queryKey: ["schemes"], queryFn: listSchemes });
  const refresh = () => { setEditing(null); queryClient.invalidateQueries({ queryKey: ["schemes"] }); };
  const deactivate = useMutation({ mutationFn: deactivateScheme, onSuccess: refresh });

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Manage schemes</h1>
          <p className="text-sm text-gray-500 mt-1">Keep the scheme list accurate. Schemes marked [DEMO] are placeholders to replace.</p>
        </div>
        <button onClick={() => setEditing({})} className="bg-green-700 hover:bg-green-800 text-white text-sm font-medium px-4 py-2 rounded-lg shrink-0">Add scheme</button>
      </div>
      {editing && <SchemeForm key={editing.id || "new"} scheme={editing.id ? editing : null} onSaved={refresh} onCancel={() => setEditing(null)} />}
      {deactivate.isError && <ErrorState message={deactivate.error.message} />}
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState message={query.error.message} onRetry={query.refetch} />}
      {query.isSuccess && query.data.schemes.length === 0 && <EmptyState title="No schemes" />}
      {query.isSuccess && query.data.schemes.map((s) => (
        <div key={s.id} className="bg-white border border-gray-200 rounded-xl p-4 flex items-start justify-between gap-3">
          <div>
            <p className="font-semibold text-gray-800">{s.name}</p>
            <p className="text-xs text-gray-500">{s.department || "-"} · {s.category || "-"}</p>
            {s.benefit && <p className="text-sm text-gray-600 mt-1">{s.benefit}</p>}
          </div>
          <div className="flex gap-2 shrink-0">
            <button onClick={() => setEditing(s)} className="border border-gray-300 text-sm px-3 py-1.5 rounded-lg hover:bg-gray-50">Edit</button>
            <button onClick={() => window.confirm("Hide this scheme from farmers?") && deactivate.mutate(s.id)}
              className="border border-red-300 text-red-700 text-sm px-3 py-1.5 rounded-lg hover:bg-red-50">Hide</button>
          </div>
        </div>
      ))}
    </div>
  );
}
