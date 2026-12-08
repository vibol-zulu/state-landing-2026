// ---------------------------------------------------------------------------
// Keyed video: plays a video that has a pure white background as a cut-out.
//
// Web video has no reliable see-through background across browsers, so each
// frame is copied onto a small WebGL canvas and the white is removed there.
// Everything that is not white stays fully solid, so nothing behind the
// video shows through the artwork.
//
//   const keyed = createKeyedVideo(videoEl, { low: 0.03, high: 0.10 });
//   if (keyed) keyed.draw();   // call every frame while the video is on screen
//
// Returns null if WebGL is not available (the plain <video> stays visible).
// ---------------------------------------------------------------------------

const VERTEX = `
attribute vec2 pos;
varying vec2 uv;
void main() {
  uv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}`;

// "white" = how far a pixel is from pure white (0 = white).
// Below `low` it is cut out; above `high` it is solid; in between is the soft edge.
const FRAGMENT = `
precision mediump float;
uniform sampler2D frame;
uniform float low;
uniform float high;
varying vec2 uv;
void main() {
  vec3 c = texture2D(frame, uv).rgb;
  float white = 1.0 - min(c.r, min(c.g, c.b));
  float a = smoothstep(low, high, white);
  // Soft edge pixels are part artwork, part white. Take the white back out
  // so there is no pale fringe around the people.
  gl_FragColor = vec4(max(c - (1.0 - a), 0.0), a);
}`;

export function createKeyedVideo(video, { low = 0.03, high = 0.1 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = video.width;      // the video's own size, from its width/height attributes
  canvas.height = video.height;
  canvas.className = 'keyed-canvas';
  canvas.setAttribute('aria-hidden', 'true');   // the <video> keeps the description

  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;

  const shader = (type, source) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    return s;
  };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  // One rectangle that covers the whole canvas.
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const pos = gl.getAttribLocation(program, 'pos');
  gl.enableVertexAttribArray(pos);
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.uniform1f(gl.getUniformLocation(program, 'low'), low);
  gl.uniform1f(gl.getUniformLocation(program, 'high'), high);

  // Until the video has a frame ready (or if it never plays, e.g. with
  // reduced motion), show its poster image instead.
  const poster = new Image();
  if (video.poster) poster.src = video.poster;

  let drawn = null;       // what the canvas currently shows: 'poster' or a video time
  let lost = false;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; });

  function paint(source) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** Copy the current video frame (or the poster) to the canvas, if it has changed. */
  function draw() {
    if (lost) return;
    if (video.readyState >= 2) {
      if (drawn === video.currentTime) return;
      paint(video);
      drawn = video.currentTime;
    } else if (drawn === null && poster.complete && poster.naturalWidth) {
      paint(poster);
      drawn = 'poster';
    }
  }

  video.after(canvas);
  video.parentElement.classList.add('keyed');
  return { canvas, draw };
}
