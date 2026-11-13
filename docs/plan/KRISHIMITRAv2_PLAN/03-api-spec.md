# KrishiMitra v2 Build Plan: 03 Backend API Specification

Read `00-overview.md` first. This file is the contract between the backend, the web app and the future mobile app. It is a reference: the code that implements it is given in files 04 to 08. **Nothing outside this file exists** (guardrail 4).

Every JSON example in this file was produced by running the plan's code against an in-memory database, so field names and shapes are exact. IDs, times and scores will differ.

## 1. Rules for all endpoints

- Base URL: `VITE_API_BASE_URL` (default `http://localhost:8000`). All paths start with `/api`.
- **Auth column values:** `public` = no token; `user` = any signed-in user (`Authorization: Bearer <token>`); `owner` = signed-in and owner of the farm, camera, equipment or record; `staff` = role `officer` or `admin`; `admin` = role `admin`; `camera` = header `X-Camera-Key`; `cron` = header `X-Cron-Secret`.
- Officers and admins may **read** any farm's data (farm, advisory, weather, disease reports) but cannot change another user's farm and cannot see cameras or wildlife snapshots.
- Errors every authenticated endpoint can return: `401 {"detail": "Missing bearer token"}`, `401 {"detail": "Invalid or expired token"}`, `403 {"detail": "You do not have permission for this action"}`, `422` validation error.
- Errors every endpoint with a `farm_id` can return: `404 {"detail": "Farm not found"}`, `403 {"detail": "This farm belongs to another user"}`.
- Success bodies always contain `"success": true`.

Error body examples:

```json
{
  "detail": "You do not have permission for this action"
}
```

```json
{
  "detail": [
    {
      "type": "literal_error",
      "loc": [
        "body",
        "crop_type"
      ],
      "msg": "Input should be 'rubber', 'pepper', 'cardamom', 'coffee', 'tea', 'nutmeg' or 'coconut'",
      "input": "mango",
      "ctx": {
        "expected": "'rubber', 'pepper', 'cardamom', 'coffee', 'tea', 'nutmeg' or 'coconut'"
      }
    }
  ]
}
```

Interactive documentation of the running server: `http://localhost:8000/docs`.

## 2. Endpoint list (66 endpoints)

### 2.1 Service
| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/` | public | `{"message": "KrishiMitra API is running"}` |
| GET | `/api/health` | public | Status, loaded routers, which model files are present |

### 2.2 Profile and admin
| Method | Path | Auth | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | `/api/me` | user | none | `{success, user}` | 404 `Profile not found` |
| PATCH | `/api/me` | user | any of `name`, `phone`, `region`, `district`, `farmer_category`, `expertise`, `expo_push_token` | `{success, user}` | 400 `No fields to update` |
| POST | `/api/me/ntfy-topic` | user | none | `{success, topic, subscribe_url}` | |
| GET | `/api/admin/users?role=` | admin | query `role` optional | `{success, count, users}` | |
| PATCH | `/api/admin/users/{user_id}/role` | admin | `{"role": "farmer"|"officer"|"cooperative"|"admin"}` | `{success, user_id, role}` | 400 `You cannot remove your own admin role`, 404 `User not found` |

### 2.3 Farms and dashboard
| Method | Path | Auth | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | `/api/farms` | user | none | `{success, count, farms}` (own farms) | |
| POST | `/api/farms` | user | `name`, `crop_type`, `area_ha`, `district` required; `location_name`, `latitude`, `longitude`, `altitude_m`, `soil_type` optional | 201 `{success, farm}` | 400 `Unknown district. Use one of the 14 Kerala districts.` |
| GET | `/api/farms/{farm_id}` | owner or staff | none | `{success, farm}` | |
| PATCH | `/api/farms/{farm_id}` | owner | any farm field | `{success, farm}` | 400 `No fields to update` |
| DELETE | `/api/farms/{farm_id}` | owner | none | `{success, deleted_id}` | |
| GET | `/api/farms/{farm_id}/dashboard` | owner or staff | none | see example | never fails because of weather; sections become `null` |

Missing `latitude`/`longitude` are set to the district centre; missing `altitude_m` is looked up from the Open-Meteo elevation API (stays `null` if that fails). Changing `district` without sending coordinates resets coordinates and altitude to the new district.

### 2.4 Advisory (Module 1)
| Method | Path | Auth | Request | Response |
|---|---|---|---|---|
| POST | `/api/advisory` | user | `{"soil_type", "rainfall", "altitude"}` | `{success, count, advisories: [{crop, crop_key, match_quality, suitability_notes, recommended_varieties}]}` |
| GET | `/api/farms/{farm_id}/advisory` | owner or staff | none | rules that fire now; saves them to `advisories` (owner only) |
| GET | `/api/farms/{farm_id}/advisories?limit=50` | owner or staff | none | `{success, count, advisories}` history, newest first |

### 2.5 Government schemes (Module 1)
| Method | Path | Auth | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | `/api/schemes/` | public | none | `{success, count, schemes}` | |
| GET | `/api/schemes/recommend?query=&farm_id=&top_n=10` | user | all query parameters optional | ranked `schemes` with `score`, `text_similarity`, `reasons` | |
| GET | `/api/schemes/by-crop/{crop}` | public | crop key or display name | `{success, count, schemes}` | |
| GET | `/api/schemes/{scheme_id}` | public | integer id | `{success, scheme}` | 404 `Government scheme not found` |
| POST | `/api/schemes/` | staff | scheme fields, `name` required | 201 `{success, scheme}` | |
| PATCH | `/api/schemes/{scheme_id}` | staff | any scheme field | `{success, scheme}` | 400, 404 |
| DELETE | `/api/schemes/{scheme_id}` | staff | none | `{success, deactivated_id}` (sets `is_active=false`) | 404 |

### 2.6 Weather and risk (Module 2)
| Method | Path | Auth | Response | Errors |
|---|---|---|---|---|
| GET | `/api/weather/forecast?farm_id=` | owner or staff | current conditions, 7 days with blended rain and confidence | 503 `Weather data is temporarily unavailable. Please try again later.` |
| GET | `/api/weather/risk?farm_id=` | owner or staff | risk level, score, reasons, features; also refreshes this farm's alerts when called by the owner | 503 |
| GET | `/api/weather/alerts?farm_id=&limit=20` | owner or staff | `{success, count, alerts}` newest first | |

### 2.7 Disease detection and officer review (Module 3)
| Method | Path | Auth | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | `/api/disease/model` | user | none | `{success, available, kind, classes}` | |
| POST | `/api/disease/predict` | user (owner when `farm_id` given) | multipart: `file` (JPG, PNG, WEBP up to 5 MB), `farm_id` optional | see examples | 400 bad or empty file, 413 too large, 503 no model |
| GET | `/api/disease/reports?farm_id=&limit=30` | owner or staff | none | `{success, count, reports}` | |
| GET | `/api/disease/reports/{report_id}` | report owner or staff | none | `{success, report, catalog_entry}` | 404 `Disease report not found`, 403 |
| GET | `/api/disease/catalog?crop_type=` | user | none | `{success, count, catalog}` | |
| GET | `/api/officer/reviews?status=referred&district=&limit=50` | staff | none | `{success, count, reviews}` oldest first for `referred` | |
| POST | `/api/officer/reviews/{report_id}` | staff | `{"disease_id": uuid or null, "notes": "3 to 2000 chars"}` | `{success, report}` | 404, 409 `This report is not waiting for review`, 400 `Unknown disease_id` |
| GET | `/api/officer/summary` | staff | none | counts | |

Without `farm_id` the prediction is not stored and cannot be referred. With `farm_id`, class probabilities are limited to the farm's crop when the model has classes for that crop.

### 2.8 Wildlife (Module 3)
| Method | Path | Auth | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | `/api/wildlife/cameras?farm_id=` | owner or staff | none | `{success, count, cameras}` | |
| POST | `/api/wildlife/cameras` | owner | `{"farm_id", "name", "stream_url"?}` | 201 `{success, camera, api_key, note}`; `api_key` is shown only here | |
| PATCH | `/api/wildlife/cameras/{camera_id}` | owner | any of `name`, `stream_url`, `status` (`active` or `inactive`) | `{success, camera}` | 404 `Camera not found` |
| POST | `/api/wildlife/cameras/{camera_id}/rotate-key` | owner | none | `{success, camera_id, api_key, note}` | 404 |
| DELETE | `/api/wildlife/cameras/{camera_id}` | owner | none | `{success, deleted_id}` | 404 |
| POST | `/api/wildlife/heartbeat` | camera | none | `{success, camera_id, server_time}` | 401 `Missing X-Camera-Key header`, 401 `Invalid camera key`, 403 `Camera is switched off in KrishiMitra` |
| POST | `/api/wildlife/events` | camera | multipart: `animal`, `confidence` (0 to 1), `frames_confirmed` (default 1), `detected_at` (ISO, default now), `file` | 201 `{success, duplicate, event_id}` | 400 unknown animal, 400 `confidence is below the server threshold`, 400 bad file, 401, 403, 413 |
| POST | `/api/wildlife/detect-image` | user | multipart: `file`, `camera_id` optional | `{success, count, detections: [{animal, confidence, box}], saved_event}` | 503 `Wildlife model file is not installed on the server` |
| GET | `/api/wildlife/events?farm_id=&animal=&limit=30&offset=0` | owner | none | `{success, count, events}` | |
| POST | `/api/wildlife/events/{event_id}/acknowledge` | owner | none | `{success, event_id, acknowledged}` | 404 `Wildlife event not found` |

A second event for the same camera and animal within `WILDLIFE_DEDUPE_SECONDS` (300) is not stored; the response is `duplicate: true` with the id of the first event.

### 2.9 Notifications
| Method | Path | Auth | Response | Errors |
|---|---|---|---|---|
| GET | `/api/notifications?unread_only=false&limit=30` | user | `{success, count, unread_count, notifications}` | |
| POST | `/api/notifications/{notification_id}/read` | user | `{success, notification_id}` | 404 `Notification not found` |
| POST | `/api/notifications/read-all` | user | `{success}` | |

### 2.10 Forum (Module 4)
| Method | Path | Auth | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | `/api/forum/posts?category=&crop_type=&limit=20&offset=0` | user | none | `{success, count, posts}` | |
| POST | `/api/forum/posts` | user | `{"title" 5-200, "body" 10-5000, "category"?, "crop_type"?}` | 201 `{success, post}` | |
| GET | `/api/forum/search?q=&top_n=10` | user | `q` 2 to 300 chars | `{success, query, method, count, posts}`; `method` is `sentence-bert` or `tfidf` | |
| GET | `/api/forum/experts?q=&top_n=5` | user | `q` 2 to 300 chars | `{success, query, method, count, experts}` | |
| GET | `/api/forum/posts/{post_id}` | user | none | `{success, post, replies}` | 404 `Post not found` |
| POST | `/api/forum/posts/{post_id}/replies` | user | `{"body" 2-5000}` | 201 `{success, reply}`; `is_expert_answer` is true for officers and admins | 404 |
| DELETE | `/api/forum/posts/{post_id}` | author or staff | none | `{success, deleted_id}` | 403, 404 |

### 2.11 Equipment and bookings (Module 4)
| Method | Path | Auth | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | `/api/equipment?type=&district=&from_date=&to_date=` | user | all optional | `{success, count, equipment}`; with both dates each item has `available_for_dates` | |
| GET | `/api/equipment/mine` | user | none | own listings, every status | |
| POST | `/api/equipment` | user | `{"name", "type", "district", "rate_per_day", "description"?}` | 201 `{success, equipment}` | |
| PATCH | `/api/equipment/{equipment_id}` | owner or admin | any of `name`, `description`, `district`, `rate_per_day`, `status` | `{success, equipment}` | 403 `Only the owner can manage this equipment`, 404 `Equipment not found` |
| DELETE | `/api/equipment/{equipment_id}` | owner or admin | none | `{success, retired_id}` (status `retired`) | 403, 404 |
| POST | `/api/equipment/{equipment_id}/bookings` | user | `{"from_date", "to_date", "note"?}` | 201 `{success, booking}` status `pending` | 400 `You cannot book your own equipment`, 409 `This equipment is not available for booking`, 409 `The equipment is already booked for some of these dates`, 422 bad dates |
| GET | `/api/equipment/{equipment_id}/bookings` | owner or admin | none | `{success, count, bookings}` with renter name and phone | |
| POST | `/api/equipment/{equipment_id}/allocate` | owner or admin | none | `{success, approved: [ids], rejected: [ids]}` | |
| GET | `/api/bookings/mine` | user | none | own requests with equipment summary | |
| POST | `/api/bookings/{booking_id}/decision` | equipment owner or admin | `{"decision": "approve"|"reject"}` | `{success, booking_id, status}` | 404 `Booking not found`, 409 `Only pending bookings can be decided`, 409 `These dates overlap an approved booking` |
| POST | `/api/bookings/{booking_id}/cancel` | renter | none | `{success, booking_id, status: "cancelled"}` | 403, 404, 409 `This booking can no longer be cancelled` |

Date rules for a booking (HTTP 422 when broken): `to_date` on or after `from_date`; `from_date` not in the past; at most 30 days.

### 2.12 News and jobs
| Method | Path | Auth | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | `/api/news?category=&limit=30&offset=0` | public | none | `{success, count, news}` newest first | |
| POST | `/api/jobs/run/{job_name}` | cron | `job_name` in `weather_alerts`, `news_refresh`, `scheme_sync`, `camera_offline` | `{success, job, result}` | 401 `Invalid cron secret`, 404 unknown job |

---

## 3. Response examples

### `GET /api/health`
```json
{
  "status": "healthy",
  "service": "KrishiMitra Backend",
  "version": "2.0.0",
  "routers": [
    "profile",
    "farms",
    "weather",
    "advisory",
    "schemes",
    "disease",
    "officer",
    "wildlife",
    "notifications",
    "forum",
    "equipment",
    "news",
    "dashboard",
    "jobs"
  ],
  "models": {
    "disease": null,
    "rain_lstm": false,
    "flood_rf": false,
    "wildlife_yolo": false,
    "semantic_search": false
  }
}
```

### `GET /api/me`
```json
{
  "success": true,
  "user": {
    "id": "11111111-1111-1111-1111-111111111111",
    "name": "Test Farmer",
    "role": "farmer",
    "region": "Idukki",
    "district": "Idukki",
    "phone": null,
    "farmer_category": "small",
    "expertise": null,
    "ntfy_topic": null,
    "created_at": "2026-11-01T09:00:00+00:00",
    "email": "farmer@test.in"
  }
}
```

### `POST /api/farms`
Request:
```json
{"name": "Hill Plot", "crop_type": "pepper", "area_ha": 0.8, "district": "Idukki", "location_name": "Kattappana", "soil_type": "laterite"}
```
Response 201:
```json
{
  "success": true,
  "farm": {
    "name": "Hill Plot",
    "crop_type": "pepper",
    "area_ha": 0.8,
    "district": "Idukki",
    "location_name": "Kattappana",
    "latitude": 9.85,
    "longitude": 76.97,
    "altitude_m": 900.0,
    "soil_type": "laterite",
    "user_id": "11111111-1111-1111-1111-111111111111",
    "id": "d942fa2d-6d86-4a27-afaa-30efcbec249b",
    "created_at": "2026-11-11T14:55:11.199316+00:00"
  }
}
```

### `GET /api/farms/{farm_id}/dashboard`
```json
{
  "success": true,
  "farm": {
    "name": "Hill Plot",
    "crop_type": "pepper",
    "area_ha": 0.8,
    "district": "Idukki",
    "location_name": "Kattappana",
    "latitude": 9.85,
    "longitude": 76.97,
    "altitude_m": 900.0,
    "soil_type": "laterite",
    "user_id": "11111111-1111-1111-1111-111111111111",
    "id": "d942fa2d-6d86-4a27-afaa-30efcbec249b",
    "created_at": "2026-11-11T14:55:11.199316+00:00"
  },
  "weather": {
    "today": {
      "date": "2026-11-11",
      "rain_mm": 150.0,
      "rain_probability_pct": 90,
      "tmax_c": 29.0,
      "tmin_c": 22.0,
      "humidity_pct": 92,
      "wind_kmh": 25.0,
      "weather_code": 63
    },
    "current": {
      "temperature_c": 25.0,
      "humidity_pct": 92,
      "rain_mm": 2.0,
      "wind_kmh": 12.0,
      "weather_code": 63
    },
    "stale": false,
    "provider": "open-meteo"
  },
  "risk": {
    "risk_level": "high",
    "risk_score": 69.5,
    "reasons": [
      "Hilly terrain with very heavy rain: landslide risk",
      "360 mm of rain expected in the next 3 days"
    ],
    "method": "rules"
  },
  "weather_alerts": [
    {
      "farm_id": "d942fa2d-6d86-4a27-afaa-30efcbec249b",
      "dedupe_key": "d942fa2d-6d86-4a27-afaa-30efcbec249b:heavy_rain:2026-11-13",
      "alert_type": "heavy_rain",
      "risk_level": "moderate",
      "valid_for": "2026-11-13",
      "message": "90 mm of rain forecast on 2026-11-13.",
      "id": "146a00c7-a989-4773-ac5d-5ffb9d11fd5a",
      "created_at": "2026-11-11T14:55:11.235643+00:00",
      "issued_at": "2026-11-11T14:55:11.235643+00:00"
    }
  ],
  "wildlife": {
    "events_last_24h": 1,
    "recent": [
      {
        "id": "c8f7ea17-0901-4d6f-bdb6-4115f7bb2d47",
        "animal": "elephant",
        "confidence": 0.82,
        "detected_at": "2026-11-11T14:55:11.306020+00:00",
        "acknowledged": false,
        "image_url": "https://fake.storage/wildlife-snapshots/d942fa2d-6d86-4a27-afaa-30efcbec249b/8765689e-cb0c-4c6b-8d65-0c81e6604a0c/c8f7ea17-0901-4d6f-bdb6-4115f7bb2d47.jpg?token=test"
      }
    ]
  },
  "disease_reports": [
    {
      "id": "9f31ed6a-6426-43cd-8606-9a135f21533a",
      "predicted_class": "pepper__foot_rot",
      "confidence": 47.92,
      "status": "reviewed",
      "created_at": "2026-11-11T14:55:11.262583+00:00"
    }
  ],
  "advisories": [
    {
      "rule_id": "GEN-01",
      "type": "weather",
      "severity": "critical",
      "message": "Very heavy rain is forecast. Postpone fertiliser and pesticide application, clear drainage channels and move harvested produce and inputs to a dry, raised place."
    }
  ],
  "unread_notifications": 8
}
```

### `POST /api/advisory`
Request: `{"soil_type": "laterite", "rainfall": 2500, "altitude": 400}`. Response (first two of the list):
```json
{
  "success": true,
  "count": 4,
  "advisories": [
    {
      "crop": "Black Pepper",
      "crop_key": "pepper",
      "match_quality": 100,
      "suitability_notes": "Grows from sea level to the high ranges; needs live standards for support and good drainage to avoid foot rot.",
      "recommended_varieties": [
        "Panniyur 1",
        "Panniyur 5",
        "Karimunda",
        "IISR Thevam"
      ]
    },
    {
      "crop": "Coconut",
      "crop_key": "coconut",
      "match_quality": 100,
      "suitability_notes": "Coastal and midland crop; tolerates many soils if drainage is good; needs summer irrigation for steady yield.",
      "recommended_varieties": [
        "West Coast Tall",
        "Kerasree",
        "Chandrasankara",
        "Chowghat Orange Dwarf"
      ]
    }
  ]
}
```

### `GET /api/farms/{farm_id}/advisory`
```json
{
  "success": true,
  "farm_id": "d942fa2d-6d86-4a27-afaa-30efcbec249b",
  "crop_type": "pepper",
  "month": 11,
  "weather_available": true,
  "weather_stale": false,
  "context": {
    "altitude_m": 900.0,
    "area_ha": 0.8,
    "rain_1d_mm": 150.0,
    "rain_3d_mm": 360.0,
    "rain_7d_mm": 370.0,
    "tmax_c": 29.0,
    "tmin_c": 22.0,
    "humidity_pct": 92.0,
    "wind_kmh": 25.0,
    "risk_level": "high"
  },
  "count": 5,
  "advisories": [
    {
      "rule_id": "GEN-01",
      "type": "weather",
      "severity": "critical",
      "message": "Very heavy rain is forecast. Postpone fertiliser and pesticide application, clear drainage channels and move harvested produce and inputs to a dry, raised place."
    },
    {
      "rule_id": "GEN-02",
      "type": "weather",
      "severity": "critical",
      "message": "Flood or landslide risk for this farm is high. Avoid working near streams and steep slopes and follow KSDMA and district administration instructions."
    },
    {
      "rule_id": "GEN-05",
      "type": "weather",
      "severity": "critical",
      "message": "Very heavy rain on hilly land: watch for cracks, new springs and tilting trees, which are landslide warning signs. Keep contour drains open."
    },
    {
      "rule_id": "PEP-02",
      "type": "weather",
      "severity": "warning",
      "message": "Heavy rain expected. Open drains so that water does not stand at the vine base; stagnant water spreads Phytophthora foot rot. Remove and burn badly affected vines."
    },
    {
      "rule_id": "PEP-04",
      "type": "crop_care",
      "severity": "info",
      "message": "Harvest season: pick spikes when one or two berries on the spike turn orange-red."
    }
  ]
}
```

### `GET /api/schemes/recommend?farm_id=...&query=foot rot replanting&top_n=2`
```json
{
  "success": true,
  "count": 2,
  "profile_used": {
    "district": "Idukki",
    "farmer_category": "small",
    "crop_type": "pepper",
    "area_ha": 0.8
  },
  "query": "foot rot replanting",
  "schemes": [
    {
      "is_active": true,
      "name": "Pepper Rehabilitation Scheme",
      "description": "Support for replanting black pepper gardens affected by foot rot",
      "department": "Department of Agriculture",
      "category": "Rehabilitation",
      "benefit": "Planting material and inputs",
      "eligibility": "Farmers with pepper vines damaged by disease",
      "crops": [
        "Black Pepper"
      ],
      "districts": [
        "All districts of Kerala"
      ],
      "documents": [
        "Land tax receipt",
        "Aadhaar"
      ],
      "application_url": null,
      "source_url": null,
      "last_verified": "2026-10-01",
      "id": 1,
      "created_at": "2026-11-11T14:55:11.213835+00:00",
      "score": 58.1,
      "text_similarity": 0.238,
      "reasons": [
        "Covers your crop",
        "Available in your district",
        "Matches your search and profile text"
      ]
    },
    {
      "is_active": true,
      "name": "Rubber Replanting Subsidy",
      "description": "Assistance for replanting rubber",
      "crops": [
        "Rubber"
      ],
      "districts": [
        "Kottayam"
      ],
      "documents": [],
      "id": 2,
      "created_at": "2026-11-11T14:55:11.213864+00:00",
      "score": 0.5,
      "text_similarity": 0.029,
      "reasons": [
        "Meant for other crops"
      ]
    }
  ]
}
```

### `GET /api/weather/forecast?farm_id=...`
`lstm_rain_mm` is `null` and `forecast_method` is `"api"` until the LSTM model file is installed; then `forecast_method` is `"api+lstm"`. Two of the seven days shown:
```json
{
  "success": true,
  "farm_id": "d942fa2d-6d86-4a27-afaa-30efcbec249b",
  "provider": "open-meteo",
  "fetched_at": "2026-11-11T14:55:11.211276+00:00",
  "stale": false,
  "forecast_method": "api",
  "current": {
    "temperature_c": 25.0,
    "humidity_pct": 92,
    "rain_mm": 2.0,
    "wind_kmh": 12.0,
    "weather_code": 63
  },
  "daily": [
    {
      "date": "2026-11-11",
      "rain_mm": 150.0,
      "rain_probability_pct": 90,
      "tmax_c": 29.0,
      "tmin_c": 22.0,
      "humidity_pct": 92,
      "wind_kmh": 25.0,
      "weather_code": 63,
      "lstm_rain_mm": null,
      "blended_rain_mm": 150.0,
      "confidence": 0.9,
      "confidence_label": "high"
    },
    {
      "date": "2026-11-12",
      "rain_mm": 120.0,
      "rain_probability_pct": 90,
      "tmax_c": 29.0,
      "tmin_c": 22.0,
      "humidity_pct": 92,
      "wind_kmh": 25.0,
      "weather_code": 63,
      "lstm_rain_mm": null,
      "blended_rain_mm": 120.0,
      "confidence": 0.83,
      "confidence_label": "high"
    }
  ],
  "past_rain_mm": [
    20.0,
    20.0,
    20.0,
    "... 30 values"
  ]
}
```

### `GET /api/weather/risk?farm_id=...`
With the Random Forest file installed, `method` is `"random_forest"` and a `probabilities` object is added.
```json
{
  "success": true,
  "farm_id": "d942fa2d-6d86-4a27-afaa-30efcbec249b",
  "stale": false,
  "risk_level": "high",
  "risk_score": 69.5,
  "reasons": [
    "Hilly terrain with very heavy rain: landslide risk",
    "360 mm of rain expected in the next 3 days"
  ],
  "method": "rules",
  "features": {
    "rain_1d_max_next3": 150.0,
    "rain_3d_sum_next": 360.0,
    "rain_7d_sum_next": 370.0,
    "rain_past_7d": 140.0,
    "rain_past_30d": 600.0,
    "altitude_m": 900.0,
    "flood_prone_index": 0.7,
    "month": 11
  }
}
```

### `GET /api/weather/alerts?farm_id=...`
```json
{
  "success": true,
  "count": 4,
  "alerts": [
    {
      "id": "146a00c7-a989-4773-ac5d-5ffb9d11fd5a",
      "farm_id": "d942fa2d-6d86-4a27-afaa-30efcbec249b",
      "risk_level": "moderate",
      "alert_type": "heavy_rain",
      "message": "90 mm of rain forecast on 2026-11-13.",
      "valid_for": "2026-11-13",
      "issued_at": "2026-11-11T14:55:11.235643+00:00"
    },
    {
      "id": "1560ee7a-f6a3-421a-a4b5-feb95148c321",
      "farm_id": "d942fa2d-6d86-4a27-afaa-30efcbec249b",
      "risk_level": "high",
      "alert_type": "heavy_rain",
      "message": "120 mm of rain forecast on 2026-11-12.",
      "valid_for": "2026-11-12",
      "issued_at": "2026-11-11T14:55:11.235605+00:00"
    }
  ]
}
```

### `POST /api/disease/predict` (confident result)
```json
{
  "success": true,
  "filename": "leaf.png",
  "report_id": "7b8859b3-13cd-4107-b329-9404d0dbb15c",
  "status": "diagnosed",
  "prediction": "Foot rot (quick wilt)",
  "class_key": "pepper__foot_rot",
  "class_index": 1,
  "confidence": 92.86,
  "top_predictions": [
    {
      "class_key": "pepper__foot_rot",
      "confidence": 92.86,
      "class_name": "Foot rot (quick wilt)"
    },
    {
      "class_key": "pepper__healthy",
      "confidence": 4.08,
      "class_name": "Healthy leaf"
    },
    {
      "class_key": "pepper__pollu",
      "confidence": 3.06,
      "class_name": "Pollu"
    }
  ],
  "model_kind": "plantation_onnx",
  "is_healthy": false,
  "treatment": {
    "symptoms": "Black water-soaked patches on leaves, rotting at the collar, sudden wilting.",
    "treatment": "Remove and burn dead vines; spray 1% Bordeaux mixture and drench the basin with copper oxychloride.",
    "prevention": "Provide drainage and use disease-free planting material."
  },
  "message": "Diagnosis complete."
}
```

### `POST /api/disease/predict` (low confidence, referred)
```json
{
  "success": true,
  "filename": "leaf.png",
  "report_id": "9f31ed6a-6426-43cd-8606-9a135f21533a",
  "status": "referred",
  "prediction": "Foot rot (quick wilt)",
  "class_key": "pepper__foot_rot",
  "class_index": 1,
  "confidence": 47.92,
  "top_predictions": [
    {
      "class_key": "pepper__foot_rot",
      "confidence": 47.92,
      "class_name": "Foot rot (quick wilt)"
    },
    {
      "class_key": "pepper__healthy",
      "confidence": 41.67,
      "class_name": "Healthy leaf"
    },
    {
      "class_key": "pepper__pollu",
      "confidence": 10.42,
      "class_name": "Pollu"
    }
  ],
  "model_kind": "plantation_onnx",
  "is_healthy": false,
  "treatment": null,
  "message": "The photo could not be diagnosed with enough confidence. It has been sent to an agricultural officer for review."
}
```

### `GET /api/disease/reports?farm_id=...`
```json
{
  "success": true,
  "count": 2,
  "reports": [
    {
      "id": "9f31ed6a-6426-43cd-8606-9a135f21533a",
      "farm_id": "d942fa2d-6d86-4a27-afaa-30efcbec249b",
      "user_id": "11111111-1111-1111-1111-111111111111",
      "disease_id": "b528214b-2385-4754-9e13-6b0d7e153e7a",
      "predicted_class": "pepper__foot_rot",
      "confidence": 47.92,
      "status": "referred",
      "top_predictions": [
        {
          "class_key": "pepper__foot_rot",
          "confidence": 47.92,
          "class_name": "Foot rot (quick wilt)"
        },
        {
          "class_key": "pepper__healthy",
          "confidence": 41.67,
          "class_name": "Healthy leaf"
        },
        {
          "class_key": "pepper__pollu",
          "confidence": 10.42,
          "class_name": "Pollu"
        }
      ],
      "officer_notes": null,
      "officer_disease_id": null,
      "reviewed_at": null,
      "created_at": "2026-11-11T14:55:11.262583+00:00",
      "image_url": "https://fake.storage/leaf-images/11111111-1111-1111-1111-111111111111/d942fa2d-6d86-4a27-afaa-30efcbec249b/9f31ed6a-6426-43cd-8606-9a135f21533a.png?token=test"
    }
  ]
}
```

### `GET /api/officer/reviews`
```json
{
  "success": true,
  "count": 1,
  "reviews": [
    {
      "id": "9f31ed6a-6426-43cd-8606-9a135f21533a",
      "farm_id": "d942fa2d-6d86-4a27-afaa-30efcbec249b",
      "user_id": "11111111-1111-1111-1111-111111111111",
      "predicted_class": "pepper__foot_rot",
      "confidence": 47.92,
      "status": "referred",
      "top_predictions": [
        {
          "class_key": "pepper__foot_rot",
          "confidence": 47.92,
          "class_name": "Foot rot (quick wilt)"
        },
        {
          "class_key": "pepper__healthy",
          "confidence": 41.67,
          "class_name": "Healthy leaf"
        },
        {
          "class_key": "pepper__pollu",
          "confidence": 10.42,
          "class_name": "Pollu"
        }
      ],
      "officer_notes": null,
      "officer_disease_id": null,
      "reviewed_at": null,
      "created_at": "2026-11-11T14:55:11.262583+00:00",
      "farms": {
        "name": "Hill Plot",
        "crop_type": "pepper",
        "district": "Idukki",
        "location_name": "Kattappana"
      },
      "image_url": "https://fake.storage/leaf-images/11111111-1111-1111-1111-111111111111/d942fa2d-6d86-4a27-afaa-30efcbec249b/9f31ed6a-6426-43cd-8606-9a135f21533a.png?token=test"
    }
  ]
}
```

### `POST /api/officer/reviews/{report_id}`
Request: `{"disease_id": "<disease_catalog.id>", "notes": "Collar rot visible. This is foot rot. Follow the treatment and improve drainage."}`
```json
{
  "success": true,
  "report": {
    "id": "9f31ed6a-6426-43cd-8606-9a135f21533a",
    "status": "reviewed",
    "officer_disease_id": "b528214b-2385-4754-9e13-6b0d7e153e7a",
    "officer_notes": "Collar rot visible. This is foot rot. Follow the treatment and improve drainage.",
    "reviewed_at": "2026-11-11T14:55:11.280562+00:00"
  }
}
```

### `GET /api/disease/reports/{report_id}` (after review)
```json
{
  "success": true,
  "report": {
    "id": "9f31ed6a-6426-43cd-8606-9a135f21533a",
    "farm_id": "d942fa2d-6d86-4a27-afaa-30efcbec249b",
    "user_id": "11111111-1111-1111-1111-111111111111",
    "disease_id": "b528214b-2385-4754-9e13-6b0d7e153e7a",
    "predicted_class": "pepper__foot_rot",
    "confidence": 47.92,
    "status": "reviewed",
    "top_predictions": [
      {
        "class_key": "pepper__foot_rot",
        "confidence": 47.92,
        "class_name": "Foot rot (quick wilt)"
      },
      {
        "class_key": "pepper__healthy",
        "confidence": 41.67,
        "class_name": "Healthy leaf"
      },
      {
        "class_key": "pepper__pollu",
        "confidence": 10.42,
        "class_name": "Pollu"
      }
    ],
    "officer_notes": "Collar rot visible. This is foot rot. Follow the treatment and improve drainage.",
    "officer_disease_id": "b528214b-2385-4754-9e13-6b0d7e153e7a",
    "reviewed_at": "2026-11-11T14:55:11.280562+00:00",
    "created_at": "2026-11-11T14:55:11.262583+00:00",
    "image_url": "https://fake.storage/leaf-images/11111111-1111-1111-1111-111111111111/d942fa2d-6d86-4a27-afaa-30efcbec249b/9f31ed6a-6426-43cd-8606-9a135f21533a.png?token=test"
  },
  "catalog_entry": {
    "crop_type": "pepper",
    "disease_name": "Foot rot (quick wilt)",
    "class_key": "pepper__foot_rot",
    "symptoms": "Black water-soaked patches on leaves, rotting at the collar, sudden wilting.",
    "treatment": "Remove and burn dead vines; spray 1% Bordeaux mixture and drench the basin with copper oxychloride.",
    "prevention": "Provide drainage and use disease-free planting material.",
    "is_healthy": false,
    "id": "b528214b-2385-4754-9e13-6b0d7e153e7a",
    "created_at": "2026-11-11T14:55:11.241106+00:00"
  }
}
```

### `GET /api/officer/summary`
```json
{
  "success": true,
  "summary": {
    "pending_reviews": 0,
    "reviewed_total": 1,
    "farms_total": 1,
    "farmers_total": 2,
    "active_schemes": 2,
    "broken_scheme_links": 0
  }
}
```

### `POST /api/wildlife/cameras`
Request: `{"farm_id": "...", "name": "North gate", "stream_url": "rtsp://192.168.1.20:554/stream1"}`
```json
{
  "success": true,
  "camera": {
    "id": "8765689e-cb0c-4c6b-8d65-0c81e6604a0c",
    "farm_id": "d942fa2d-6d86-4a27-afaa-30efcbec249b",
    "name": "North gate",
    "stream_url": "rtsp://192.168.1.20:554/stream1",
    "status": "active",
    "last_seen_at": null,
    "created_at": "2026-11-11T14:55:11.300675+00:00"
  },
  "api_key": "kmcam_o8iNMj0namYmSHSXprOdMVQkiVaxM2cIzHTUxbjaaL0",
  "note": "Copy this key now. It is shown only once."
}
```

### `POST /api/wildlife/events` (first report, then a duplicate)
Form fields: `animal=elephant`, `confidence=0.82`, `frames_confirmed=4`, `file=@snapshot.jpg`, header `X-Camera-Key`.
```json
{
  "success": true,
  "duplicate": false,
  "event_id": "c8f7ea17-0901-4d6f-bdb6-4115f7bb2d47"
}
```
```json
{
  "success": true,
  "duplicate": true,
  "event_id": "c8f7ea17-0901-4d6f-bdb6-4115f7bb2d47"
}
```

### `GET /api/wildlife/events?farm_id=...`
```json
{
  "success": true,
  "count": 1,
  "events": [
    {
      "id": "c8f7ea17-0901-4d6f-bdb6-4115f7bb2d47",
      "camera_id": "8765689e-cb0c-4c6b-8d65-0c81e6604a0c",
      "farm_id": "d942fa2d-6d86-4a27-afaa-30efcbec249b",
      "animal": "elephant",
      "confidence": 0.82,
      "frames_confirmed": 4,
      "detected_at": "2026-11-11T14:55:11.306020+00:00",
      "acknowledged": false,
      "cameras": {
        "name": "North gate"
      },
      "image_url": "https://fake.storage/wildlife-snapshots/d942fa2d-6d86-4a27-afaa-30efcbec249b/8765689e-cb0c-4c6b-8d65-0c81e6604a0c/c8f7ea17-0901-4d6f-bdb6-4115f7bb2d47.jpg?token=test"
    }
  ]
}
```

### `GET /api/notifications?limit=3`
```json
{
  "success": true,
  "count": 3,
  "unread_count": 8,
  "notifications": [
    {
      "id": "306af437-a035-40e4-ad4a-497913cbee5c",
      "kind": "booking",
      "title": "Booking rejected: Power sprayer 16 L",
      "body": "Your request for 2099-01-01 to 2099-01-05 was rejected.",
      "severity": "info",
      "farm_id": null,
      "ref_table": "bookings",
      "ref_id": "090bf4b5-7ea7-40dd-8954-2c9e788c42e5",
      "is_read": false,
      "created_at": "2026-11-11T14:55:11.384694+00:00"
    },
    {
      "id": "8b714512-6cd4-4b58-84ec-8c3b058db28d",
      "kind": "forum",
      "title": "New reply to your post",
      "body": "Test Officer replied to 'Pepper vines wilting suddenly'.",
      "severity": "info",
      "farm_id": null,
      "ref_table": "forum_posts",
      "ref_id": "b733f261-ab82-4397-8a48-bde7c3caba37",
      "is_read": false,
      "created_at": "2026-11-11T14:55:11.339413+00:00"
    },
    {
      "id": "77243da4-2e3c-4409-8541-bc760b1f92e6",
      "kind": "wildlife",
      "title": "Elephant detected at Hill Plot",
      "body": "Camera 'North gate' detected a elephant (82% confidence).",
      "severity": "critical",
      "farm_id": "d942fa2d-6d86-4a27-afaa-30efcbec249b",
      "ref_table": "wildlife_events",
      "ref_id": "c8f7ea17-0901-4d6f-bdb6-4115f7bb2d47",
      "is_read": false,
      "created_at": "2026-11-11T14:55:11.306153+00:00"
    }
  ]
}
```

### `POST /api/forum/posts`
```json
{
  "success": true,
  "post": {
    "reply_count": 0,
    "title": "Pepper vines wilting suddenly",
    "body": "Leaves turn yellow and the vine dies within two weeks after heavy rain. What should I do?",
    "category": "pest_disease",
    "crop_type": "pepper",
    "user_id": "11111111-1111-1111-1111-111111111111",
    "id": "b733f261-ab82-4397-8a48-bde7c3caba37",
    "created_at": "2026-11-11T14:55:11.330860+00:00"
  }
}
```

### `GET /api/forum/posts/{post_id}`
```json
{
  "success": true,
  "post": {
    "id": "b733f261-ab82-4397-8a48-bde7c3caba37",
    "user_id": "11111111-1111-1111-1111-111111111111",
    "title": "Pepper vines wilting suddenly",
    "body": "Leaves turn yellow and the vine dies within two weeks after heavy rain. What should I do?",
    "category": "pest_disease",
    "crop_type": "pepper",
    "reply_count": 1,
    "created_at": "2026-11-11T14:55:11.330860+00:00",
    "profiles": {
      "name": "Test Farmer",
      "role": "farmer",
      "district": "Idukki"
    }
  },
  "replies": [
    {
      "id": "7d3cbb5b-241b-4470-8661-133064906f62",
      "post_id": "b733f261-ab82-4397-8a48-bde7c3caba37",
      "user_id": "33333333-3333-3333-3333-333333333333",
      "body": "This looks like foot rot. Remove the dead vine and drench the basin.",
      "is_expert_answer": true,
      "created_at": "2026-11-11T14:55:11.339335+00:00",
      "profiles": {
        "name": "Test Officer",
        "role": "officer",
        "district": "Idukki"
      }
    }
  ]
}
```

### `GET /api/forum/search?q=pepper vine wilting after rain`
```json
{
  "success": true,
  "query": "pepper vine wilting after rain",
  "method": "tfidf",
  "count": 1,
  "posts": [
    {
      "id": "b733f261-ab82-4397-8a48-bde7c3caba37",
      "user_id": "11111111-1111-1111-1111-111111111111",
      "title": "Pepper vines wilting suddenly",
      "body": "Leaves turn yellow and the vine dies within two weeks after heavy rain. What should I do?",
      "category": "pest_disease",
      "crop_type": "pepper",
      "reply_count": 1,
      "created_at": "2026-11-11T14:55:11.330860+00:00",
      "score": 0.217
    }
  ]
}
```

### `GET /api/forum/experts?q=cardamom capsule rot`
```json
{
  "success": true,
  "query": "cardamom capsule rot",
  "method": "tfidf",
  "count": 1,
  "experts": [
    {
      "id": "33333333-3333-3333-3333-333333333333",
      "name": "Test Officer",
      "role": "officer",
      "district": "Idukki",
      "expertise": "Pepper and cardamom diseases, foot rot, capsule rot, soil testing",
      "score": 0.369
    }
  ]
}
```

### `GET /api/equipment?district=Idukki&from_date=2099-01-01&to_date=2099-01-03`
```json
{
  "success": true,
  "count": 1,
  "equipment": [
    {
      "id": "8931584d-59b8-47a1-9034-98aec7a6af8f",
      "owner_id": "33333333-3333-3333-3333-333333333333",
      "name": "Power sprayer 16 L",
      "type": "sprayer",
      "description": "Battery sprayer with two nozzles",
      "district": "Idukki",
      "rate_per_day": 300.0,
      "status": "available",
      "created_at": "2026-11-11T14:55:11.348164+00:00",
      "profiles": {
        "name": "Test Officer",
        "phone": null,
        "role": "officer"
      },
      "available_for_dates": true
    }
  ]
}
```

### `POST /api/equipment/{equipment_id}/bookings`
Request: `{"from_date": "2099-01-01", "to_date": "2099-01-05", "note": "For Bordeaux spraying"}`
```json
{
  "success": true,
  "booking": {
    "equipment_id": "8931584d-59b8-47a1-9034-98aec7a6af8f",
    "renter_id": "11111111-1111-1111-1111-111111111111",
    "from_date": "2099-01-01",
    "to_date": "2099-01-05",
    "status": "pending",
    "note": "For Bordeaux spraying",
    "total_cost": 1500.0,
    "priority_score": 20,
    "id": "090bf4b5-7ea7-40dd-8954-2c9e788c42e5",
    "created_at": "2026-11-11T14:55:11.374921+00:00"
  }
}
```

### `POST /api/equipment/{equipment_id}/allocate`
```json
{
  "success": true,
  "approved": [
    "270e003a-1d33-43aa-9df2-c135229e0107"
  ],
  "rejected": [
    "090bf4b5-7ea7-40dd-8954-2c9e788c42e5"
  ]
}
```

### `GET /api/bookings/mine`
```json
{
  "success": true,
  "count": 1,
  "bookings": [
    {
      "id": "090bf4b5-7ea7-40dd-8954-2c9e788c42e5",
      "equipment_id": "8931584d-59b8-47a1-9034-98aec7a6af8f",
      "renter_id": "11111111-1111-1111-1111-111111111111",
      "from_date": "2099-01-01",
      "to_date": "2099-01-05",
      "status": "rejected",
      "priority_score": 20,
      "total_cost": 1500.0,
      "note": "For Bordeaux spraying",
      "decided_at": "2026-11-11T14:55:11.384667+00:00",
      "created_at": "2026-11-11T14:55:11.374921+00:00",
      "equipment": {
        "name": "Power sprayer 16 L",
        "type": "sprayer",
        "district": "Idukki",
        "rate_per_day": 300.0
      }
    }
  ]
}
```

### `GET /api/news`
```json
{
  "success": true,
  "count": 1,
  "news": [
    {
      "id": "823a323f-46a3-475d-b86a-03a6b05a87ae",
      "title": "IMD issues orange alert for Idukki and Wayanad",
      "source": "The Hindu - Kerala",
      "category": "weather",
      "url": "https://example.org/news/1",
      "summary": "Very heavy rain is likely in the high ranges over the next two days.",
      "published_at": "2026-11-10T06:30:00+00:00"
    }
  ]
}
```

### `POST /api/jobs/run/weather_alerts`
```json
{
  "success": true,
  "job": "weather_alerts",
  "result": {
    "farms_checked": 1,
    "farms_failed": 0,
    "notifications_sent": 0
  }
}
```
