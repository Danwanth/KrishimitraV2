"""Builds the weather + risk context of one farm. Shared by advisory, weather and dashboard routers."""
from datetime import datetime

from . import forecast_model, geo, risk_engine, weather_client


def farm_weather(farm: dict) -> dict:
    """Raises weather_client.WeatherUnavailable when no provider and no cache can answer."""
    if farm.get("latitude") is None or farm.get("longitude") is None:
        point = geo.district_point(farm.get("district"))
        if point is None:
            raise weather_client.WeatherUnavailable("Farm has no coordinates and no known district")
        lat, lon = point
    else:
        lat, lon = farm["latitude"], farm["longitude"]
    return weather_client.get_weather(lat, lon)


def farm_risk(farm: dict, weather: dict) -> dict:
    past_rain = [d.get("rain_mm") or 0.0 for d in weather.get("past_daily", [])]
    next_rain = [d.get("rain_mm") or 0.0 for d in weather["daily"]]
    features = risk_engine.build_features(past_rain, next_rain, farm.get("altitude_m") or 0,
                                          geo.flood_prone_index(farm.get("district")),
                                          datetime.now(weather_client.IST).month)
    return {**forecast_model.flood_risk(features), "features": features}


def rule_context(farm: dict, weather: dict | None, risk: dict | None) -> dict:
    ctx = {"altitude_m": farm.get("altitude_m"), "area_ha": farm.get("area_ha")}
    if weather:
        d3 = weather["daily"][:3]
        nums = lambda key: [d[key] for d in d3 if d.get(key) is not None]
        ctx.update({
            "rain_1d_mm": max(nums("rain_mm"), default=None),
            "rain_3d_mm": sum(nums("rain_mm")) if nums("rain_mm") else None,
            "rain_7d_mm": sum(d.get("rain_mm") or 0.0 for d in weather["daily"]),
            "tmax_c": max(nums("tmax_c"), default=None),
            "tmin_c": min(nums("tmin_c"), default=None),
            "humidity_pct": (sum(nums("humidity_pct")) / len(nums("humidity_pct"))) if nums("humidity_pct") else None,
            "wind_kmh": max(nums("wind_kmh"), default=None),
        })
    if risk:
        ctx["risk_level"] = risk["risk_level"]
    return ctx
