import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { addReply, deletePost, getPost } from "../api";
import { ErrorState, LoadingState } from "../components/common/StateViews";
import { useAuth } from "../context/AuthContext";
import { optionLabel } from "../lib/constants";
import { formatDateTime } from "../i18n";

export default function ForumPostPage() {
  const { t } = useTranslation();
  const { postId } = useParams();
  const { session, role } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [body, setBody] = useState("");
  const query = useQuery({ queryKey: ["post", postId], queryFn: () => getPost(postId) });
  const reply = useMutation({
    mutationFn: () => addReply(postId, body),
    onSuccess: () => { setBody(""); queryClient.invalidateQueries({ queryKey: ["post", postId] }); },
  });
  const remove = useMutation({
    mutationFn: () => deletePost(postId),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["posts"] }); navigate("/app/forum"); },
  });

  if (query.isLoading) return <LoadingState />;
  if (query.isError) return <ErrorState message={query.error.message} onRetry={query.refetch} />;
  const { post, replies } = query.data;
  const canDelete = post.user_id === session?.user?.id || role === "admin";

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <Link to="/app/forum" className="text-sm text-green-700 hover:underline">{t("forum.back")}</Link>
      <div className="bg-white border border-gray-200 rounded-xl p-5">
        <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">{optionLabel("forumCategory", post.category)}</span>
        <h1 className="text-xl font-bold text-gray-800 mt-2">{post.title}</h1>
        <p className="text-xs text-gray-400 mt-1">{post.profiles?.name || t("layout.defaultName")} · {formatDateTime(post.created_at)}</p>
        <p className="text-sm text-gray-700 mt-3 whitespace-pre-wrap">{post.body}</p>
        {canDelete && (
          <button onClick={() => window.confirm(t("forum.confirmDelete")) && remove.mutate()} className="mt-3 text-sm text-red-700 underline">{t("forum.deletePost")}</button>
        )}
        {remove.isError && <ErrorState message={remove.error.message} />}
      </div>

      <h2 className="font-semibold text-gray-800">{t("forum.replies", { count: replies.length })}</h2>
      {replies.map((r) => (
        <div key={r.id} className={`border rounded-xl p-4 ${r.is_expert_answer ? "bg-green-50 border-green-300" : "bg-white border-gray-200"}`}>
          <p className="text-xs text-gray-500">
            {r.profiles?.name || t("layout.defaultName")}
            {r.is_expert_answer && <span className="ml-2 bg-green-700 text-white px-2 py-0.5 rounded-full">{t("forum.officerAnswer")}</span>}
            <span className="ml-2 text-gray-400">{formatDateTime(r.created_at)}</span>
          </p>
          <p className="text-sm text-gray-700 mt-2 whitespace-pre-wrap">{r.body}</p>
        </div>
      ))}

      <form onSubmit={(e) => { e.preventDefault(); reply.mutate(); }} className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
        <textarea value={body} onChange={(e) => setBody(e.target.value)} required minLength={2} rows={3} placeholder={t("forum.replyPlaceholder")}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        {reply.isError && <ErrorState message={reply.error.message} />}
        <button disabled={reply.isPending} className="bg-green-700 hover:bg-green-800 disabled:opacity-60 text-white text-sm font-medium px-4 py-2 rounded-lg">{reply.isPending ? t("forum.sending") : t("forum.reply")}</button>
      </form>
    </div>
  );
}
