import { useEffect, useState } from "react";
import SchemeCards from "../components/SchemeCards";

const API_URL = "http://localhost:8000/api/schemes/";

const CROPS = [
  "All Crops",
  "Rubber",
  "Coffee",
  "Cardamom",
  "Black Pepper",
  "Coconut",
  "Tea",
];

const DISTRICTS = [
  "All Districts",
  "Idukki",
  "Wayanad",
  "Ernakulam",
  "Thrissur",
  "Kottayam",
  "Kannur",
  "Kasaragod",
  "Malappuram",
  "Palakkad",
  "Alappuzha",
  "Kollam",
  "Pathanamthitta",
  "Thiruvananthapuram",
];

export default function SchemesPage() {
  const [allSchemes, setAllSchemes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [crop, setCrop] = useState("All Crops");
  const [district, setDistrict] = useState("All Districts");
  const [search, setSearch] = useState("");

  useEffect(() => {
    const fetchSchemes = async () => {
      try {
        setLoading(true);
        setError(null);

        const response = await fetch(API_URL);

        if (!response.ok) {
          throw new Error("Failed to load schemes");
        }

        const data = await response.json();

        if (!data.success) {
          throw new Error("Failed to load schemes");
        }

        setAllSchemes(data.schemes || []);
      } catch (err) {
        console.error(err);
        setError(
          "Unable to load government schemes. Please check if the backend is running."
        );
      } finally {
        setLoading(false);
      }
    };

    fetchSchemes();
  }, []);

  const filteredSchemes = allSchemes.filter((scheme) => {
    // Crop filter
    if (crop !== "All Crops") {
      const hasCrop = (scheme.crops || []).some(
        (item) => item.toLowerCase() === crop.toLowerCase()
      );

      if (!hasCrop) {
        return false;
      }
    }

    // District filter
    if (district !== "All Districts") {
      const districts = (scheme.districts || []).map((item) =>
        item.toLowerCase()
      );

      const selectedDistrict = district.toLowerCase();

      const matchesDistrict =
        districts.includes(selectedDistrict) ||
        districts.includes("all districts of kerala");

      if (!matchesDistrict) {
        return false;
      }
    }

    // Search
    if (search.trim()) {
      const query = search.toLowerCase();

      const searchableText = [
        scheme.name,
        scheme.description,
        scheme.department,
        scheme.category,
        scheme.benefit,
        scheme.eligibility,
        ...(scheme.crops || []),
        ...(scheme.districts || []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      if (!searchableText.includes(query)) {
        return false;
      }
    }

    return true;
  });

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">
          Government Schemes
        </h1>

        <p className="text-sm text-gray-500 mt-1">
          Government subsidies and support programmes available for farmers.
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white border border-gray-200 rounded-xl p-4 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Search */}
          <div>
            <input
              type="text"
              placeholder="Search schemes"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-700 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500"
            />
          </div>

          {/* Crop */}
          <div>
            <select
              value={crop}
              onChange={(e) => setCrop(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500"
            >
              {CROPS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          {/* District */}
          <div>
            <select
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500"
            >
              {DISTRICTS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 mb-6 text-sm">
          {error}
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="space-y-4">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="bg-white border border-gray-200 rounded-xl p-6 animate-pulse"
            >
              <div className="h-5 bg-gray-200 rounded w-1/3 mb-4" />
              <div className="h-3 bg-gray-200 rounded w-full mb-2" />
              <div className="h-3 bg-gray-200 rounded w-3/4 mb-4" />
              <div className="h-8 bg-gray-200 rounded w-24" />
            </div>
          ))}
        </div>
      )}

      {/* Results */}
      {!loading && !error && (
        <>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-semibold text-gray-800">
                Available Schemes
              </h2>

              <p className="text-sm text-gray-500 mt-0.5">
                {filteredSchemes.length}{" "}
                {filteredSchemes.length === 1 ? "scheme" : "schemes"} found
              </p>
            </div>
          </div>

          {filteredSchemes.length > 0 ? (
            <SchemeCards schemes={filteredSchemes} />
          ) : (
            <div className="bg-white border border-gray-200 rounded-xl p-10 text-center">
              <h3 className="font-semibold text-gray-700 mb-1">
                No schemes found
              </h3>

              <p className="text-sm text-gray-500">
                Try changing your search, crop, or district.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}