import { useState } from "react";
import { useTranslation } from "react-i18next";
import { optionLabel } from "../lib/constants";
import { formatDateTime } from "../i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { deleteCamera, listCameras, registerCamera, rotateCameraKey } from "../api";
import { EmptyState, ErrorState, LoadingState } from "../components/common/StateViews";
import { useFarm } from "../context/FarmContext";

const INPUT = "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm";

export default function CamerasPage() {
  const { t } = useTranslation();
  const { farm } = useFarm();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [streamUrl, setStreamUrl] = useState("");
  const [shownKey, setShownKey] = useState(null);          // { name, api_key }: shown once
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["cameras", farm.id] });

  const query = useQuery({ queryKey: ["cameras", farm.id], queryFn: () => listCameras(farm.id) });
  const add = useMutation({
    mutationFn: () => registerCamera({ farm_id: farm.id, name, stream_url: streamUrl || null }),
    onSuccess: (data) => { setShownKey({ name: data.camera.name, api_key: data.api_key }); setName(""); setStreamUrl(""); refresh(); },
  });
  const rotate = useMutation({
    mutationFn: (c) => rotateCameraKey(c.id).then((d) => ({ name: c.name, api_key: d.api_key })),
    onSuccess: setShownKey,
  });
  const remove = useMutation({ mutationFn: deleteCamera, onSuccess: refresh });

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <Link to="/app/wildlife" className="text-sm text-green-700 hover:underline">{t("cameras.back")}</Link>
        <h1 className="text-2xl font-bold text-gray-800 mt-1">{t("wildlife.cameras")}</h1>
        <p className="text-sm text-gray-500 mt-1">{t("cameras.subtitle", { name: farm.name })}</p>
      </div>

      {shownKey && (
        <div className="bg-yellow-50 border border-yellow-300 rounded-xl p-4 text-sm">
          <p className="font-semibold text-yellow-900">{t("cameras.keyOnce", { name: shownKey.name })}</p>
          <code className="block mt-2 bg-white border border-yellow-200 rounded p-2 break-all select-all">{shownKey.api_key}</code>
          <button onClick={() => setShownKey(null)} className="mt-2 underline text-yellow-900">{t("cameras.copied")}</button>
        </div>
      )}

      <form onSubmit={(e) => { e.preventDefault(); add.mutate(); }} className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
        <h2 className="font-semibold text-gray-800">{t("cameras.addTitle")}</h2>
        <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} placeholder={t("cameras.namePlaceholder")} className={INPUT} />
        <input value={streamUrl} onChange={(e) => setStreamUrl(e.target.value)} maxLength={500} placeholder={t("cameras.streamPlaceholder")} className={INPUT} />
        {add.isError && <ErrorState message={add.error.message} />}
        <button disabled={add.isPending} className="bg-green-700 hover:bg-green-800 disabled:opacity-60 text-white text-sm font-medium px-4 py-2 rounded-lg">
          {add.isPending ? t("cameras.adding") : t("cameras.add")}
        </button>
      </form>

      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState message={query.error.message} onRetry={query.refetch} />}
      {query.isSuccess && query.data.cameras.length === 0 && <EmptyState title={t("cameras.empty")} />}
      {query.isSuccess && query.data.cameras.map((c) => (
        <div key={c.id} className="bg-white border border-gray-200 rounded-xl p-4 flex items-center justify-between gap-3">
          <div>
            <p className="font-semibold text-gray-800">{c.name}</p>
            <p className="text-xs text-gray-500">{optionLabel("cameraStatus", c.status)} · {c.last_seen_at ? t("cameras.lastSeen", { time: formatDateTime(c.last_seen_at) }) : t("cameras.never")}</p>
          </div>
          <div className="flex gap-2 shrink-0">
            <button onClick={() => window.confirm(t("cameras.confirmRotate")) && rotate.mutate(c)}
              className="border border-gray-300 text-sm px-3 py-1.5 rounded-lg hover:bg-gray-50">{t("cameras.newKey")}</button>
            <button onClick={() => window.confirm(t("cameras.confirmDelete", { name: c.name })) && remove.mutate(c.id)}
              className="border border-red-300 text-red-700 text-sm px-3 py-1.5 rounded-lg hover:bg-red-50">{t("common.delete")}</button>
          </div>
        </div>
      ))}
      {(rotate.isError || remove.isError) && <ErrorState message={(rotate.error || remove.error).message} />}
    </div>
  );
}
