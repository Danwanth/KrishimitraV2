"""District table and elevation lookup. No dependency on other services."""
import json
from pathlib import Path

import httpx

DISTRICTS = json.loads((Path(__file__).resolve().parent.parent / "data" / "districts.json").read_text(encoding="utf-8"))
ELEVATION_URL = "https://api.open-meteo.com/v1/elevation"


def district_point(district: str | None) -> tuple[float, float] | None:
    d = DISTRICTS.get(district or "")
    return (d["lat"], d["lon"]) if d else None


def flood_prone_index(district: str | None) -> float:
    return DISTRICTS.get(district or "", {}).get("flood_prone_index", 0.5)


def get_elevation(lat: float, lon: float) -> float | None:
    """Metres above sea level from the Open-Meteo elevation API, or None when it cannot be reached."""
    try:
        r = httpx.get(ELEVATION_URL, params={"latitude": lat, "longitude": lon}, timeout=10)
        r.raise_for_status()
        return float(r.json()["elevation"][0])
    except Exception:
        return None
