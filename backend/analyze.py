"""Read bounded GitHub source snapshots in memory. Never extract or run code."""

import io
import posixpath
import re
import zipfile
from pathlib import PurePosixPath

LANGUAGES = {
    "TypeScript": "ts tsx mts cts",
    "JavaScript": "js jsx cjs mjs",
    "Python": "py pyi",
    "Go": "go",
    "Rust": "rs",
    "Java": "java",
    "Ruby": "rb",
    "Swift": "swift",
    "PHP": "php",
    "Kotlin": "kt kts",
    "C": "c h",
    "C++": "cc cpp hpp cxx",
    "C#": "cs",
    "Dart": "dart",
    "CSS": "css less scss sass",
    "HTML": "html htm",
    "Vue": "vue",
    "Svelte": "svelte",
    "Shell": "sh bash ps1",
    "SQL": "sql",
    "Markdown": "md mdx rst",
    "Config": "toml yaml yml json xml ini",
    "Other": "txt graphql lua ex exs scala r m zig tf proto gradle sol",
}
EXT = {ext: lang for lang, group in LANGUAGES.items() for ext in group.split()}
SKIP = {
    "node_modules",
    "vendor",
    "dist",
    "build",
    ".next",
    "coverage",
    "__pycache__",
    ".venv",
}
IMPORT = re.compile(
    r"""(?:\bfrom\s*|\b(?:import|require)\s*\(?\s*)['"](\.[^'"\n]+)['"]"""
)
PY_IMPORT = re.compile(r"^\s*(?:from|import)\s+([.\w]+)", re.MULTILINE)
BRANCHES = re.compile(
    r"\b(?:if|elif|for|while|except|case|catch|unless|and|or)\b|&&|\|\|"
)
LIMIT = 800
MAX_ARCHIVE = 25 * 1024 * 1024


def dependencies(path, language, code, paths):
    folder = posixpath.dirname(path)
    if language == "Python":
        for module in PY_IMPORT.findall(code):
            depth = len(module) - len(module.lstrip("."))
            stem = module.lstrip(".").replace(".", "/")
            if depth:
                stem = posixpath.normpath(
                    posixpath.join(folder, "../" * (depth - 1), stem)
                )
            for candidate in (stem + ".py", stem + "/__init__.py"):
                if candidate in paths:
                    yield candidate
                    break
    elif language in {"TypeScript", "JavaScript", "Vue", "Svelte"}:
        for spec in IMPORT.findall(code):
            stem = posixpath.normpath(posixpath.join(folder, spec))
            if stem in paths:
                yield stem
                continue
            stem = stem.removesuffix(".js")
            for base in (stem, stem + "/index"):
                found = next(
                    (
                        base + e
                        for e in (
                            ".ts",
                            ".tsx",
                            ".js",
                            ".jsx",
                            ".mjs",
                            ".vue",
                            ".svelte",
                        )
                        if base + e in paths
                    ),
                    None,
                )
                if found:
                    yield found
                    break


def analyze(data):
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        entries = []
        for item in archive.infolist():
            path = item.filename.partition("/")[2]
            name = PurePosixPath(path)
            if (
                not path
                or item.is_dir()
                or item.file_size > 512 * 1024
                or len(path) > 500
                or set(name.parts) & (SKIP | {".."})
                or name.name.endswith((".min.js", ".min.css", "lock.json"))
            ):
                continue
            lang = EXT.get(name.suffix.lower()[1:])
            if not lang and name.name.lower() in (
                "dockerfile",
                "makefile",
                "license",
                "readme",
            ):
                lang = "Other"
            if lang:
                entries.append((path, lang, item))
        entries.sort(key=lambda e: (e[1] in {"Config", "Markdown", "Other"}, e[0]))
        paths = {e[0] for e in entries[:LIMIT]}
        remaining = 16 * 1024 * 1024
        files = []
        for path, lang, item in entries[:LIMIT]:
            if item.file_size > remaining:
                continue
            raw = archive.read(item)
            remaining -= len(raw)
            if b"\0" in raw:
                continue
            code = raw.decode("utf-8", errors="replace")
            complexity = (
                len(BRANCHES.findall(code))
                if lang not in {"Config", "Markdown", "Other", "CSS", "HTML"}
                else 0
            )
            files.append(
                {
                    "path": path,
                    "lang": lang,
                    "lines": len(code.splitlines()),
                    "complexity": complexity,
                    "deps": sorted(set(dependencies(path, lang, code, paths)) - {path})[
                        :40
                    ],
                }
            )
    present = {file["path"] for file in files}
    for file in files:
        file["deps"] = [dep for dep in file["deps"] if dep in present]
    return {"files": files, "eligible": len(entries)}
