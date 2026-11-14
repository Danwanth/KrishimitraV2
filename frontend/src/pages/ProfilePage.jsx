import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { createNtfyTopic, updateMe } from "../api";
import { ErrorState } from "../components/common/StateViews";
import { useAuth } from "../context/AuthContext";
import { DISTRICTS, FARMER_CATEGORIES, titleCase } from "../lib/constants";

const INPUT = "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm";

export default function ProfilePage() {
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
        <h1 className="text-2xl font-bold text-gray-800">My profile</h1>
        <p className="text-sm text-gray-500 mt-1">{profile?.email} · {titleCase(profile?.role)}</p>
      </div>

      <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="bg-white border border-gray-200 rounded-xl p-5 space-y-4">
        <label className="block text-sm font-medium text-gray-700">Name
          <input name="name" value={form.name} onChange={set} required maxLength={100} className={`${INPUT} mt-1`} />
        </label>
        <label className="block text-sm font-medium text-gray-700">Phone
          <input name="phone" value={form.phone} onChange={set} maxLength={20} className={`${INPUT} mt-1`} />
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block text-sm font-medium text-gray-700">District
            <select name="district" value={form.district} onChange={set} className={`${INPUT} mt-1`}>
              <option value="">Not set</option>
              {DISTRICTS.map((d) => <option key={d}>{d}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium text-gray-700">Farmer category
            <select name="farmer_category" value={form.farmer_category} onChange={set} className={`${INPUT} mt-1`}>
              <option value="">Not set</option>
              {FARMER_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </label>
        </div>
        <label className="block text-sm font-medium text-gray-700">Region / village
          <input name="region" value={form.region} onChange={set} maxLength={100} className={`${INPUT} mt-1`} />
        </label>
        <label className="block text-sm font-medium text-gray-700">Expertise (shown to farmers asking in the forum)
          <textarea name="expertise" value={form.expertise} onChange={set} rows={3} maxLength={1000} className={`${INPUT} mt-1`}
            placeholder="For example: rubber tapping, leaf disease, pepper wilt" />
        </label>
        {save.isError && <ErrorState message={save.error.message} />}
        {saved && <p className="text-sm text-green-700">Saved.</p>}
        <button disabled={save.isPending} className="bg-green-700 hover:bg-green-800 disabled:opacity-60 text-white text-sm font-medium px-5 py-2 rounded-lg">
          {save.isPending ? "Saving..." : "Save changes"}
        </button>
      </form>

      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
        <h2 className="font-semibold text-gray-800">Phone alerts (ntfy)</h2>
        <p className="text-sm text-gray-500">Get risk and wildlife alerts as phone notifications. Create a private topic, then subscribe to it in the free ntfy app.</p>
        {ntfyTopic && <p className="text-sm">Topic: <code className="bg-gray-100 px-2 py-0.5 rounded">{ntfyTopic}</code></p>}
        {subscribeUrl && <p className="text-xs text-gray-500 break-all">Subscribe URL: {subscribeUrl}</p>}
        {topic.isError && <ErrorState message={topic.error.message} />}
        <button onClick={() => topic.mutate()} disabled={topic.isPending}
          className="border border-gray-300 text-sm font-medium px-4 py-2 rounded-lg hover:bg-gray-50 disabled:opacity-60">
          {ntfyTopic ? "Create a new topic" : "Create my topic"}
        </button>
      </div>
    </div>
  );
}
