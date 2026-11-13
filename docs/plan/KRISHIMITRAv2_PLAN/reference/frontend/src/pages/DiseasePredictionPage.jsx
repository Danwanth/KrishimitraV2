import { useEffect, useState } from "react";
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
    if (!TYPES.includes(picked.type)) { setFileError("Choose a JPG, PNG or WEBP photo."); return; }
    if (picked.size > MAX_BYTES) { setFileError("The photo is larger than 5 MB. Choose a smaller one."); return; }
    setFile(picked);
    setPreview(URL.createObjectURL(picked));
  };

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex items-start justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Disease Detection</h1>
          <p className="text-sm text-gray-500 mt-1">
            {farm ? `Photograph one affected leaf from ${farm.name} (${cropLabel(farm.crop_type)}).` : "Photograph one affected leaf. Add a farm to save results and reach an officer."}
          </p>
        </div>
        {farm && <Link to="/app/disease/history" className="border border-gray-300 text-sm font-medium px-3 py-2 rounded-lg hover:bg-gray-50 shrink-0">History</Link>}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4 self-start">
          <label className="block border-2 border-dashed border-gray-300 rounded-xl p-6 text-center cursor-pointer hover:border-green-500">
            {preview ? <img src={preview} alt="Selected leaf" className="max-h-72 mx-auto rounded-lg" /> : (
              <span className="text-sm text-gray-500">Tap to take a photo or choose one<br /><span className="text-xs text-gray-400">JPG, PNG or WEBP, up to 5 MB</span></span>
            )}
            <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={choose} className="hidden" />
          </label>
          {fileError && <p className="text-sm text-red-600">{fileError}</p>}
          <ul className="text-xs text-gray-500 list-disc pl-5 space-y-1">
            <li>One leaf, filling most of the picture, in daylight.</li>
            <li>Hold the phone steady; avoid shadows and blur.</li>
          </ul>
          <button onClick={() => predict.mutate()} disabled={!file || predict.isPending}
            className="w-full bg-green-700 hover:bg-green-800 disabled:bg-gray-300 text-white font-medium rounded-lg px-4 py-2.5">
            {predict.isPending ? "Checking the leaf..." : "Check this leaf"}
          </button>
        </div>

        <div>
          {predict.isError && <ErrorState message={predict.error.message} onRetry={() => predict.mutate()} />}
          {predict.isSuccess && <DiseaseResult result={predict.data} />}
          {predict.isIdle && (
            <div className="bg-white border border-gray-200 rounded-xl p-10 text-center text-sm text-gray-500">
              The diagnosis, confidence and treatment advice appear here.
            </div>
          )}
          {predict.isPending && <div className="bg-white border border-gray-200 rounded-xl p-10 text-center text-sm text-gray-500 animate-pulse">Analysing the photo...</div>}
        </div>
      </div>
    </div>
  );
}
