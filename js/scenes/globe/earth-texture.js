// ---------------------------------------------------------------------------
// Earth texture for the section 1 globe (settings: `earth` in ./config.js).
//
// Paints the globe's sea and land from a flat world picture (longitude /
// latitude grid), wrapped round the globe the way the d3 projection shows it:
// same turn, zoom and lean back (tilt.js). It runs on the graphics card
// (WebGL 2) on a canvas of its own; globe-scene.js then lays that canvas
// down where the flat sea and land colours would go, so the borders, hover
// and pink countries are drawn over it as before.
//
// Styles:
//   atlas:  Natural Earth II (Tom Patterson, public domain): a painted atlas
//           look. Its seas are white, so the sea colour goes there instead.
//   relief: the brand's flat land colour, with Natural Earth's grey shaded
//           relief laid over it, so the mountains show.
//   mix:    the flat colours (as on a weak connection), with the atlas's
//           light and shade over them: this draws only that light and shade
//           (grey: middle grey = no change), which globe-scene.js lays over
//           the flat colours (soft-light blend).
//   satellite: NASA Blue Marble with shaded relief (the UK's satellite
//           picture, for the whole world). The sea is the brand's, or with
//           `seaPicture` the picture's own deep blue.
//   dots:   no picture: the land drawn as an even grid of small dots, on the
//           canvas like everything else (createEarthDots, below).
//
// Where the land is comes from the world map itself (drawn once onto a flat
// grid here), so it lines up with the coastlines.
//
// Without WebGL 2, or until the picture has loaded, `ready` is false and the
// globe keeps its flat colours.
// ---------------------------------------------------------------------------

const VERT = `#version 300 es
in vec2 pos;
void main() { gl_Position = vec4(pos, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D pic, mask;
uniform vec2 size;          // canvas size (device px)
uniform float dpr;
uniform vec3 proj;          // translate x, y (css px), scale (css px)
uniform vec2 rot;           // the globe's turn: longitude, latitude (radians)
uniform vec4 tilt;          // sin, cos, distance, on
uniform vec2 tiltAt;        // the line it leans back about (css px)
uniform int style;          // 0 atlas / satellite, 1 relief, 2 mix
uniform vec3 sea, land;
uniform float flat_, strength, wash, lod, bright, lift;
uniform bool seaPic;
out vec4 colour;
const float PI = 3.141592653589793;

void main() {
  // This pixel, in css px, y down.
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / dpr;
  // Undo the lean back (see tilt.js: canvasY, then the row's shrink).
  if (tilt.w > 0.5) {
    float d = tiltAt.y - p.y;
    float den = tilt.z * tilt.y - d * tilt.x;
    if (den <= 0.0) discard;
    float y = tiltAt.y - d * tilt.z / den;
    float k = tilt.z / max(tilt.z * 0.05, tilt.z + (tiltAt.y - y) * tilt.x);
    p = vec2(tiltAt.x + (p.x - tiltAt.x) / k, y);
  }
  // Undo the orthographic projection…
  vec2 n = vec2(p.x - proj.x, proj.y - p.y) / proj.z;
  float r2 = dot(n, n);
  if (r2 > 1.0) discard;
  float z = sqrt(1.0 - r2);
  // …then the turn (d3's rotate([lon, lat])), back to longitude and latitude.
  float lam1 = atan(n.x, z), phi1 = asin(clamp(n.y, -1.0, 1.0));
  vec3 v = vec3(cos(phi1) * cos(lam1), cos(phi1) * sin(lam1), sin(phi1));
  float sp = sin(rot.y), cp = cos(rot.y);
  vec3 w = vec3(v.x * cp + v.z * sp, v.y, v.z * cp - v.x * sp);
  float lam = atan(w.y, w.x) - rot.x;
  float phi = asin(clamp(w.z, -1.0, 1.0));
  vec2 uv = vec2(fract(lam / (2.0 * PI) + 0.5), 0.5 - phi / PI);
  // (picture detail to suit the zoom: no shimmer when the globe is small)
  float m = textureLod(mask, uv, lod).r;
  vec3 c;
  if (style == 0) {
    // (lift: brightens the dark and middle tones, leaving white white)
    vec3 a = min(vec3(1.0), pow(textureLod(pic, uv, lod).rgb, vec3(1.0 / lift)) * bright);
    vec3 s = seaPic ? a : sea;
    a = mix(a, vec3(1.0), wash);   // (softened towards white, to sit with the brand colours)
    c = mix(s, a, m);
  } else if (style == 2) {
    vec3 a = textureLod(pic, uv, lod).rgb;
    float l = dot(a, vec3(0.299, 0.587, 0.114));
    // (white = the atlas's sea, coarser than our coast: no change there)
    float v = l > 0.93 ? 0.5 : clamp(0.5 + (l / flat_ - 1.0) * strength, 0.0, 1.0);
    c = mix(vec3(0.5), vec3(v), m);
  } else {
    float g = textureLod(pic, uv, lod).r / flat_;
    c = mix(sea, land * mix(1.0, g, strength), m);
  }
  colour = vec4(c, 1.0);
}`;

export function createEarthTexture({ style, src, land: landShape, flat = 0.86, strength = 1, wash = 0, brightness = 1, lift = 1, seaPicture = false }) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false });
  let ready = false;
  if (!gl) return { get ready() { return false; }, render() { return null; } };

  const prog = program(gl, VERT, FRAG);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'pos');
  const u = (name) => gl.getUniformLocation(prog, name);

  const W = 4096, H = 2048;
  const picTex = texture(gl), maskTex = texture(gl);
  upload(gl, maskTex, landMask(landShape, W, H));   // where the land is, on the same grid as the picture

  const img = new Image();
  img.decoding = 'async';
  img.onload = () => { upload(gl, picTex, img); ready = true; };
  img.src = src;

  // Paint the globe as `projection` and `tilt` show it, on a canvas the size
  // of the scene's (width × height css px at `dpr`). Returns that canvas.
  function render({ projection, tilt, tiltState, width, height, dpr, sea, landColour }) {
    if (!ready) return null;
    const cw = Math.round(width * dpr), ch = Math.round(height * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    gl.viewport(0, 0, cw, ch);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const [tx, ty] = projection.translate(), s = projection.scale();
    const [lon, lat] = projection.rotate();
    gl.uniform2f(u('size'), cw, ch);
    gl.uniform1f(u('dpr'), dpr);
    gl.uniform3f(u('proj'), tx, ty, s);
    gl.uniform2f(u('rot'), (lon * Math.PI) / 180, (lat * Math.PI) / 180);
    const T = tiltState;
    gl.uniform4f(u('tilt'), T.sin, T.cos, T.dist, tilt.on ? 1 : 0);
    gl.uniform2f(u('tiltAt'), T.x0, T.y0);
    gl.uniform1i(u('style'), style === 'relief' ? 1 : style === 'mix' ? 2 : 0);
    gl.uniform1f(u('bright'), brightness);
    gl.uniform1f(u('lift'), lift);
    gl.uniform1i(u('seaPic'), seaPicture ? 1 : 0);
    gl.uniform3f(u('sea'), ...rgb(sea));
    gl.uniform3f(u('land'), ...rgb(landColour));
    gl.uniform1f(u('flat_'), flat);
    gl.uniform1f(u('strength'), strength);
    gl.uniform1f(u('wash'), wash);
    // Picture px per screen px at the middle of the globe → which detail level.
    gl.uniform1f(u('lod'), Math.max(0, Math.log2(W / (2 * Math.PI) / (s * dpr))));
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, picTex); gl.uniform1i(u('pic'), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, maskTex); gl.uniform1i(u('mask'), 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return canvas;
  }

  return { get ready() { return ready; }, render };
}

// The land drawn white on black, on a flat longitude/latitude grid W × H px.
function landMask(landShape, W, H) {
  const m = document.createElement('canvas');
  m.width = W; m.height = H;
  const mc = m.getContext('2d');
  mc.fillStyle = '#000'; mc.fillRect(0, 0, W, H);
  mc.fillStyle = '#fff';
  mc.beginPath();
  d3.geoPath(d3.geoEquirectangular().scale(W / (2 * Math.PI)).translate([W / 2, H / 2]), mc)(landShape);
  mc.fill();
  return m;
}

// The land as an even grid of dots: about `count` spread evenly over the
// whole globe (a Fibonacci spiral), keeping those on land. `draw` puts the
// ones facing us on the canvas, each `size` of the gap between dots across
// (at most `max` px), leaned back with the map.
export function createEarthDots({ land: landShape, count = 30000, size = 0.32, max = 2.4 }) {
  const W = 2048, H = 1024;
  const px = landMask(landShape, W, H).getContext('2d').getImageData(0, 0, W, H).data;
  const pts = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count;
    const lat = Math.asin(y), lon = ((i * golden) % (2 * Math.PI)) - Math.PI;
    const mx = Math.floor(((lon + Math.PI) / (2 * Math.PI)) * W) % W;
    const my = Math.min(H - 1, Math.floor(((Math.PI / 2 - lat) / Math.PI) * H));
    if (px[(my * W + mx) * 4] > 127) pts.push([lon, lat, Math.sin(lat), Math.cos(lat)]);
  }
  const gap = Math.sqrt((4 * Math.PI) / count);   // between neighbouring dots (radians)

  function draw(ctx, projection, tilt, colour, alpha) {
    const [rl, rp] = projection.rotate();
    const lc = (-rl * Math.PI) / 180, pc = (-rp * Math.PI) / 180;
    const sc = Math.sin(pc), cc = Math.cos(pc);
    const r = Math.min(max, (size * gap * projection.scale()) / 2);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = colour;
    ctx.beginPath();
    const [tx, ty] = projection.translate();
    for (const [lon, lat, sl, cl] of pts) {
      const face = sl * sc + cl * cc * Math.cos(lon - lc);   // 1 = facing us, 0 = at the edge
      if (face < 0.02) continue;   // (the far side)
      const p = projection([(lon * 180) / Math.PI, (lat * 180) / Math.PI]);
      const [x, y] = tilt.point(p[0], p[1]);
      // (flattened towards the edge of the globe, as a dot on a ball would be)
      const turn = Math.atan2(p[1] - ty, p[0] - tx);
      ctx.moveTo(x + r * face * Math.cos(turn), y + r * face * Math.sin(turn));
      ctx.ellipse(x, y, r * face, r, turn, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  return { draw };
}

function texture(gl) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return t;
}

function upload(gl, t, source) {
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  gl.generateMipmap(gl.TEXTURE_2D);
}

function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    gl.attachShader(p, sh);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}

// A CSS colour (#rrggbb or rgb()) as 0–1 numbers.
export function rgb(c) {
  c = c.trim();
  if (c.startsWith('#')) {
    let h = c.slice(1);
    if (h.length === 3) h = [...h].map((x) => x + x).join('');
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  }
  const m = c.match(/[\d.]+/g) || [0, 0, 0];
  return m.slice(0, 3).map((x) => +x / 255);
}
