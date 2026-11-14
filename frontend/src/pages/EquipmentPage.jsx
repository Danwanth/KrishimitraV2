import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { cancelBooking, listEquipment, listMyBookings, requestBooking } from "../api";
import { EmptyState, ErrorState, LoadingState } from "../components/common/StateViews";
import { DISTRICTS, EQUIPMENT_TYPES, titleCase } from "../lib/constants";

const INPUT = "rounded-lg border border-gray-300 px-3 py-2 text-sm";
const STATUS = {
  pending: "bg-yellow-100 text-yellow-800", approved: "bg-green-100 text-green-800",
  rejected: "bg-red-100 text-red-800", cancelled: "bg-gray-100 text-gray-600", completed: "bg-blue-100 text-blue-800",
};
const today = () => new Date().toISOString().slice(0, 10);

function BookingForm({ item, dates, onDone }) {
  const [from, setFrom] = useState(dates.from || today());
  const [to, setTo] = useState(dates.to || today());
  const [note, setNote] = useState("");
  const book = useMutation({ mutationFn: () => requestBooking(item.id, { from_date: from, to_date: to, note: note || null }), onSuccess: onDone });
  const days = Math.max(0, Math.round((new Date(to) - new Date(from)) / 86400000) + 1);
  return (
    <form onSubmit={(e) => { e.preventDefault(); book.mutate(); }} className="mt-3 space-y-2 border-t border-gray-100 pt-3">
      <div className="grid grid-cols-2 gap-2">
        <input type="date" min={today()} value={from} onChange={(e) => setFrom(e.target.value)} required className={INPUT} />
        <input type="date" min={from} value={to} onChange={(e) => setTo(e.target.value)} required className={INPUT} />
      </div>
      <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Note to the owner (optional)" className={`${INPUT} w-full`} />
      <p className="text-xs text-gray-500">{days} day(s) · estimated Rs {(days * Number(item.rate_per_day)).toLocaleString("en-IN")}</p>
      {book.isError && <ErrorState message={book.error.message} />}
      <button disabled={book.isPending} className="bg-green-700 hover:bg-green-800 disabled:opacity-60 text-white text-sm font-medium px-4 py-2 rounded-lg">{book.isPending ? "Requesting..." : "Request booking"}</button>
    </form>
  );
}

export default function EquipmentPage() {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState({ type: "", district: "", from_date: "", to_date: "" });
  const [open, setOpen] = useState(null);
  const set = (e) => setFilters({ ...filters, [e.target.name]: e.target.value });
  const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
  if (!(params.from_date && params.to_date)) { delete params.from_date; delete params.to_date; }

  const items = useQuery({ queryKey: ["equipment", params], queryFn: () => listEquipment(params) });
  const mine = useQuery({ queryKey: ["my-bookings"], queryFn: listMyBookings });
  const cancel = useMutation({ mutationFn: cancelBooking, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["my-bookings"] }) });

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Equipment rental</h1>
          <p className="text-sm text-gray-500 mt-1">Rent sprayers, brush cutters and more from farmers nearby.</p>
        </div>
        <Link to="/app/equipment/mine" className="border border-gray-300 text-sm font-medium px-4 py-2 rounded-lg hover:bg-gray-50 shrink-0">My equipment</Link>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <select name="type" value={filters.type} onChange={set} className={INPUT}>
          <option value="">All types</option>{EQUIPMENT_TYPES.map((t) => <option key={t} value={t}>{titleCase(t)}</option>)}
        </select>
        <select name="district" value={filters.district} onChange={set} className={INPUT}>
          <option value="">All districts</option>{DISTRICTS.map((d) => <option key={d}>{d}</option>)}
        </select>
        <input type="date" name="from_date" value={filters.from_date} onChange={set} className={INPUT} aria-label="Needed from" />
        <input type="date" name="to_date" min={filters.from_date} value={filters.to_date} onChange={set} className={INPUT} aria-label="Needed until" />
      </div>

      {items.isLoading && <LoadingState />}
      {items.isError && <ErrorState message={items.error.message} onRetry={items.refetch} />}
      {items.isSuccess && items.data.equipment.length === 0 && <EmptyState title="No equipment found" hint="Try other filters, or list your own equipment." />}
      {items.isSuccess && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {items.data.equipment.map((i) => (
            <div key={i.id} className="bg-white border border-gray-200 rounded-xl p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-gray-800">{i.name}</p>
                  <p className="text-xs text-gray-500">{titleCase(i.type)} · {i.district} · {i.profiles?.name || "Owner"}</p>
                </div>
                <p className="text-sm font-semibold text-green-700 shrink-0">Rs {Number(i.rate_per_day).toLocaleString("en-IN")}/day</p>
              </div>
              {i.description && <p className="text-sm text-gray-600 mt-2">{i.description}</p>}
              {i.available_for_dates === false && <p className="text-xs text-red-700 mt-2">Already booked for those dates</p>}
              <button onClick={() => setOpen(open === i.id ? null : i.id)} className="mt-3 text-sm text-green-700 font-medium underline">{open === i.id ? "Close" : "Book"}</button>
              {open === i.id && <BookingForm item={i} dates={{ from: filters.from_date, to: filters.to_date }}
                onDone={() => { setOpen(null); queryClient.invalidateQueries({ queryKey: ["my-bookings"] }); }} />}
            </div>
          ))}
        </div>
      )}

      <section className="space-y-3">
        <h2 className="font-semibold text-gray-800">My bookings</h2>
        {mine.isSuccess && mine.data.bookings.length === 0 && <p className="text-sm text-gray-500">No bookings yet.</p>}
        {cancel.isError && <ErrorState message={cancel.error.message} />}
        {mine.isSuccess && mine.data.bookings.map((b) => (
          <div key={b.id} className="bg-white border border-gray-200 rounded-xl p-4 flex items-center justify-between gap-3">
            <div>
              <p className="font-medium text-gray-800">{b.equipment?.name}</p>
              <p className="text-xs text-gray-500">{b.from_date} to {b.to_date} · Rs {Number(b.total_cost).toLocaleString("en-IN")}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${STATUS[b.status]}`}>{b.status}</span>
              {["pending", "approved"].includes(b.status) && (
                <button onClick={() => cancel.mutate(b.id)} className="text-xs underline text-gray-500">Cancel</button>
              )}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
