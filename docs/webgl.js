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
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  }

  function link(vSrc, fSrc) {
    const vs = compile(gl.VERTEX_SHADER, vSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fSrc);
    if (!vs || !fs) return null;
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
  }

  // Pass 1: Atmospheric obsidian sky + soft emerald/teal horizon glow
  const skyProg = link(
    `attribute vec2 a_pos; void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }`,
    `precision mediump float;
    uniform vec2 u_res; uniform float u_scroll; uniform vec2 u_mouse;
    void main() {
      vec2 uv = gl_FragCoord.xy / u_res;
      vec3 topCol = vec3(0.02, 0.024, 0.036);
      vec3 midCol = vec3(0.028, 0.036, 0.052);
      vec3 accent = mix(vec3(0.04, 0.48, 0.36), vec3(0.06, 0.42, 0.56), clamp(u_scroll, 0.0, 1.0));
      vec3 col = mix(midCol, topCol, smoothstep(0.15, 0.9, uv.y));
      float horizon = exp(-abs(uv.y - 0.36) * 5.5);
      col += accent * horizon * 0.22;
      float cursor = exp(-length(uv - u_mouse) * 3.2);
      col += accent * cursor * 0.12;
      gl_FragColor = vec4(col, 1.0);
    }`
  );

  // Pass 2: Procedural Heightmap Terrain Grid (chunks flying by on scroll)
  const terrainProg = link(
    `attribute vec2 a_grid;
    uniform float u_time;
    uniform float u_scroll;
    uniform vec2 u_mouse;
    uniform float u_aspect;
    varying float v_height;
    varying float v_fog;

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

    float terrainHeight(vec2 p) {
      float h = noise(p * 0.32) * 1.15;
      h += noise(p * 0.72 + 4.3) * 0.45;
      h += noise(p * 1.45 - 2.1) * 0.18;
      // Subtle voxel-stepped terraces blended with smooth hills
      float stepped = floor(h * 5.0) / 5.0;
      return mix(h, stepped, 0.32);
    }

    void main() {
      float travel = u_scroll * 14.0 + u_time * 0.35;
      float amp = 0.65 + sin(u_scroll * 3.14159) * 0.65;

      vec2 worldXZ = vec2(a_grid.x * 16.0, a_grid.y * 18.0 - travel);
      float h = terrainHeight(worldXZ) * amp;
      v_height = clamp(h / 1.6, 0.0, 1.0);

      float x = a_grid.x * 9.5 + (u_mouse.x - 0.5) * 1.1;
      float y = h - 2.15 + (u_mouse.y - 0.5) * 0.35;
      float z = -1.6 - (1.0 - a_grid.y) * 11.5;

      // Gentle camera pitch down toward the terrain
      float pitch = 0.28;
      float cp = cos(pitch), sp = sin(pitch);
      vec3 v = vec3(x, y * cp - z * sp, y * sp + z * cp);

      float fov = 1.55;
      float depth = max(0.8, -v.z);
      gl_Position = vec4((v.x * fov) / (depth * u_aspect), (v.y * fov) / depth - 0.18, 0.0, 1.0);
      gl_PointSize = clamp(10.0 / depth, 1.5, 4.0);

      // Smooth fade at near and far edges so nothing ever clips harshly
      float nearFade = smoothstep(0.02, 0.18, a_grid.y);
      float farFade = smoothstep(1.0, 0.62, a_grid.y);
      float sideFade = smoothstep(1.0, 0.55, abs(a_grid.x));
      v_fog = nearFade * farFade * sideFade;
    }`,
    `precision mediump float;
    uniform float u_scroll;
    uniform float u_alpha;
    varying float v_height;
    varying float v_fog;
    void main() {
      vec3 lowCol = mix(vec3(0.05, 0.42, 0.48), vec3(0.08, 0.55, 0.65), clamp(u_scroll, 0.0, 1.0));
      vec3 highCol = vec3(0.22, 0.92, 0.65);
      vec3 col = mix(lowCol, highCol, smoothstep(0.2, 0.85, v_height));
      float alpha = v_fog * u_alpha * (0.45 + v_height * 0.75);
      gl_FragColor = vec4(col, alpha);
    }`
  );

  if (!skyProg || !terrainProg) return;

  // Sky fullscreen quad
  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW
  );

  // Terrain grid vertices + wireframe line indices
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
  const lineIndices = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const idx = r * COLS + c;
      if (c + 1 < COLS) lineIndices.push(idx, idx + 1);
      if (r + 1 < ROWS) lineIndices.push(idx, idx + COLS);
    }
  }

  const gridBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, gridBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(gridVerts), gl.STATIC_DRAW);

  const idxBuf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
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

    // 1) Sky pass
    gl.disable(gl.BLEND);
    gl.useProgram(skyProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.enableVertexAttribArray(skyLoc.pos);
    gl.vertexAttribPointer(skyLoc.pos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(skyLoc.res, canvas.width, canvas.height);
    gl.uniform1f(skyLoc.scroll, smoothScroll);
    gl.uniform2f(skyLoc.mouse, smoothMouse[0], smoothMouse[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // 2) Procedural terrain mesh + glowing vertex points
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.useProgram(terrainProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, gridBuf);
    gl.enableVertexAttribArray(tLoc.grid);
    gl.vertexAttribPointer(tLoc.grid, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1f(tLoc.time, t);
    gl.uniform1f(tLoc.scroll, smoothScroll);
    gl.uniform2f(tLoc.mouse, smoothMouse[0], smoothMouse[1]);
    gl.uniform1f(tLoc.aspect, canvas.width / Math.max(1, canvas.height));

    gl.uniform1f(tLoc.alpha, 0.24);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
    gl.drawElements(gl.LINES, lineIndices.length, gl.UNSIGNED_SHORT, 0);

    gl.uniform1f(tLoc.alpha, 0.45);
    gl.drawArrays(gl.POINTS, 0, COLS * ROWS);

    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);
})();
