import axios from "axios";

const api = axios.create({
  baseURL: "http://localhost:8000/api",
  headers: { "Content-Type": "application/json" },
});

/**
 * Get crop advisory based on land parameters.
 * POST /api/advisory
 */
export async function getAdvisory({ soil_type, rainfall, altitude }) {
  const { data } = await api.post("/advisory", {
    soil_type,
    rainfall: Number(rainfall),
    altitude: Number(altitude),
  });
  return data;
}

/**
 * Get recommended government schemes.
 * GET /api/schemes/recommend?query=...&top_n=10
 */
export async function getSchemes(query, topN = 10) {
  const { data } = await api.get("/schemes/recommend", {
    params: { query, top_n: topN },
  });
  return data;
}
