(() => {
  const canvas = document.getElementById("webgl-canvas");
  if (!canvas) return;

  const gl =
    canvas.getContext("webgl", { antialias: false, alpha: false }) ||
    canvas.getContext("experimental-webgl");
  if (!gl) return;

  const vertSrc = `
    attribute vec2 a_pos;
    void main() {
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  const fragSrc = `
    precision highp float;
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
        mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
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
      vec2 uv = gl_FragCoord.xy / u_res.xy;
      vec2 p = (gl_FragCoord.xy - 0.5 * u_res.xy) / min(u_res.x, u_res.y);

      vec2 m = (u_mouse - 0.5) * 0.45;
      float t = u_time * 0.14;
      float scrollShift = u_scroll * 1.4;

      vec2 q = vec2(
        fbm(p * 1.6 + vec2(t, -scrollShift * 0.35)),
        fbm(p * 1.6 + vec2(-t * 0.8, scrollShift * 0.25) + vec2(3.2, 1.4))
      );
      float n = fbm(p * 1.8 + q * 1.4 - m);

      vec3 obsidian = vec3(0.024, 0.028, 0.042);
      vec3 emerald = vec3(0.05, 0.62, 0.45);
      vec3 teal = vec3(0.08, 0.52, 0.64);
      vec3 glow = mix(emerald, teal, clamp(u_scroll, 0.0, 1.0));

      float ribbon = smoothstep(0.32, 0.82, n);
      vec3 col = obsidian + glow * ribbon * 0.26;

      float cursorGlow = exp(-length(p - m * 1.2) * 2.6);
      col += glow * cursorGlow * 0.16;

      vec2 gridUv = (p + vec2(0.0, scrollShift * 0.3)) * 18.0;
      vec2 cell = floor(gridUv);
      vec2 gv = fract(gridUv) - 0.5;
      float rnd = hash(cell);
      if (rnd > 0.965) {
        float twinkle = 0.55 + 0.45 * sin(u_time * (1.5 + rnd * 3.0) + rnd * 40.0);
        float star = smoothstep(0.14, 0.01, length(gv)) * twinkle;
        col += vec3(0.65, 1.0, 0.88) * star * 0.65;
      }

      float vignette = smoothstep(1.35, 0.25, length(p));
      col *= mix(0.45, 1.0, vignette);

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  function compile(type, src) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      return null;
    }
    return shader;
  }

  const vs = compile(gl.VERTEX_SHADER, vertSrc);
  const fs = compile(gl.FRAGMENT_SHADER, fragSrc);
  if (!vs || !fs) return;

  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;

  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW
  );

  const posLoc = gl.getAttribLocation(program, "a_pos");
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(program, "u_res");
  const uTime = gl.getUniformLocation(program, "u_time");
  const uMouse = gl.getUniformLocation(program, "u_mouse");
  const uScroll = gl.getUniformLocation(program, "u_scroll");

  let targetMouse = [0.5, 0.5];
  let smoothMouse = [0.5, 0.5];
  let scrollProgress = 0;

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
      scrollProgress = window.scrollY / max;
    },
    { passive: true }
  );

  resize();

  const start = performance.now();
  function render(now) {
    smoothMouse[0] += (targetMouse[0] - smoothMouse[0]) * 0.05;
    smoothMouse[1] += (targetMouse[1] - smoothMouse[1]) * 0.05;

    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, (now - start) * 0.001);
    gl.uniform2f(uMouse, smoothMouse[0], smoothMouse[1]);
    gl.uniform1f(uScroll, scrollProgress);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);
})();
