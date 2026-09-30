import { useState } from "react";
import { getAdvisory } from "../api";
import AdvisoryForm from "../components/AdvisoryForm";
import AdvisoryResults from "../components/AdvisoryResults";

export default function CropRecommendationPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [advisories, setAdvisories] = useState(null);

  const handleSubmit = async (form) => {
    setLoading(true);
    setError(null);
    setAdvisories(null);

    try {
      const res = await getAdvisory({
        soil_type: form.soil_type,
        rainfall: form.rainfall,
        altitude: form.altitude,
      });
      setAdvisories(res.advisories);
    } catch (err) {
      console.error(err);
      setError(
        err.response?.data?.detail ||
          err.message ||
          "Something went wrong. Is the backend running?"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Crop Recommendation</h1>
        <p className="text-sm text-gray-500 mt-1">
          Enter your land parameters to find the best plantation crops for your area.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Form */}
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-6">
            <AdvisoryForm onSubmit={handleSubmit} loading={loading} />
          </div>
        </div>

        {/* Results */}
        <div className="lg:col-span-7 space-y-6">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm">
              <strong>Error:</strong> {error}
            </div>
          )}

          {!advisories && !loading && !error && (
            <div className="bg-white rounded-2xl shadow p-10 text-center">
              <p className="text-5xl mb-4">🌾</p>
              <h2 className="text-lg font-semibold text-gray-700 mb-2">
                No recommendations yet
              </h2>
              <p className="text-gray-500 text-sm max-w-sm mx-auto">
                Fill in your soil type, rainfall, and altitude to see which
                plantation crops are best suited for your land.
              </p>
            </div>
          )}

          {loading && (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="bg-white rounded-xl shadow p-5 animate-pulse">
                  <div className="h-4 bg-gray-200 rounded w-1/3 mb-3" />
                  <div className="h-2 bg-gray-200 rounded w-full mb-2" />
                  <div className="h-2 bg-gray-200 rounded w-2/3" />
                </div>
              ))}
            </div>
          )}

          {advisories && <AdvisoryResults advisories={advisories} />}
        </div>
      </div>
    </>
  );
}
