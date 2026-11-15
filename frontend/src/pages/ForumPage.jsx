import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { createPost, listPosts, recommendExperts, searchPosts } from "../api";
import { EmptyState, ErrorState, LoadingState } from "../components/common/StateViews";
import { CROPS, FORUM_CATEGORIES, cropLabel, districtLabel, optionLabel } from "../lib/constants";
import { formatDate } from "../i18n";

const INPUT = "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm";

function PostRow({ p }) {
  const { t } = useTranslation();
  return (
    <Link to={`/app/forum/${p.id}`} className="block bg-white border border-gray-200 hover:border-green-400 rounded-xl p-4 km-lift km-press">
      <div className="flex items-center justify-between gap-2">
        <p className="font-semibold text-gray-800">{p.title}</p>
        <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full shrink-0">{optionLabel("forumCategory", p.category)}</span>
      </div>
      <p className="text-sm text-gray-600 mt-1 line-clamp-2">{p.body}</p>
      <p className="text-xs text-gray-400 mt-2">
        {p.profiles?.name || t("layout.defaultName")}{p.profiles?.district ? `, ${districtLabel(p.profiles.district)}` : ""} · {t("forum.replies", { count: p.reply_count })} · {formatDate(p.created_at)}
        {p.similarity != null && ` · ${t("forum.match", { pct: Math.round(p.similarity * 100) })}`}
      </p>
    </Link>
  );
}

export default function ForumPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [category, setCategory] = useState("");
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");           // submitted search term
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState({ title: "", body: "", category: "question", crop_type: "" });

  const posts = useQuery({ queryKey: ["posts", category], queryFn: () => listPosts({ category: category || undefined }), enabled: !term });
  const found = useQuery({ queryKey: ["post-search", term], queryFn: () => searchPosts(term), enabled: !!term });
  const experts = useQuery({ queryKey: ["experts", term], queryFn: () => recommendExperts(term), enabled: !!term });
  const create = useMutation({
    mutationFn: () => createPost({ ...draft, crop_type: draft.crop_type || null }),
    onSuccess: () => { setComposing(false); setDraft({ title: "", body: "", category: "question", crop_type: "" }); queryClient.invalidateQueries({ queryKey: ["posts"] }); },
  });
  const active = term ? found : posts;
  const list = term ? found.data?.posts : posts.data?.posts;

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">{t("forum.title")}</h1>
          <p className="text-sm text-gray-500 mt-1">{t("forum.subtitle")}</p>
        </div>
        <button onClick={() => setComposing(!composing)} className="bg-green-700 hover:bg-green-800 text-white text-sm font-medium px-4 py-2 rounded-lg shrink-0">{t("forum.newPost")}</button>
      </div>

      {composing && (
        <form onSubmit={(e) => { e.preventDefault(); create.mutate(); }} className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
          <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} required minLength={5} maxLength={200} placeholder={t("forum.titlePlaceholder")} className={INPUT} />
          <textarea value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} required minLength={10} rows={4} placeholder={t("forum.bodyPlaceholder")} className={INPUT} />
          <div className="grid grid-cols-2 gap-3">
            <select value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} className={INPUT}>
              {FORUM_CATEGORIES.map((c) => <option key={c} value={c}>{optionLabel("forumCategory", c)}</option>)}
            </select>
            <select value={draft.crop_type} onChange={(e) => setDraft({ ...draft, crop_type: e.target.value })} className={INPUT}>
              <option value="">{t("forum.anyCrop")}</option>
              {CROPS.map((c) => <option key={c.value} value={c.value}>{cropLabel(c.value)}</option>)}
            </select>
          </div>
          {create.isError && <ErrorState message={create.error.message} />}
          <button disabled={create.isPending} className="bg-green-700 hover:bg-green-800 disabled:opacity-60 text-white text-sm font-medium px-4 py-2 rounded-lg">{create.isPending ? t("forum.posting") : t("forum.post")}</button>
        </form>
      )}

      <form onSubmit={(e) => { e.preventDefault(); setTerm(q.trim().length >= 2 ? q.trim() : ""); }} className="flex gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("forum.searchPlaceholder")} className={INPUT} />
        <button className="border border-gray-300 text-sm font-medium px-4 rounded-lg hover:bg-gray-50">{t("common.search")}</button>
        {term && <button type="button" onClick={() => { setQ(""); setTerm(""); }} className="text-sm underline text-gray-500">{t("common.clear")}</button>}
      </form>

      {!term && (
        <div className="flex gap-2 overflow-x-auto">
          {["", ...FORUM_CATEGORIES].map((c) => (
            <button key={c} onClick={() => setCategory(c)}
              className={`text-sm px-3 py-1.5 rounded-full border shrink-0 ${category === c ? "bg-green-700 text-white border-green-700" : "bg-white text-gray-600 border-gray-300"}`}>
              {c ? optionLabel("forumCategory", c) : t("common.all")}
            </button>
          ))}
        </div>
      )}

      {term && experts.isSuccess && experts.data.experts.length > 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
          <p className="text-sm font-semibold text-blue-900">{t("forum.experts")}</p>
          <ul className="mt-2 space-y-1 text-sm text-blue-900">
            {experts.data.experts.map((e) => <li key={e.id}>{e.name} ({optionLabel("role", e.role)}{e.district ? `, ${districtLabel(e.district)}` : ""}): {e.expertise}</li>)}
          </ul>
        </div>
      )}

      {active.isLoading && <LoadingState />}
      {active.isError && <ErrorState message={active.error.message} onRetry={active.refetch} />}
      {active.isSuccess && list.length === 0 && <EmptyState title={term ? t("forum.noMatch") : t("forum.noPosts")} hint={term ? t("forum.noMatchHint") : t("forum.noPostsHint")} />}
      {active.isSuccess && list.map((p) => <PostRow key={p.id} p={p} />)}
    </div>
  );
}
