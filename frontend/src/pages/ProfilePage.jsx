import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import { createNtfyTopic, updateMe } from "../api";
import { ErrorState } from "../components/common/StateViews";
import { useAuth } from "../context/AuthContext";
import { DISTRICTS, FARMER_CATEGORIES, districtLabel, optionLabel } from "../lib/constants";
import LanguageToggle from "../components/common/LanguageToggle";

const INPUT = "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm";

export default function ProfilePage() {
  const { t } = useTranslation();
  const { profile, refreshProfile } = useAuth();
  const [form, setForm] = useState(() => ({
    name: profile?.name || "", phone: profile?.phone || "", region: profile?.region || "",
    district: profile?.district || "", farmer_category: profile?.farmer_category || "", expertise: profile?.expertise || "",
  }));
  const [saved, setSaved] = useState(false);
  const set = (e) => { setSaved(false); setForm({ ...form, [e.target.name]: e.target.value }); };

  const save = useMutation({
    mutationFn: () => updateMe(Object.fromEntries(Object.entries(form).filter(([, v]) => v !== ""))),
    onSuccess: async () => { await refreshProfile(); setSaved(true); },
  });
  const topic = useMutation({ mutationFn: createNtfyTopic, onSuccess: () => refreshProfile() });

  const ntfyTopic = topic.data?.topic || profile?.ntfy_topic;
  const subscribeUrl = topic.data?.subscribe_url;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">{t("profile.title")}</h1>
        <p className="text-sm text-gray-500 mt-1">{profile?.email} · {optionLabel("role", profile?.role)}</p>
      </div>

      <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="bg-white border border-gray-200 rounded-xl p-5 space-y-4">
        <label className="block text-sm font-medium text-gray-700">{t("profile.name")}
          <input name="name" value={form.name} onChange={set} required maxLength={100} className={`${INPUT} mt-1`} />
        </label>
        <label className="block text-sm font-medium text-gray-700">{t("profile.phone")}
          <input name="phone" value={form.phone} onChange={set} maxLength={20} className={`${INPUT} mt-1`} />
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block text-sm font-medium text-gray-700">{t("common.district")}
            <select name="district" value={form.district} onChange={set} className={`${INPUT} mt-1`}>
              <option value="">{t("profile.notSet")}</option>
              {DISTRICTS.map((d) => <option key={d} value={d}>{districtLabel(d)}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium text-gray-700">{t("cropForm.category")}
            <select name="farmer_category" value={form.farmer_category} onChange={set} className={`${INPUT} mt-1`}>
              <option value="">{t("profile.notSet")}</option>
              {FARMER_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{optionLabel("farmerCategoryLong", c.value)}</option>)}
            </select>
          </label>
        </div>
        <label className="block text-sm font-medium text-gray-700">{t("profile.region")}
          <input name="region" value={form.region} onChange={set} maxLength={100} className={`${INPUT} mt-1`} />
        </label>
        <label className="block text-sm font-medium text-gray-700">{t("profile.expertise")}
          <textarea name="expertise" value={form.expertise} onChange={set} rows={3} maxLength={1000} className={`${INPUT} mt-1`}
            placeholder={t("profile.expertisePlaceholder")} />
        </label>
        {save.isError && <ErrorState message={save.error.message} />}
        {saved && <p className="text-sm text-green-700">{t("profile.saved")}</p>}
        <button disabled={save.isPending} className="bg-green-700 hover:bg-green-800 disabled:opacity-60 text-white text-sm font-medium px-5 py-2 rounded-lg">
          {save.isPending ? t("common.saving") : t("common.saveChanges")}
        </button>
      </form>

      <div className="bg-white border border-gray-200 rounded-xl p-5 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold text-gray-800">{t("language.title")}</h2>
          <p className="text-sm text-gray-500">{t("language.hint")}</p>
        </div>
        <div className="bg-green-800 rounded-lg p-0.5 shrink-0"><LanguageToggle /></div>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
        <h2 className="font-semibold text-gray-800">{t("profile.ntfyTitle")}</h2>
        <p className="text-sm text-gray-500">{t("profile.ntfyHint")}</p>
        {ntfyTopic && <p className="text-sm">{t("profile.topic")}: <code className="bg-gray-100 px-2 py-0.5 rounded">{ntfyTopic}</code></p>}
        {subscribeUrl && <p className="text-xs text-gray-500 break-all">{t("profile.subscribeUrl")}: {subscribeUrl}</p>}
        {topic.isError && <ErrorState message={topic.error.message} />}
        <button onClick={() => topic.mutate()} disabled={topic.isPending}
          className="border border-gray-300 text-sm font-medium px-4 py-2 rounded-lg hover:bg-gray-50 disabled:opacity-60">
          {ntfyTopic ? t("profile.newTopic") : t("profile.createTopic")}
        </button>
      </div>
    </div>
  );
}
