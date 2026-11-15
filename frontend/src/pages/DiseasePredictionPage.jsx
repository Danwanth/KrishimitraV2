import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { predictDisease } from "../api";
import DiseaseResult from "../components/DiseaseResult";
import { ErrorState } from "../components/common/StateViews";
import { useFarm } from "../context/FarmContext";
import { cropLabel } from "../lib/constants";

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

export default function DiseasePredictionPage() {
  const { t } = useTranslation();
  const { farm } = useFarm();
  const queryClient = useQueryClient();
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [fileError, setFileError] = useState("");

  const predict = useMutation({
    mutationFn: () => predictDisease(file, farm?.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["disease-reports"] }),
  });

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const choose = (e) => {
    const picked = e.target.files?.[0];
    predict.reset();
    setFileError("");
    if (!picked) return;
    if (!TYPES.includes(picked.type)) { setFileError(t("disease.errType")); return; }
    if (picked.size > MAX_BYTES) { setFileError(t("disease.errSize")); return; }
    setFile(picked);
    setPreview(URL.createObjectURL(picked));
  };

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex items-start justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">{t("nav.disease")}</h1>
          <p className="text-sm text-gray-500 mt-1">
            {farm ? t("disease.subtitleFarm", { name: farm.name, crop: cropLabel(farm.crop_type) }) : t("disease.subtitleNoFarm")}
          </p>
        </div>
        {farm && <Link to="/app/disease/history" className="border border-gray-300 text-sm font-medium px-3 py-2 rounded-lg hover:bg-gray-50 shrink-0">{t("disease.history")}</Link>}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4 self-start">
          <label className="block border-2 border-dashed border-gray-300 rounded-xl p-6 text-center cursor-pointer hover:border-green-500">
            {preview ? <img src={preview} alt={t("disease.selectedLeaf")} className="max-h-72 mx-auto rounded-lg" /> : (
              <span className="text-sm text-gray-500">{t("disease.tapToChoose")}<br /><span className="text-xs text-gray-400">{t("disease.fileHint")}</span></span>
            )}
            <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={choose} className="hidden" />
          </label>
          {fileError && <p className="text-sm text-red-600">{fileError}</p>}
          <ul className="text-xs text-gray-500 list-disc pl-5 space-y-1">
            <li>{t("disease.tip1")}</li>
            <li>{t("disease.tip2")}</li>
          </ul>
          <button onClick={() => predict.mutate()} disabled={!file || predict.isPending}
            className="w-full bg-green-700 hover:bg-green-800 disabled:bg-gray-300 text-white font-medium rounded-lg px-4 py-2.5">
            {predict.isPending ? t("disease.checking") : t("disease.check")}
          </button>
        </div>

        <div>
          {predict.isError && <ErrorState message={predict.error.message} onRetry={() => predict.mutate()} />}
          {predict.isSuccess && <DiseaseResult result={predict.data} />}
          {predict.isIdle && (
            <div className="bg-white border border-gray-200 rounded-xl p-10 text-center text-sm text-gray-500">
              {t("disease.placeholder")}
            </div>
          )}
          {predict.isPending && <div className="bg-white border border-gray-200 rounded-xl p-10 text-center text-sm text-gray-500 animate-pulse">{t("disease.analysing")}</div>}
        </div>
      </div>
    </div>
  );
}
