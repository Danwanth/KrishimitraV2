# KrishiMitra v2 Build Plan: 08 Module 4, Farmer Services and Community (Phase 7)

Read `00-overview.md` first. Steps up to M-08 must be done. This file delivers: the community forum with semantic search and expert recommendation, equipment rental with priority-queue allocation, the news feed, the unified dashboard endpoint, and the job endpoint for periodic work.

## 1. Design

### 1.1 Forum semantic search (Sentence-BERT + cosine similarity)

- Model: `sentence-transformers/all-MiniLM-L6-v2` (384 numbers per text), run with `fastembed` (ONNX Runtime, no PyTorch). It is downloaded to the fastembed cache on first use (about 90 MB), so the first post or search after a fresh start takes longer.
- On `POST /api/forum/posts` the text `"<title>. <body>"` is embedded and stored in `forum_posts.embedding` (unit length).
- `GET /api/forum/search?q=...` embeds the query, loads the newest 2000 posts, computes cosine similarity with NumPy, drops results below 0.25, returns the best `top_n` with `score` and `method: "sentence-bert"`.
- **Fallback:** if `ENABLE_SEMANTIC_SEARCH=false`, or fastembed cannot load, or no post has an embedding, the same endpoint ranks with TF-IDF cosine (floor 0.05) and returns `method: "tfidf"`. Posts created while the model was off have `embedding = null`; run `python scripts\reembed_forum.py` after turning it on.
- The model is English. Malayalam posts will be matched poorly (open question Q8). `EMBEDDING_MODEL` can be set to `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` (also supported by fastembed, larger); after changing it run `reembed_forum.py`.

### 1.2 Expert recommendation (content-based)

Officers and cooperatives describe what they can help with in `profiles.expertise` (Profile page). The text is embedded when saved. `GET /api/forum/experts?q=...` ranks those profiles against the question with the same cosine method (or TF-IDF fallback) and returns name, role, district, expertise and score. The Forum page shows "People who can help" next to search results and on the new-post form.

### 1.3 Equipment allocation (greedy with a priority queue)

A booking request is created as `pending` with a `priority_score`:

```
priority_score = category weight (marginal 30, small 20, anything else 10)
               + waiting bonus (1 per full day since the request, at most 10)
```

`POST /api/equipment/{id}/allocate` (owner) decides all pending requests of that equipment:

1. Recompute each pending request's `priority_score` (the waiting bonus grows).
2. Push all pending requests into a heap ordered by: higher `priority_score`, then fewer rental days, then earlier `created_at`.
3. Pop one at a time. If its dates overlap nothing already approved, approve it and add its dates to the approved set; otherwise reject it.
4. Each decision notifies the renter.

The owner may also decide a single request (`/api/bookings/{id}/decision`). Whatever the code does, the database constraint `bookings_no_overlap` makes two overlapping approved bookings impossible. Dates are inclusive: a booking to 5 January and another from 5 January overlap.

Payment is out of scope (assumption A7): `total_cost = days * rate_per_day` is shown for information and the owner's phone number is shown so the two can arrange hand-over.

### 1.4 News aggregation and filtering

- Sources are RSS feeds listed in `news_feeds.json` (no API key). **HUMAN TASK H-08:** open each feed URL in a browser before the demo, remove dead ones, add feeds the team prefers. The three URLs in the file were not reachable from the build environment and are unverified.
- Job `news_refresh` (every 6 hours): for each feed read at most 30 entries; keep an entry only if title + summary contains a relevance keyword; assign the first matching category in the order `weather`, `wildlife`, `scheme`, `market`, `pest`, else `general`; upsert by `url` (duplicates ignored).
- A failing feed is reported in the job result and does not stop the others.

### 1.5 Unified dashboard

`GET /api/farms/{farm_id}/dashboard` returns in one call: the farm, today's weather and current conditions, the risk level, the latest 3 weather alerts, wildlife events (count in 24 hours and latest 3), the latest 3 disease reports, the top 3 advisories, and the unread notification count. If weather is unavailable, `weather` and `risk` are `null` and the rest still loads.

### 1.6 Jobs

| Job | What it does | Interval (in-process scheduler) |
|---|---|---|
| `weather_alerts` | forecast and alerts for every farm | 180 minutes |
| `news_refresh` | read feeds | 360 minutes |
| `scheme_sync` | check scheme source links | 7 days |
| `camera_offline` | mark silent cameras offline | 10 minutes |

The in-process scheduler (`ENABLE_SCHEDULER=true`) is for a server that stays awake (the laptop). Free hosts sleep, so on the host set `ENABLE_SCHEDULER=false` and let an external scheduler call `POST /api/jobs/run/{job_name}` with the header `X-Cron-Secret` (GitHub Actions workflow in step X-06). All jobs are safe to run twice.

---

## 2. Steps

### Step S-01: Embeddings service

- **Files (NEW):** `backend/app/services/embeddings.py`.
- **Do:**

```python
"""Sentence embeddings (Sentence-BERT MiniLM through fastembed/ONNX) with a TF-IDF fallback."""
from functools import lru_cache

import numpy as np

from ..config import get_settings

MIN_SEMANTIC_SCORE = 0.25
MIN_TFIDF_SCORE = 0.05


@lru_cache
def _model():
    if not get_settings().ENABLE_SEMANTIC_SEARCH:
        return None
    try:
        from fastembed import TextEmbedding
        return TextEmbedding(model_name=get_settings().EMBEDDING_MODEL)
    except Exception as e:                       # package missing, no disk space, download blocked
        print("Semantic search disabled, using TF-IDF fallback:", repr(e))
        return None


def semantic_available() -> bool:
    return _model() is not None


def embed(texts: list[str]) -> list[list[float]] | None:
    """Unit-length vectors (384 numbers each for MiniLM-L6), or None when the model is unavailable."""
    model = _model()
    if model is None:
        return None
    vecs = np.array(list(model.embed(texts)), dtype=np.float32)
    vecs /= (np.linalg.norm(vecs, axis=1, keepdims=True) + 1e-12)
    return [[round(float(v), 6) for v in row] for row in vecs]


def cosine_scores(query_vec: list[float], doc_vecs: list[list[float]]) -> np.ndarray:
    q = np.asarray(query_vec, dtype=np.float32)
    m = np.asarray(doc_vecs, dtype=np.float32)
    return (m @ q) / (np.linalg.norm(m, axis=1) * np.linalg.norm(q) + 1e-12)


def tfidf_scores(query: str, docs: list[str]) -> np.ndarray:
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics.pairwise import cosine_similarity
    matrix = TfidfVectorizer(lowercase=True, stop_words="english", ngram_range=(1, 2)).fit_transform(docs + [query])
    return cosine_similarity(matrix[-1], matrix[:-1])[0]


def rank(query: str, items: list[dict], text_of, top_n: int = 10) -> tuple[list[dict], str]:
    """items: dicts that may carry an 'embedding' list. text_of(item) -> text used by the TF-IDF fallback.
    Returns (items with a 'score' field, best first, embedding removed), method name."""
    if not items:
        return [], "none"
    qv = embed([query])
    with_vec = [it for it in items if it.get("embedding")]
    if qv is not None and with_vec:
        scores, pool, method, floor = cosine_scores(qv[0], [it["embedding"] for it in with_vec]), with_vec, "sentence-bert", MIN_SEMANTIC_SCORE
    else:
        scores, pool, method, floor = tfidf_scores(query, [text_of(it) for it in items]), items, "tfidf", MIN_TFIDF_SCORE
    ranked = sorted(zip(pool, scores), key=lambda p: -p[1])
    out = [{**{k: v for k, v in it.items() if k != "embedding"}, "score": round(float(sc), 3)}
           for it, sc in ranked if sc >= floor]
    return out[:top_n], method
```

- **Verify (live, downloads the model once; needs internet):**
  ```powershell
  python -c "from app.services import embeddings as e; v = e.embed(['pepper vine wilting', 'black pepper plant drying', 'price of rubber sheet']); import numpy as np; print(len(v[0]), np.round(e.cosine_scores(v[0], v[1:]), 2))"
  ```
  Expected: `384 [a b]` where the first number is clearly larger than the second (for example `[0.6 0.1]`). If the download is blocked, set `ENABLE_SEMANTIC_SEARCH=false` in `backend\.env`, note it in the report and continue: the TF-IDF fallback is used.

### Step S-02: Forum router

- **Files (NEW):** `backend/app/routers/forum.py`, `backend/tests/test_forum_api.py`.
- **Do:** create `backend/app/routers/forum.py`:

```python
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from ..auth import CurrentUser, get_current_user
from ..db import get_db
from ..notify import notify
from ..services import embeddings

router = APIRouter(prefix="/api/forum", tags=["Forum"])
Category = Literal["question", "discussion", "faq", "market", "pest_disease", "wildlife", "weather"]
POST_COLUMNS = "id,user_id,title,body,category,crop_type,reply_count,created_at,profiles(name,role,district)"
SEARCH_POOL = 2000


class PostIn(BaseModel):
    title: str = Field(min_length=5, max_length=200)
    body: str = Field(min_length=10, max_length=5000)
    category: Category = "question"
    crop_type: str | None = Field(default=None, max_length=30)


class ReplyIn(BaseModel):
    body: str = Field(min_length=2, max_length=5000)


@router.get("/posts")
def list_posts(category: str | None = None, crop_type: str | None = None, limit: int = Query(default=20, ge=1, le=50),
               offset: int = Query(default=0, ge=0), _: CurrentUser = Depends(get_current_user)):
    q = get_db().table("forum_posts").select(POST_COLUMNS)
    if category:
        q = q.eq("category", category)
    if crop_type:
        q = q.eq("crop_type", crop_type)
    rows = q.order("created_at", desc=True).range(offset, offset + limit - 1).execute().data
    return {"success": True, "count": len(rows), "posts": rows}


@router.post("/posts", status_code=201)
def create_post(body: PostIn, user: CurrentUser = Depends(get_current_user)):
    vec = embeddings.embed([body.title + ". " + body.body])
    row = {**body.model_dump(), "user_id": user.id, "embedding": vec[0] if vec else None}
    post = get_db().table("forum_posts").insert(row).execute().data[0]
    post.pop("embedding", None)
    return {"success": True, "post": post}


# IMPORTANT: "/search" and "/experts" are declared before "/posts/{post_id}" on purpose.
@router.get("/search")
def search_posts(q: str = Query(min_length=2, max_length=300), top_n: int = Query(default=10, ge=1, le=30),
                 _: CurrentUser = Depends(get_current_user)):
    rows = get_db().table("forum_posts").select("id,user_id,title,body,category,crop_type,reply_count,created_at,embedding").order("created_at", desc=True).limit(SEARCH_POOL).execute().data
    results, method = embeddings.rank(q, rows, lambda p: p["title"] + " " + p["body"], top_n)
    return {"success": True, "query": q, "method": method, "count": len(results), "posts": results}


@router.get("/experts")
def recommend_experts(q: str = Query(min_length=2, max_length=300), top_n: int = Query(default=5, ge=1, le=20),
                      _: CurrentUser = Depends(get_current_user)):
    rows = get_db().table("profiles").select("id,name,role,district,expertise,expertise_embedding").in_("role", ["officer", "cooperative"]).execute().data
    items = [{"id": r["id"], "name": r["name"], "role": r["role"], "district": r["district"], "expertise": r["expertise"],
              "embedding": r.get("expertise_embedding")} for r in rows if r.get("expertise")]
    results, method = embeddings.rank(q, items, lambda p: p["expertise"], top_n)
    return {"success": True, "query": q, "method": method, "count": len(results), "experts": results}


@router.get("/posts/{post_id}")
def get_post(post_id: str, _: CurrentUser = Depends(get_current_user)):
    db = get_db()
    rows = db.table("forum_posts").select(POST_COLUMNS).eq("id", post_id).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Post not found")
    replies = db.table("forum_replies").select("id,post_id,user_id,body,is_expert_answer,created_at,profiles(name,role,district)").eq("post_id", post_id).order("created_at").execute().data
    return {"success": True, "post": rows[0], "replies": replies}


@router.post("/posts/{post_id}/replies", status_code=201)
def add_reply(post_id: str, body: ReplyIn, user: CurrentUser = Depends(get_current_user)):
    db = get_db()
    rows = db.table("forum_posts").select("id,user_id,title,reply_count").eq("id", post_id).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Post not found")
    post = rows[0]
    reply = db.table("forum_replies").insert({"post_id": post_id, "user_id": user.id, "body": body.body,
                                              "is_expert_answer": user.role in ("officer", "admin")}).execute().data[0]
    db.table("forum_posts").update({"reply_count": (post["reply_count"] or 0) + 1}).eq("id", post_id).execute()
    if post["user_id"] != user.id:
        notify(user_id=post["user_id"], kind="forum", title="New reply to your post", body="%s replied to '%s'." % (user.name or "Someone", post["title"][:80]),
               severity="info", ref_table="forum_posts", ref_id=post_id, dedupe_key="forum_reply:%s" % reply["id"])
    return {"success": True, "reply": reply}


@router.delete("/posts/{post_id}")
def delete_post(post_id: str, user: CurrentUser = Depends(get_current_user)):
    db = get_db()
    rows = db.table("forum_posts").select("id,user_id").eq("id", post_id).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Post not found")
    if rows[0]["user_id"] != user.id and not user.is_staff:
        raise HTTPException(status_code=403, detail="Only the author, an officer or an admin can delete this post")
    db.table("forum_posts").delete().eq("id", post_id).execute()
    return {"success": True, "deleted_id": post_id}
```

  Create `backend/tests/test_forum_api.py`:

```python
from tests.conftest import FARMER, OFFICER


def test_forum_post_search_reply(client, as_user):
    as_user(FARMER)
    p = client.post("/api/forum/posts", json={"title": "Pepper vines wilting suddenly", "body": "Leaves turn yellow and the vine dies within two weeks after heavy rain.", "category": "pest_disease", "crop_type": "pepper"}).json()["post"]
    client.post("/api/forum/posts", json={"title": "Best time to tap rubber", "body": "When should tapping start in the morning for good latex yield?"})
    s = client.get("/api/forum/search", params={"q": "pepper vine wilting"}).json()
    assert s["method"] == "tfidf" and s["posts"][0]["id"] == p["id"] and "embedding" not in s["posts"][0]
    as_user(OFFICER)
    assert client.post("/api/forum/posts/%s/replies" % p["id"], json={"body": "This looks like foot rot."}).json()["reply"]["is_expert_answer"] is True
    assert client.get("/api/forum/posts/%s" % p["id"]).json()["post"]["reply_count"] == 1
```

- **Verify:** `python -m pytest -q` prints `14 passed`.

### Step S-03: Booking scheduler

- **Files (NEW):** `backend/app/services/booking_scheduler.py`, `backend/tests/test_booking_scheduler.py`.
- **Do:** create `backend/app/services/booking_scheduler.py`:

```python
"""Greedy allocation of equipment bookings using a priority queue (heapq)."""
import heapq
from datetime import date, datetime, timezone

CATEGORY_WEIGHT = {"marginal": 30, "small": 20}   # anything else -> 10
MAX_WAIT_BONUS = 10                                # +1 per day waiting, capped


def _d(value) -> date:
    return value if isinstance(value, date) else date.fromisoformat(str(value)[:10])


def priority_score(farmer_category: str | None, created_at: str, now: datetime | None = None) -> int:
    now = now or datetime.now(timezone.utc)
    created = datetime.fromisoformat(created_at.replace("Z", "+00:00"))
    waited_days = max(0, (now - created).days)
    return CATEGORY_WEIGHT.get(farmer_category or "", 10) + min(MAX_WAIT_BONUS, waited_days)


def overlaps(a_from, a_to, b_from, b_to) -> bool:
    """Date ranges are inclusive on both ends."""
    return _d(a_from) <= _d(b_to) and _d(b_from) <= _d(a_to)


def allocate(pending: list[dict], approved: list[dict]) -> tuple[list[str], list[str]]:
    """Decide pending bookings of ONE equipment item.

    Each booking dict needs: id, from_date, to_date, priority_score, created_at.
    Order of service: higher priority_score first, then shorter rental, then earlier request.
    A booking is approved when it overlaps nothing already approved; otherwise rejected.
    Returns (approve_ids, reject_ids).
    """
    heap = []
    for b in pending:
        days = (_d(b["to_date"]) - _d(b["from_date"])).days + 1
        heapq.heappush(heap, (-int(b["priority_score"]), days, str(b["created_at"]), str(b["id"]), b))
    taken = [(b["from_date"], b["to_date"]) for b in approved]
    approve_ids, reject_ids = [], []
    while heap:
        *_, b = heapq.heappop(heap)
        if any(overlaps(b["from_date"], b["to_date"], f, t) for f, t in taken):
            reject_ids.append(b["id"])
        else:
            approve_ids.append(b["id"])
            taken.append((b["from_date"], b["to_date"]))
    return approve_ids, reject_ids
```

  Create `backend/tests/test_booking_scheduler.py`:

```python
from datetime import datetime, timezone

from app.services import booking_scheduler as bs


def test_allocate():
    now = datetime(2026, 11, 10, tzinfo=timezone.utc)
    p = lambda cat, created: bs.priority_score(cat, created, now)
    pending = [
        {"id": "a", "from_date": "2026-12-01", "to_date": "2026-12-05", "priority_score": p("other", "2026-11-09T00:00:00Z"), "created_at": "2026-11-09T00:00:00Z"},
        {"id": "b", "from_date": "2026-12-04", "to_date": "2026-12-06", "priority_score": p("marginal", "2026-11-09T10:00:00Z"), "created_at": "2026-11-09T10:00:00Z"},
        {"id": "c", "from_date": "2026-12-07", "to_date": "2026-12-08", "priority_score": p("small", "2026-11-01T00:00:00Z"), "created_at": "2026-11-01T00:00:00Z"},
    ]
    approved = [{"from_date": "2026-12-08", "to_date": "2026-12-09"}]
    ok, no = bs.allocate(pending, approved)
    assert ok == ["b"] and set(no) == {"a", "c"}
```

- **Verify:** `python -m pytest -q tests/test_booking_scheduler.py` prints `1 passed`.

### Step S-04: Equipment and bookings router

- **Files (NEW):** `backend/app/routers/equipment.py`, `backend/tests/test_equipment_api.py`.
- **Do:** create `backend/app/routers/equipment.py`. Keep `/equipment/mine` above `/equipment/{equipment_id}` routes as given.

```python
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator

from ..auth import CurrentUser, get_current_user
from ..common import now_iso
from ..db import get_db
from ..notify import notify
from ..services import booking_scheduler

router = APIRouter(prefix="/api", tags=["Equipment Rental"])
EquipmentType = Literal["sprayer", "brush_cutter", "tiller", "tractor", "pump", "dryer", "ladder", "chainsaw", "transport", "other"]
EQUIPMENT_COLUMNS = "id,owner_id,name,type,description,district,rate_per_day,status,created_at,profiles(name,phone,role)"
BOOKING_COLUMNS = "id,equipment_id,renter_id,from_date,to_date,status,priority_score,total_cost,note,decided_at,created_at"
MAX_RENTAL_DAYS = 30


class EquipmentIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    type: EquipmentType
    description: str | None = Field(default=None, max_length=1000)
    district: str = Field(min_length=1, max_length=50)
    rate_per_day: float = Field(ge=0, le=100000)


class EquipmentUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=100)
    description: str | None = Field(default=None, max_length=1000)
    district: str | None = None
    rate_per_day: float | None = Field(default=None, ge=0, le=100000)
    status: Literal["available", "maintenance", "retired"] | None = None


class BookingIn(BaseModel):
    from_date: date
    to_date: date
    note: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def check_dates(self):
        if self.to_date < self.from_date:
            raise ValueError("to_date must be on or after from_date")
        if self.from_date < date.today():
            raise ValueError("from_date cannot be in the past")
        if (self.to_date - self.from_date).days + 1 > MAX_RENTAL_DAYS:
            raise ValueError("A booking can be at most %d days" % MAX_RENTAL_DAYS)
        return self


class DecisionIn(BaseModel):
    decision: Literal["approve", "reject"]


def _equipment_or_404(equipment_id: str) -> dict:
    rows = get_db().table("equipment").select("*").eq("id", equipment_id).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Equipment not found")
    return rows[0]


def _owned_equipment(equipment_id: str, user: CurrentUser) -> dict:
    eq = _equipment_or_404(equipment_id)
    if eq["owner_id"] != user.id and user.role != "admin":
        raise HTTPException(status_code=403, detail="Only the owner can manage this equipment")
    return eq


def _bookings(equipment_id: str, status: str) -> list[dict]:
    return get_db().table("bookings").select(BOOKING_COLUMNS).eq("equipment_id", equipment_id).eq("status", status).execute().data


def _set_status(booking: dict, status: str, equipment_name: str) -> None:
    get_db().table("bookings").update({"status": status, "decided_at": now_iso()}).eq("id", booking["id"]).execute()
    notify(user_id=booking["renter_id"], kind="booking", title="Booking %s: %s" % (status, equipment_name),
           body="Your request for %s to %s was %s." % (booking["from_date"], booking["to_date"], status),
           severity="info", ref_table="bookings", ref_id=booking["id"], dedupe_key="booking:%s:%s" % (booking["id"], status))


# ---------- equipment ----------

@router.get("/equipment")
def list_equipment(type: str | None = None, district: str | None = None, from_date: date | None = None,
                   to_date: date | None = None, _: CurrentUser = Depends(get_current_user)):
    q = get_db().table("equipment").select(EQUIPMENT_COLUMNS).eq("status", "available")
    if type:
        q = q.eq("type", type)
    if district:
        q = q.eq("district", district)
    items = q.order("created_at", desc=True).limit(200).execute().data
    if from_date and to_date and items:
        busy = get_db().table("bookings").select("equipment_id,from_date,to_date").eq("status", "approved").in_("equipment_id", [i["id"] for i in items]).execute().data
        for i in items:
            i["available_for_dates"] = not any(b["equipment_id"] == i["id"] and booking_scheduler.overlaps(from_date, to_date, b["from_date"], b["to_date"]) for b in busy)
    return {"success": True, "count": len(items), "equipment": items}


@router.get("/equipment/mine")
def my_equipment(user: CurrentUser = Depends(get_current_user)):
    items = get_db().table("equipment").select("*").eq("owner_id", user.id).order("created_at", desc=True).execute().data
    return {"success": True, "count": len(items), "equipment": items}


@router.post("/equipment", status_code=201)
def create_equipment(body: EquipmentIn, user: CurrentUser = Depends(get_current_user)):
    item = get_db().table("equipment").insert({**body.model_dump(), "owner_id": user.id, "status": "available"}).execute().data[0]
    return {"success": True, "equipment": item}


@router.patch("/equipment/{equipment_id}")
def update_equipment(equipment_id: str, body: EquipmentUpdate, user: CurrentUser = Depends(get_current_user)):
    _owned_equipment(equipment_id, user)
    changes = body.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=400, detail="No fields to update")
    return {"success": True, "equipment": get_db().table("equipment").update(changes).eq("id", equipment_id).execute().data[0]}


@router.delete("/equipment/{equipment_id}")
def retire_equipment(equipment_id: str, user: CurrentUser = Depends(get_current_user)):
    _owned_equipment(equipment_id, user)
    get_db().table("equipment").update({"status": "retired"}).eq("id", equipment_id).execute()
    return {"success": True, "retired_id": equipment_id}


# ---------- bookings ----------

@router.post("/equipment/{equipment_id}/bookings", status_code=201)
def request_booking(equipment_id: str, body: BookingIn, user: CurrentUser = Depends(get_current_user)):
    eq = _equipment_or_404(equipment_id)
    if eq["status"] != "available":
        raise HTTPException(status_code=409, detail="This equipment is not available for booking")
    if eq["owner_id"] == user.id:
        raise HTTPException(status_code=400, detail="You cannot book your own equipment")
    if any(booking_scheduler.overlaps(body.from_date, body.to_date, b["from_date"], b["to_date"]) for b in _bookings(equipment_id, "approved")):
        raise HTTPException(status_code=409, detail="The equipment is already booked for some of these dates")
    days = (body.to_date - body.from_date).days + 1
    row = {"equipment_id": equipment_id, "renter_id": user.id, "from_date": body.from_date.isoformat(), "to_date": body.to_date.isoformat(),
           "status": "pending", "note": body.note, "total_cost": round(days * float(eq["rate_per_day"]), 2),
           "priority_score": booking_scheduler.priority_score(user.farmer_category, now_iso())}
    booking = get_db().table("bookings").insert(row).execute().data[0]
    notify(user_id=eq["owner_id"], kind="booking", title="New booking request: %s" % eq["name"],
           body="%s asked for %s to %s." % (user.name or "A farmer", row["from_date"], row["to_date"]), severity="info",
           ref_table="bookings", ref_id=booking["id"], dedupe_key="booking_new:%s" % booking["id"])
    return {"success": True, "booking": booking}


@router.get("/equipment/{equipment_id}/bookings")
def equipment_bookings(equipment_id: str, user: CurrentUser = Depends(get_current_user)):
    _owned_equipment(equipment_id, user)
    rows = get_db().table("bookings").select(BOOKING_COLUMNS + ",profiles(name,phone,district)").eq("equipment_id", equipment_id).order("from_date").execute().data
    return {"success": True, "count": len(rows), "bookings": rows}


@router.post("/equipment/{equipment_id}/allocate")
def allocate_bookings(equipment_id: str, user: CurrentUser = Depends(get_current_user)):
    """Run the priority-queue scheduler over every pending request of this equipment."""
    eq = _owned_equipment(equipment_id, user)
    pending = _bookings(equipment_id, "pending")
    for b in pending:                                   # refresh waiting-time bonus before allocating
        prof = get_db().table("profiles").select("farmer_category").eq("id", b["renter_id"]).limit(1).execute().data
        b["priority_score"] = booking_scheduler.priority_score(prof[0]["farmer_category"] if prof else None, b["created_at"])
    approve_ids, reject_ids = booking_scheduler.allocate(pending, _bookings(equipment_id, "approved"))
    by_id = {b["id"]: b for b in pending}
    for bid in approve_ids:
        _set_status(by_id[bid], "approved", eq["name"])
    for bid in reject_ids:
        _set_status(by_id[bid], "rejected", eq["name"])
    return {"success": True, "approved": approve_ids, "rejected": reject_ids}


@router.get("/bookings/mine")
def my_bookings(user: CurrentUser = Depends(get_current_user)):
    rows = get_db().table("bookings").select(BOOKING_COLUMNS + ",equipment(name,type,district,rate_per_day)").eq("renter_id", user.id).order("created_at", desc=True).execute().data
    return {"success": True, "count": len(rows), "bookings": rows}


@router.post("/bookings/{booking_id}/decision")
def decide_booking(booking_id: str, body: DecisionIn, user: CurrentUser = Depends(get_current_user)):
    rows = get_db().table("bookings").select(BOOKING_COLUMNS).eq("id", booking_id).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Booking not found")
    booking = rows[0]
    eq = _owned_equipment(booking["equipment_id"], user)
    if booking["status"] != "pending":
        raise HTTPException(status_code=409, detail="Only pending bookings can be decided")
    if body.decision == "approve" and any(booking_scheduler.overlaps(booking["from_date"], booking["to_date"], b["from_date"], b["to_date"]) for b in _bookings(eq["id"], "approved")):
        raise HTTPException(status_code=409, detail="These dates overlap an approved booking")
    status = "approved" if body.decision == "approve" else "rejected"
    _set_status(booking, status, eq["name"])
    return {"success": True, "booking_id": booking_id, "status": status}


@router.post("/bookings/{booking_id}/cancel")
def cancel_booking(booking_id: str, user: CurrentUser = Depends(get_current_user)):
    rows = get_db().table("bookings").select(BOOKING_COLUMNS).eq("id", booking_id).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Booking not found")
    if rows[0]["renter_id"] != user.id:
        raise HTTPException(status_code=403, detail="Only the renter can cancel this booking")
    if rows[0]["status"] not in ("pending", "approved"):
        raise HTTPException(status_code=409, detail="This booking can no longer be cancelled")
    get_db().table("bookings").update({"status": "cancelled", "decided_at": now_iso()}).eq("id", booking_id).execute()
    return {"success": True, "booking_id": booking_id, "status": "cancelled"}
```

  Create `backend/tests/test_equipment_api.py`:

```python
from tests.conftest import FARMER, FARMER2, OFFICER


def test_equipment_booking_allocation(client, as_user):
    as_user(OFFICER)
    eq = client.post("/api/equipment", json={"name": "Power sprayer", "type": "sprayer", "district": "Idukki", "rate_per_day": 300}).json()["equipment"]
    url = "/api/equipment/%s/bookings" % eq["id"]
    assert client.post(url, json={"from_date": "2099-01-01", "to_date": "2099-01-03"}).status_code == 400   # own equipment
    as_user(FARMER)
    a = client.post(url, json={"from_date": "2099-01-01", "to_date": "2099-01-05"}).json()["booking"]
    assert a["total_cost"] == 1500 and a["status"] == "pending"
    assert client.post(url, json={"from_date": "2099-01-05", "to_date": "2099-01-01"}).status_code == 422
    as_user(FARMER2)
    b = client.post(url, json={"from_date": "2099-01-04", "to_date": "2099-01-06"}).json()["booking"]
    assert client.post("/api/equipment/%s/allocate" % eq["id"]).status_code == 403
    as_user(OFFICER)
    result = client.post("/api/equipment/%s/allocate" % eq["id"]).json()
    assert result["approved"] == [b["id"]] and result["rejected"] == [a["id"]]                              # marginal farmer first
    as_user(FARMER)
    assert client.post(url, json={"from_date": "2099-01-06", "to_date": "2099-01-07"}).status_code == 409
```

- **Verify:** `python -m pytest -q` prints `16 passed`.

### Step S-05: News

- **Files (NEW):** `backend/app/data/news_feeds.json`, `backend/app/services/news_fetcher.py`, `backend/app/routers/news.py`.
- **Do:** create `backend/app/data/news_feeds.json`:

```json
{
  "feeds": [
    {"source": "The Hindu - Agriculture", "url": "https://www.thehindu.com/sci-tech/agriculture/feeder/default.rss"},
    {"source": "The Hindu - Kerala", "url": "https://www.thehindu.com/news/national/kerala/feeder/default.rss"},
    {"source": "Down To Earth - Agriculture", "url": "https://www.downtoearth.org.in/rss/agriculture"}
  ],
  "relevance_keywords": ["farm", "farmer", "agricultur", "plantation", "rubber", "pepper", "cardamom", "coffee", "tea ", "nutmeg", "coconut", "crop", "monsoon", "rain", "flood", "landslide", "krishi", "subsidy", "wild boar", "elephant", "spices board", "horticultur"],
  "categories": {
    "weather": ["rain", "monsoon", "flood", "landslide", "imd", "cyclone", "heat", "drought", "weather"],
    "wildlife": ["elephant", "wild boar", "tiger", "leopard", "monkey", "wildlife", "human-animal", "forest department"],
    "scheme": ["scheme", "subsidy", "pm-kisan", "insurance", "loan", "grant", "compensation", "msp", "support price"],
    "market": ["price", "market", "export", "auction", "tariff", "demand"],
    "pest": ["disease", "pest", "blight", "rot", "fungus", "virus", "outbreak"]
  }
}
```

  Create `backend/app/services/news_fetcher.py`:

```python
"""News aggregation: read RSS feeds, keep relevant items, tag a category, upsert into news_items."""
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from time import mktime

import feedparser

from ..db import get_db

CONFIG = json.loads((Path(__file__).resolve().parent.parent / "data" / "news_feeds.json").read_text(encoding="utf-8"))
MAX_PER_FEED = 30


def categorise(text: str) -> str:
    t = text.lower()
    for category, words in CONFIG["categories"].items():
        if any(w in t for w in words):
            return category
    return "general"


def is_relevant(text: str) -> bool:
    t = " " + text.lower() + " "
    return any(w in t for w in CONFIG["relevance_keywords"])


def parse_feed(source: str, parsed) -> list[dict]:
    items = []
    for e in parsed.entries[:MAX_PER_FEED]:
        title, link = (e.get("title") or "").strip(), (e.get("link") or "").strip()
        summary = re.sub(r"<[^>]+>", "", e.get("summary") or "").strip()[:500]
        if not title or not link or not is_relevant(title + " " + summary):
            continue
        t = e.get("published_parsed") or e.get("updated_parsed")
        published = datetime.fromtimestamp(mktime(t), tz=timezone.utc) if t else datetime.now(timezone.utc)
        items.append({"title": title[:300], "source": source, "url": link, "summary": summary,
                      "category": categorise(title + " " + summary), "published_at": published.isoformat()})
    return items


def refresh_news() -> dict:
    fetched, failed = [], []
    for feed in CONFIG["feeds"]:
        try:
            parsed = feedparser.parse(feed["url"])
            if parsed.bozo and not parsed.entries:
                raise RuntimeError(str(parsed.bozo_exception))
            fetched += parse_feed(feed["source"], parsed)
        except Exception as e:
            failed.append({"source": feed["source"], "error": repr(e)[:200]})
    unique = list({item["url"]: item for item in fetched}.values())
    if unique:
        get_db().table("news_items").upsert(unique, on_conflict="url", ignore_duplicates=True).execute()
    return {"fetched": len(unique), "failed_feeds": failed}
```

  Create `backend/app/routers/news.py`:

```python
from fastapi import APIRouter, Query

from ..db import get_db

router = APIRouter(prefix="/api/news", tags=["News"])
CATEGORIES = ("weather", "wildlife", "scheme", "market", "pest", "general")


@router.get("")
def list_news(category: str | None = None, limit: int = Query(default=30, ge=1, le=100), offset: int = Query(default=0, ge=0)):
    q = get_db().table("news_items").select("id,title,source,category,url,summary,published_at")
    if category:
        q = q.eq("category", category)
    rows = q.order("published_at", desc=True).range(offset, offset + limit - 1).execute().data
    return {"success": True, "count": len(rows), "news": rows}
```

- **Verify:**
  ```powershell
  python -c "from app.services import news_fetcher as n; print(n.categorise('IMD issues heavy rain alert'), n.categorise('Rubber price rises'), n.is_relevant('Cricket score'), n.is_relevant('Pepper farmers seek subsidy'))"
  python -c "from app.services.news_fetcher import refresh_news; print(refresh_news())"
  curl.exe -s "http://localhost:8000/api/news?limit=3"
  ```
  Expected: `weather market False True`; then `{'fetched': N, 'failed_feeds': [...]}`; then up to 3 news items. If every feed is in `failed_feeds`, this is HUMAN TASK H-08 (replace the feed URLs); the code is still correct.

### Step S-06: Dashboard router

- **Files (NEW):** `backend/app/routers/dashboard.py`, `backend/tests/test_dashboard_api.py`.
- **Do:** create `backend/app/routers/dashboard.py`:

```python
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends

from ..auth import CurrentUser, get_current_user
from ..common import BUCKET_WILDLIFE, get_farm_or_404, signed_url
from ..db import get_db
from ..services import advisory_engine, farm_context, weather_client

router = APIRouter(prefix="/api/farms", tags=["Dashboard"])


@router.get("/{farm_id}/dashboard")
def farm_dashboard(farm_id: str, user: CurrentUser = Depends(get_current_user)):
    """One call for the home screen. Every section degrades to null/[] instead of failing the request."""
    farm = get_farm_or_404(farm_id, user)
    db = get_db()
    weather = risk = None
    try:
        weather = farm_context.farm_weather(farm)
        risk = farm_context.farm_risk(farm, weather)
    except Exception as e:
        print("dashboard weather unavailable:", repr(e))
    month = datetime.now(weather_client.IST).month
    advisories = advisory_engine.evaluate_rules(farm["crop_type"], month, farm_context.rule_context(farm, weather, risk))[:3]
    since = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat()
    events = db.table("wildlife_events").select("id,animal,confidence,image_path,detected_at,acknowledged").eq("farm_id", farm_id).order("detected_at", desc=True).limit(3).execute().data
    for e in events:
        e["image_url"] = signed_url(BUCKET_WILDLIFE, e.pop("image_path", None))
    events_24h = db.table("wildlife_events").select("id", count="exact").eq("farm_id", farm_id).gte("detected_at", since).execute().count
    return {
        "success": True,
        "farm": farm,
        "weather": None if not weather else {"today": weather["daily"][0] if weather["daily"] else None, "current": weather["current"],
                                             "stale": weather["stale"], "provider": weather["provider"]},
        "risk": None if not risk else {k: risk[k] for k in ("risk_level", "risk_score", "reasons", "method")},
        "weather_alerts": db.table("weather_alerts").select("*").eq("farm_id", farm_id).order("issued_at", desc=True).limit(3).execute().data,
        "wildlife": {"events_last_24h": events_24h or 0, "recent": events},
        "disease_reports": db.table("disease_reports").select("id,predicted_class,confidence,status,created_at").eq("farm_id", farm_id).order("created_at", desc=True).limit(3).execute().data,
        "advisories": advisories,
        "unread_notifications": db.table("notifications").select("id", count="exact").eq("user_id", user.id).eq("is_read", False).execute().count or 0,
    }
```

  Create `backend/tests/test_dashboard_api.py`:

```python
def test_dashboard_has_every_section(client, farm):
    dash = client.get("/api/farms/%s/dashboard" % farm["id"]).json()
    assert dash["success"] and dash["farm"]["id"] == farm["id"]
    assert dash["risk"]["risk_level"] in ("low", "moderate", "high", "severe")
    assert dash["weather"]["today"]["rain_mm"] == 150.0
    assert dash["advisories"] and dash["wildlife"] == {"events_last_24h": 0, "recent": []}
    assert dash["disease_reports"] == [] and dash["unread_notifications"] == 0
```

- **Verify:** `python -m pytest -q` prints `17 passed`.

### Step S-07: Jobs router and the re-embedding script

- **Files (NEW):** `backend/app/routers/jobs.py`, `backend/tests/test_jobs_api.py`, `backend/scripts/reembed_forum.py`.
- **Do:** create `backend/app/routers/jobs.py`:

```python
import secrets

from fastapi import APIRouter, Header, HTTPException

from ..config import get_settings
from ..services.alert_jobs import JOBS

router = APIRouter(prefix="/api/jobs", tags=["Jobs"])


@router.post("/run/{job_name}")
def run_job(job_name: str, x_cron_secret: str | None = Header(default=None)):
    """Called by an external scheduler (cron-job.org or GitHub Actions) because free hosts sleep."""
    expected = get_settings().CRON_SECRET
    if not expected or not x_cron_secret or not secrets.compare_digest(x_cron_secret, expected):
        raise HTTPException(status_code=401, detail="Invalid cron secret")
    if job_name not in JOBS:
        raise HTTPException(status_code=404, detail="Unknown job. Use one of: " + ", ".join(JOBS))
    return {"success": True, "job": job_name, "result": JOBS[job_name]()}
```

  Create `backend/tests/test_jobs_api.py`:

```python
def test_jobs_need_secret(client, fake_db, farm):
    assert client.post("/api/jobs/run/weather_alerts").status_code == 401
    r = client.post("/api/jobs/run/weather_alerts", headers={"X-Cron-Secret": "test-cron-secret"})
    assert r.status_code == 200 and r.json()["result"]["farms_checked"] == 1
    assert client.post("/api/jobs/run/nope", headers={"X-Cron-Secret": "test-cron-secret"}).status_code == 404
```

  Create `backend/scripts/reembed_forum.py`:

```python
"""Recompute embeddings for forum posts and officer expertise. Run after changing EMBEDDING_MODEL
or after turning ENABLE_SEMANTIC_SEARCH on.  Usage (from backend/):  python scripts/reembed_forum.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.db import get_db                      # noqa: E402
from app.services import embeddings            # noqa: E402

if not embeddings.semantic_available():
    raise SystemExit("Embedding model is not available. Check ENABLE_SEMANTIC_SEARCH and the fastembed install.")
db = get_db()
posts = db.table("forum_posts").select("id,title,body").execute().data
for i in range(0, len(posts), 32):
    batch = posts[i:i + 32]
    for post, vec in zip(batch, embeddings.embed([p["title"] + ". " + p["body"] for p in batch])):
        db.table("forum_posts").update({"embedding": vec}).eq("id", post["id"]).execute()
experts = [p for p in db.table("profiles").select("id,expertise").execute().data if p.get("expertise")]
for person, vec in zip(experts, embeddings.embed([p["expertise"] for p in experts]) if experts else []):
    db.table("profiles").update({"expertise_embedding": vec}).eq("id", person["id"]).execute()
print("re-embedded %d posts and %d expert profiles" % (len(posts), len(experts)))
```

- **Verify:** `python -m pytest -q` prints `18 passed`. With the server running, `curl.exe -s http://localhost:8000/api/health` lists all 14 routers. With the value of `CRON_SECRET` from `backend\.env` in `$secret`:
  ```powershell
  curl.exe -s -X POST -H "X-Cron-Secret: $secret" http://localhost:8000/api/jobs/run/weather_alerts
  curl.exe -s -o NUL -w "%{http_code}" -X POST http://localhost:8000/api/jobs/run/weather_alerts
  ```
  Expected: `{"success":true,"job":"weather_alerts","result":{"farms_checked":...}}` and `401`.

### Step S-08: Community pages and the home dashboard

- Do steps **P-14** (Forum), **P-15** (Forum post), **P-16** (Equipment), **P-17** (My Equipment), **P-18** (News) and **P-19** (Home dashboard) in `10-frontend.md`.
