import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { hash, random } from "./model";

const vertexShader = `
attribute vec3 tint;
attribute vec3 spec;
varying vec3 paint,meta,n;
varying vec2 st;
void main(){
  paint=tint; meta=spec; n=normal; st=uv;
  gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
}`;
const fragmentShader = `
varying vec3 paint,meta,n;
varying vec2 st;
float rand(vec2 p){return fract(sin(dot(p,vec2(97.13,421.73)))*45821.213);}
void main(){
  float seed=meta.z;
  vec2 edge=min(st,1.-st);
  float border=min(edge.x*meta.x,edge.y*meta.y);
  vec3 c=paint;
  vec3 glass=vec3(.025,.047,.105)+c*.095;
  if(meta.z<0.){
    float d=min(edge.x,edge.y)*meta.x;
    vec2 tile=fract(st*meta.x*1.77);
    vec3 base=vec3(.042,.073,.136)+c*(.05+.15*exp(-d*3.));
    base+=c*(.48*(1.-smoothstep(.01,.055,d))+.09*step(.975,max(tile.x,tile.y)));
    if(n.y<.1)base=glass*.65+c*.4*step(.82,st.y);
    gl_FragColor=vec4(base,1.);
    return;
  }
  if(n.y>.5){
    float d=min(edge.x,edge.y);
    float ring=1.-smoothstep(.008,.048,abs(d-.065));
    vec3 roof=glass+c*(.23+.26*seed+ring*.45+.42*step(d,.026));
    roof+=.14*step(d,.034);
    if(d>.16) roof*=.72;
    if(seed>.86)roof+=c*.29;
    gl_FragColor=vec4(roof,1.);
    return;
  }
  vec2 scale=vec2(floor(4.+seed*4.),max(2.,floor(meta.y*5.5)));
  vec2 cell=floor(st*scale);
  vec2 f=fract(st*scale);
  float noise=rand(cell+seed);
  float lit=smoothstep(.14,.23,f.x)*(1.-smoothstep(.76,.87,f.x))*smoothstep(.13,.22,f.y)*(1.-smoothstep(.52,.72,f.y));
  float side=.68+.32*abs(n.z);
  float stripe=step(.91,f.y)*.105;
  float rim=1.-smoothstep(.004,.038,border);
  float mullion=step(.955,f.x)*.13;
  vec3 color=glass+c*(stripe+mullion+.09*st.y+.14*seed);
  if(seed<.24)lit=step(.49,f.y)*.77;
  if(seed>.75){lit=smoothstep(.6,.8,f.x);noise=rand(vec2(cell.x,seed));}
  color+=c*lit*(.12+pow(noise,2.)*1.18)*(.4+.6*st.y);
  color+=c*rim*(.38+.32*seed)+c*.52*step(.96,st.y);
  gl_FragColor=vec4(color*side,1.);
}`;

const v = (x, y, z) => new T.Vector3(x, y, z);
const rgb = (color) => new T.Color(color).convertLinearToSRGB().toArray();
function blocks(list) {
  const geo = new T.BoxGeometry();
  const mesh = new T.InstancedMesh(
    geo,
    new T.ShaderMaterial({ vertexShader, fragmentShader }),
    list.length,
  );
  const tints = [],
    specs = [];
  const transform = new T.Object3D();
  list.forEach(({ x, y, z, w, h, color, seed }, i) => {
    transform.position.set(x, y, z);
    transform.scale.set(w, h, w);
    transform.updateMatrix();
    mesh.setMatrixAt(i, transform.matrix);
    tints.push(...rgb(color));
    specs.push(w, h, seed);
  });
  geo.setAttribute(
    "tint",
    new T.InstancedBufferAttribute(new Float32Array(tints), 3),
  );
  geo.setAttribute(
    "spec",
    new T.InstancedBufferAttribute(new Float32Array(specs), 3),
  );
  return mesh;
}
function glowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d"),
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [p, a] of [
    [0, 1],
    [0.15, 0.61],
    [0.43, 0.2],
    [0.75, 0.044],
    [1, 0],
  ])
    g.addColorStop(p, `rgba(255,255,255,${a})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(canvas);
}

export function createCity(host, city, handlers) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(34, 1, 0.04, 600);
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  const canvas = renderer.domElement;
  host.prepend(canvas);
  const controls = new OrbitControls(camera, canvas);
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.minDistance = 2;
  controls.maxDistance = 400;
  controls.enableDamping = true;
  controls.dampingFactor = 0.13;
  controls.screenSpacePanning = false;
  const disposers = [];
  function listen(node, event, fn) {
    node.addEventListener(event, fn);
    disposers.push(() => node.removeEventListener(event, fn));
  }
  const texture = glowTexture();
  function glow(pos, size, color, opacity) {
    const sprite = new T.Sprite(
      new T.SpriteMaterial({
        map: texture,
        color,
        opacity,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    sprite.scale.setScalar(size);
    sprite.position.copy(pos);
    scene.add(sprite);
    return sprite;
  }
  const grid = new T.Mesh(
    new T.PlaneGeometry(400, 400),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 coord;void main(){coord=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 coord;
  void main(){
    vec2 k=coord/1.35;
    vec2 line=abs(fract(k-.5)-.5)/fwidth(k);
    float mask=exp(-.0008*dot(coord,coord));
    float a=1.-min(min(line.x,line.y),1.);
    float dotLight=1.-smoothstep(.55,1.45,length(line));
    gl_FragColor=vec4(.19,.48,.82,mask*(.14*a+.33*dotLight));
  }`,
    }),
  );
  grid.rotation.x = -Math.PI / 2;
  grid.position.y = -0.5;
  scene.add(grid);
  const r = random(751);
  const points = new T.BufferGeometry();
  points.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      Array.from({ length: 1900 }, () => [
        (r() - 0.5) * 115,
        r() * 32 - 5,
        (r() - 0.5) * 115,
      ]).flat(),
      3,
    ),
  );
  scene.add(
    new T.Points(
      points,
      new T.PointsMaterial({
        color: 0x9acaff,
        size: 0.054,
        transparent: true,
        opacity: 0.54,
        map: texture,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    ),
  );
  const labels = [],
    roads = [],
    cars = [],
    boxes = [],
    bounds = new T.Box3();
  const towers = blocks(
    city.files.map((f) => ({
      ...f,
      y: f.h / 2,
      seed: (hash(f.path) % 997) / 997,
    })),
  );
  scene.add(towers);
  function line(a, b, color) {
    roads.push({ a, b, color });
  }
  for (const d of city.districts) {
    const { x, z, w, color } = d;
    boxes.push({ x, z, y: -0.23, w, h: 0.44, color, seed: -1 });
    bounds.expandByPoint(v(x - w / 2, 0, z - w / 2));
    bounds.expandByPoint(v(x + w / 2, 0, z + w / 2));
    const peak = d.list[0];
    glow(v(x, 0.3, z), w * 1.9, color, 0.22);
    glow(v(peak.x, peak.h, peak.z), w * 0.91, peak.color, 0.19);
    const el = document.createElement("button");
    el.className = "marker";
    el.textContent = d.name;
    el.style.setProperty("--tint", color);
    el.onclick = () => handlers.district(d);
    host.append(el);
    labels.push({ el, pos: v(peak.x, peak.h + 0.8, peak.z) });
    for (const sign of [-1, 1])
      for (const horizontal of [false, true]) {
        const edge = w / 2 + 0.15;
        const coord = (t) =>
          horizontal
            ? v(x + t, 0.01, z + edge * sign)
            : v(x + edge * sign, 0.01, z + t);
        const a = coord(-edge),
          b = coord(edge);
        line(a, b, "#35618e");
        for (let i = 0; i < 4; i++) {
          const car = new T.Mesh(
            new T.BoxGeometry(
              horizontal ? 0.28 : 0.055,
              0.045,
              horizontal ? 0.055 : 0.28,
            ),
            new T.MeshBasicMaterial({ color: i % 2 ? color : "#e1fbff" }),
          );
          const halo = glow(a, 1, i % 2 ? color : "#e1fbff", 0.8);
          cars.push({
            car,
            halo,
            a,
            b,
            offset: r(),
            speed: (0.08 + r() * 0.12) * sign,
          });
          scene.add(car);
        }
      }
    for (const f of d.list) {
      const { x, z, h, color, w } = f;
      if (h > 2.4) {
        boxes.push({
          x,
          z,
          y: h + 0.11,
          h: 0.22,
          w: w * 0.65,
          color,
          seed: 0.7,
        });
        if (hash(f.path) % 3 === 1 || f === peak) {
          line(v(x, h, z), v(x, h + 0.73, z), color);
          glow(v(x, h + 0.73, z), 0.5, color, 1);
          boxes.push({
            x,
            z,
            y: h + 0.73,
            h: 0.07,
            w: 0.07,
            color: "#ffffff",
            seed: 0.7,
          });
        }
      }
    }
  }
  scene.add(blocks(boxes));
  const streetGeo = new T.BufferGeometry().setFromPoints(
    roads.flatMap((e) => [e.a, e.b]),
  );
  streetGeo.setAttribute(
    "color",
    new T.Float32BufferAttribute(
      roads.flatMap(({ color }) => [
        ...new T.Color(color).toArray(),
        ...new T.Color(color).toArray(),
      ]),
      3,
    ),
  );
  scene.add(
    new T.LineSegments(
      streetGeo,
      new T.LineBasicMaterial({ vertexColors: true }),
    ),
  );
  // One animated pedestrian per attributed author, on a street beside their district.
  const people = [];
  const seen = new Set();
  for (const d of city.districts)
    for (const file of d.list) {
      if (!file.by || seen.has(file.by) || people.length >= 24) continue;
      seen.add(file.by);
      const figure = new T.Group();
      const material = new T.MeshBasicMaterial({ color: file.color });
      const head = new T.Mesh(
        new T.SphereGeometry(0.085, 8, 6),
        new T.MeshBasicMaterial({ color: "#e3fbff" }),
      );
      head.position.y = 0.46;
      const body = new T.Mesh(new T.BoxGeometry(0.16, 0.21, 0.105), material);
      body.position.y = 0.29;
      figure.add(head, body);
      const legs = [-1, 1].map((sign) => {
        const leg = new T.Mesh(new T.BoxGeometry(0.058, 0.18, 0.06), material);
        leg.position.set(0, 0.1, 0.052 * sign);
        figure.add(leg);
        return leg;
      });
      scene.add(figure);
      people.push({
        figure,
        legs,
        d,
        phase: r() * 6.28,
        side: seen.size % 2 ? 1 : -1,
      });
    }
  const routeGroup = new T.Group();
  scene.add(routeGroup);
  const lookup = new Map(city.files.map((f) => [f.path, f]));
  function clear(group) {
    const materials = new Set();
    group.traverse((obj) => {
      obj.geometry?.dispose();
      obj.dispose?.();
      if (obj.material) materials.add(obj.material);
    });
    materials.forEach((m) => m.dispose());
    group.clear();
  }
  function routes(selected, show) {
    clear(routeGroup);
    if (!show && !selected) return;
    const lines = [];
    for (const f of city.files) {
      if (selected && f !== selected && !f.deps.includes(selected.path))
        continue;
      for (const path of f.deps) {
        if (selected && f !== selected && path !== selected.path) continue;
        const dest = lookup.get(path);
        if (!dest) continue;
        const a = v(f.x, f.h + 0.2, f.z),
          b = v(dest.x, dest.h + 0.2, dest.z);
        const mid = a.clone().lerp(b, 0.5);
        mid.y = Math.max(a.y, b.y) + a.distanceTo(b) * 0.43;
        const curve = new T.QuadraticBezierCurve3(a, mid, b).getPoints(24);
        curve.slice(1).forEach((p, i) => lines.push(curve[i], p));
        if (lines.length >= 4800) break;
      }
      if (lines.length >= 4800) break;
    }
    if (show || selected)
      routeGroup.add(
        new T.LineSegments(
          new T.BufferGeometry().setFromPoints(lines),
          new T.LineBasicMaterial({
            color: "#89fff2",
            transparent: true,
            opacity: selected ? 0.95 : 0.38,
          }),
        ),
      );
  }
  const ray = new T.Raycaster(),
    pointer = new T.Vector2();
  const outline = new T.LineSegments(
    new T.EdgesGeometry(new T.BoxGeometry()),
    new T.LineBasicMaterial({ color: 0xffffff }),
  );
  scene.add(outline);
  const tints = towers.geometry.attributes.tint;
  let selected,
    hover,
    down,
    travel,
    walking = false,
    keys = {},
    labelMode = true,
    spin = false;
  const center = bounds.getCenter(new T.Vector3()),
    size = bounds.getSize(new T.Vector3());
  const tallest = Math.max(...city.files.map((f) => f.h));
  const dir = v(0.59, 0.645, 0.89).normalize();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function move(target, eye, instant = false) {
    if (instant || reduced) {
      camera.position.copy(eye);
      controls.target.copy(target);
      controls.update();
      travel = null;
    } else travel = { target, eye };
  }
  function reset(instant = false) {
    walking = false;
    controls.enabled = true;
    camera.rotation.order = "XYZ";
    const span = size.x * 0.84 + size.z * 0.56;
    const compact = host.clientWidth <= 800;
    const distance = Math.max(
      9,
      span / (camera.aspect * (compact ? 0.66 : 0.47)),
      span * 1.14,
      tallest * 2.85,
    );
    const look = center.clone();
    look.y = Math.max(1.1, tallest * 0.22);
    move(look, look.clone().addScaledVector(dir, distance), instant);
  }
  let dirty = true;
  function resize() {
    dirty = true;
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.setSize(w, h);
    camera.aspect = w / h;
    const inset = host.parentElement.classList.contains("split")
      ? 0
      : w > 800
        ? -100
        : 14;
    camera.setViewOffset(w, h, inset, w > 800 ? h * 0.084 : 0, w, h);
    camera.updateProjectionMatrix();
    if (!walking) reset(true);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  function pick(e) {
    const rect = canvas.getBoundingClientRect();
    pointer.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((e.clientY - rect.top) / rect.height) * 2,
    );
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObject(towers, false)[0];
    return hit && city.files[hit.instanceId];
  }
  listen(canvas, "pointerdown", (e) => {
    down = { x: e.clientX, y: e.clientY };
    travel = null;
    handlers.hover(null);
  });
  listen(canvas, "pointerup", (e) => {
    if (
      down &&
      !walking &&
      Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5 &&
      e.button === 0
    )
      handlers.select(pick(e));
    down = null;
  });
  listen(canvas, "pointermove", (e) => {
    if (walking && down) {
      camera.rotation.order = "YXZ";
      camera.rotation.y -= e.movementX * 0.005;
      camera.rotation.x = T.MathUtils.clamp(
        camera.rotation.x - e.movementY * 0.005,
        -1.5,
        1.5,
      );
    }
    if (walking || down || e.pointerType === "touch") return;
    dirty = true;
    hover = pick(e);
    canvas.style.cursor = hover ? "pointer" : "grab";
    handlers.hover(hover, e);
  });
  listen(canvas, "pointerleave", () => {
    dirty = true;
    hover = null;
    down = null;
    handlers.hover(null);
  });
  listen(controls, "start", () => (travel = null));
  listen(window, "keydown", (e) => {
    keys[e.code] = true;
  });
  listen(window, "keyup", (e) => {
    keys[e.code] = false;
  });
  listen(window, "blur", () => (keys = {}));
  let frame,
    prev = performance.now();
  listen(controls, "change", () => (dirty = true));
  function animate(now) {
    frame = requestAnimationFrame(animate);
    const dt = Math.min(0.06, (now - prev) / 1000);
    prev = now;
    if (reduced && !walking && !spin && !dirty && !travel) {
      controls.update(dt);
      if (!dirty) return;
    }
    dirty = false;
    if (walking) {
      const before = camera.position.clone();
      const speed = dt * 4;
      camera.translateZ(
        ((keys.KeyS || keys.ArrowDown ? 1 : 0) -
          (keys.KeyW || keys.ArrowUp ? 1 : 0)) *
          speed,
      );
      camera.translateX(
        ((keys.KeyD || keys.ArrowRight ? 1 : 0) -
          (keys.KeyA || keys.ArrowLeft ? 1 : 0)) *
          speed,
      );
      camera.position.y = 0.66;
      const blocked = (x, z) =>
        city.files.some(
          (f) =>
            Math.abs(f.x - x) < f.w / 2 + 0.045 &&
            Math.abs(f.z - z) < f.w / 2 + 0.045,
        );
      if (blocked(camera.position.x, before.z)) camera.position.x = before.x;
      if (blocked(camera.position.x, camera.position.z))
        camera.position.z = before.z;
    } else {
      if (travel) {
        const f = 1 - Math.exp(-7 * dt);
        controls.target.lerp(travel.target, f);
        camera.position.lerp(travel.eye, f);
        if (camera.position.distanceTo(travel.eye) < 0.02) travel = null;
      }
      controls.autoRotate = spin;
      controls.autoRotateSpeed = 0.65;
      controls.update(dt);
    }
    const active = hover || selected;
    outline.visible = !!active;
    if (active) {
      outline.position.set(active.x, active.h / 2, active.z);
      outline.scale.set(active.w + 0.035, active.h + 0.035, active.w + 0.035);
    }
    if (!reduced)
      for (const { car, halo, a, b, offset, speed } of cars) {
        car.position.lerpVectors(
          a,
          b,
          T.MathUtils.euclideanModulo(now * 0.001 * speed + offset, 1),
        );
        halo.position.copy(car.position);
      }
    for (const { figure, legs, d, phase, side } of people) {
      const t = (reduced ? 0 : now * 0.00045) + phase;
      figure.position.set(
        d.x + Math.sin(t) * d.w * 0.45,
        0.04,
        d.z + side * (d.w / 2 + 0.41),
      );
      legs[0].rotation.z = 0.52 * Math.sin(t * 16);
      legs[1].rotation.z = -legs[0].rotation.z;
    }
    renderer.render(scene, camera);
    const placed = [];
    for (const { el, pos } of labels) {
      const p = pos.clone().project(camera),
        x = (0.5 + p.x * 0.5) * host.clientWidth;
      let y = (0.5 - p.y * 0.5) * host.clientHeight;
      if (
        host.clientWidth > 800 &&
        placed.some(([u, v]) => Math.abs(u - x) < 112 && Math.abs(v - y) < 46)
      )
        y -= 50;
      const visible =
        labelMode &&
        !walking &&
        p.z < 1 &&
        p.z > 0 &&
        y > 28 &&
        y < host.clientHeight - 96 &&
        x > 48 &&
        x < host.clientWidth - 48 &&
        !placed.some(([u, v]) => Math.abs(u - x) < 112 && Math.abs(v - y) < 46);
      el.hidden = !visible;
      if (visible) {
        el.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-100%)`;
        placed.push([x, y]);
      }
    }
  }
  frame = requestAnimationFrame(animate);
  return {
    reset: () => reset(),
    zoom(factor) {
      const p = controls.target.clone();
      move(p, camera.position.clone().sub(p).multiplyScalar(factor).add(p));
    },
    walk(flag) {
      walking = flag;
      controls.enabled = !flag;
      travel = null;
      keys = {};
      hover = null;
      if (flag) {
        camera.position.copy(center).add(v(0, 0.66, size.z * 0.5 + 1));
        camera.lookAt(center.x, 1.4, center.z);
      } else reset();
    },
    focus(f) {
      if (!f || walking) return;
      const p = v(f.x, f.list ? f.list[0].h * 0.33 : f.h / 2, f.z);
      move(
        p,
        p
          .clone()
          .addScaledVector(
            dir,
            f.list
              ? Math.max(9, f.w * 2.4, f.list[0].h * 2.5)
              : Math.max(8, f.h * 2.7),
          ),
      );
    },
    update({ path, filter, links, labels, rotate }) {
      dirty = true;
      selected = lookup.get(path);
      labelMode = labels;
      spin = rotate;
      city.files.forEach((f, i) => {
        const dim = filter && f.key !== filter;
        tints.setXYZ(i, ...rgb(dim ? "#243654" : f.color));
      });
      tints.needsUpdate = true;
      routes(selected, links);
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      disposers.forEach((fn) => fn());
      controls.dispose();
      clear(scene);
      texture.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      labels.forEach(({ el }) => el.remove());
    },
  };
}
