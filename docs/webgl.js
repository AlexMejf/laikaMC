(() => {
  const canvas = document.getElementById("webgl-canvas");
  if (!canvas) return;

  const gl =
    canvas.getContext("webgl", { antialias: true, alpha: false, depth: true }) ||
    canvas.getContext("experimental-webgl", { depth: true });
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

  // Pass 1: Atmospheric shader sky + sun/aurora glow
  const skyProg = link(
    `precision highp float;
    attribute vec2 a_pos;
    void main() { gl_Position = vec4(a_pos, 0.999, 1.0); }`,
    `precision highp float;
    uniform vec2 u_res;
    uniform float u_scroll;
    uniform vec2 u_mouse;
    void main() {
      vec2 uv = gl_FragCoord.xy / u_res;
      vec3 topCol = vec3(0.02, 0.024, 0.04);
      vec3 midCol = vec3(0.03, 0.046, 0.068);
      vec3 accent = mix(vec3(0.05, 0.62, 0.46), vec3(0.08, 0.54, 0.72), clamp(u_scroll, 0.0, 1.0));
      vec3 col = mix(midCol, topCol, smoothstep(0.12, 0.88, uv.y));
      float horizon = exp(-abs(uv.y - 0.42) * 5.2);
      col += accent * horizon * 0.28;
      vec2 sunPos = vec2(0.5 + (u_mouse.x - 0.5) * 0.25, 0.56 - u_scroll * 0.14);
      float sunGlow = exp(-length((uv - sunPos) * vec2(1.5, 1.0)) * 3.6);
      col += mix(accent, vec3(0.65, 1.0, 0.88), 0.35) * sunGlow * 0.22;
      gl_FragColor = vec4(col, 1.0);
    }`
  );

  // Pass 2: Shaded Voxel Terrain (solid Minecraft-style shader + wireframe)
  const terrainProg = link(
    `precision highp float;
    attribute vec2 a_grid;
    uniform float u_time;
    uniform float u_scroll;
    uniform vec2 u_mouse;
    uniform float u_aspect;
    uniform float u_yBias;
    varying float v_height;
    varying float v_fog;
    varying vec3 v_normal;
    varying vec3 v_worldPos;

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

    float terrainHeight(vec2 p, float amp, float t) {
      float h = noise(p * 0.34) * 1.25;
      h += noise(p * 0.78 + 4.3) * 0.48;
      h += noise(p * 1.5 - 2.1) * 0.18;
      float stepped = floor(h * 5.5) / 5.5;
      float raw = mix(h, stepped, 0.48) * amp;
      float waterLevel = 0.42;
      if (raw < waterLevel) {
        float wave = sin(p.x * 2.2 + t * 1.6) * cos(p.y * 2.0 - t * 1.2) * 0.025;
        return waterLevel + wave;
      }
      return raw;
    }

    void main() {
      float travel = u_scroll * 14.0 + u_time * 0.38;
      float amp = 0.8 + sin(u_scroll * 3.14159) * 0.65;

      vec2 worldXZ = vec2(a_grid.x * 14.0, a_grid.y * 16.0 - travel);
      float h = terrainHeight(worldXZ, amp, u_time);
      float eps = 0.22;
      float hx = terrainHeight(worldXZ + vec2(eps, 0.0), amp, u_time);
      float hz = terrainHeight(worldXZ + vec2(0.0, eps), amp, u_time);
      v_normal = normalize(vec3(h - hx, eps * 1.15, h - hz));
      v_height = clamp(h / 1.7, 0.0, 1.0);

      float x = a_grid.x * 9.2 + (u_mouse.x - 0.5) * 1.1;
      float y = h - 2.15 + u_yBias + (u_mouse.y - 0.5) * 0.32;
      float z = -2.0 - a_grid.y * 11.5;
      v_worldPos = vec3(x, y, z);

      float pitch = 0.24;
      float cp = cos(pitch), sp = sin(pitch);
      vec3 v = vec3(x, y * cp + z * sp, -y * sp + z * cp);

      float fov = 1.6;
      float depth = max(0.8, -v.z);
      float ndcZ = clamp((depth - 0.8) / 14.0, 0.0, 0.99);
      gl_Position = vec4((v.x * fov) / (depth * u_aspect), (v.y * fov) / depth + 0.12, ndcZ, 1.0);

      float nearFade = smoothstep(0.0, 0.14, a_grid.y);
      float farFade = smoothstep(1.0, 0.6, a_grid.y);
      float sideFade = smoothstep(1.0, 0.58, abs(a_grid.x));
      v_fog = nearFade * farFade * sideFade;
    }`,
    `precision highp float;
    uniform float u_scroll;
    uniform float u_alpha;
    uniform float u_wire;
    uniform vec2 u_mouse;
    varying float v_height;
    varying float v_fog;
    varying vec3 v_normal;
    varying vec3 v_worldPos;

    void main() {
      vec3 n = normalize(v_normal);
      vec3 lightDir = normalize(vec3((u_mouse.x - 0.5) * 1.4 + 0.35, 0.72, 0.55));
      vec3 viewDir = normalize(-v_worldPos);
      vec3 halfVec = normalize(lightDir + viewDir);

      float diff = max(dot(n, lightDir), 0.0);
      float spec = pow(max(dot(n, halfVec), 0.0), 28.0);
      float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 3.0);

      vec3 waterCol = vec3(0.04, 0.24, 0.32);
      vec3 dirtCol = vec3(0.06, 0.12, 0.14);
      vec3 grassCol = mix(vec3(0.07, 0.44, 0.34), vec3(0.09, 0.48, 0.56), clamp(u_scroll, 0.0, 1.0));
      vec3 peakCol = vec3(0.24, 0.88, 0.64);

      float isWater = 1.0 - smoothstep(0.24, 0.28, v_height);
      vec3 base = mix(dirtCol, grassCol, smoothstep(0.27, 0.52, v_height));
      base = mix(base, peakCol, smoothstep(0.62, 0.92, v_height));
      base = mix(base, waterCol, isWater);

      vec3 lit = base * (0.28 + diff * 0.78);
      lit += vec3(0.32, 0.98, 0.82) * spec * (isWater * 0.75 + 0.18);
      lit += vec3(0.12, 0.75, 0.6) * rim * 0.22;

      if (u_wire > 0.5) {
        vec3 wireCol = mix(vec3(0.14, 0.72, 0.68), vec3(0.35, 1.0, 0.74), v_height);
        gl_FragColor = vec4(wireCol, v_fog * u_alpha);
      } else {
        gl_FragColor = vec4(lit, v_fog * u_alpha);
      }
    }`
  );

  if (!skyProg || !terrainProg) return;

  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW
  );

  const COLS = 56;
  const ROWS = 38;
  const gridVerts = [];
  for (let r = 0; r < ROWS; r++) {
    const gy = r / (ROWS - 1);
    for (let c = 0; c < COLS; c++) {
      const gx = (c / (COLS - 1)) * 2.0 - 1.0;
      gridVerts.push(gx, gy);
    }
  }

  const triIndices = [];
  const lineIndices = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      if (c + 1 < COLS) lineIndices.push(i, i + 1);
      if (r + 1 < ROWS) lineIndices.push(i, i + COLS);
      if (c + 1 < COLS && r + 1 < ROWS) {
        triIndices.push(i, i + 1, i + COLS, i + 1, i + COLS + 1, i + COLS);
      }
    }
  }

  const gridBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, gridBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(gridVerts), gl.STATIC_DRAW);

  const triBuf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triBuf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(triIndices), gl.STATIC_DRAW);

  const lineBuf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lineBuf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(lineIndices), gl.STATIC_DRAW);

  const skyLoc = {
    pos: gl.getAttribLocation(skyProg, "a_pos"),
    res: gl.getUniformLocation(skyProg, "u_res"),
    scroll: gl.getUniformLocation(skyProg, "u_scroll"),
    mouse: gl.getUniformLocation(skyProg, "u_mouse"),
  };

  const tLoc = {
    grid: gl.getAttribLocation(terrainProg, "a_grid"),
    time: gl.getUniformLocation(terrainProg, "u_time"),
    scroll: gl.getUniformLocation(terrainProg, "u_scroll"),
    mouse: gl.getUniformLocation(terrainProg, "u_mouse"),
    aspect: gl.getUniformLocation(terrainProg, "u_aspect"),
    alpha: gl.getUniformLocation(terrainProg, "u_alpha"),
    wire: gl.getUniformLocation(terrainProg, "u_wire"),
    yBias: gl.getUniformLocation(terrainProg, "u_yBias"),
  };

  let targetMouse = [0.5, 0.5];
  let smoothMouse = [0.5, 0.5];
  let targetScroll = 0;
  let smoothScroll = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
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
    smoothScroll += (targetScroll - smoothScroll) * 0.08;

    gl.clear(gl.DEPTH_BUFFER_BIT);

    // 1) Sky + sun glow
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(skyProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.enableVertexAttribArray(skyLoc.pos);
    gl.vertexAttribPointer(skyLoc.pos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(skyLoc.res, canvas.width, canvas.height);
    gl.uniform1f(skyLoc.scroll, smoothScroll);
    gl.uniform2f(skyLoc.mouse, smoothMouse[0], smoothMouse[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // 2) Shaded voxel terrain triangles
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(terrainProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, gridBuf);
    gl.enableVertexAttribArray(tLoc.grid);
    gl.vertexAttribPointer(tLoc.grid, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1f(tLoc.time, t);
    gl.uniform1f(tLoc.scroll, smoothScroll);
    gl.uniform2f(tLoc.mouse, smoothMouse[0], smoothMouse[1]);
    gl.uniform1f(tLoc.aspect, canvas.width / Math.max(1, canvas.height));

    gl.uniform1f(tLoc.wire, 0.0);
    gl.uniform1f(tLoc.yBias, 0.0);
    gl.uniform1f(tLoc.alpha, 0.82);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triBuf);
    gl.drawElements(gl.TRIANGLES, triIndices.length, gl.UNSIGNED_SHORT, 0);

    // 3) Subtle glowing voxel grid overlay
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.uniform1f(tLoc.wire, 1.0);
    gl.uniform1f(tLoc.yBias, 0.015);
    gl.uniform1f(tLoc.alpha, 0.18);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lineBuf);
    gl.drawElements(gl.LINES, lineIndices.length, gl.UNSIGNED_SHORT, 0);

    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);
})();
