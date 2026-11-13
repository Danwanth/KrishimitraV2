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
