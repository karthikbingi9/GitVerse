export const palette = [
  "#37e4ed",
  "#ab89ff",
  "#ffb553",
  "#5c93ff",
  "#ff729f",
  "#4ae2a1",
  "#f68cff",
  "#cbd5f2",
];
export function hash(s) {
  let n = 2166136261;
  for (const c of s) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return n >>> 0;
}
export const random = (seed) => () =>
  (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
export function repoFrom(input) {
  const name = input
    .trim()
    .replace(/^https?:\/\/github\.com\//i, "")
    .replace(/\/$/, "")
    .replace(/\.git$/i, "");
  if (
    !/^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9_.-]{1,100}$/.test(name) ||
    /^\.{1,2}$/.test(name.split("/")[1])
  )
    throw Error("Enter owner/repo or a public GitHub repository URL.");
  return name;
}
const authors = ["nova", "atlas", "luna", "finn", "maya", "leo", "alex", "sam"];
const messages = [
  "Initialize project",
  "Set up the router",
  "Connect data store",
  "Add user settings",
  "Build navigation",
  "Add API middleware",
  "Cache query results",
  "Create activity view",
  "Update component tests",
  "Add keyboard shortcuts",
  "Refine the theme",
  "Optimize rendering",
  "Add workspace sync",
  "Merge dashboard changes",
];
export const demo = {
  demo: true,
  name: "acme/orbit",
  branch: "main",
  frames: messages.map((message, i) => ({
    message,
    sha: hash(message).toString(16),
    author: authors[i % 8],
    date: new Date(Date.UTC(2026, 0, 6 + 24 * i)).toISOString().slice(0, 10),
  })),
};
const modules =
  "Dashboard Profile User Account Feed Search Router Menu Panel Layout Chart Home Admin Editor Navbar Project Login Team Theme Status Settings Message Channel Avatar Session Workspace Auth Query Client View Cache Header Footer List Table Context Preview Model Page Dropdown Modal Card Sidebar Form Widget Badge Filter Switch Toast Metrics App Store Button Handler Utils Input Link Token Dialog".split(
    " ",
  );
export function sample(i) {
  const files = [],
    activity = {},
    r = random(319);
  const folders = [
    "components",
    "server",
    "pages",
    "utils",
    "styles",
    "hooks",
    "tests",
  ];
  [55, 42, 35, 30, 25, 22, 17].forEach((count, k) => {
    for (let j = 0; j < count; j++) {
      const ext = ["tsx", "ts", "tsx", "js", "css", "ts", "test.js"][k];
      const path =
        folders[k] + "/" + (k === 5 ? "use" : "") + modules[j] + "." + ext;
      const lines = Math.floor(
        (35 +
          Math.pow(r(), 3) * 350 +
          (j === 0 ? [1150, 660, 470, 410, 315, 290, 220][k] : 0)) *
          (0.53 + (0.47 * i) / 13),
      );
      const complexity = k === 4 ? 0 : Math.floor((lines * r()) / 11);
      const author = authors[Math.floor(r() * 8)];
      if (j >= Math.ceil(count * (0.09 + (0.91 * i) / 13))) continue;
      files.push({
        path,
        lines,
        complexity,
        lang: ext.endsWith("js")
          ? "JavaScript"
          : ext === "css"
            ? "CSS"
            : "TypeScript",
        deps: [],
      });
      activity[path] = { author, date: demo.frames[(j + k) % (i + 1)].date };
    }
  });
  files.forEach((file, index) => {
    if (file.lang !== "CSS")
      file.deps = [
        ...new Set([
          files[(index + 1) % files.length].path,
          files[hash(file.path) % files.length].path,
        ]),
      ].filter((p) => p !== file.path);
  });
  return { files, activity, eligible: files.length };
}

export function model(data, mode = "District") {
  const files = data.files.map((f) => ({
    ...f,
    by: data.activity?.[f.path]?.author,
    changed: data.activity?.[f.path]?.date,
  }));
  let depth = 0;
  const part = (f) => f.path.split("/")[depth];
  while (
    files.every(
      (f) => part(f) === part(files[0]) && f.path.split("/").length > depth + 1,
    )
  )
    depth++;
  const groups = new Map();
  for (const f of files) {
    const key = f.path.split("/").length > depth + 1 ? part(f) : "Root";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(f);
  }
  const top = [...groups].sort((a, b) => b[1].length - a[1].length);
  if (top.length > 8)
    top.push(["Other folders", top.splice(7).flatMap((t) => t[1])]);
  const max = Math.ceil(Math.sqrt(top[0][1].length)),
    pitch = max * 1.22 + 1.4;
  const slots = [
    [0, 0],
    [-1, 0],
    [1, 0],
    [-0.5, -1],
    [-0.5, 1],
    [0.5, 1],
    [0.5, -1],
    [-1.5, 1],
  ];
  const maxLines = Math.max(1, ...files.map((f) => f.lines));
  const districts = top.map(([name, list], index) => {
    list.sort((a, b) => b.lines - a.lines);
    const side = Math.ceil(Math.sqrt(list.length)),
      w = side * 1.22 + 0.22;
    const [sx, sz] = slots[index],
      x = sx * pitch,
      z = sz * pitch;
    const positions = Array.from({ length: side * side }, (_, k) => {
      const u = (k % side) - (side - 1) / 2,
        v = Math.floor(k / side) - (side - 1) / 2;
      return { u, v, d: u * u + v * v + (hash(name + k) % 31) / 6 };
    }).sort((a, b) => a.d - b.d);
    const r = random(hash(name));
    list.forEach((f, k) => {
      const { u, v } = positions[k];
      const offset = (v) => v * 1.14 + Math.sign(v) * 0.18;
      Object.assign(f, {
        district: name,
        x: x + offset(u),
        z: z + offset(v),
        h: 0.36 + Math.pow(f.lines / maxLines, 0.82) * pitch * 1.02,
        w: 0.65 + r() * 0.32,
      });
      f.key =
        mode === "District"
          ? name
          : mode === "Language"
            ? f.lang
            : mode === "Activity"
              ? f.by
                ? "Recent"
                : "No match"
              : mode === "Contributor"
                ? f.by || "Unattributed"
                : f.complexity > 35
                  ? "High"
                  : f.complexity > 10
                    ? "Medium"
                    : "Low";
    });
    return { name, list, x, z, w, color: palette[index] };
  });
  const counts = new Map();
  files.forEach((f) => counts.set(f.key, (counts.get(f.key) || 0) + 1));
  const legend = [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([name, count], i) => ({
      name,
      count,
      color:
        mode === "Complexity"
          ? { High: "#ff5379", Medium: "#ffb553", Low: "#41e1be" }[name]
          : name === "Recent"
            ? "#56ffe3"
            : name === "No match" || name === "Unattributed"
              ? "#778098"
              : palette[i] || `hsl(${(i * 137) % 360},75%,65%)`,
    }));
  for (const f of files) f.color = legend.find((k) => k.name === f.key).color;
  return {
    files,
    districts,
    legend,
    lines: files.reduce((n, f) => n + f.lines, 0),
    authors: new Set(files.map((f) => f.by).filter(Boolean)).size,
  };
}
