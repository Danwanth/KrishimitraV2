import { useTranslation } from "react-i18next";
import { useState } from "react";
import { CROPS, DISTRICTS, SOIL_TYPES, cropLabel, districtLabel, optionLabel } from "../lib/constants";

const EMPTY = { name: "", crop_type: "rubber", area_ha: "", district: "Idukki", location_name: "", soil_type: "", latitude: "", longitude: "", altitude_m: "" };
const INPUT = "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm";

// Used for both "add" (farm = null) and "edit". onSubmit receives a body ready for the API.
export default function FarmForm({ farm, onSubmit, onCancel, saving, error }) {
  const { t } = useTranslation();
  const [form, setForm] = useState(() => (farm ? { ...EMPTY, ...Object.fromEntries(Object.entries(farm).map(([k, v]) => [k, v ?? ""])) } : EMPTY));
  const [locating, setLocating] = useState(false);
  const [localError, setLocalError] = useState("");
  const set = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const useMyLocation = () => {
    if (!navigator.geolocation) { setLocalError(t("farmForm.noGeo")); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((f) => ({ ...f, latitude: pos.coords.latitude.toFixed(5), longitude: pos.coords.longitude.toFixed(5), altitude_m: "" }));
        setLocating(false);
      },
      () => { setLocalError(t("farmForm.geoFailed")); setLocating(false); },
      { timeout: 10000 }
    );
  };

  const submit = (e) => {
    e.preventDefault();
    setLocalError("");
    if (!form.name.trim()) { setLocalError(t("farmForm.errName")); return; }
    if (!(Number(form.area_ha) > 0)) { setLocalError(t("farmForm.errArea")); return; }
    const num = (v) => (v === "" ? null : Number(v));
    onSubmit({
      name: form.name.trim(), crop_type: form.crop_type, area_ha: Number(form.area_ha), district: form.district,
      location_name: form.location_name.trim() || null, soil_type: form.soil_type || null,
      latitude: num(form.latitude), longitude: num(form.longitude), altitude_m: num(form.altitude_m),
    });
  };

  return (
    <form onSubmit={submit} className="bg-white border border-gray-200 rounded-xl p-5 space-y-4">
      <h2 className="text-lg font-semibold text-gray-800">{farm ? t("farmForm.editTitle") : t("guards.addFarm")}</h2>
      {(localError || error) && <p className="text-sm text-red-600">{localError || error}</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="text-sm text-gray-700">{t("farmForm.name")}
          <input name="name" value={form.name} onChange={set} maxLength={100} className={INPUT} placeholder={t("farmForm.namePlaceholder")} />
        </label>
        <label className="text-sm text-gray-700">{t("farmForm.crop")}
          <select name="crop_type" value={form.crop_type} onChange={set} className={INPUT}>
            {CROPS.map((c) => <option key={c.value} value={c.value}>{cropLabel(c.value)}</option>)}
          </select>
        </label>
        <label className="text-sm text-gray-700">{t("farmForm.area")}
          <input name="area_ha" type="number" min="0.01" step="0.01" value={form.area_ha} onChange={set} className={INPUT} />
        </label>
        <label className="text-sm text-gray-700">{t("common.district")}
          <select name="district" value={form.district} onChange={set} className={INPUT}>
            {DISTRICTS.map((d) => <option key={d} value={d}>{districtLabel(d)}</option>)}
          </select>
        </label>
        <label className="text-sm text-gray-700">{t("farmForm.village")}
          <input name="location_name" value={form.location_name} onChange={set} maxLength={150} className={INPUT} />
        </label>
        <label className="text-sm text-gray-700">{t("farmForm.soil")}
          <select name="soil_type" value={form.soil_type} onChange={set} className={INPUT}>
            <option value="">{t("farmForm.notSure")}</option>
            {SOIL_TYPES.map((s) => <option key={s} value={s}>{optionLabel("soil", s)}</option>)}
          </select>
        </label>
      </div>
      <div className="bg-gray-50 rounded-lg p-3 text-sm text-gray-600">
        <p className="mb-2">
          {t("farmForm.location")}: {form.latitude && form.longitude ? `${form.latitude}, ${form.longitude}` : t("farmForm.districtCentre")}
          {form.altitude_m !== "" && ` · ${t("farmForm.aboveSea", { m: Math.round(form.altitude_m) })}`}
        </p>
        <button type="button" onClick={useMyLocation} disabled={locating} className="border border-gray-300 bg-white rounded-lg px-3 py-1.5 text-sm font-medium hover:bg-gray-100">
          {locating ? t("farmForm.locating") : t("farmForm.useLocation")}
        </button>
        <span className="ml-2 text-xs text-gray-400">{t("farmForm.locationHint")}</span>
      </div>
      <div className="flex gap-3">
        <button type="submit" disabled={saving} className="bg-green-700 hover:bg-green-800 disabled:bg-green-400 text-white text-sm font-medium px-4 py-2 rounded-lg">
          {saving ? t("common.saving") : farm ? t("common.saveChanges") : t("farmSwitcher.addFarm")}
        </button>
        {onCancel && <button type="button" onClick={onCancel} className="border border-gray-300 text-sm font-medium px-4 py-2 rounded-lg hover:bg-gray-50">{t("common.cancel")}</button>}
      </div>
    </form>
  );
}
