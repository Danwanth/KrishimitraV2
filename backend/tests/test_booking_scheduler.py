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
