import { useState } from "react";
import { CROPS, DISTRICTS, SOIL_TYPES, titleCase } from "../lib/constants";

const EMPTY = { name: "", crop_type: "rubber", area_ha: "", district: "Idukki", location_name: "", soil_type: "", latitude: "", longitude: "", altitude_m: "" };
const INPUT = "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm";

// Used for both "add" (farm = null) and "edit". onSubmit receives a body ready for the API.
export default function FarmForm({ farm, onSubmit, onCancel, saving, error }) {
  const [form, setForm] = useState(() => (farm ? { ...EMPTY, ...Object.fromEntries(Object.entries(farm).map(([k, v]) => [k, v ?? ""])) } : EMPTY));
  const [locating, setLocating] = useState(false);
  const [localError, setLocalError] = useState("");
  const set = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const useMyLocation = () => {
    if (!navigator.geolocation) { setLocalError("This device cannot share its location."); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((f) => ({ ...f, latitude: pos.coords.latitude.toFixed(5), longitude: pos.coords.longitude.toFixed(5), altitude_m: "" }));
        setLocating(false);
      },
      () => { setLocalError("Could not read your location. The district centre will be used."); setLocating(false); },
      { timeout: 10000 }
    );
  };

  const submit = (e) => {
    e.preventDefault();
    setLocalError("");
    if (!form.name.trim()) { setLocalError("Enter a name for the farm."); return; }
    if (!(Number(form.area_ha) > 0)) { setLocalError("Area must be more than 0 hectares."); return; }
    const num = (v) => (v === "" ? null : Number(v));
    onSubmit({
      name: form.name.trim(), crop_type: form.crop_type, area_ha: Number(form.area_ha), district: form.district,
      location_name: form.location_name.trim() || null, soil_type: form.soil_type || null,
      latitude: num(form.latitude), longitude: num(form.longitude), altitude_m: num(form.altitude_m),
    });
  };

  return (
    <form onSubmit={submit} className="bg-white border border-gray-200 rounded-xl p-5 space-y-4">
      <h2 className="text-lg font-semibold text-gray-800">{farm ? "Edit farm" : "Add a farm"}</h2>
      {(localError || error) && <p className="text-sm text-red-600">{localError || error}</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="text-sm text-gray-700">Farm name
          <input name="name" value={form.name} onChange={set} maxLength={100} className={INPUT} placeholder="Hill Plot" />
        </label>
        <label className="text-sm text-gray-700">Main crop
          <select name="crop_type" value={form.crop_type} onChange={set} className={INPUT}>
            {CROPS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </label>
        <label className="text-sm text-gray-700">Area (hectares)
          <input name="area_ha" type="number" min="0.01" step="0.01" value={form.area_ha} onChange={set} className={INPUT} />
        </label>
        <label className="text-sm text-gray-700">District
          <select name="district" value={form.district} onChange={set} className={INPUT}>
            {DISTRICTS.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </label>
        <label className="text-sm text-gray-700">Village or town (optional)
          <input name="location_name" value={form.location_name} onChange={set} maxLength={150} className={INPUT} />
        </label>
        <label className="text-sm text-gray-700">Soil type (optional)
          <select name="soil_type" value={form.soil_type} onChange={set} className={INPUT}>
            <option value="">Not sure</option>
            {SOIL_TYPES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
          </select>
        </label>
      </div>
      <div className="bg-gray-50 rounded-lg p-3 text-sm text-gray-600">
        <p className="mb-2">
          Location: {form.latitude && form.longitude ? `${form.latitude}, ${form.longitude}` : "centre of the district (default)"}
          {form.altitude_m !== "" && ` · ${Math.round(form.altitude_m)} m above sea level`}
        </p>
        <button type="button" onClick={useMyLocation} disabled={locating} className="border border-gray-300 bg-white rounded-lg px-3 py-1.5 text-sm font-medium hover:bg-gray-100">
          {locating ? "Finding location..." : "Use my current location"}
        </button>
        <span className="ml-2 text-xs text-gray-400">Tap this while standing on the farm. Altitude is filled in automatically.</span>
      </div>
      <div className="flex gap-3">
        <button type="submit" disabled={saving} className="bg-green-700 hover:bg-green-800 disabled:bg-green-400 text-white text-sm font-medium px-4 py-2 rounded-lg">
          {saving ? "Saving..." : farm ? "Save changes" : "Add farm"}
        </button>
        {onCancel && <button type="button" onClick={onCancel} className="border border-gray-300 text-sm font-medium px-4 py-2 rounded-lg hover:bg-gray-50">Cancel</button>}
      </div>
    </form>
  );
}
