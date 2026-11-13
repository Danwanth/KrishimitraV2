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
