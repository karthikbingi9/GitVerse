import io
import tempfile
import unittest
import zipfile
from unittest.mock import patch

from fastapi import HTTPException

from backend import app
from backend.analyze import LIMIT, analyze


def archive(files):
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for path, text in files.items():
            z.writestr("app-sha/" + path, text)
    return out.getvalue()


class AnalysisTests(unittest.TestCase):
    def test_local_edges_and_lines(self):
        data = analyze(
            archive(
                {
                    "src/main.ts": 'import Foo from "./foo"\nif (ok) return Foo()',
                    "src/foo/index.tsx": "export default function Foo() {}",
                    "api/app.py": "from .routes import index\nimport third_party",
                    "api/routes.py": "def index(): pass",
                }
            )
        )
        by_name = {f["path"]: f for f in data["files"]}
        self.assertEqual(by_name["src/main.ts"]["deps"], ["src/foo/index.tsx"])
        self.assertEqual(by_name["api/app.py"]["deps"], ["api/routes.py"])
        self.assertEqual(by_name["src/main.ts"]["lines"], 2)
        self.assertEqual(by_name["src/main.ts"]["complexity"], 1)

    def test_limits_and_skips(self):
        data = analyze(
            archive(
                {
                    "vendor/a.py": "no",
                    "../escape.js": "no",
                    "big.py": "x" * 524289,
                    "logo.png": "skip",
                    "bin.js": b"\x00\x01",
                    "a.py": "",
                }
            )
        )
        self.assertEqual([f["path"] for f in data["files"]], ["a.py"])
        data = analyze(archive({f"{i}.ts": "x" for i in range(LIMIT + 2)}))
        self.assertEqual((len(data["files"]), data["eligible"]), (LIMIT, LIMIT + 2))

    def test_validation_before_network(self):
        with patch.object(app, "fetch") as fetch:
            for invalid in ("..", "/x", "foo?secret", "#a"):
                with self.assertRaises(HTTPException):
                    app.get_history("owner", invalid)
            with self.assertRaises(HTTPException):
                app.get_city("owner", "name", "main")
            fetch.assert_not_called()

    def test_history_sampling_activity_and_cache(self):
        def commit(i):
            return {
                "sha": f"{i:040x}",
                "commit": {
                    "message": str(i),
                    "author": {"name": "alex", "date": "2026-12-01T00:00:00Z"},
                },
            }

        def fake_api(path):
            if path.endswith("per_page=100"):
                return [commit(i) for i in range(60, 0, -1)], {}
            if "/commits/" in path:
                return {"files": [{"filename": "main.py"}]}, {}
            return {"default_branch": "dev"}, {}

        with (
            tempfile.TemporaryDirectory() as directory,
            patch.object(app, "CACHE", directory + "/test.db"),
            patch.object(app, "api", side_effect=fake_api) as api,
        ):
            history = app.get_history("demo", "app")
            self.assertEqual(history["branch"], "dev")
            self.assertEqual(len(history["frames"]), 14)
            self.assertEqual(history["frames"][0]["message"], "1")
            self.assertEqual(history["activity"]["main.py"]["message"], "60")
            calls = api.call_count
            self.assertEqual(history, app.get_history("demo", "app"))
            self.assertEqual(api.call_count, calls)


class GuideTests(unittest.TestCase):
    def test_local_guide_is_opt_in(self):
        import os

        from backend import guide

        stop = guide.Stop(
            buildings=[
                {"path": "src/main.ts", "lang": "TypeScript", "lines": 60, "imports": 3}
            ]
        )
        with (
            patch.dict(os.environ, {"GITVERSE_OLLAMA_MODEL": ""}),
            patch.object(guide.urllib.request, "urlopen") as mock,
        ):
            with self.assertRaises(HTTPException):
                guide.explain(stop)
            mock.assert_not_called()
        with (
            patch.dict(os.environ, {"GITVERSE_OLLAMA_MODEL": "local"}),
            patch.object(
                guide.urllib.request,
                "urlopen",
                return_value=io.BytesIO(b'{"response":"Tour"}'),
            ) as mock,
        ):
            self.assertEqual(guide.explain(stop)["text"], "Tour")
            self.assertEqual(
                mock.call_args.args[0].full_url, "http://127.0.0.1:11434/api/generate"
            )
