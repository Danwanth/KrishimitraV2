import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { allocateBookings, createEquipment, decideBooking, listEquipmentBookings, listMyEquipment, retireEquipment, updateEquipment } from "../api";
import { EmptyState, ErrorState, LoadingState } from "../components/common/StateViews";
import { DISTRICTS, EQUIPMENT_TYPES, titleCase } from "../lib/constants";

const INPUT = "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm";
const EMPTY = { name: "", type: "sprayer", description: "", district: "Idukki", rate_per_day: "" };

function Bookings({ item }) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["equipment-bookings", item.id], queryFn: () => listEquipmentBookings(item.id) });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["equipment-bookings", item.id] });
  const decide = useMutation({ mutationFn: ({ id, decision }) => decideBooking(id, decision), onSuccess: refresh });
  const allocate = useMutation({ mutationFn: () => allocateBookings(item.id), onSuccess: refresh });
  const pending = query.data?.bookings.filter((b) => b.status === "pending") || [];

  return (
    <div className="mt-3 border-t border-gray-100 pt-3 space-y-2">
      {query.isLoading && <p className="text-sm text-gray-500">Loading bookings...</p>}
      {query.isError && <ErrorState message={query.error.message} onRetry={query.refetch} />}
      {query.isSuccess && query.data.bookings.length === 0 && <p className="text-sm text-gray-500">No booking requests.</p>}
      {pending.length > 1 && (
        <button onClick={() => allocate.mutate()} disabled={allocate.isPending} className="text-sm border border-green-700 text-green-700 px-3 py-1.5 rounded-lg hover:bg-green-50">
          Auto-allocate fairly (marginal farmers first)
        </button>
      )}
      {(decide.isError || allocate.isError) && <ErrorState message={(decide.error || allocate.error).message} />}
      {query.isSuccess && query.data.bookings.map((b) => (
        <div key={b.id} className="flex items-center justify-between gap-3 text-sm">
          <div>
            <p className="font-medium text-gray-800">{b.profiles?.name || "Renter"} {b.profiles?.phone && <span className="text-gray-400 font-normal">· {b.profiles.phone}</span>}</p>
            <p className="text-xs text-gray-500">{b.from_date} to {b.to_date} · {b.status}{b.note ? ` · ${b.note}` : ""}</p>
          </div>
          {b.status === "pending" && (
            <div className="flex gap-2 shrink-0">
              <button onClick={() => decide.mutate({ id: b.id, decision: "approve" })} className="bg-green-700 text-white px-3 py-1 rounded-lg">Approve</button>
              <button onClick={() => decide.mutate({ id: b.id, decision: "reject" })} className="border border-gray-300 px-3 py-1 rounded-lg">Reject</button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export default function MyEquipmentPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(null);
  const [open, setOpen] = useState(null);
  const query = useQuery({ queryKey: ["my-equipment"], queryFn: listMyEquipment });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["my-equipment"] });
  const set = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const add = useMutation({
    mutationFn: () => createEquipment({ ...form, rate_per_day: Number(form.rate_per_day), description: form.description || null }),
    onSuccess: () => { setForm(null); refresh(); },
  });
  const setStatus = useMutation({ mutationFn: ({ id, status }) => updateEquipment(id, { status }), onSuccess: refresh });
  const retire = useMutation({ mutationFn: retireEquipment, onSuccess: refresh });

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link to="/app/equipment" className="text-sm text-green-700 hover:underline">Back to rentals</Link>
          <h1 className="text-2xl font-bold text-gray-800 mt-1">My equipment</h1>
        </div>
        <button onClick={() => setForm(EMPTY)} className="bg-green-700 hover:bg-green-800 text-white text-sm font-medium px-4 py-2 rounded-lg shrink-0">List equipment</button>
      </div>

      {form && (
        <form onSubmit={(e) => { e.preventDefault(); add.mutate(); }} className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
          <input name="name" value={form.name} onChange={set} required minLength={2} placeholder="Name, for example Petrol sprayer" className={INPUT} />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select name="type" value={form.type} onChange={set} className={INPUT}>{EQUIPMENT_TYPES.map((t) => <option key={t} value={t}>{titleCase(t)}</option>)}</select>
            <select name="district" value={form.district} onChange={set} className={INPUT}>{DISTRICTS.map((d) => <option key={d}>{d}</option>)}</select>
            <input name="rate_per_day" type="number" min="0" step="1" value={form.rate_per_day} onChange={set} required placeholder="Rate per day (Rs)" className={INPUT} />
          </div>
          <textarea name="description" value={form.description} onChange={set} rows={2} placeholder="Condition, accessories, pickup place" className={INPUT} />
          {add.isError && <ErrorState message={add.error.message} />}
          <div className="flex gap-2">
            <button disabled={add.isPending} className="bg-green-700 hover:bg-green-800 disabled:opacity-60 text-white text-sm font-medium px-4 py-2 rounded-lg">{add.isPending ? "Saving..." : "Save"}</button>
            <button type="button" onClick={() => setForm(null)} className="border border-gray-300 text-sm px-4 py-2 rounded-lg">Cancel</button>
          </div>
        </form>
      )}

      {(setStatus.isError || retire.isError) && <ErrorState message={(setStatus.error || retire.error).message} />}
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState message={query.error.message} onRetry={query.refetch} />}
      {query.isSuccess && query.data.equipment.length === 0 && <EmptyState title="Nothing listed" hint="List a machine you can lend and earn from idle equipment." />}
      {query.isSuccess && query.data.equipment.filter((i) => i.status !== "retired").map((i) => (
        <div key={i.id} className="bg-white border border-gray-200 rounded-xl p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold text-gray-800">{i.name}</p>
              <p className="text-xs text-gray-500">{titleCase(i.type)} · {i.district} · Rs {Number(i.rate_per_day).toLocaleString("en-IN")}/day · {i.status}</p>
            </div>
            <div className="flex gap-2 shrink-0 text-sm">
              <button onClick={() => setOpen(open === i.id ? null : i.id)} className="border border-gray-300 px-3 py-1.5 rounded-lg hover:bg-gray-50">Bookings</button>
              <button onClick={() => setStatus.mutate({ id: i.id, status: i.status === "available" ? "maintenance" : "available" })}
                className="border border-gray-300 px-3 py-1.5 rounded-lg hover:bg-gray-50">{i.status === "available" ? "Pause" : "Resume"}</button>
              <button onClick={() => window.confirm("Remove this listing?") && retire.mutate(i.id)} className="border border-red-300 text-red-700 px-3 py-1.5 rounded-lg hover:bg-red-50">Remove</button>
            </div>
          </div>
          {open === i.id && <Bookings item={i} />}
        </div>
      ))}
    </div>
  );
}
