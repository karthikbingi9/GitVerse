# GitVerse

**Walk through a GitHub repository as a 3D city.** Fly over folder districts, step into the streets and select a tower to see the code behind it. Replay a project's history or put two skylines side by side.

GitVerse opens on a fictional, interactive demo called `acme/orbit`. Use **Open repo** or the repository picker in the header and paste a public GitHub URL. Try `karthikbingi9/GitVerse` to explore the app itself. No account or API key is required.

## Quick start

Use Node.js 22.12+ or 24, Python 3.11+ and a WebGL 2 browser. From a terminal on macOS or Linux, run

```sh
git clone https://github.com/karthikbingi9/GitVerse.git
cd GitVerse
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
npm ci
npm run build
npm start
```

On Windows PowerShell, use `py -m venv .venv` and `.venv\Scripts\Activate.ps1` for the environment steps.

Open [localhost:8000](http://127.0.0.1:8000). One FastAPI process serves both the compiled frontend and the API. To open this project directly, visit [GitVerse in GitVerse](http://127.0.0.1:8000/?repo=karthikbingi9%2FGitVerse).

### Docker

```sh
docker build -t gitverse .
docker run --rm -p 127.0.0.1:8000:8000 gitverse
```

## Explore

| Action | Result |
| --- | --- |
| Drag, right-drag, scroll or pinch | Orbit, pan and zoom |
| Click a district label or choose **Tour city** | Fly to a folder and inspect its largest files |
| Select a building or press Ctrl / ⌘ K | Inspect a file, follow local imports and jump to its pinned source on GitHub |
| Change **Color by** and click a legend row | Highlight a district, language, complexity range, contributor or recent activity |
| Use the network icon | Display up to 100 inferred import paths as arcs |
| Select the footsteps | Walk with WASD, arrow keys or on-screen controls. Drag to look around |
| Drag or play **Time travel** | Rebuild the left city at sampled commits |
| Select **Compare** | Load a second, independently orbitable city at its latest commit |
| Select **Share** | Copy a URL for the left commit and optional comparison repository |
| Press Escape | Close a dialog or reset the camera and selection |

A shared URL works for people who can reach the same running server. A localhost URL stays local. GitHub Pages alone cannot run the Python API.

## How the city works

- **Skyline.** React manages navigation and inspection. Three.js renders instanced buildings with procedural windows, animated traffic and pedestrians. Heights scale with line counts relative to the largest file in each snapshot. Use the numeric totals to compare sizes between cities. The layout can change as folders grow.
- **Districts.** After removing a shared directory prefix, the next path component determines the district. Beyond eight groups, smaller folders are combined. Each supported file becomes one building.
- **Imports and complexity.** Lightweight pattern matching follows common JS/TS relative imports and Python modules within the displayed files. Aliases, dynamic imports and some package layouts may be missed. Branch keywords and logical operators give a rough complexity indicator. Comments and strings can affect it. High counts do not establish a bug.
- **History.** The API samples up to 14 commits from the latest, middle and oldest available pages of the default branch. Each selected commit loads its actual GitHub ZIP. Contributors and activity at the latest snapshot use the most recent matched author per path over up to six commits, up to 300 changed paths per commit. Historical views leave attribution empty. The demo uses generated activity.
- **Limits.** Public repositories only. Archive downloads are capped at 25 MiB. The analyzer considers up to 800 supported files, 512 KiB each and 16 MiB total, prioritizing source over documentation and configuration. It skips common build and vendor folders, binaries and oversized files. A partial count appears in the overview when eligible files are omitted.
- **Storage.** FastAPI reads the ZIP in memory without extracting or executing it. SQLite caches history for ten minutes and analyzed snapshots and changed paths for one day, with up to 128 entries. Set `GITVERSE_CACHE` to change the database location. GitHub may rate-limit anonymous requests. The demo works without a GitHub connection.

### Optional local AI guide

The built-in tour works on its own. For additional commentary, run Ollama on the same host as the API, install a model and set `GITVERSE_OLLAMA_MODEL` to its installed name before starting the server. For example, with a locally installed `llama3.2`, run

```sh
GITVERSE_OLLAMA_MODEL=llama3.2 npm start
```

Choose **Tour city → Explain with local AI**. The API passes paths, languages, line counts and import counts for up to six files to Ollama on loopback port 11434. Source bodies stay out of the prompt. Model explanations are inferences. In Docker, loopback refers to the container itself.

## Development

Start the API and Vite in separate terminals with the Python environment active.

```sh
python -m uvicorn backend.app:app --reload --port 8000
npm run dev
```

Use the URL printed by Vite. It proxies `/api` to port 8000. Run `npm test` for the offline JavaScript and Python tests, and `npm run build` for an optimized production bundle.

| Path | Responsibility |
| --- | --- |
| `src/main.jsx` | Repository loading, controls, panels, comparison and timeline |
| `src/model.js` | Deterministic sample data, district layout and color scales |
| `src/scene.js` | WebGL renderer, shader materials, camera and picking |
| `backend/app.py` | GitHub history, downloads, caching and HTTP routes |
| `backend/analyze.py` | ZIP filtering, line counts and import resolution |
| `backend/guide.py` | Opt-in local model integration |

The default setup is intended for local use. Add request limits and access controls before exposing this service to untrusted traffic.

[MIT license](LICENSE)
