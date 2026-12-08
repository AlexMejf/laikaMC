(() => {
  const canvas = document.getElementById("webgl-canvas");
  if (!canvas || typeof THREE === "undefined") return;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);

  const scene = new THREE.Scene();
  const fogColor = new THREE.Color(0x0b1520);
  scene.background = fogColor;
  scene.fog = new THREE.FogExp2(0x0b1520, 0.036);

  const camera = new THREE.PerspectiveCamera(
    54,
    window.innerWidth / window.innerHeight,
    0.1,
    120
  );

  // Crisp 16x16 Minecraft-style procedural pixel textures
  function makePixelTex(drawFn) {
    const c = document.createElement("canvas");
    c.width = 16;
    c.height = 16;
    const ctx = c.getContext("2d");
    drawFn(ctx);
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    return tex;
  }

  function fillNoise(ctx, palette, seed) {
    let s = seed;
    const rnd = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        ctx.fillStyle = palette[Math.floor(rnd() * palette.length)];
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  const grassTopTex = makePixelTex((ctx) =>
    fillNoise(ctx, ["#3f9b42", "#4cb04c", "#358839", "#59be56"], 11)
  );
  const dirtTex = makePixelTex((ctx) =>
    fillNoise(ctx, ["#6b482f", "#5b3b25", "#7a5337", "#4d321f"], 23)
  );
  const grassSideTex = makePixelTex((ctx) => {
    fillNoise(ctx, ["#6b482f", "#5b3b25", "#7a5337", "#4d321f"], 37);
    for (let x = 0; x < 16; x++) {
      const h = 3 + ((x * 7) % 3);
      for (let y = 0; y < h; y++) {
        ctx.fillStyle = y === 0 ? "#59be56" : y === h - 1 ? "#2f7c33" : "#44a446";
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });
  const stoneTex = makePixelTex((ctx) =>
    fillNoise(ctx, ["#6d737a", "#5d636a", "#7c838a", "#50565d"], 53)
  );
  const woodTex = makePixelTex((ctx) => {
    for (let x = 0; x < 16; x++) {
      const col = x % 3 === 0 ? "#4a331d" : x % 2 === 0 ? "#5e4226" : "#6c4d2d";
      ctx.fillStyle = col;
      ctx.fillRect(x, 0, 1, 16);
    }
  });
  const leavesTex = makePixelTex((ctx) =>
    fillNoise(ctx, ["#276c2d", "#328338", "#1f5a25", "#3f9944"], 71)
  );
  const waterTex = makePixelTex((ctx) =>
    fillNoise(ctx, ["#1d6f96", "#2380ab", "#186185", "#2d92bd"], 97)
  );

  // Materials
  const grassMats = [
    new THREE.MeshLambertMaterial({ map: grassSideTex }),
    new THREE.MeshLambertMaterial({ map: grassSideTex }),
    new THREE.MeshLambertMaterial({ map: grassTopTex }),
    new THREE.MeshLambertMaterial({ map: dirtTex }),
    new THREE.MeshLambertMaterial({ map: grassSideTex }),
    new THREE.MeshLambertMaterial({ map: grassSideTex }),
  ];
  const stoneMat = new THREE.MeshLambertMaterial({ map: stoneTex });
  const woodMat = new THREE.MeshLambertMaterial({ map: woodTex });
  const leavesMat = new THREE.MeshLambertMaterial({ map: leavesTex });
  const waterMat = new THREE.MeshPhongMaterial({
    map: waterTex,
    transparent: true,
    opacity: 0.78,
    shininess: 85,
    specular: new THREE.Color(0x6ee7b7),
  });
  const cloudMat = new THREE.MeshBasicMaterial({
    color: 0xd9f5ec,
    transparent: true,
    opacity: 0.14,
  });

  // Lights
  const hemiLight = new THREE.HemisphereLight(0x8ae8cf, 0x16202a, 0.85);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff1d6, 1.15);
  sunLight.position.set(18, 28, 12);
  scene.add(sunLight);

  // Blocky Minecraft Sun
  const sunMesh = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 3.2, 0.4),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  scene.add(sunMesh);

  // Build procedural voxel landscape
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const grassPos = [];
  const stonePos = [];
  const woodPos = [];
  const leafPos = [];
  const waterPos = [];

  function heightAt(x, z) {
    const h =
      Math.sin(x * 0.14) * Math.cos(z * 0.12) * 3.2 +
      Math.sin((x + z) * 0.08) * 2.1 +
      Math.cos(x * 0.25 - z * 0.19) * 1.1;
    return Math.round(h);
  }

  const WATER_Y = -1;
  for (let x = -22; x <= 22; x++) {
    for (let z = -34; z <= 14; z++) {
      const y = heightAt(x, z);
      if (y <= WATER_Y) {
        stonePos.push([x, y, z]);
        waterPos.push([x, WATER_Y, z]);
      } else if (y >= 4) {
        stonePos.push([x, y, z]);
        stonePos.push([x, y - 1, z]);
      } else {
        grassPos.push([x, y, z]);
        stonePos.push([x, y - 1, z]);
        // Deterministic blocky oak trees
        const hash = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
        if (hash > 0.962 && Math.abs(x) > 3 && y >= 0 && y <= 2) {
          for (let ty = 1; ty <= 3; ty++) woodPos.push([x, y + ty, z]);
          for (let lx = -1; lx <= 1; lx++) {
            for (let lz = -1; lz <= 1; lz++) {
              leafPos.push([x + lx, y + 4, z + lz]);
              if (Math.abs(lx) + Math.abs(lz) <= 1) {
                leafPos.push([x + lx, y + 5, z + lz]);
              }
            }
          }
        }
      }
    }
  }

  function addInstanced(positions, mat) {
    if (!positions.length) return null;
    const mesh = new THREE.InstancedMesh(boxGeo, mat, positions.length);
    const dummy = new THREE.Object3D();
    positions.forEach(([x, y, z], i) => {
      dummy.position.set(x, y, z);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
    return mesh;
  }

  addInstanced(grassPos, grassMats);
  addInstanced(stonePos, stoneMat);
  addInstanced(woodPos, woodMat);
  addInstanced(leafPos, leavesMat);
  addInstanced(waterPos, waterMat);

  // Drifting blocky clouds
  const clouds = [];
  for (let i = 0; i < 10; i++) {
    const c = new THREE.Mesh(
      new THREE.BoxGeometry(5 + (i % 3) * 2.5, 0.7, 3 + (i % 2) * 2),
      cloudMat
    );
    c.position.set(-28 + i * 6.5, 11 + (i % 3) * 1.4, -22 + (i % 4) * 6);
    scene.add(c);
    clouds.push(c);
  }

  let targetMouse = [0.5, 0.5];
  let smoothMouse = [0.5, 0.5];
  let targetScroll = 0;
  let smoothScroll = 0;

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
  window.addEventListener("pointermove", (e) => {
    targetMouse = [
      e.clientX / window.innerWidth,
      e.clientY / window.innerHeight,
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

  const daySky = new THREE.Color(0x0c1e2e);
  const sunsetSky = new THREE.Color(0x141728);
  const nightSky = new THREE.Color(0x06080f);
  const currentSky = new THREE.Color();

  const start = performance.now();
  function animate(now) {
    const t = (now - start) * 0.001;
    smoothMouse[0] += (targetMouse[0] - smoothMouse[0]) * 0.05;
    smoothMouse[1] += (targetMouse[1] - smoothMouse[1]) * 0.05;
    smoothScroll += (targetScroll - smoothScroll) * 0.06;

    // Smooth camera flythrough driven by scroll + subtle mouse look
    const camZ = 11.5 - smoothScroll * 20.0;
    const camY = 5.4 + Math.sin(smoothScroll * Math.PI) * 1.6 - (smoothMouse[1] - 0.5) * 1.0;
    const camX = Math.sin(smoothScroll * Math.PI * 1.2) * 3.8 + (smoothMouse[0] - 0.5) * 2.4;
    camera.position.set(camX, camY, camZ);
    camera.lookAt(camX * 0.45, 0.6, camZ - 14.0);

    // Day -> twilight -> night shader transition on scroll
    if (smoothScroll < 0.5) {
      currentSky.copy(daySky).lerp(sunsetSky, smoothScroll * 2.0);
    } else {
      currentSky.copy(sunsetSky).lerp(nightSky, (smoothScroll - 0.5) * 2.0);
    }
    scene.background = currentSky;
    scene.fog.color.copy(currentSky);

    const sunAngle = 0.75 - smoothScroll * 0.9;
    sunLight.position.set(16, Math.max(4, Math.sin(sunAngle) * 26), camZ - 18);
    sunLight.intensity = 1.25 - smoothScroll * 0.55;
    sunMesh.position.set(12, 13 - smoothScroll * 10, camZ - 42);

    for (const c of clouds) {
      c.position.x += 0.008;
      if (c.position.x > 30) c.position.x = -30;
    }

    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  }

  requestAnimationFrame(animate);
})();
