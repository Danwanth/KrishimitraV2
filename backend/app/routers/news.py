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
