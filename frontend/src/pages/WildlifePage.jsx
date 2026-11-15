import { useTranslation } from "react-i18next";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { acknowledgeEvent, listCameras, listWildlifeEvents } from "../api";
import { EmptyState, ErrorState, LoadingState } from "../components/common/StateViews";
import { useFarm } from "../context/FarmContext";
import { ANIMALS, optionLabel } from "../lib/constants";
import { formatDateTime } from "../i18n";

const animalLabel = (v) => optionLabel("animals", v);
const DANGEROUS = ["elephant", "wild_boar"];
const STATUS_STYLES = { active: "bg-green-100 text-green-800", offline: "bg-red-100 text-red-800", inactive: "bg-gray-100 text-gray-600" };

export default function WildlifePage() {
  const { t } = useTranslation();
  const { farm } = useFarm();
  const queryClient = useQueryClient();
  const [animal, setAnimal] = useState("");
  const cameras = useQuery({ queryKey: ["cameras", farm.id], queryFn: () => listCameras(farm.id) });
  const events = useQuery({
    queryKey: ["wildlife-events", farm.id, animal],
    queryFn: () => listWildlifeEvents(farm.id, animal || undefined),
    refetchInterval: 30000,                                   // history refreshes by itself every 30 s
  });
  const acknowledge = useMutation({
    mutationFn: acknowledgeEvent,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["wildlife-events", farm.id] }),
  });

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">{t("nav.wildlife")}</h1>
          <p className="text-sm text-gray-500 mt-1">{t("wildlife.subtitle", { name: farm.name })}</p>
        </div>
        <Link to="/app/wildlife/cameras" className="bg-green-700 hover:bg-green-800 text-white text-sm font-medium px-4 py-2 rounded-lg shrink-0">{t("wildlife.cameras")}</Link>
      </div>

      {cameras.isSuccess && (
        <div className="flex flex-wrap gap-2">
          {cameras.data.cameras.length === 0 && <p className="text-sm text-gray-500">{t("wildlife.noCamera")}</p>}
          {cameras.data.cameras.map((c) => (
            <span key={c.id} className={`text-xs font-medium px-3 py-1 rounded-full ${STATUS_STYLES[c.status]}`}>{c.name}: {optionLabel("cameraStatus", c.status)}</span>
          ))}
        </div>
      )}

      <div className="flex gap-2 overflow-x-auto">
        {[{ value: "" }, ...ANIMALS].map((a) => (
          <button key={a.value} onClick={() => setAnimal(a.value)}
            className={`text-sm px-3 py-1.5 rounded-full border shrink-0 ${animal === a.value ? "bg-green-700 text-white border-green-700" : "bg-white text-gray-600 border-gray-300"}`}>
            {a.value ? animalLabel(a.value) : t("wildlife.allAnimals")}
          </button>
        ))}
      </div>

      {events.isLoading && <LoadingState label={t("wildlife.loading")} />}
      {events.isError && <ErrorState message={events.error.message} onRetry={events.refetch} />}
      {events.isSuccess && events.data.events.length === 0 && (
        <EmptyState title={t("home.noAnimals")} hint={t("wildlife.emptyHint")} />
      )}
      {events.isSuccess && events.data.events.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {events.data.events.map((e) => (
            <div key={e.id} className={`bg-white border rounded-xl overflow-hidden ${!e.acknowledged && DANGEROUS.includes(e.animal) ? "border-red-400" : "border-gray-200"}`}>
              {e.image_url ? <img src={e.image_url} alt={t("wildlife.snapshotOf", { animal: animalLabel(e.animal) })} loading="lazy" className="w-full h-44 object-cover bg-gray-100" />
                : <div className="w-full h-44 bg-gray-100 flex items-center justify-center text-xs text-gray-400">{t("wildlife.noSnapshot")}</div>}
              <div className="p-4">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-gray-800">{animalLabel(e.animal)}</p>
                  <span className="text-xs text-gray-500">{Math.round(e.confidence * 100)}% · {t("wildlife.frames", { count: e.frames_confirmed })}</span>
                </div>
                <p className="text-xs text-gray-500 mt-1">{formatDateTime(e.detected_at)} · {e.cameras?.name || t("wildlife.camera")}</p>
                {e.acknowledged ? <p className="text-xs text-green-700 mt-3">{t("wildlife.seen")}</p> : (
                  <button onClick={() => acknowledge.mutate(e.id)} disabled={acknowledge.isPending}
                    className="mt-3 w-full border border-gray-300 text-sm font-medium py-1.5 rounded-lg hover:bg-gray-50">{t("wildlife.markSeen")}</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
