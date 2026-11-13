"""Helper for applying SQL files and running queries with SUPABASE_DB_URL (backend/.env).

  python scripts/dbtool.py query "select 1"
  python scripts/dbtool.py apply ../supabase/migrations/001_extensions_and_helpers.sql [more files]
Never prints the connection string.
"""
import sys
from pathlib import Path

import psycopg
from dotenv import dotenv_values

URL = dotenv_values(Path(__file__).resolve().parent.parent / ".env")["SUPABASE_DB_URL"]


def main() -> None:
    cmd, args = sys.argv[1], sys.argv[2:]
    with psycopg.connect(URL, connect_timeout=20, autocommit=True) as conn:
        if cmd == "query":
            cur = conn.execute(args[0])
            if cur.description:
                print([d.name for d in cur.description])
                for row in cur.fetchall():
                    print(row)
        elif cmd == "apply":
            for f in args:
                conn.execute(Path(f).read_text(encoding="utf-8"))
                print("applied", Path(f).name)


if __name__ == "__main__":
    main()
