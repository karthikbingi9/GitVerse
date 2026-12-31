import React, {
  useState,
  useRef,
  useEffect,
  useMemo,
  useLayoutEffect,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Github,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  GitBranch,
  GitCommitHorizontal,
  GitCompareArrows,
  Share2,
  CircleHelp,
  Search,
  FileCode2,
  FolderOpen,
  Users,
  CodeXml,
  Layers,
  Plus,
  Minus,
  Scan,
  Footprints,
  Orbit,
  Network,
  Tags,
  Play,
  Pause,
  X,
  ExternalLink,
  Copy,
  Check,
  LoaderCircle,
  ArrowRight,
  Sparkles,
  Mouse,
  Building2,
  PanelLeft,
  History,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import "@fontsource-variable/plus-jakarta-sans";
import { model, repoFrom, demo, sample } from "./model";
import { createCity } from "./scene";
import "./style.css";

const fmt = (n) => n.toLocaleString("en-US");
const date = (s) =>
  new Date(s + "T12:00:00Z").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
const initial = {
  project: demo,
  index: demo.frames.length - 1,
  data: sample(demo.frames.length - 1),
};
async function get(url, signal) {
  const response = await fetch("/api/" + url, { signal });
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw Error("Start the GitVerse API to open public repositories.");
  const value = await response.json();
  if (!response.ok)
    throw Error(value.detail || "GitHub did not return this repository.");
  return value;
}
async function load(project, index, signal) {
  if (project.demo) return { ...initial, index, data: sample(index) };
  const data = await get(
    "city/" + project.name + "/" + project.frames[index].sha,
    signal,
  );
  return {
    project,
    index,
    data: {
      ...data,
      activity: index === project.frames.length - 1 ? project.activity : {},
    },
  };
}
function Icon({ title, icon: Icon, active, ...props }) {
  return (
    <button
      className={"icon " + (active ? "active" : "")}
      aria-label={title}
      title={title}
      {...props}
    >
      <Icon size={18} />
    </button>
  );
}
function MapView({ city, api, select, district, options, walk }) {
  const host = useRef(),
    tooltip = useRef(),
    [failure, setFailure] = useState(false);
  const callbacks = useRef();
  callbacks.current = { select, district };
  useLayoutEffect(() => {
    function hover(f, e) {
      const el = tooltip.current;
      el.hidden = !f;
      if (!f) return;
      el.textContent = f.path + " · " + fmt(f.lines) + " lines";
      el.style.left = Math.min(window.innerWidth - 240, e.clientX + 12) + "px";
      el.style.top = Math.min(window.innerHeight - 55, e.clientY + 16) + "px";
    }
    try {
      api.current = createCity(host.current, city, {
        select: (f) => callbacks.current.select(f),
        district: (d) => callbacks.current.district(d),
        hover,
      });
    } catch (error) {
      console.error(error);
      setFailure(true);
    }
    return () => {
      api.current?.dispose();
      api.current = null;
    };
  }, [city]);
  useLayoutEffect(() => {
    api.current?.update(options);
  }, [
    city,
    options.path,
    options.filter,
    options.links,
    options.rotate,
    options.labels,
  ]);
  useLayoutEffect(() => {
    if (walk) api.current?.walk(true);
    else if (api.current) api.current.walk(false);
  }, [walk, city]);
  return (
    <div className="map" ref={host}>
      <div className="tooltip" ref={tooltip} hidden />
      {failure && (
        <div className="noGl">
          Enable WebGL 2 for 3D. Select a file to inspect it.
          <div>
            {city.files.map((f) => (
              <button key={f.path} onClick={() => select(f)}>
                {f.path}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
function Modal({ title, close, children }) {
  const dialog = useRef();
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <section>
        <div className="row">
          <h2>{title}</h2>
          <Icon title="Close" icon={X} onClick={close} />
        </div>
        {children}
      </section>
    </dialog>
  );
}
function Timeline({ view, jump, playing, toggle, busy }) {
  const {
      project: { frames },
      index,
    } = view,
    frame = frames[index],
    end = frames.length - 1;
  return (
    <div className="timeline glass">
      <button
        className="play"
        aria-label={playing ? "Pause timeline" : "Play timeline"}
        onClick={toggle}
        disabled={!end || (busy && !playing)}
      >
        {playing ? (
          <Pause fill="currentColor" size={17} />
        ) : (
          <Play fill="currentColor" size={17} />
        )}
      </button>
      <div className="track">
        <div className="row">
          <b>
            <History size={15} /> Time travel
          </b>
          <span className="commit" title={frame.message}>
            <GitCommitHorizontal size={15} />
            {frame.sha.slice(0, 7)}
          </span>
          <span className="date">{date(frame.date)}</span>
          {index === end && <small>Latest</small>}
        </div>
        <div
          className="range"
          style={{ "--progress": (end ? (index / end) * 100 : 100) + "%" }}
        >
          {frames.map((c, i) => (
            <i
              key={c.sha}
              className={i <= index ? "past" : ""}
              style={{ left: (end ? (i / end) * 100 : 100) + "%" }}
            />
          ))}
          <input
            type="range"
            aria-label="Commit snapshot"
            min={0}
            max={end}
            value={index}
            disabled={!end}
            onChange={(e) => jump(+e.target.value)}
          />
        </div>
      </div>
      <div className="steppers">
        <Icon
          title="Previous commit"
          icon={ChevronLeft}
          disabled={!index || busy}
          onClick={() => jump(index - 1)}
        />
        <Icon
          title="Next commit"
          icon={ChevronRight}
          disabled={index === end || busy}
          onClick={() => jump(index + 1)}
        />
      </div>
    </div>
  );
}

function Narration({ stop }) {
  const [available, setAvailable] = useState(false);
  const [text, setText] = useState("");
  const controller = useRef(null);
  useEffect(() => {
    const abort = new AbortController();
    controller.current = abort;
    get("guide", abort.signal)
      .then((info) => setAvailable(info.available))
      .catch(() => {});
    return () => abort.abort();
  }, []);
  async function narrate() {
    setText("Asking the local guide…");
    const buildings = stop.list
      .slice(0, 6)
      .map(({ path, lang, lines, deps }) => ({
        path,
        lang,
        lines,
        imports: deps.length,
      }));
    try {
      const res = await fetch("/api/guide", {
        method: "POST",
        body: JSON.stringify({ buildings }),
        headers: { "Content-Type": "application/json" },
        signal: controller.current.signal,
      });
      const data = await res.json();
      setText(res.ok ? data.text : "Check your Ollama model and connection.");
    } catch {
      setText("Local guide unavailable.");
    }
  }
  if (!available) return null;
  return text ? (
    <p>{text}</p>
  ) : (
    <button className="guide" onClick={narrate}>
      Explain with local AI
    </button>
  );
}
function App() {
  const [view, setView] = useState(initial),
    [second, setSecond] = useState(null),
    [mode, setMode] = useState("District");
  const { project, index, data } = view,
    frame = project.frames[index];
  const city = useMemo(() => model(data, mode), [data, mode]),
    other = useMemo(() => second && model(second.data, mode), [second, mode]);
  const [modal, setModal] = useState(""),
    [repo, setRepo] = useState(""),
    [query, setQuery] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState("");
  const [path, setPath] = useState(null),
    [filter, setFilter] = useState(null),
    [links, setLinks] = useState(false),
    [labels, setLabels] = useState(true),
    [rotate, setRotate] = useState(false),
    [walk, setWalk] = useState(false),
    [panel, setPanel] = useState(innerWidth > 800),
    [playing, setPlaying] = useState(false),
    [tour, setTour] = useState(-1),
    [copied, setCopied] = useState(false);
  const api = useRef(),
    api2 = useRef(),
    pending = useRef(),
    secondPath = useRef(false);
  const selectedCity = secondPath.current && other ? other : city;
  const selected = selectedCity.files.find((f) => f.path === path);
  const selectedView = selectedCity === city ? view : second;
  const result = city.files.filter((f) =>
    f.path.toLowerCase().includes(query.toLowerCase()),
  );
  function clear() {
    setPath(null);
    setFilter(null);
    setWalk(false);
    setTour(-1);
    setRotate(false);
  }
  function close() {
    pending.current?.abort();
    pending.current = null;
    setModal("");
    setBusy("");
    setError("");
    setPlaying(false);
  }
  function open(which) {
    close();
    setCopied(false);
    setQuery("");
    setRepo("");
    setModal(which);
  }
  function focus(f, right = false, fly = true) {
    secondPath.current = right;
    setPath(f?.path);
    setPlaying(false);
    setTour(-1);
    setFilter(null);
    if (f && fly) (right ? api2 : api).current?.focus(f);
    if (f && innerWidth < 801) setPanel(false);
  }
  async function run(message, fn) {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setBusy(message);
    setError("");
    try {
      const commit = await fn(controller.signal);
      if (!controller.signal.aborted) commit();
    } catch (e) {
      if (!controller.signal.aborted) {
        setError(e.message);
        setPlaying(false);
      }
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null;
        setBusy("");
      }
    }
  }
  function importRepo(value, compare = false, sha, also) {
    run("Building city…", async (signal) => {
      async function fetchView(name, rev) {
        if (name === "demo")
          return load(
            demo,
            Math.max(
              0,
              rev ? demo.frames.findIndex((c) => c.sha === rev) : initial.index,
            ),
            signal,
          );
        const p = await get("history/" + repoFrom(name), signal);
        const i = p.frames.findIndex((c) => c.sha === rev);
        if (rev && i < 0 && /^[0-9a-f]{40}$/.test(rev)) {
          const commit = await get("revision/" + p.name + "/" + rev, signal);
          p.frames.splice(Math.max(0, p.frames.length - 1), 0, commit);
          return load(p, p.frames.length - 2, signal);
        }
        return load(p, i < 0 ? p.frames.length - 1 : i, signal);
      }
      const next = await fetchView(value, sha);
      const right = also ? await fetchView(also) : null;
      return () => {
        clear();
        setModal("");
        setPlaying(false);
        if (compare) {
          setSecond(next);
          setPanel(false);
        } else {
          setView(next);
          setSecond(right);
          setPanel(!right && innerWidth > 800);
          setMode("District");
        }
      };
    });
  }
  function jump(i, auto = false) {
    if (!auto) setPlaying(false);
    run("Loading commit…", async (signal) => {
      const next = await load(project, i, signal);
      return () => {
        clear();
        setView(next);
        if (i === project.frames.length - 1) setPlaying(false);
      };
    });
  }
  useEffect(() => {
    if (playing && !busy) {
      const timer = setTimeout(
        () => jump((index + 1) % project.frames.length, true),
        index === project.frames.length - 1 ? 0 : 1800,
      );
      return () => clearTimeout(timer);
    }
  }, [playing, index, busy]);
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.has("repo"))
      importRepo(
        params.get("repo"),
        false,
        params.get("rev"),
        params.get("compare"),
      );
  }, []);
  useEffect(() => {
    function key(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (!walk) open("Search files");
      }
      if (e.key === "Escape" && !modal) {
        close();
        clear();
        api.current?.reset();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const share = new URL(location.pathname, location.origin);
  share.searchParams.set("repo", project.demo ? "demo" : project.name);
  share.searchParams.set("rev", frame.sha);
  if (second)
    share.searchParams.set(
      "compare",
      second.project.demo ? "demo" : second.project.name,
    );
  const options = {
    path: secondPath.current ? null : path,
    filter,
    links,
    labels,
    rotate,
  };
  const compare = modal === "Compare repositories";
  function guide(i) {
    const d = city.districts[i];
    setTour(i);
    setPath(null);
    setFilter(null);
    setPlaying(false);
    if (d) api.current?.focus(d);
    else api.current?.reset();
  }
  const stop = city.districts[tour];
  const alert = error && (
    <div className="error" role="alert">
      {error}
      <Icon icon={X} title="Dismiss" onClick={() => setError("")} />
    </div>
  );
  const loader = busy && (
    <div className="loading">
      <LoaderCircle className="spin" size={18} />
      {busy}
      <button onClick={close}>Cancel</button>
    </div>
  );
  const openButton = () => open("Open repository");
  return (
    <>
      <header>
        <div className="brand">
          <img src="/mark.svg" width="32" />
          GitVerse
        </div>
        <button className="repo" title="Open repository" onClick={openButton}>
          <Github size={18} />
          <span>
            {project.name.split("/")[0]} <em>/</em>{" "}
            <strong>{project.name.split("/")[1]}</strong>
          </span>
          {project.demo && <small>Demo</small>}
          <ChevronDown size={15} />
        </button>
        <span className="branch">
          <GitBranch size={15} />
          {project.branch}
        </span>
        <nav>
          <Icon
            title="How to explore"
            icon={CircleHelp}
            onClick={() => open("How to explore")}
          />
          <button className="openRepo" onClick={openButton}>
            <FolderOpen size={17} />
            Open repo
          </button>
          <button
            className="compare"
            title={second ? "End comparison" : "Compare repositories"}
            onClick={() => {
              if (second) {
                clear();
                setSecond(null);
                setPanel(innerWidth > 800);
              } else open("Compare repositories");
            }}
          >
            {second ? <X size={17} /> : <GitCompareArrows size={17} />}
            <span>{second ? "End comparison" : "Compare"}</span>
          </button>
          <button
            className="primary"
            title="Share city"
            onClick={() => open("Share city")}
          >
            <Share2 size={16} />
            <span>Share</span>
          </button>
        </nav>
      </header>
      <main className={(second ? "split " : "") + (walk ? "walking" : "")}>
        <MapView
          city={city}
          api={api}
          select={(f) => focus(f, false, false)}
          district={(d) => api.current?.focus(d)}
          options={options}
          walk={walk}
        />
        {second && (
          <>
            <MapView
              city={other}
              api={api2}
              select={(f) => focus(f, true, false)}
              district={(d) => api2.current?.focus(d)}
              options={{
                ...options,
                path: secondPath.current ? path : null,
                filter: null,
              }}
              walk={false}
            />
            {[view, second].map((v, i) => (
              <div key={i} className={"summary glass s" + i}>
                <strong>{v.project.name}</strong> ·{" "}
                {[city, other][i].files.length} files ·{" "}
                {fmt([city, other][i].lines)} lines
              </div>
            ))}
          </>
        )}
        {!walk && (
          <>
            {!panel ? (
              <div className="expand glass">
                <Icon
                  title="Show overview"
                  icon={PanelLeft}
                  onClick={() => setPanel(true)}
                />
              </div>
            ) : (
              <aside className="glass overview">
                <div className="row heading">
                  <Building2 size={18} />
                  <h2>City overview</h2>
                  <Icon
                    title="Hide overview"
                    icon={ChevronUp}
                    onClick={() => setPanel(false)}
                  />
                </div>
                <div className="stats">
                  {[
                    [FileCode2, "Files", city.files.length],
                    [CodeXml, "Lines of code", city.lines],
                    [Layers, "Districts", city.districts.length],
                    [Users, "Contributors", city.authors || "—"],
                  ].map(([I, k, n]) => (
                    <div
                      key={k}
                      title={
                        k === "Contributors"
                          ? "Authors matched to visible files in up to six latest commits"
                          : k
                      }
                    >
                      <span>
                        <I size={14} />
                        {k}
                      </span>
                      <strong>{fmt(n)}</strong>
                    </div>
                  ))}
                </div>
                {data.eligible > city.files.length && (
                  <p>
                    Showing {city.files.length} of {data.eligible} eligible
                    files
                  </p>
                )}
                <div className="legend">
                  <div className="row">
                    <b>Color by</b>
                    <label>
                      <select
                        value={mode}
                        onChange={(e) => {
                          setMode(e.target.value);
                          clear();
                        }}
                        aria-label="Color by"
                      >
                        {[
                          "District",
                          "Language",
                          "Complexity",
                          "Contributor",
                          "Activity",
                        ].map((m) => (
                          <option key={m}>{m}</option>
                        ))}
                      </select>
                      <ChevronDown size={13} />
                    </label>
                  </div>
                  <div className="bar">
                    {city.legend.map((l) => (
                      <i
                        key={l.name}
                        style={{ flex: l.count, background: l.color }}
                      />
                    ))}
                  </div>
                  {city.legend.map(({ name, color, count }) => (
                    <button
                      key={name}
                      aria-pressed={filter === name}
                      className={filter && filter !== name ? "dim" : ""}
                      onClick={() => {
                        setFilter(filter === name ? null : name);
                        setTour(-1);
                        setPath(null);
                      }}
                    >
                      <i style={{ background: color, color }} />
                      <span>{name}</span>
                      <em>{count}</em>
                    </button>
                  ))}
                </div>
                <button className="guide" onClick={() => guide(0)}>
                  <Sparkles size={16} />
                  Tour city
                  <ArrowRight size={15} />
                </button>
              </aside>
            )}
            <button
              className="search glass"
              title="Search files"
              onClick={() => open("Search files")}
            >
              <Search size={17} />
              <span>Search files</span>
              <kbd>⌘ K</kbd>
            </button>
            <div className="tools">
              <div className="glass">
                <Icon
                  title="Zoom in"
                  icon={Plus}
                  onClick={() =>
                    [api, api2].forEach((a) => a.current?.zoom(0.76))
                  }
                />
                <Icon
                  title="Zoom out"
                  icon={Minus}
                  onClick={() =>
                    [api, api2].forEach((a) => a.current?.zoom(1.32))
                  }
                />
                <Icon
                  title="Reset camera"
                  icon={Scan}
                  onClick={() => {
                    clear();
                    [api, api2].forEach((a) => a.current?.reset());
                  }}
                />
              </div>
              <div className="glass">
                <Icon
                  title="Toggle district labels"
                  icon={Tags}
                  active={labels}
                  onClick={() => setLabels(!labels)}
                />
                <Icon
                  title="Show dependencies"
                  icon={Network}
                  active={links}
                  onClick={() => setLinks(!links)}
                />
                <Icon
                  title="Auto rotate"
                  icon={Orbit}
                  active={rotate}
                  onClick={() => setRotate(!rotate)}
                />
                {!second && (
                  <Icon
                    title="Walk through city"
                    icon={Footprints}
                    onClick={() => {
                      clear();
                      setPlaying(false);
                      setWalk(true);
                    }}
                  />
                )}
              </div>
            </div>
            {selected && (
              <aside className="glass inspector">
                <div className="row">
                  <FileCode2 size={18} color={selected.color} />
                  <h2>File details</h2>
                  <Icon
                    title="Close details"
                    icon={X}
                    onClick={() => focus(null)}
                  />
                </div>
                <h3>{selected.path}</h3>
                <p>
                  {selected.lang} · {fmt(selected.lines)} lines
                </p>
                <p>
                  {selected.complexity} branch keywords{" "}
                  {selected.by && (
                    <>
                      <br />
                      Last touched by {selected.by} · {selected.changed}
                    </>
                  )}
                </p>
                <b>Local imports ({selected.deps.length})</b>
                {selected.deps.map((p) => (
                  <button
                    key={p}
                    onClick={() =>
                      focus(
                        selectedCity.files.find((f) => f.path === p),
                        selectedCity === other,
                      )
                    }
                  >
                    <ArrowRight size={14} />
                    {p}
                  </button>
                ))}
                {!selectedView.project.demo && (
                  <a
                    target="_blank"
                    rel="noreferrer"
                    href={
                      "https://github.com/" +
                      selectedView.project.name +
                      "/blob/" +
                      selectedView.project.frames[selectedView.index].sha +
                      "/" +
                      selected.path.split("/").map(encodeURIComponent).join("/")
                    }
                  >
                    View on GitHub <ExternalLink size={14} />
                  </a>
                )}
              </aside>
            )}
            {stop && (
              <aside className="glass inspector">
                <div className="row">
                  <Sparkles size={16} />
                  <b>
                    City tour · {tour + 1}/{city.districts.length}
                  </b>
                  <Icon
                    title="Finish tour"
                    icon={X}
                    onClick={() => guide(-1)}
                  />
                </div>
                <h3>{stop.name}</h3>
                <p>
                  {stop.list.length} files account for{" "}
                  {Math.round(
                    (stop.list.reduce((n, f) => n + f.lines, 0) * 100) /
                      Math.max(city.lines, 1),
                  )}
                  % of all lines. The tallest building is {stop.list[0].path}{" "}
                  with {fmt(stop.list[0].lines)} lines.
                </p>
                <Narration key={tour} stop={stop} />
                <button
                  className="primary"
                  onClick={() =>
                    guide(tour === city.districts.length - 1 ? -1 : tour + 1)
                  }
                >
                  {tour === city.districts.length - 1
                    ? "Finish tour"
                    : "Next district"}
                  <ArrowRight size={15} />
                </button>
              </aside>
            )}
            <div className="hints">
              <Mouse size={15} /> Drag to orbit <i /> Scroll to zoom <i />{" "}
              Right-drag to pan
            </div>
            <Timeline
              view={view}
              jump={jump}
              playing={playing}
              toggle={() => setPlaying(!playing)}
              busy={busy}
            />
          </>
        )}
        {walk && (
          <div className="walk glass">
            <span>WASD to move · Drag to look</span>
            {[
              [ArrowLeft, "KeyA"],
              [ArrowUp, "KeyW"],
              [ArrowDown, "KeyS"],
              [ArrowRight, "KeyD"],
            ].map(([I, code]) => (
              <Icon
                key={code}
                title={code}
                icon={I}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  window.dispatchEvent(new KeyboardEvent("keydown", { code }));
                }}
                onLostPointerCapture={() =>
                  window.dispatchEvent(new KeyboardEvent("keyup", { code }))
                }
              />
            ))}
            <button className="primary" onClick={() => setWalk(false)}>
              Exit walk
            </button>
          </div>
        )}
        {!modal && (
          <div className="notice">
            {alert}
            {loader}
          </div>
        )}
      </main>
      {modal && (
        <Modal key={modal} title={modal} close={close}>
          {(modal === "Open repository" || compare) && (
            <>
              <p>
                {compare
                  ? "Explore another city beside " + project.name + "."
                  : "Paste a public GitHub URL or enter owner/repo."}
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  importRepo(repo, compare);
                }}
              >
                <input
                  autoFocus
                  aria-label="Repository URL"
                  required
                  placeholder="https://github.com/owner/repo"
                  value={repo}
                  onChange={(e) => setRepo(e.target.value)}
                />
                <button disabled={!!busy} className="primary">
                  {compare ? "Compare" : "Build city"}
                  <ArrowRight size={15} />
                </button>
              </form>
              <p>Quick start</p>
              {[
                ["demo", "acme/orbit · Demo"],
                ["karthikbingi9/GitVerse", "karthikbingi9/GitVerse"],
                ["pallets/flask", "pallets/flask"],
              ].map(([name, text]) => (
                <button
                  key={name}
                  disabled={!!busy}
                  className="choice"
                  onClick={() => importRepo(name, compare)}
                >
                  <Github size={16} />
                  {text}
                  <ChevronRight size={16} />
                </button>
              ))}
            </>
          )}
          {modal === "Search files" && (
            <>
              <input
                autoFocus
                placeholder="Search by file name or path"
                aria-label="Search by file name or path"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && result.length) {
                    close();
                    focus(result[0]);
                  }
                }}
              />
              <div className="results">
                {result.length ? (
                  result.map((f) => (
                    <button
                      key={f.path}
                      className="choice"
                      onClick={() => {
                        close();
                        focus(f);
                      }}
                    >
                      <FileCode2 size={16} color={f.color} />
                      {f.path}
                      <em>{fmt(f.lines)}</em>
                    </button>
                  ))
                ) : (
                  <p>No matching files.</p>
                )}
              </div>
            </>
          )}
          {modal === "Share city" && (
            <>
              <p>
                Copy a link to this commit on this GitVerse server. Local links
                work only where the same server is accessible.
              </p>
              <input
                readOnly
                value={share.href}
                onFocus={(e) => e.target.select()}
              />
              <button
                className="primary copy"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(share.href);
                    setCopied(true);
                  } catch {
                    setError("Select the link and copy it manually.");
                  }
                }}
              >
                {copied ? <Check size={15} /> : <Copy size={15} />}
                {copied ? "Copied" : "Copy link"}
              </button>
            </>
          )}
          {modal === "How to explore" && (
            <>
              <p>
                Open a public repository from the top bar. The demo uses
                fictional files and commits.
              </p>
              <h3>Read the skyline</h3>
              <p>
                Each tower is a file. Taller towers have more lines. Select one
                to see its imports, or select a folder label to fly there. Click
                a legend row to isolate its color.
              </p>
              <h3>Move through the city</h3>
              <p>
                Drag to orbit, right-drag to pan, and scroll or pinch to zoom.
                Use the footsteps for street view. Press Esc to reset or Ctrl /
                ⌘ K to search.
              </p>
              <h3>Explore the history</h3>
              <p>
                Play sampled commits or drag the timeline. Contributors show the
                latest author matched per file across up to six recent commits
                at the current tip. Complexity estimates branch keywords, not
                bugs. Blue arcs trace supported imports. Activity highlights
                files touched in the recent commit sample.
              </p>
            </>
          )}
          {alert}
          {loader}
        </Modal>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
