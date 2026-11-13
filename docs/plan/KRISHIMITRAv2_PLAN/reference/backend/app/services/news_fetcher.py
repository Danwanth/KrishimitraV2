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
