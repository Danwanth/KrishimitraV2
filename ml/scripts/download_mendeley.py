import sys, pathlib, requests
OUT = pathlib.Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
for ds in (sys.argv[2:] or ["t2r6rszp5c", "tgv3zb82nd", "j32xdt2ff5"]):
    m = requests.get(f"https://data.mendeley.com/public-api/datasets/{ds}", timeout=60).json()
    files = requests.get(f"https://data.mendeley.com/public-api/datasets/{ds}/files?folder_id=root&version={m['version']}", timeout=60).json()
    for f in files:
        dest = OUT / ds / f["filename"]; dest.parent.mkdir(parents=True, exist_ok=True)
        if dest.exists() and dest.stat().st_size == f["size"]:
            print("have", dest.name, flush=True); continue
        print("get", ds, f["filename"], f["size"], flush=True)
        with requests.get(f["content_details"]["download_url"], stream=True, timeout=120) as r:
            r.raise_for_status()
            with open(dest, "wb") as fh:
                for chunk in r.iter_content(1 << 20): fh.write(chunk)
        print("done", dest.name, dest.stat().st_size, flush=True)
