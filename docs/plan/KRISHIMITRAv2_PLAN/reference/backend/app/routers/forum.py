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
