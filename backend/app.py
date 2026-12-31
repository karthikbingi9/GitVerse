"""GitVerse public GitHub adapter and production web server."""

import functools
import json
import os
import re
import sqlite3
import time
import urllib.error
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles

from .analyze import MAX_ARCHIVE, analyze
from .guide import router

app = FastAPI(title="GitVerse")
app.include_router(router)
CACHE = os.getenv("GITVERSE_CACHE", "gitverse.sqlite")
API = "https://api.github.com/repos/"
WORKERS = ThreadPoolExecutor(max_workers=6)


def cached(ttl):
    def decorator(fn):
        @functools.wraps(fn)
        def wrapped(*args):
            key = json.dumps([fn.__name__, *args])
            with sqlite3.connect(CACHE) as db:
                db.execute(
                    "CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY, expiry INTEGER, data TEXT)"
                )
                hit = db.execute(
                    "SELECT data FROM cache WHERE key=? AND expiry>?",
                    (key, time.time()),
                ).fetchone()
                if hit:
                    return json.loads(hit[0])
            value = fn(*args)
            with sqlite3.connect(CACHE) as db:
                db.execute("DELETE FROM cache WHERE expiry < ?", (time.time(),))
                db.execute(
                    "INSERT OR REPLACE INTO cache VALUES (?,?,?)",
                    (key, time.time() + ttl, json.dumps(value)),
                )
                db.execute(
                    "DELETE FROM cache WHERE rowid NOT IN (SELECT rowid FROM cache ORDER BY rowid DESC LIMIT 128)"
                )
            return value

        return wrapped

    return decorator


def repo_name(owner, repo):
    if not (
        re.fullmatch(r"[a-zA-Z0-9-]{1,39}", owner)
        and re.fullmatch(r"[a-zA-Z0-9._-]{1,100}", repo)
        and repo not in {".", ".."}
    ):
        raise HTTPException(400, "Enter a GitHub owner and repository name.")
    return owner + "/" + repo


def fetch(url, limit=5 * 1024 * 1024):
    req = urllib.request.Request(url, headers={"User-Agent": "GitVerse-City/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=22) as response:
            data = response.read(limit + 1)
            if len(data) > limit:
                raise HTTPException(
                    413,
                    "This repository is too large. Try a smaller project (25 MiB ZIP limit).",
                )
            return data, response.headers
    except urllib.error.HTTPError as exc:
        messages = {
            404: "Repository or commit not found. Check that it is public.",
            409: "This repository has no commits yet.",
            403: "GitHub denied access or reached its request limit. Try again later.",
            429: "GitHub request limit reached. Try again later.",
        }
        raise HTTPException(
            exc.code,
            messages.get(exc.code, "GitHub could not provide this repository."),
        ) from exc
    except (OSError, TimeoutError) as exc:
        raise HTTPException(
            502, "Cannot reach GitHub right now. Try again shortly."
        ) from exc


def api(path):
    data, headers = fetch(API + path)
    return json.loads(data), headers


def short_commit(c):
    info = c["commit"]
    return {
        "sha": c["sha"],
        "date": info["author"]["date"][:10],
        "author": (c.get("author") or {}).get("login") or info["author"]["name"],
        "message": info["message"].split("\n")[0][:140],
    }


@cached(86400)
def changes(name, sha):
    detail, _ = api(f"{name}/commits/{sha}")
    return [f["filename"] for f in detail.get("files", [])[:300]]


@cached(600)
def history(name):
    meta, _ = api(name)
    if meta.get("private"):
        raise HTTPException(404, "Only public repositories are supported.")
    commits, headers = api(name + "/commits?per_page=100")
    recent = list(map(short_commit, commits))
    if not recent:
        raise HTTPException(409, "This repository has no commits yet.")
    sample = recent[::-1]
    last = re.search(r'[?&]page=(\d+)>; rel="last"', headers.get("Link", ""))
    if last:
        # Sample older pages as well, keeping requests bounded even for large histories.
        pages = int(last[1])
        for page in sorted({pages, max(2, pages // 2)}):
            try:
                older, _ = api(f"{name}/commits?per_page=100&page={page}")
                sample = [short_commit(c) for c in reversed(older)] + sample
            except HTTPException:
                break
    n = min(14, len(sample))
    frames = [sample[round(i * (len(sample) - 1) / max(1, n - 1))] for i in range(n)]
    jobs = [(c, WORKERS.submit(changes, name, c["sha"])) for c in recent[:6]]
    activity = {}
    for commit, job in jobs:
        try:
            for path in job.result():
                activity.setdefault(path, commit)
        except HTTPException:
            continue
    return {
        "name": name,
        "branch": meta["default_branch"],
        "frames": frames,
        "activity": activity,
    }


@cached(86400)
def snapshot(name, sha):
    raw, _ = fetch(f"https://codeload.github.com/{name}/zip/{sha}", MAX_ARCHIVE)
    try:
        result = analyze(raw)
    except (zipfile.BadZipFile, RuntimeError, ValueError) as exc:
        raise HTTPException(422, "GitHub returned an unreadable archive.") from exc
    if not result["files"]:
        raise HTTPException(422, "No supported text files in this snapshot.")
    return result


@app.get("/api/history/{owner}/{repo}")
def get_history(owner: str, repo: str):
    return history(repo_name(owner, repo))


@app.get("/api/city/{owner}/{repo}/{sha}")
def get_city(owner: str, repo: str, sha: str):
    if not re.fullmatch("[0-9a-f]{40}", sha):
        raise HTTPException(400, "Invalid commit.")
    return snapshot(repo_name(owner, repo), sha)


@app.get("/api/revision/{owner}/{repo}/{sha}")
def get_revision(owner: str, repo: str, sha: str):
    if not re.fullmatch("[0-9a-f]{40}", sha):
        raise HTTPException(400, "Invalid commit.")
    commit, _ = api(f"{repo_name(owner, repo)}/commits/{sha}")
    return short_commit(commit)


dist = Path(__file__).resolve().parents[1] / "dist"
if dist.is_dir():
    app.mount("/", StaticFiles(directory=dist, html=True), name="ui")
