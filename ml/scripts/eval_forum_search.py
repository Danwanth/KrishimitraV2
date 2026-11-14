"""ML-05: forum search, Sentence-BERT vs TF-IDF. Run from backend/ with its venv:
  python ../ml/scripts/eval_forum_search.py
Uses app.services.embeddings.rank directly on 20 in-memory posts (nothing is written to the database).
Posts and queries were drafted by Claude (H-07c: a human should review and confirm them)."""
import os, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))
os.environ.setdefault("SUPABASE_URL", "http://x"); os.environ.setdefault("SUPABASE_SECRET_KEY", "x")
from app.services import embeddings

POSTS = [
 "Pepper leaves turning yellow after heavy rain|Lower leaves of my pepper vines are yellowing and dropping since the monsoon started. Drainage is poor.",
 "Elephants breaking my fence at night|Wild elephants entered the plantation twice this month and pushed down the boundary fence.",
 "Should I stop rubber tapping in continuous rain|Rain has continued for a week. Is it fine to tap or should I wait until the bark dries?",
 "Coffee berry borer control|Small holes in coffee berries and the beans are damaged inside. How do I control the borer?",
 "Cardamom capsules rotting before harvest|Cardamom capsules are turning brown and soft in the wet weather, looks like fungal rot.",
 "Subsidy for replanting old rubber trees|Is there any government scheme that pays part of the cost of replanting old low-yield rubber trees?",
 "Price of dry rubber this week|Sheet rubber price has dropped in Kottayam market. Should I hold my stock or sell now?",
 "Monkeys eating coconuts|Bonnet macaques are taking tender coconuts from my palms every morning. Any practical way to stop them?",
 "Red spots on tea leaves|Tea bushes have small reddish spots spreading on young leaves in my Munnar plot.",
 "Renting a sprayer for two days|Looking for a petrol knapsack sprayer to rent in Wayanad for the weekend.",
 "Crop insurance claim after flood|My nutmeg trees were damaged by flooding. How do I file a claim under the crop insurance scheme?",
 "White powder on rubber leaves after wintering|New rubber leaves are covered with a white powdery coating and falling off early.",
 "How much shade for cardamom|What shade percentage works best for cardamom in a hill plantation in Idukki?",
 "Pepper vine wilting suddenly|Whole pepper vines collapse within days, roots look black near the base.",
 "Wild boar digging up tapioca and roots|Wild pigs are digging my fields at night and ruining the tuber crop.",
 "Best fertilizer schedule for coconut|When and how much NPK should I apply to bearing coconut palms through the year?",
 "Loan waiver for small farmers|Are there any loan waiver or interest subvention schemes for marginal farmers this year?",
 "Brown patches on coffee leaves|Round brown patches with yellow edges on my arabica leaves, worse on shaded plants.",
 "Heavy rain warning for Idukki|IMD has given an orange alert for Idukki for the next three days, how should I protect my plantation?",
 "Sharing a brush cutter between neighbours|Three of us small farmers want to share one brush cutter and split the rental fairly.",
]
# (query, index of expected post)
QUERIES = [
 ("my vines have yellow foliage because of waterlogging", 0),
 ("tuskers damaged the boundary", 1),
 ("can latex be collected while it keeps pouring", 2),
 ("beetle bores into the coffee seeds", 3),
 ("financial help to plant new rubber saplings", 5),
 ("macaques stealing from palms", 7),
 ("hire a spraying machine for the weekend", 9),
 ("powdery mildew on young rubber foliage", 11),
 ("black roots and sudden collapse of black pepper", 13),
 ("storm and flood warning, how to prepare", 18),
]
docs = [{"id": i, "title": p.split("|")[0], "body": p.split("|")[1]} for i, p in enumerate(POSTS)]
text_of = lambda d: d["title"] + " " + d["body"]
sem_items = [{**d, "embedding": v} for d, v in zip(docs, embeddings.embed([text_of(d) for d in docs]))]

def run(items):
    hits, rows = 0, []
    for q, want in QUERIES:
        res, method = embeddings.rank(q, items, text_of, 3)
        top = [r["id"] for r in res]
        ok = want in top
        hits += ok
        rows.append((q, docs[want]["title"], ok, [docs[i]["title"] for i in top][:1], method))
    return hits, rows

h_sem, r_sem = run(sem_items)
h_tf, r_tf = run(docs)
out = ["# ML-05 forum search evaluation", "",
       "Posts and queries drafted by Claude; H-07c (human review of the set) still open. 20 posts, 10 paraphrased queries, hit = expected post in top 3.",
       "Run: `python ../ml/scripts/eval_forum_search.py` from `backend/`.", "",
       f"**Sentence-BERT (all-MiniLM-L6-v2): {h_sem}/10**  |  **TF-IDF: {h_tf}/10**  |  target: at least 8/10 for Sentence-BERT", "",
       "| Query | Expected post | Sentence-BERT | TF-IDF |", "|---|---|---|---|"]
for a, b in zip(r_sem, r_tf):
    out.append(f"| {a[0]} | {a[1]} | {'hit' if a[2] else 'MISS'} | {'hit' if b[2] else 'MISS'} |")
Path(__file__).resolve().parents[1].joinpath("results", "forum_search_eval.md").write_text("\n".join(out) + "\n", encoding="utf-8")
print("\n".join(out))
