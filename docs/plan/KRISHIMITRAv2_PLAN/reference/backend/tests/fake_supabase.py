"""A tiny in-memory stand-in for the Supabase client, so tests need no network and no project."""
import copy
import re
import uuid
from datetime import datetime, timezone

# child table -> {embedded table: foreign key column in the child}
FOREIGN_KEYS = {
    "cameras": {"farms": "farm_id"},
    "disease_reports": {"farms": "farm_id"},
    "wildlife_events": {"cameras": "camera_id"},
    "forum_posts": {"profiles": "user_id"},
    "forum_replies": {"profiles": "user_id"},
    "equipment": {"profiles": "owner_id"},
    "bookings": {"profiles": "renter_id", "equipment": "equipment_id"},
}
DEFAULTS = {
    "notifications": {"is_read": False, "delivered_channels": ["in_app"]},
    "forum_posts": {"reply_count": 0},
    "wildlife_events": {"acknowledged": False},
    "government_schemes": {"is_active": True},
}
INT_ID_TABLES = {"government_schemes"}


class Result:
    def __init__(self, data, count=None):
        self.data, self.count = data, count


class Query:
    def __init__(self, db, table):
        self.db, self.table = db, table
        self.rows = db.tables.setdefault(table, [])
        self.filters, self.orders = [], []
        self.op, self.payload = "select", None
        self.columns, self.want_count = "*", False
        self.start, self.stop = 0, None
        self.on_conflict, self.ignore_duplicates = None, False

    # ---- operations ----
    def select(self, columns="*", count=None):
        self.columns, self.want_count = columns, count is not None
        return self

    def insert(self, payload):
        self.op, self.payload = "insert", payload
        return self

    def upsert(self, payload, on_conflict=None, ignore_duplicates=False):
        self.op, self.payload = "upsert", payload
        self.on_conflict, self.ignore_duplicates = on_conflict, ignore_duplicates
        return self

    def update(self, payload):
        self.op, self.payload = "update", payload
        return self

    def delete(self):
        self.op = "delete"
        return self

    # ---- filters ----
    def _f(self, fn):
        self.filters.append(fn)
        return self

    def eq(self, col, val): return self._f(lambda r: r.get(col) == val)
    def neq(self, col, val): return self._f(lambda r: r.get(col) != val)
    def in_(self, col, vals): return self._f(lambda r: r.get(col) in list(vals))
    def gte(self, col, val): return self._f(lambda r: r.get(col) is not None and str(r[col]) >= str(val))
    def lte(self, col, val): return self._f(lambda r: r.get(col) is not None and str(r[col]) <= str(val))
    def lt(self, col, val): return self._f(lambda r: r.get(col) is not None and str(r[col]) < str(val))

    def order(self, col, desc=False):
        self.orders.append((col, desc))
        return self

    def limit(self, n):
        self.stop = self.start + n
        return self

    def range(self, start, end):
        self.start, self.stop = start, end + 1
        return self

    # ---- execution ----
    def _new_row(self, payload):
        row = {**DEFAULTS.get(self.table, {}), **copy.deepcopy(payload)}
        if "id" not in row and self.table not in ("weather_cache",):
            row["id"] = (max([r["id"] for r in self.rows], default=0) + 1) if self.table in INT_ID_TABLES else str(uuid.uuid4())
        now = datetime.now(timezone.utc).isoformat()
        row.setdefault("created_at", now)
        if self.table == "weather_alerts":
            row.setdefault("issued_at", now)
        return row

    def _project(self, row):
        """Return only the selected columns, like PostgREST does, and resolve embedded tables."""
        if self.columns.strip() == "*":
            return copy.deepcopy(row)
        out = {}
        for part in re.findall(r"\w+\([^)]*\)|[\w*]+", self.columns):
            if "(" in part:
                name, cols = part[:-1].split("(", 1)
                fk = FOREIGN_KEYS[self.table][name]
                parent = next((p for p in self.db.tables.get(name, []) if p.get("id") == row.get(fk)), None)
                out[name] = {c.strip(): parent.get(c.strip()) for c in cols.split(",")} if parent else None
            else:
                out[part] = copy.deepcopy(row.get(part))
        return out

    def execute(self):
        if self.op == "insert":
            payloads = self.payload if isinstance(self.payload, list) else [self.payload]
            new = [self._new_row(p) for p in payloads]
            self.rows.extend(new)
            return Result(copy.deepcopy(new))
        if self.op == "upsert":
            payloads = self.payload if isinstance(self.payload, list) else [self.payload]
            keys = [k.strip() for k in (self.on_conflict or "id").split(",")]
            out = []
            for p in payloads:
                match = next((r for r in self.rows if all(r.get(k) == p.get(k) for k in keys)), None)
                if match and self.ignore_duplicates:
                    continue
                if match:
                    match.update(copy.deepcopy(p))
                    out.append(copy.deepcopy(match))
                else:
                    row = self._new_row(p)
                    self.rows.append(row)
                    out.append(copy.deepcopy(row))
            return Result(out)
        matched = [r for r in self.rows if all(f(r) for f in self.filters)]
        if self.op == "update":
            for r in matched:
                r.update(copy.deepcopy(self.payload))
            return Result(copy.deepcopy(matched))
        if self.op == "delete":
            for r in matched:
                self.rows.remove(r)
            return Result(copy.deepcopy(matched))
        total = len(matched)
        for col, desc in reversed(self.orders):
            matched.sort(key=lambda r: (r.get(col) is None, str(r.get(col))), reverse=desc)
        matched = matched[self.start:self.stop]
        return Result([self._project(r) for r in matched], total if self.want_count else None)


class Bucket:
    def __init__(self, files, name):
        self.files, self.name = files, name

    def upload(self, path, data, options=None):
        self.files[(self.name, path)] = data

    def create_signed_url(self, path, expires_in):
        return {"signedURL": "https://fake.storage/%s/%s?token=test" % (self.name, path)}


class Storage:
    def __init__(self):
        self.files = {}

    def from_(self, name):
        return Bucket(self.files, name)


class FakeSupabase:
    def __init__(self):
        self.tables = {}
        self.storage = Storage()

    def table(self, name):
        return Query(self, name)
