import { createTube } from "./crt.js?v=8";

const MEDIA = {
  level2: {
    url: "http://cpmarchives.classiccmp.org/trs80/Software/emulators/trs80m1.zip",
    entry: "ROMIMAGE",
    trim: 12288,
    path: "/roms/level2.rom",
  },
  model3: {
    url: "http://cpmarchives.classiccmp.org/trs80/Miscellany/TRS32%20Working%20Directory/ROMs/MODEL3.ROM",
    path: "/roms/model3.rom",
  },
  model4: {
    url: "http://cpmarchives.classiccmp.org/trs80/Miscellany/TRS32%20Working%20Directory/ROMs/MODEL4.ROM",
    path: "/roms/model4.rom",
  },
  modela: {
    url: "https://www.tim-mann.org/trs80/ld4-631.iii",
    path: "/roms/modela.iii",
  },
  convoy: {
    url: "http://cpmarchives.classiccmp.org/trs80/Software/Model%201/N/North%20Atlantic%20Convoy%20Raider%20(1980)(Avalon%20Hill%20Microcomputer%20Games)%5bCAS%5d.zip",
    entry: "naconvoy.cas",
    path: "/tapes/naconvoy.cas",
  },
  cpm: {
    url: "https://electrickery.hosting.philpem.me.uk/comp/trs80-4p/trs80Archives_cpm/cpm4.zip",
    entry: "CPM4.DSK",
    path: "/disks/cpm4.dsk",
  },
  lsdos: {
    url: "https://www.tim-mann.org/trs80/ld4-631.zip",
    entry: "ld4-631.dsk",
    path: "/disks/ld4-631.dsk",
  },
};

const KEYS = [
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", ":", "-"],
  ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L", ";"],
  ["SHIFT", "Z", "X", "C", "V", "B", "N", "M", ",", ".", "/"],
  ["BREAK", "CLEAR", "@", '"', "SPACE", "ENTER"],
  ["LEFT", "RIGHT", "UP", "DOWN"],
];

const statusEl = document.getElementById("status");
const dumpEl = document.getElementById("screen-dump");
const tube = createTube(document.getElementById("tube"), document.getElementById("plate"));
window.trsTube = tube;
const tune = document.getElementById("tune");
function readKnobs() {
  const v = (id) => Number(document.getElementById(id).value) / 100;
  tube.setKnobs({ mask: v("knob-mask"), glow: v("knob-glow"), noise: v("knob-noise"), fringe: v("knob-fringe"), dust: v("knob-dust") });
}
document.getElementById("tunebtn").addEventListener("click", () => { tune.hidden = !tune.hidden; });
tune.addEventListener("input", readKnobs);
try {
  const saved = JSON.parse(localStorage.getItem("trs-crt") || "{}");
  for (const id of ["knob-mask", "knob-glow", "knob-noise", "knob-fringe", "knob-dust"]) {
    if (saved[id] != null) document.getElementById(id).value = saved[id];
  }
} catch (e) { /* ignore */ }
readKnobs();
tune.addEventListener("change", () => {
  const saved = {};
  for (const id of ["knob-mask", "knob-glow", "knob-noise", "knob-fringe", "knob-dust"]) saved[id] = document.getElementById(id).value;
  localStorage.setItem("trs-crt", JSON.stringify(saved));
});
document.getElementById("crt").textContent = "CRT " + tube.lookName();

let mod = null;
let resolveReady;
let rejectReady;
const readyPromise = new Promise((resolve, reject) => {
  resolveReady = resolve;
  rejectReady = reject;
});
readyPromise.catch(() => { /* status line reports the failure */ });
let running = false;
let turbo = false;
let acc = 0;
let last = 0;
let files = new Map();
let mounted = { cass: "", disk: "" };

function setStatus(text) { statusEl.textContent = text; }
tube.plateReady.catch((err) => setStatus(err.message));

function errorText(err) {
  if (!err) return "unknown error";
  if (typeof err === "string") return err;
  if (err.message) return err.message;
  try { return String(err); } catch (e) { return "unknown error"; }
}

const NEEDS_MOD = ["power", "tape", "cpm", "lsdos", "turbo", "pickbtn"];

function markWaiting() {
  for (const id of NEEDS_MOD) {
    const button = document.getElementById(id);
    if (!button.dataset.readyLabel) button.dataset.readyLabel = button.textContent;
    button.textContent = "Loading emulator…";
    button.classList.add("waiting");
    button.setAttribute("aria-busy", "true");
  }
}

function markLoaded() {
  for (const id of NEEDS_MOD) {
    const button = document.getElementById(id);
    button.classList.remove("waiting");
    button.removeAttribute("aria-busy");
    if (button.dataset.readyLabel) button.textContent = button.dataset.readyLabel;
  }
}

async function whenReady() {
  const loaded = await readyPromise;
  if (!loaded || !loaded.FS) throw new Error("The emulator did not load.");
  mod = loaded;
  return loaded;
}

function keysym(label) {
  switch (label) {
    case "ENTER": return 0x0d;
    case "BREAK": return 0x1b;
    case "CLEAR": return 0x7f;
    case "SPACE": return 0x20;
    case "SHIFT": return 0x118;
    case "LEFT": return 0x114;
    case "RIGHT": return 0x113;
    case "UP": return 0x111;
    case "DOWN": return 0x112;
    default: return label.charCodeAt(0);
  }
}

function sendKey(sym, down) {
  if (mod && running) mod._trs_web_key(sym, down ? 1 : 0);
}

function buildKeyboard() {
  const root = document.getElementById("keys");
  for (const row of KEYS) {
    const line = document.createElement("div");
    line.className = "keyrow";
    for (const label of row) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "key";
      if (label === "SPACE") b.classList.add("space");
      else if (label.length > 1) b.classList.add("wide");
      if (["BREAK", "CLEAR", "ENTER", "SHIFT"].includes(label)) b.classList.add("special");
      b.textContent = { SPACE: "space", LEFT: "←", RIGHT: "→", UP: "↑", DOWN: "↓" }[label] || label;
      const sym = keysym(label);
      const down = (ev) => { ev.preventDefault(); b.classList.add("down"); sendKey(sym, true); };
      const up = (ev) => { ev.preventDefault(); b.classList.remove("down"); sendKey(sym, false); };
      b.addEventListener("pointerdown", down);
      b.addEventListener("pointerup", up);
      b.addEventListener("pointercancel", up);
      b.addEventListener("pointerleave", (ev) => { if (b.classList.contains("down")) up(ev); });
      line.appendChild(b);
    }
    root.appendChild(line);
  }
}

function physicalKey(ev) {
  if (ev.metaKey || ev.ctrlKey || ev.altKey) return null;
  if (ev.key === "Enter") return 0x0d;
  if (ev.key === "Escape") return 0x1b;
  if (ev.key === "Home") return 0x7f;
  if (ev.key === "Backspace") return 0x114;
  if (ev.key === "ArrowLeft") return 0x114;
  if (ev.key === "ArrowRight") return 0x113;
  if (ev.key === "ArrowUp") return 0x111;
  if (ev.key === "ArrowDown") return 0x112;
  if (ev.key === "Shift") return 0x118;
  if (ev.key === " ") return 0x20;
  if (ev.key.length === 1) {
    const ch = ev.key.toUpperCase();
    const code = ch.charCodeAt(0);
    if (code >= 32 && code < 127) return code;
  }
  return null;
}

const keysEl = document.getElementById("keys");
const keysBtn = document.getElementById("keys-toggle");

function desktopRoom() {
  return window.innerWidth >= 960 && window.innerHeight >= 600;
}

function setKeys(open) {
  keysEl.classList.toggle("collapsed", !open);
  keysBtn.setAttribute("aria-pressed", open ? "true" : "false");
  keysBtn.textContent = open ? "Keyboard" : "Show keyboard";
  if (typeof snapStage === "function") snapStage();
}

keysBtn.addEventListener("click", () => {
  const open = keysEl.classList.contains("collapsed");
  if (open) fitFill = false;
  setKeys(open);
  saveMonitor();
});
function snapStage() {
  const stage = document.querySelector(".stage");
  stage.style.marginTop = "0px";
  stage.style.height = "";
  stage.style.flex = "";
  const top = Math.round(stage.getBoundingClientRect().top);
  stage.style.marginTop = (top - stage.getBoundingClientRect().top) + "px";
  stage.style.flex = "none";
  stage.style.height = Math.max(180, Math.round(window.innerHeight - top)) + "px";
}
snapStage();
window.addEventListener("resize", () => {
  snapStage();
  if (!desktopRoom() && !fitFill) setKeys(true);
});

document.addEventListener("keydown", (ev) => {
  const tag = document.activeElement && document.activeElement.tagName;
  if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
  if ((ev.ctrlKey || ev.metaKey || ev.altKey) && !ev.shiftKey && (ev.key === "+" || ev.key === "=" || ev.key === "-" || ev.key === "_" || ev.key === "0")) {
    ev.preventDefault();
    if (ev.key === "0") fitWindow();
    else if (ev.key === "-" || ev.key === "_") zoomBy(1 / 1.12);
    else zoomBy(1.12);
    return;
  }
  if (ev.repeat) return;
  const sym = physicalKey(ev);
  if (sym == null) return;
  ev.preventDefault();
  sendKey(sym, true);
  if (desktopRoom()) setKeys(false);
});
document.addEventListener("keyup", (ev) => {
  const tag = document.activeElement && document.activeElement.tagName;
  if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
  const sym = physicalKey(ev);
  if (sym == null) return;
  ev.preventDefault();
  sendKey(sym, false);
});

async function unzipEntry(buffer, want) {
  const u8 = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let o = 0;
  while (o + 30 < u8.length) {
    if (view.getUint32(o, true) !== 0x04034b50) break;
    const flags = view.getUint16(o + 6, true);
    const method = view.getUint16(o + 8, true);
    let compSize = view.getUint32(o + 18, true);
    const nameLen = view.getUint16(o + 26, true);
    const extra = view.getUint16(o + 28, true);
    const name = new TextDecoder().decode(u8.subarray(o + 30, o + 30 + nameLen));
    let dataStart = o + 30 + nameLen + extra;
    if ((flags & 8) && compSize === 0) {
      const next = u8.indexOf(0x50, dataStart);
      compSize = Math.max(0, (next < 0 ? u8.length : next) - dataStart);
    }
    const base = name.split("/").pop().split("\\").pop();
    if (base.toLowerCase() === want.toLowerCase()) {
      const comp = u8.subarray(dataStart, dataStart + compSize);
      if (method === 0) return comp.slice();
      if (method === 8) {
        const ds = new DecompressionStream("deflate-raw");
        const stream = new Blob([comp]).stream().pipeThrough(ds);
        return new Uint8Array(await new Response(stream).arrayBuffer());
      }
      throw new Error("Unsupported zip method " + method);
    }
    o = dataStart + compSize;
    if (flags & 8) o += 16;
  }
  throw new Error("Archive has no " + want);
}

function looksLikeHtml(buf) {
  const head = new TextDecoder().decode(new Uint8Array(buf).subarray(0, 64)).trim().toLowerCase();
  return head.startsWith("<!doctype") || head.startsWith("<html") || head.startsWith("<");
}

/* The Z80 never leaves the browser. The archives do not send
   Access-Control-Allow-Origin, and the ROM, cassette, and CP/M disk
   are copyrighted, so they are not stored here. Try a direct fetch,
   then an optional same-origin /fetch proxy if one is deployed.
   Otherwise the caller asks for a file. */
async function fetchBytes(url) {
  try {
    const direct = await fetch(url, { mode: "cors" });
    if (direct.ok) {
      const buf = await direct.arrayBuffer();
      if (buf.byteLength > 64 && !looksLikeHtml(buf)) return buf;
    }
  } catch (e) { /* CORS or offline */ }
  try {
    const via = await fetch("/fetch?url=" + encodeURIComponent(url));
    if (via.ok) {
      const buf = await via.arrayBuffer();
      if (buf.byteLength > 64 && !looksLikeHtml(buf)) return buf;
    }
  } catch (e) { /* no proxy on a static host */ }
  const err = new Error("The archive does not let a browser download this file. Drop it on the page, or use Open a file.");
  err.needFile = true;
  throw err;
}

function idbOpen() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("trs80-desk", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("files");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function recall(id) {
  try {
    const db = await idbOpen();
    return await new Promise((resolve, reject) => {
      const req = db.transaction("files", "readonly").objectStore("files").get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    return null;
  }
}

async function remember(id, bytes) {
  files.set(id, bytes);
  try {
    const db = await idbOpen();
    await new Promise((resolve, reject) => {
      const tx = db.transaction("files", "readwrite");
      tx.objectStore("files").put(bytes, id);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) { /* private mode */ }
}

async function obtain(id) {
  if (files.has(id)) return files.get(id);
  const saved = await recall(id);
  if (saved && saved.byteLength > 64) {
    const bytes = saved instanceof Uint8Array ? saved : new Uint8Array(saved);
    files.set(id, bytes);
    return bytes;
  }
  const spec = MEDIA[id];
  setStatus("Fetching " + spec.path.split("/").pop() + "…");
  let bytes = new Uint8Array(await fetchBytes(spec.url));
  if (spec.entry) bytes = await unzipEntry(bytes.buffer, spec.entry);
  if (spec.trim && bytes.length > spec.trim) {
    let end = bytes.length;
    while (end > spec.trim && bytes[end - 1] === 0) end--;
    if (end > spec.trim) end = spec.trim;
    bytes = bytes.slice(0, end);
  }
  await remember(id, bytes);
  return bytes;
}

let wantFile = "";

function askForFile(kind) {
  wantFile = kind;
  document.getElementById("pick").click();
}

function writeFs(path, bytes) {
  if (!mod || !mod.FS) throw new Error("The emulator is not loaded yet.");
  const parts = path.split("/").filter(Boolean);
  let cur = "";
  for (let i = 0; i < parts.length - 1; i++) {
    cur += "/" + parts[i];
    try { mod.FS.mkdir(cur); } catch (e) { /* exists */ }
  }
  mod.FS.writeFile(path, bytes);
}

function machineArgs() {
  const model = Number(document.getElementById("machine").value);
  const mem = Number(document.getElementById("memory").value);
  const fdc = document.getElementById("fdc").checked;
  const lower = model !== 1;
  const romId = model === 1 ? "level2" : model === 3 ? "model3" : "model4";
  const rom = MEDIA[romId].path;
  const parts = [
    "-model", String(model),
    "-speedup", "none",
    "-nosound",
    "-noturbo",
    "-keystretch", "8000",
    "-scale", "1",
    "-hideled",
    "-noscanlines",
    "-mem", String(model === 1 ? mem : 48),
    model === 1 ? "-romfile1" : "-romfile3", rom,
    lower ? "-lowercase" : "-nolowercase",
  ];
  if (!fdc) parts.push("-nofdc");
  if (mounted.disk && fdc) parts.push("-disk0", mounted.disk);
  if (mounted.cass && !(model === 4 && mounted.disk)) parts.push("-cassette", mounted.cass);
  return parts.join(" ");
}

async function power() {
  try {
    await whenReady();
    if (running) {
      tube.powerDown();
      await new Promise((resolve) => setTimeout(resolve, 1650));
    }
    const model = Number(document.getElementById("machine").value);
    const mem = Number(document.getElementById("memory").value);
    const romId = model === 1 ? "level2" : model === 3 ? "model3" : "model4";
    let romBytes;
    try {
      romBytes = await obtain(romId);
    } catch (err) {
      if (model !== 1) {
        try {
          romBytes = await obtain("modela");
          MEDIA[romId] = { ...MEDIA.modela, path: MEDIA[romId].path };
          writeFs(MEDIA[romId].path, romBytes);
        } catch (e2) {
          throw err.needFile ? err : e2;
        }
      } else throw err;
    }
    writeFs(MEDIA[romId].path, romBytes);
    if (mounted.cass && files.has("convoy")) writeFs(MEDIA.convoy.path, files.get("convoy"));
    if (mounted.disk) {
      const id = mounted.disk.endsWith("cpm4.dsk") ? "cpm" : "lsdos";
      if (files.has(id)) writeFs(MEDIA[id].path, files.get(id));
    }
    mod._trs_web_fast(document.getElementById("fast").checked ? 1 : 0);
    mod._trs_web_m4(model === 4 ? mem : 128);
    mod._trs_web_turbo(0);
    turbo = false;
    document.getElementById("turbo").textContent = "Turbo off";
    document.getElementById("turbo").setAttribute("aria-pressed", "false");
    mod.ccall("trs_web_start", "number", ["string"], [machineArgs()]);
    running = true;
    tube.warmUp();
    tube.setModel(model);
    const name = model === 1 ? "Model I Level II · " + mem + "K"
      : model === 3 ? "Model III" : "Model 4 · " + mem + "K";
    setStatus(name + ". The ROM is waiting. Type at the prompt.");
  } catch (err) {
    setStatus(errorText(err));
    if (err.needFile) askForFile("rom");
  }
}

async function mount(id, kind) {
  try {
    await whenReady();
    const bytes = await obtain(id);
    writeFs(MEDIA[id].path, bytes);
    if (kind === "cass") {
      mounted.cass = MEDIA[id].path;
      if (running) {
        mod.ccall("trs_web_insert_cassette", null, ["string"], [mounted.cass]);
        mod._trs_web_rewind();
      }
      setStatus("naconvoy.cas is in the deck, rewound. Type CLOAD, then RUN.");
    } else {
      mounted.disk = MEDIA[id].path;
      document.getElementById("machine").value = "4";
      document.getElementById("memory").value = "128";
      document.getElementById("fdc").checked = true;
      await power();
      setStatus(id === "cpm"
        ? "Model 4, CP/M disk in drive 0. Wait for A> and type DIR."
        : "Model 4, LS-DOS in drive 0. It will ask for the date and the time.");
    }
  } catch (err) {
    setStatus(errorText(err));
    if (err.needFile) askForFile(kind);
  }
}

async function acceptFile(file) {
  if (!file) return;
  await whenReady();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const lower = file.name.toLowerCase();
  const asDisk = wantFile === "disk" || lower.endsWith(".dsk");
  const asTape = wantFile === "cass" || lower.endsWith(".cas");
  wantFile = "";
  if (asTape && !lower.endsWith(".dsk") && !lower.endsWith(".rom") && !lower.endsWith(".iii")) {
    await remember("convoy", bytes);
    writeFs(MEDIA.convoy.path, bytes);
    mounted.cass = MEDIA.convoy.path;
    if (running) {
      mod.ccall("trs_web_insert_cassette", null, ["string"], [mounted.cass]);
      mod._trs_web_rewind();
    }
    setStatus(file.name + " is in the cassette deck, rewound. Type CLOAD, then RUN.");
    return;
  }
  if (asDisk) {
    const id = lower.includes("ld4") || lower.includes("lsdos") ? "lsdos" : "cpm";
    await remember(id, bytes);
    writeFs(MEDIA[id].path, bytes);
    mounted.disk = MEDIA[id].path;
    document.getElementById("machine").value = "4";
    document.getElementById("memory").value = "128";
    document.getElementById("fdc").checked = true;
    setStatus(file.name + " is in drive 0. Powering on the Model 4.");
    await power();
    return;
  }
  const model = Number(document.getElementById("machine").value);
  const id = model === 1 ? "level2" : model === 3 ? "model3" : "model4";
  await remember(id, bytes);
  writeFs(MEDIA[id].path, bytes);
  setStatus(file.name + " is the ROM for this machine. Power on to boot it.");
}

document.getElementById("power").addEventListener("click", power);
document.getElementById("tape").addEventListener("click", () => mount("convoy", "cass"));
document.getElementById("cpm").addEventListener("click", () => mount("cpm", "disk"));
document.getElementById("lsdos").addEventListener("click", () => mount("lsdos", "disk"));
document.getElementById("turbo").addEventListener("click", async () => {
  try {
    await whenReady();
  } catch (err) {
    setStatus(errorText(err));
    return;
  }
  turbo = !turbo;
  mod._trs_web_turbo(turbo ? 1 : 0);
  const button = document.getElementById("turbo");
  button.textContent = turbo ? "Turbo on" : "Turbo off";
  button.dataset.readyLabel = button.textContent;
  button.setAttribute("aria-pressed", turbo ? "true" : "false");
});
document.getElementById("crt").addEventListener("click", () => {
  document.getElementById("crt").textContent = "CRT " + tube.cycle();
});
document.getElementById("fast").addEventListener("change", async () => {
  try {
    await whenReady();
    mod._trs_web_fast(document.getElementById("fast").checked ? 1 : 0);
  } catch (err) {
    setStatus(errorText(err));
  }
});
document.getElementById("helpbtn").addEventListener("click", () => {
  document.getElementById("help").hidden = false;
});
document.getElementById("helpclose").addEventListener("click", () => {
  document.getElementById("help").hidden = true;
});
document.getElementById("pickbtn").addEventListener("click", () => {
  wantFile = "";
  document.getElementById("pick").click();
});
document.getElementById("pick").addEventListener("change", async (ev) => {
  const file = ev.target.files && ev.target.files[0];
  ev.target.value = "";
  if (!file) return;
  try {
    await acceptFile(file);
  } catch (err) {
    setStatus(errorText(err));
  }
});
const dropEl = document.getElementById("drop");
window.addEventListener("dragover", (ev) => {
  ev.preventDefault();
  dropEl.hidden = false;
});
window.addEventListener("dragleave", () => { dropEl.hidden = true; });
window.addEventListener("drop", async (ev) => {
  ev.preventDefault();
  dropEl.hidden = true;
  const file = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
  if (!file) return;
  try {
    await acceptFile(file);
  } catch (err) {
    setStatus(errorText(err));
  }
});

document.getElementById("machine").addEventListener("change", () => {
  const model = Number(document.getElementById("machine").value);
  const mem = document.getElementById("memory");
  if (model === 1) { mem.value = "48"; document.getElementById("fdc").checked = false; document.getElementById("fast").checked = true; }
  else if (model === 3) { mem.value = "48"; document.getElementById("fdc").checked = false; document.getElementById("fast").checked = false; }
  else { mem.value = "128"; document.getElementById("fdc").checked = true; document.getElementById("fast").checked = false; }
  tube.setModel(model);
});

function frame(now) {
  requestAnimationFrame(frame);
  if (!last) last = now;
  const dt = Math.min(80, now - last);
  last = now;
  if (running && mod) {
    acc += dt;
    const hz = mod._trs_web_hz() || 40;
    const slice = 1000 / hz;
    const rate = turbo ? 5 : 1;
    let n = 0;
    const cap = turbo ? 30 : 6;
    while (acc >= slice / rate && n < cap) {
      mod._trs_web_tick();
      acc -= slice / rate;
      n++;
    }
    if (acc > 250) acc = 250;
    const seq = mod._trs_web_frame_seq();
    const w = mod._trs_web_frame_w();
    const h = mod._trs_web_frame_h();
    const ptr = mod._trs_web_frame_ptr();
    let pixels = null;
    if (seq > 0 && ptr && w > 0 && h > 0) {
      pixels = mod.HEAPU8.subarray(ptr, ptr + w * h * 4);
    }
    tube.draw(pixels, w, h);
    dumpEl.textContent = mod.UTF8ToString(mod._trs_web_text());
  } else {
    tube.draw(null, 0, 0);
  }
}

const MONITOR_KEY = "trs-monitor";
const CURVE_DEFAULT = 30;
const monitor = { fit: true, scale: 1, h: 0, v: 0, curve: CURVE_DEFAULT };
let fitFill = false;

function clampNum(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

function paintScrews() {
  const rows = [
    ["knob-h", "read-h", monitor.h],
    ["knob-v", "read-v", monitor.v],
    ["knob-curve", "read-curve", monitor.curve],
  ];
  for (const [knob, read, value] of rows) {
    document.getElementById(knob).style.setProperty("--turn", (value * 8) + "deg");
    document.getElementById(read).textContent = String(value);
  }
  const fitBtn = document.getElementById("zoom-fit");
  fitBtn.setAttribute("aria-pressed", monitor.fit ? "true" : "false");
}

function saveMonitor() {
  tube.setMonitor(monitor);
  localStorage.setItem(MONITOR_KEY, JSON.stringify({
    fit: monitor.fit,
    scale: monitor.scale,
    h: monitor.h,
    v: monitor.v,
    curve: monitor.curve,
    fitFill,
  }));
  paintScrews();
}

function loadMonitor() {
  try {
    const saved = JSON.parse(localStorage.getItem(MONITOR_KEY) || "null");
    if (saved && typeof saved === "object") {
      if (typeof saved.fit === "boolean") monitor.fit = saved.fit;
      if (typeof saved.scale === "number") monitor.scale = clampNum(saved.scale, 0.35, 2.75);
      if (typeof saved.h === "number") monitor.h = clampNum(Math.round(saved.h), -120, 120);
      if (typeof saved.v === "number") monitor.v = clampNum(Math.round(saved.v), -80, 80);
      if (typeof saved.curve === "number") monitor.curve = clampNum(Math.round(saved.curve), 0, 100);
      fitFill = !!saved.fitFill;
    }
  } catch (e) { /* keep the defaults */ }
  tube.setMonitor(monitor);
  if (fitFill) setKeys(false);
  paintScrews();
}

function zoomBy(factor) {
  const base = monitor.fit ? 1 : monitor.scale;
  monitor.fit = false;
  monitor.scale = clampNum(base * factor, 0.35, 2.75);
  saveMonitor();
}

function fitWindow() {
  monitor.fit = true;
  monitor.scale = 1;
  fitFill = true;
  setKeys(false);
  saveMonitor();
}

function bindScrew(id, key, lo, hi) {
  const el = document.getElementById(id);
  let drag = null;
  el.addEventListener("pointerdown", (ev) => {
    el.setPointerCapture(ev.pointerId);
    drag = { y: ev.clientY, v: monitor[key] };
  });
  el.addEventListener("pointermove", (ev) => {
    if (!drag) return;
    monitor[key] = clampNum(Math.round(drag.v + (drag.y - ev.clientY) / 3), lo, hi);
    saveMonitor();
  });
  const end = () => { drag = null; };
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
  el.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    monitor[key] = clampNum(monitor[key] + (ev.deltaY < 0 ? 1 : -1), lo, hi);
    saveMonitor();
  }, { passive: false });
  el.addEventListener("keydown", (ev) => {
    let step = 0;
    if (ev.key === "ArrowUp" || ev.key === "ArrowRight") step = 1;
    else if (ev.key === "ArrowDown" || ev.key === "ArrowLeft") step = -1;
    if (!step) return;
    ev.preventDefault();
    ev.stopPropagation();
    monitor[key] = clampNum(monitor[key] + step, lo, hi);
    saveMonitor();
  });
}

document.getElementById("zoom-out").addEventListener("click", () => zoomBy(1 / 1.12));
document.getElementById("zoom-in").addEventListener("click", () => zoomBy(1.12));
document.getElementById("zoom-fit").addEventListener("click", fitWindow);
document.getElementById("adjustbtn").addEventListener("click", () => {
  const panel = document.getElementById("adjust");
  panel.hidden = !panel.hidden;
  document.getElementById("adjustbtn").setAttribute("aria-pressed", panel.hidden ? "false" : "true");
  snapStage();
});
document.getElementById("adjust-reset").addEventListener("click", () => {
  monitor.h = 0;
  monitor.v = 0;
  monitor.curve = CURVE_DEFAULT;
  saveMonitor();
});
bindScrew("knob-h", "h", -120, 120);
bindScrew("knob-v", "v", -80, 80);
bindScrew("knob-curve", "curve", 0, 100);

buildKeyboard();
loadMonitor();
requestAnimationFrame(frame);

if (location.protocol === "file:") {
  document.getElementById("file-banner").hidden = false;
  const message = "Opened as a file. Run python3 serve.py and open http://127.0.0.1:8765/.";
  setStatus(message);
  rejectReady(new Error(message));
} else if (typeof TrsModule !== "function") {
  const message = "dist/trs.js did not load, so the emulator never started.";
  setStatus("Emulator failed to load: " + message);
  rejectReady(new Error(message));
} else {
  markWaiting();
  setStatus("Loading emulator…");
  Promise.resolve(TrsModule({
    canvas: document.getElementById("canvas"),
    locateFile: (path) => "dist/" + path,
  })).then((loaded) => {
    mod = loaded;
    resolveReady(loaded);
    markLoaded();
    const tubeName = tube.webgl2 ? "WebGL2" : "WebGL1";
    setStatus("Emulator ready (" + tubeName + "). Power on a Model I, then mount the Convoy tape and type CLOAD.");
  }).catch((err) => {
    const message = errorText(err);
    rejectReady(err instanceof Error ? err : new Error(message));
    setStatus("Emulator failed to load: " + message);
  });
}
