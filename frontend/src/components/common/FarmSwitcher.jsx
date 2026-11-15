import { useTranslation } from "react-i18next";
import { useFarm } from "../../context/FarmContext";
import { cropLabel } from "../../lib/constants";

// Dropdown in the header. Changing it changes the farm used by every page.
export default function FarmSwitcher() {
  const { t } = useTranslation();
  const { farms, farm, selectFarm } = useFarm();
  if (farms.length === 0) {
    return <a href="/app/farms" className="text-xs font-medium bg-green-700 hover:bg-green-600 px-3 py-2 rounded-lg">{t("farmSwitcher.addFarm")}</a>;
  }
  return (
    <select
      aria-label={t("farmSwitcher.selected")}
      value={farm?.id || ""}
      onChange={(e) => selectFarm(e.target.value)}
      className="bg-green-700 text-white text-xs font-medium rounded-lg px-2 py-2 max-w-[8rem] sm:max-w-[11rem] border-0"
    >
      {farms.map((f) => (
        <option key={f.id} value={f.id}>{f.name} ({cropLabel(f.crop_type)})</option>
      ))}
    </select>
  );
}
