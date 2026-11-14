# ML-05 forum search evaluation

Posts and queries drafted by Claude; H-07c (human review of the set) still open. 20 posts, 10 paraphrased queries, hit = expected post in top 3.
Run: `python ../ml/scripts/eval_forum_search.py` from `backend/`.

**Sentence-BERT (all-MiniLM-L6-v2): 10/10**  |  **TF-IDF: 8/10**  |  target: at least 8/10 for Sentence-BERT

| Query | Expected post | Sentence-BERT | TF-IDF |
|---|---|---|---|
| my vines have yellow foliage because of waterlogging | Pepper leaves turning yellow after heavy rain | hit | hit |
| tuskers damaged the boundary | Elephants breaking my fence at night | hit | hit |
| can latex be collected while it keeps pouring | Should I stop rubber tapping in continuous rain | hit | MISS |
| beetle bores into the coffee seeds | Coffee berry borer control | hit | hit |
| financial help to plant new rubber saplings | Subsidy for replanting old rubber trees | hit | MISS |
| macaques stealing from palms | Monkeys eating coconuts | hit | hit |
| hire a spraying machine for the weekend | Renting a sprayer for two days | hit | hit |
| powdery mildew on young rubber foliage | White powder on rubber leaves after wintering | hit | hit |
| black roots and sudden collapse of black pepper | Pepper vine wilting suddenly | hit | hit |
| storm and flood warning, how to prepare | Heavy rain warning for Idukki | hit | hit |
