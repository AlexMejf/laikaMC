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

  // Pass 1: Cosmic emerald/teal aurora shader
  const bgProg = link(
    `attribute vec2 a_pos; void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }`,
    `precision highp float;
    uniform vec2 u_res; uniform float u_time; uniform vec2 u_mouse; uniform float u_scroll;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){
      vec2 i=floor(p),f=fract(p),u=f*f*(3.0-2.0*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x),u.y);
    }
    float fbm(vec2 p){
      float v=0.,a=0.5; mat2 r=mat2(0.8,0.6,-0.6,0.8);
      for(int i=0;i<4;i++){v+=a*noise(p); p=r*p*2.02; a*=0.5;} return v;
    }
    void main(){
      vec2 p=(gl_FragCoord.xy-0.5*u_res)/min(u_res.x,u_res.y);
      vec2 m=(u_mouse-0.5)*0.45; float t=u_time*0.14; float sc=u_scroll*1.4;
      vec2 q=vec2(fbm(p*1.6+vec2(t,-sc*0.35)),fbm(p*1.6+vec2(-t*0.8,sc*0.25)+vec2(3.2,1.4)));
      float n=fbm(p*1.8+q*1.4-m);
      vec3 glow=mix(vec3(0.05,0.62,0.45),vec3(0.08,0.52,0.64),clamp(u_scroll,0.,1.));
      vec3 col=vec3(0.024,0.028,0.042)+glow*smoothstep(0.32,0.82,n)*0.25;
      col+=glow*exp(-length(p-m*1.2)*2.6)*0.15;
      col*=mix(0.45,1.0,smoothstep(1.35,0.25,length(p)));
      gl_FragColor=vec4(col,1.0);
    }`
  );

  // Pass 2: 3D floating wireframe voxel cubes
  const cubeProg = link(
    `attribute vec3 a_pos;
    uniform vec3 u_offset; uniform float u_scale; uniform vec3 u_rot; uniform float u_aspect;
    void main() {
      vec3 v = a_pos * u_scale;
      float cx=cos(u_rot.x), sx=sin(u_rot.x), cy=cos(u_rot.y), sy=sin(u_rot.y);
      v = vec3(v.x, v.y*cx - v.z*sx, v.y*sx + v.z*cx);
      v = vec3(v.x*cy + v.z*sy, v.y, -v.x*sy + v.z*cy);
      v += u_offset;
      float fov = 1.65;
      float z = max(0.8, -v.z);
      gl_Position = vec4((v.x * fov) / (z * u_aspect), (v.y * fov) / z, 0.0, 1.0);
    }`,
    `precision mediump float;
    uniform vec4 u_color;
    void main() { gl_FragColor = u_color; }`
  );

  if (!bgProg || !cubeProg) return;

  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW
  );

  // 12 edges of a unit voxel cube (24 vertices)
  const s = 0.5;
  const cubeVerts = new Float32Array([
    -s,-s,-s,  s,-s,-s,   s,-s,-s,  s, s,-s,   s, s,-s, -s, s,-s,  -s, s,-s, -s,-s,-s,
    -s,-s, s,  s,-s, s,   s,-s, s,  s, s, s,   s, s, s, -s, s, s,  -s, s, s, -s,-s, s,
    -s,-s,-s, -s,-s, s,   s,-s,-s,  s,-s, s,   s, s,-s,  s, s, s,  -s, s,-s, -s, s, s,
  ]);
  const cubeBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, cubeBuf);
  gl.bufferData(gl.ARRAY_BUFFER, cubeVerts, gl.STATIC_DRAW);

  const cubes = Array.from({ length: 18 }, (_, i) => {
    const seed = (i + 1) * 1.6180339;
    return {
      x: ((Math.sin(seed * 7.3) * 0.5) * 4.6),
      y: ((Math.cos(seed * 5.1) * 0.5) * 3.4),
      z: -2.4 - (i % 5) * 0.75,
      scale: 0.16 + (i % 4) * 0.09,
      speedX: 0.22 + (i % 3) * 0.14,
      speedY: 0.28 + (i % 4) * 0.11,
      drift: 0.18 + (i % 5) * 0.06,
      phase: seed * 3.1,
      teal: i % 2 === 0,
    };
  });

  const bgLoc = {
    pos: gl.getAttribLocation(bgProg, "a_pos"),
    res: gl.getUniformLocation(bgProg, "u_res"),
    time: gl.getUniformLocation(bgProg, "u_time"),
    mouse: gl.getUniformLocation(bgProg, "u_mouse"),
    scroll: gl.getUniformLocation(bgProg, "u_scroll"),
  };

  const cubeLoc = {
    pos: gl.getAttribLocation(cubeProg, "a_pos"),
    offset: gl.getUniformLocation(cubeProg, "u_offset"),
    scale: gl.getUniformLocation(cubeProg, "u_scale"),
    rot: gl.getUniformLocation(cubeProg, "u_rot"),
    aspect: gl.getUniformLocation(cubeProg, "u_aspect"),
    color: gl.getUniformLocation(cubeProg, "u_color"),
  };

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
    const t = (now - start) * 0.001;
    smoothMouse[0] += (targetMouse[0] - smoothMouse[0]) * 0.05;
    smoothMouse[1] += (targetMouse[1] - smoothMouse[1]) * 0.05;

    // 1) Aurora background
    gl.disable(gl.BLEND);
    gl.useProgram(bgProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.enableVertexAttribArray(bgLoc.pos);
    gl.vertexAttribPointer(bgLoc.pos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(bgLoc.res, canvas.width, canvas.height);
    gl.uniform1f(bgLoc.time, t);
    gl.uniform2f(bgLoc.mouse, smoothMouse[0], smoothMouse[1]);
    gl.uniform1f(bgLoc.scroll, scrollProgress);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // 2) Floating 3D voxel cubes
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.useProgram(cubeProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, cubeBuf);
    gl.enableVertexAttribArray(cubeLoc.pos);
    gl.vertexAttribPointer(cubeLoc.pos, 3, gl.FLOAT, false, 0, 0);
    gl.uniform1f(cubeLoc.aspect, canvas.width / Math.max(1, canvas.height));

    const mx = (smoothMouse[0] - 0.5) * 0.55;
    const my = (smoothMouse[1] - 0.5) * 0.4;

    for (const c of cubes) {
      const yWrap = ((c.y + t * c.drift * 0.35 + scrollProgress * 2.2 + 2.2) % 4.4) - 2.2;
      const xPos = c.x + Math.sin(t * 0.4 + c.phase) * 0.25 + mx;
      gl.uniform3f(cubeLoc.offset, xPos, yWrap + my, c.z);
      gl.uniform1f(cubeLoc.scale, c.scale);
      gl.uniform3f(
        cubeLoc.rot,
        t * c.speedX + c.phase,
        t * c.speedY + scrollProgress * 2.4,
        0
      );
      if (c.teal) {
        gl.uniform4f(cubeLoc.color, 0.18, 0.83, 0.75, 0.24);
      } else {
        gl.uniform4f(cubeLoc.color, 0.2, 0.86, 0.58, 0.28);
      }
      gl.drawArrays(gl.LINES, 0, 24);
    }

    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);
})();
