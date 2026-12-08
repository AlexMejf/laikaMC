(() => {
  const canvas = document.getElementById("webgl-canvas");
  if (!canvas) return;

  const gl =
    canvas.getContext("webgl", { antialias: true, alpha: false }) ||
    canvas.getContext("experimental-webgl");
  if (!gl) return;

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error("WebGL shader error:", gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }

  function link(vSrc, fSrc) {
    const vs = compile(gl.VERTEX_SHADER, vSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fSrc);
    if (!vs || !fs) return null;
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.error("WebGL link error:", gl.getProgramInfoLog(p));
      return null;
    }
    return p;
  }

  // Pass 1: Smooth obsidian + emerald/teal FBM aurora nebula
  const bgProg = link(
    `precision highp float;
    attribute vec2 a_pos;
    void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }`,
    `precision highp float;
    uniform vec2 u_res;
    uniform float u_time;
    uniform vec2 u_mouse;
    uniform float u_scroll;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
      for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p = rot * p * 2.02;
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y);
      vec2 m = (u_mouse - 0.5) * 0.45;
      float t = u_time * 0.14;
      float sc = u_scroll * 1.4;

      vec2 q = vec2(
        fbm(p * 1.6 + vec2(t, -sc * 0.35)),
        fbm(p * 1.6 + vec2(-t * 0.8, sc * 0.25) + vec2(3.2, 1.4))
      );
      float n = fbm(p * 1.8 + q * 1.4 - m);

      vec3 obsidian = vec3(0.018, 0.024, 0.038);
      vec3 emerald = vec3(0.05, 0.78, 0.50);
      vec3 teal = vec3(0.07, 0.64, 0.78);
      vec3 glow = mix(emerald, teal, clamp(u_scroll, 0.0, 1.0));

      float cloud1 = smoothstep(0.34, 0.78, n);
      float cloud2 = smoothstep(0.40, 0.82, fbm(p * 2.4 - q * 1.1 + vec2(t * 0.5, 0.0)));
      vec3 col = obsidian;
      col += glow * cloud1 * 0.24;
      col += vec3(0.16, 0.92, 0.65) * cloud2 * 0.11;
      col += glow * exp(-length(p - m * 1.2) * 2.3) * 0.12;
      col *= mix(0.48, 1.0, smoothstep(1.45, 0.2, length(p)));

      gl_FragColor = vec4(col, 1.0);
    }`
  );

  // Pass 2: Soft circular glowing orbital particles reacting to scroll & cursor
  const partProg = link(
    `precision highp float;
    attribute vec4 a_seed;
    uniform float u_time;
    uniform float u_scroll;
    uniform vec2 u_mouse;
    uniform float u_dpr;
    varying float v_alpha;
    varying float v_mix;

    void main() {
      float x = a_seed.x + sin(u_time * (0.25 + a_seed.z * 0.4) + a_seed.w) * 0.06;
      float y = fract(a_seed.y + u_time * (0.015 + a_seed.z * 0.028) + u_scroll * (0.45 + a_seed.z * 0.9));
      vec2 pos = vec2(x, y) * 2.0 - 1.0;

      vec2 m = u_mouse * 2.0 - 1.0;
      vec2 diff = pos - m;
      float dist = length(diff);
      pos += normalize(diff + 0.0001) * exp(-dist * 3.5) * 0.045;

      gl_Position = vec4(pos, 0.0, 1.0);
      gl_PointSize = (2.4 + a_seed.z * 5.2) * u_dpr;
      float twinkle = 0.55 + 0.45 * sin(u_time * (1.2 + a_seed.z * 2.4) + a_seed.w);
      v_alpha = (0.25 + a_seed.z * 0.55) * twinkle;
      v_mix = fract(a_seed.w * 0.37);
    }`,
    `precision highp float;
    varying float v_alpha;
    varying float v_mix;

    void main() {
      float d = length(gl_PointCoord - 0.5);
      if (d > 0.5) discard;
      float soft = smoothstep(0.5, 0.0, d);
      float glow = soft * soft;
      vec3 col = mix(vec3(0.22, 0.94, 0.68), vec3(0.32, 0.85, 0.98), v_mix);
      gl_FragColor = vec4(col, glow * v_alpha);
    }`
  );

  if (!bgProg || !partProg) return;

  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW
  );

  const PARTICLE_COUNT = 160;
  const seeds = new Float32Array(PARTICLE_COUNT * 4);
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    seeds[i * 4 + 0] = Math.random();
    seeds[i * 4 + 1] = Math.random();
    seeds[i * 4 + 2] = Math.random();
    seeds[i * 4 + 3] = Math.random() * 6.28318;
  }
  const partBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, partBuf);
  gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);

  const bgLoc = {
    pos: gl.getAttribLocation(bgProg, "a_pos"),
    res: gl.getUniformLocation(bgProg, "u_res"),
    time: gl.getUniformLocation(bgProg, "u_time"),
    mouse: gl.getUniformLocation(bgProg, "u_mouse"),
    scroll: gl.getUniformLocation(bgProg, "u_scroll"),
  };

  const partLoc = {
    seed: gl.getAttribLocation(partProg, "a_seed"),
    time: gl.getUniformLocation(partProg, "u_time"),
    scroll: gl.getUniformLocation(partProg, "u_scroll"),
    mouse: gl.getUniformLocation(partProg, "u_mouse"),
    dpr: gl.getUniformLocation(partProg, "u_dpr"),
  };

  let dpr = 1;
  let targetMouse = [0.5, 0.5];
  let smoothMouse = [0.5, 0.5];
  let targetScroll = 0;
  let smoothScroll = 0;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  window.addEventListener("resize", resize);
  window.addEventListener("pointermove", (e) => {
    targetMouse = [
      e.clientX / window.innerWidth,
      1.0 - e.clientY / window.innerHeight,
    ];
  });
  window.addEventListener(
    "scroll",
    () => {
      const max = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      targetScroll = window.scrollY / max;
    },
    { passive: true }
  );

  resize();
  const start = performance.now();

  function render(now) {
    const t = (now - start) * 0.001;
    smoothMouse[0] += (targetMouse[0] - smoothMouse[0]) * 0.05;
    smoothMouse[1] += (targetMouse[1] - smoothMouse[1]) * 0.05;
    smoothScroll += (targetScroll - smoothScroll) * 0.07;

    gl.disable(gl.BLEND);
    gl.useProgram(bgProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.enableVertexAttribArray(bgLoc.pos);
    gl.vertexAttribPointer(bgLoc.pos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(bgLoc.res, canvas.width, canvas.height);
    gl.uniform1f(bgLoc.time, t);
    gl.uniform2f(bgLoc.mouse, smoothMouse[0], smoothMouse[1]);
    gl.uniform1f(bgLoc.scroll, smoothScroll);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.useProgram(partProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, partBuf);
    gl.enableVertexAttribArray(partLoc.seed);
    gl.vertexAttribPointer(partLoc.seed, 4, gl.FLOAT, false, 0, 0);
    gl.uniform1f(partLoc.time, t);
    gl.uniform1f(partLoc.scroll, smoothScroll);
    gl.uniform2f(partLoc.mouse, smoothMouse[0], smoothMouse[1]);
    gl.uniform1f(partLoc.dpr, dpr);
    gl.drawArrays(gl.POINTS, 0, PARTICLE_COUNT);

    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);
})();
