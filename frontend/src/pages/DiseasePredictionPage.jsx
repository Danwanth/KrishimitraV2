import { useState } from "react";

const API_URL = "http://127.0.0.1:8000";

// ============================================================
// DISEASE CLASS MAPPING
// ============================================================

const DISEASE_NAMES = {
  1: "Bacterial spot",
  2: "Early blight",
  3: "Late blight",
  4: "Leaf Mold",
  5: "Septoria leaf spot",
  6: "Spider mites Two-spotted spider mite",
  7: "Target Spot",
  8: "Tomato mosaic virus",
  9: "Tomato Yellow Leaf Curl Virus",
  10: "Healthy",
};


// ============================================================
// GET DISEASE NAME FROM CLASS
// ============================================================

const getDiseaseName = (classValue) => {
  if (!classValue) {
    return "Unknown";
  }

  // If backend gives class_index directly
  if (typeof classValue === "number") {
    return DISEASE_NAMES[classValue + 1] || `Class ${classValue + 1}`;
  }

  // If backend gives "Class 1", "Class 2", etc.
  const match = String(classValue).match(/Class\s*(\d+)/i);

  if (match) {
    const classNumber = Number(match[1]);

    return (
      DISEASE_NAMES[classNumber] ||
      `Class ${classNumber}`
    );
  }

  // If backend already returns a disease name
  return classValue;
};


export default function DiseasePredictionPage() {

  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);

  const [prediction, setPrediction] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");


  // ==========================================================
  // FILE SELECTION
  // ==========================================================

  const handleFileChange = (event) => {

    const selectedFile = event.target.files?.[0];

    if (!selectedFile) return;

    setFile(selectedFile);

    setPreview(
      URL.createObjectURL(selectedFile)
    );

    // Clear previous result
    setPrediction(null);
    setError("");
  };


  // ==========================================================
  // PREDICT DISEASE
  // ==========================================================

  const handlePredict = async () => {

    if (!file) return;

    setLoading(true);
    setError("");
    setPrediction(null);

    try {

      const formData = new FormData();

      formData.append("file", file);


      const response = await fetch(
        `${API_URL}/api/disease/predict`,
        {
          method: "POST",
          body: formData,
        }
      );


      const data = await response.json();


      if (!response.ok) {

        throw new Error(
          data.detail ||
          "Disease prediction failed."
        );
      }


      setPrediction(data);

    } catch (err) {

      console.error(
        "Prediction error:",
        err
      );

      setError(
        err.message ||
        "Unable to connect to the disease prediction server."
      );

    } finally {

      setLoading(false);
    }
  };


  // ==========================================================
  // REMOVE IMAGE
  // ==========================================================

  const handleRemove = () => {

    setFile(null);
    setPreview(null);
    setPrediction(null);
    setError("");
  };


  // ==========================================================
  // PAGE
  // ==========================================================

  return (

    <div className="max-w-6xl mx-auto">

      {/* ==================================================== */}
      {/* PAGE HEADER */}
      {/* ==================================================== */}

      <div className="mb-6">

        <h1 className="text-2xl font-bold text-gray-800">
          Disease Prediction
        </h1>

        <p className="text-sm text-gray-500 mt-1">
          Upload a leaf or fruit image to identify possible
          tomato diseases.
        </p>

      </div>


      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">


        {/* ================================================== */}
        {/* UPLOAD SECTION */}
        {/* ================================================== */}

        <div className="bg-white border border-gray-200 rounded-xl p-6">

          <h2 className="text-lg font-semibold text-gray-800">
            Upload Image
          </h2>

          <p className="text-sm text-gray-500 mt-1 mb-5">
            Upload a clear image of the affected leaf or fruit.
          </p>


          {/* ================================================= */}
          {/* NO IMAGE */}
          {/* ================================================= */}

          {!preview ? (

            <label
              htmlFor="disease-image"
              className="block cursor-pointer"
            >

              <div className="border-2 border-dashed border-gray-300 rounded-xl p-10 text-center hover:border-green-500 hover:bg-green-50 transition">

                <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-green-100 flex items-center justify-center">

                  <svg
                    className="w-7 h-7 text-green-700"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >

                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.8}
                      d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-8h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                    />

                  </svg>

                </div>


                <p className="text-sm font-medium text-gray-700">
                  Click to upload an image
                </p>


                <p className="text-xs text-gray-400 mt-2">
                  JPG, JPEG, PNG or WEBP
                </p>


                <p className="text-xs text-gray-400 mt-1">
                  Maximum size: 10 MB
                </p>

              </div>


              <input
                id="disease-image"
                type="file"
                accept="image/jpeg,image/jpg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />

            </label>

          ) : (

            /* ================================================= */
            /* IMAGE PREVIEW */
            /* ================================================= */

            <div>

              <div className="rounded-xl overflow-hidden bg-gray-100 border border-gray-200">

                <img
                  src={preview}
                  alt="Uploaded leaf"
                  className="w-full h-80 object-contain"
                />

              </div>


              <div className="mt-3">

                <p className="text-sm font-medium text-gray-700 truncate">
                  {file.name}
                </p>


                <button
                  type="button"
                  onClick={handleRemove}
                  className="text-sm text-red-600 hover:text-red-700 mt-2"
                >
                  Remove image
                </button>

              </div>

            </div>

          )}


          {/* ================================================= */}
          {/* PREDICT BUTTON */}
          {/* ================================================= */}

          <button
            type="button"
            onClick={handlePredict}
            disabled={!file || loading}
            className="w-full mt-5 bg-green-700 hover:bg-green-800 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-medium py-3 rounded-lg transition"
          >

            {loading ? (

              <span className="flex items-center justify-center gap-2">

                <svg
                  className="animate-spin h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                >

                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />

                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                  />

                </svg>

                Analyzing Image...

              </span>

            ) : (

              "Predict Disease"

            )}

          </button>


          {/* ================================================= */}
          {/* ERROR */}
          {/* ================================================= */}

          {error && (

            <div className="mt-4 bg-red-50 border border-red-200 rounded-lg p-3">

              <p className="text-sm text-red-700">
                {error}
              </p>

            </div>

          )}

        </div>


        {/* ================================================== */}
        {/* RESULT SECTION */}
        {/* ================================================== */}

        <div className="bg-white border border-gray-200 rounded-xl p-6">

          <h2 className="text-lg font-semibold text-gray-800">
            Prediction Result
          </h2>

          <p className="text-sm text-gray-500 mt-1">
            The model prediction will appear here.
          </p>


          {/* ================================================= */}
          {/* NO RESULT */}
          {/* ================================================= */}

          {!prediction && !loading && (

            <div className="min-h-[400px] flex items-center justify-center">

              <div className="text-center">

                <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-gray-100 flex items-center justify-center">

                  <svg
                    className="w-7 h-7 text-gray-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >

                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.8}
                      d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 00.707.293l4.414 4.414A1 1 0 0118 8.414V19a2 2 0 01-2 2z"
                    />

                  </svg>

                </div>


                <h3 className="text-sm font-semibold text-gray-700">
                  No prediction yet
                </h3>


                <p className="text-sm text-gray-500 mt-1">
                  Upload an image and click Predict Disease.
                </p>

              </div>

            </div>

          )}


          {/* ================================================= */}
          {/* LOADING */}
          {/* ================================================= */}

          {loading && (

            <div className="min-h-[400px] flex items-center justify-center">

              <div className="text-center">

                <div className="w-10 h-10 border-4 border-gray-200 border-t-green-700 rounded-full animate-spin mx-auto" />


                <p className="text-sm font-medium text-gray-700 mt-4">
                  Analyzing image...
                </p>


                <p className="text-xs text-gray-400 mt-1">
                  Please wait while the model processes the image.
                </p>

              </div>

            </div>

          )}


          {/* ================================================= */}
          {/* RESULT */}
          {/* ================================================= */}

          {prediction && !loading && (

            <div className="mt-6">


              {/* ================================================= */}
              {/* MAIN RESULT */}
              {/* ================================================= */}

              <div className="bg-green-50 border border-green-200 rounded-xl p-5">

                <p className="text-xs font-semibold uppercase tracking-wider text-green-700">
                  Predicted Disease
                </p>


                <h3 className="text-2xl font-bold text-gray-800 mt-2">

                  {getDiseaseName(
                    prediction.class_index
                  )}

                </h3>


                <div className="mt-4">

                  <div className="flex justify-between text-sm mb-2">

                    <span className="text-gray-600">
                      Confidence
                    </span>


                    <span className="font-semibold text-green-700">
                      {prediction.confidence}%
                    </span>

                  </div>


                  <div className="w-full bg-green-100 rounded-full h-2">

                    <div
                      className="bg-green-600 h-2 rounded-full transition-all"
                      style={{
                        width: `${prediction.confidence}%`,
                      }}
                    />

                  </div>

                </div>

              </div>


              {/* ================================================= */}
              {/* TOP PREDICTIONS */}
              {/* ================================================= */}

              {prediction.top_predictions &&
                prediction.top_predictions.length > 0 && (

                  <div className="mt-6">

                    <h3 className="text-sm font-semibold text-gray-800 mb-3">
                      Other Possible Predictions
                    </h3>


                    <div className="space-y-3">

                      {prediction.top_predictions.map(
                        (item, index) => (

                          <div
                            key={index}
                            className="border border-gray-200 rounded-lg p-3"
                          >

                            <div className="flex justify-between items-center">

                              <span className="text-sm font-medium text-gray-700">

                                {getDiseaseName(
                                  item.class_name
                                )}

                              </span>


                              <span className="text-sm font-semibold text-gray-600">
                                {item.confidence}%
                              </span>

                            </div>


                            <div className="w-full bg-gray-100 rounded-full h-1.5 mt-2">

                              <div
                                className="bg-gray-500 h-1.5 rounded-full"
                                style={{
                                  width: `${item.confidence}%`,
                                }}
                              />

                            </div>

                          </div>

                        )
                      )}

                    </div>

                  </div>

                )}


              {/* ================================================= */}
              {/* FILE INFORMATION */}
              {/* ================================================= */}

              <div className="mt-6 pt-5 border-t border-gray-200">

                <p className="text-xs text-gray-400">
                  File analyzed
                </p>


                <p className="text-sm text-gray-700 mt-1 truncate">
                  {prediction.filename}
                </p>

              </div>

            </div>

          )}

        </div>

      </div>

    </div>
  );
}