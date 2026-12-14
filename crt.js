/* The monitor is the reference photograph, inlined in plate-data.js.
   The live framebuffer is drawn into the photograph's 64x16 character
   grid, nearest-neighbour, and screen-blended so the glass, the
   reflections and the bezel stay put. */

import { PLATES } from "./plate-data.js?v=8";

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
precision mediump float;
uniform sampler2D crtFrame;
uniform sampler2D plate;
uniform vec2 uRes;
uniform vec2 texSize;
uniform vec2 plateSize;
uniform vec4 bezel;
uniform vec4 raster;
uniform float bloomAmt;
uniform float powerAmt;
uniform float oneToOne;
uniform float plateOk;
uniform float curveAmt;

float luma(vec3 c) { return max(c.r, max(c.g, c.b)); }

vec3 sampleAt(vec2 uv) {
  vec2 p = clamp(floor(uv * texSize) + vec2(0.5), vec2(0.5), texSize - vec2(0.5)) / texSize;
  return texture2D(crtFrame, p).rgb;
}

vec3 samplePlate(vec2 frag) {
  vec2 pix = (frag - bezel.xy) / bezel.zw * plateSize;
  vec2 uvExact = (floor(pix) + vec2(0.5)) / plateSize;
  vec2 uvSmooth = (frag - bezel.xy) / bezel.zw;
  return texture2D(plate, mix(uvSmooth, uvExact, oneToOne)).rgb;
}

void main() {
  vec2 frag = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  if (plateOk < 0.5) {
    gl_FragColor = vec4(0.027, 0.027, 0.031, 1.0);
    return;
  }
  vec2 puv = (frag - bezel.xy) / bezel.zw;
  if (puv.x < 0.0 || puv.y < 0.0 || puv.x >= 1.0 || puv.y >= 1.0) {
    gl_FragColor = vec4(0.027, 0.027, 0.031, 1.0);
    return;
  }
  vec3 col = samplePlate(frag);
  vec2 guv = (frag - raster.xy) / raster.zw;
  vec2 bent = guv * 2.0 - 1.0;
  bent *= 1.0 + curveAmt * dot(bent, bent);
  guv = bent * 0.5 + 0.5;
  float inside = step(0.0, guv.x) * step(guv.x, 1.0) * step(0.0, guv.y) * step(guv.y, 1.0);
  if (inside > 0.5 && texSize.x > 2.0) {
    float border = mod(texSize.x, 8.0) == 4.0 ? 2.0 : 0.0;
    vec2 grid = max(texSize - vec2(border * 2.0), vec2(1.0));
    vec2 tuv = (vec2(border) + guv * grid) / texSize;
    float on = step(0.5, luma(sampleAt(tuv)));
    vec2 n = vec2(2.6, 2.6) / vec2(704.0, 480.0);
    vec2 f = vec2(5.2, 5.2) / vec2(704.0, 480.0);
    float nearL = luma(sampleAt(tuv + n * vec2( 1.0, 0.0)))
                + luma(sampleAt(tuv + n * vec2(-1.0, 0.0)))
                + luma(sampleAt(tuv + n * vec2( 0.0, 1.0)))
                + luma(sampleAt(tuv + n * vec2( 0.0,-1.0)))
                + luma(sampleAt(tuv + n * vec2( 0.7, 0.7)))
                + luma(sampleAt(tuv + n * vec2(-0.7, 0.7)))
                + luma(sampleAt(tuv + n * vec2( 0.7,-0.7)))
                + luma(sampleAt(tuv + n * vec2(-0.7,-0.7)));
    float farL = luma(sampleAt(tuv + f * vec2( 1.0, 0.0)))
               + luma(sampleAt(tuv + f * vec2(-1.0, 0.0)))
               + luma(sampleAt(tuv + f * vec2( 0.0, 1.0)))
               + luma(sampleAt(tuv + f * vec2( 0.0,-1.0)));
    float halo = (nearL / 8.0) * 0.42 + (farL / 4.0) * 0.18;
    halo *= bloomAmt * (1.0 - on);
    vec3 phos = vec3(0.80, 0.90, 0.95);
    vec3 src = phos * max(on, halo);
    col = 1.0 - (1.0 - col) * (1.0 - src);
  }
  float settled = step(0.999, powerAmt);
  col *= mix(clamp(powerAmt, 0.0, 1.0), 1.0, settled);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

const LOOKS = [
  { name: "Flat", bloom: 0 },
  { name: "Soft", bloom: 0.45 },
  { name: "Full", bloom: 1 },
];

const PHOTO = { w: 860, h: 649, cellX: 90, cellY: 54, cellW: 11, cellH: 30, cols: 64, rows: 16 };

export function createTube(canvas, plateEl) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: true })
    || canvas.getContext("webgl", { antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error("WebGL is not available");
  const webgl2 = typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext;

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(s) || "shader");
    }
    return s;
  }
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(prog) || "link");
  }
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const u = {};
  for (const name of ["uRes", "texSize", "plateSize", "bezel", "raster", "bloomAmt", "powerAmt", "oneToOne", "plateOk", "curveAmt"]) {
    u[name] = gl.getUniformLocation(prog, name);
  }
  const frameTex = texture(gl.NEAREST);
  const plateTex = texture(gl.LINEAR);
  gl.uniform1i(gl.getUniformLocation(prog, "crtFrame"), 0);
  gl.uniform1i(gl.getUniformLocation(prog, "plate"), 1);

  function texture(filter) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    return t;
  }

  let plateResolve, plateReject;
  const plateReady = new Promise((resolve, reject) => {
    plateResolve = resolve;
    plateReject = reject;
  });
  let plateFailures = 0;
  const plates = PLATES.map((spec) => {
    const img = new Image();
    const rec = { w: spec.w, h: spec.h, img, ready: false, failed: false };
    img.onload = () => {
      rec.w = img.naturalWidth || spec.w;
      rec.h = img.naturalHeight || spec.h;
      rec.ready = true;
      plateResolve();
    };
    img.onerror = () => {
      rec.failed = true;
      plateFailures += 1;
      if (plateFailures === PLATES.length) {
        plateReject(new Error("The monitor photograph failed to load."));
      }
    };
    img.src = spec.url;
    return rec;
  });

  let look = 2;
  let model = 1;
  const knobs = { glow: 1 };
  // fit fills the stage. scale is a multiple of that fit size.
  // h and v are CSS pixels added after the v6 centering drop.
  let monitor = { fit: true, scale: 1, h: 0, v: 0, curve: 30 };
  let powerFrom = performance.now() - 2000;
  let powerDir = 1;
  let texW = 516;
  let texH = 196;
  let geom = null;
  let active = plates[0];
  let plateUploaded = null;

  function layout() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(2, canvas.clientWidth);
    const h = Math.max(2, canvas.clientHeight);
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const pad = Math.max(1, Math.min(pw, ph) * 0.006);
    const availW = pw - pad * 2;
    const availH = ph - pad * 2;
    const ready = plates.filter((p) => p.ready && p.img.naturalWidth > 0);
    if (!ready.length) {
      geom = { pw, ph, monX: 0, monY: 0, monW: 0, monH: 0, rastX: 0, rastY: 0, rastW: 1, rastH: 1, one: 0, plateW: 1, plateH: 1, plateOk: 0, dpr };
      if (plateEl) plateEl.remove();
      return;
    }
    active = ready.slice().sort((a, b) => b.w * b.h - a.w * a.h)[0];
    const aspect = active.w / active.h;
    let fitW;
    let fitH;
    if (availW / availH > aspect) {
      fitH = availH;
      fitW = fitH * aspect;
    } else {
      fitW = availW;
      fitH = fitW / aspect;
    }
    const scale = monitor.fit ? 1 : monitor.scale;
    let monW = Math.max(80, Math.round(fitW * scale));
    let monH = Math.max(60, Math.round(monW / aspect));
    const one = Math.abs(monW - active.w) < 1.5 && Math.abs(monH - active.h) < 1.5 ? 1 : 0;
    const monX = Math.round((pw - monW) / 2);
    const monY = Math.round((ph - monH) / 2);
    let rastX = monX + monW * (PHOTO.cellX / PHOTO.w);
    let rastY = monY + monH * (PHOTO.cellY / PHOTO.h);
    const rastW = monW * (PHOTO.cellW * PHOTO.cols / PHOTO.w);
    const rastH = monH * (PHOTO.cellH * PHOTO.rows / PHOTO.h);
    // v6 centered the 16 rows in the glass (37/1298 of the monitor height).
    // The default sits another ~9px lower at the old 703px-tall desktop size.
    rastX += Math.round(monitor.h * dpr);
    rastY += Math.round(monH * 37 / 1298) + Math.round(monH * 9 / 703) + Math.round(monitor.v * dpr);
    geom = { pw, ph, monX, monY, monW, monH, rastX, rastY, rastW, rastH, one, plateW: active.w, plateH: active.h, plateOk: 1, dpr };
    if (plateEl) plateEl.remove();
  }

  function draw(pixels, w, h) {
    if (w > 0 && h > 0) {
      texW = w;
      texH = h;
    }
    layout();
    const blank = pixels && w > 0 ? pixels.subarray(0, texW * texH * 4) : new Uint8Array(texW * texH * 4);
    gl.bindTexture(gl.TEXTURE_2D, frameTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, texW, texH, 0, gl.RGBA, gl.UNSIGNED_BYTE, blank);
    if (active.ready && plateUploaded !== active) {
      try {
        gl.bindTexture(gl.TEXTURE_2D, plateTex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, active.img);
        plateUploaded = active;
      } catch (err) {
        active.ready = false;
        active.failed = true;
        plateFailures += 1;
        if (plateFailures >= PLATES.length) {
          plateReject(new Error("The monitor photograph failed to load."));
        }
      }
    }
    const g = geom;
    const elapsed = (performance.now() - powerFrom) / 1600;
    const clamped = Math.max(0, Math.min(1, elapsed));
    gl.viewport(0, 0, g.pw, g.ph);
    gl.useProgram(prog);
    gl.uniform2f(u.uRes, g.pw, g.ph);
    gl.uniform2f(u.texSize, texW, texH);
    gl.uniform2f(u.plateSize, active.ready ? active.w : 1, active.ready ? active.h : 1);
    gl.uniform4f(u.bezel, g.monX, g.monY, g.monW, g.monH);
    gl.uniform4f(u.raster, g.rastX, g.rastY, g.rastW, g.rastH);
    gl.uniform1f(u.bloomAmt, LOOKS[look].bloom * knobs.glow);
    gl.uniform1f(u.powerAmt, powerDir < 0 ? 1 - clamped : clamped);
    gl.uniform1f(u.oneToOne, g.one);
    gl.uniform1f(u.plateOk, g.plateOk);
    gl.uniform1f(u.curveAmt, (monitor.curve / 100) * 0.045);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, frameTex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, plateTex);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  return {
    webgl2,
    draw,
    plateReady,
    geom() { return geom; },
    setModel(m) { model = m; },
    cycle() { look = (look + 1) % LOOKS.length; return LOOKS[look].name; },
    lookName() { return LOOKS[look].name; },
    setKnobs(next) { if (next && next.glow != null) knobs.glow = next.glow; },
    setMonitor(next) {
      if (!next) return monitor;
      if (next.fit != null) monitor.fit = !!next.fit;
      if (next.scale != null) monitor.scale = Math.max(0.35, Math.min(2.75, next.scale));
      if (next.h != null) monitor.h = next.h;
      if (next.v != null) monitor.v = next.v;
      if (next.curve != null) monitor.curve = next.curve;
      return monitor;
    },
    monitor() { return monitor; },
    warmUp() { powerFrom = performance.now(); powerDir = 1; },
    powerDown() { powerFrom = performance.now(); powerDir = -1; },
  };
}
