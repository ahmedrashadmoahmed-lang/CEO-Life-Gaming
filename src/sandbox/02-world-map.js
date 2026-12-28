/* ============================ CEO EMPIRE (R1) — 3D 6-NODE INTERACTIVE CITY MAP ============================
   Three.js warm sunlit isometric city diorama featuring EXACTLY 6 interactive nodes.
   Dedicated visual-only PRNG (never touches simulation S.rngState).
   4-State Camera: OVERVIEW / FOLLOW / NODE_ZOOM / NEGOTIATION + DPR<=1.5 + 30 FPS modal throttle.
======================================================================================================== */

var visualRngState = 20261228;
function nextVisualRand() {
  visualRngState = (visualRngState + 0x6D2B79F5) | 0;
  var t = visualRngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function visualRnd(a, b) { return a + nextVisualRand() * (b - a); }
function visualPick(arr) { return arr[Math.floor(nextVisualRand() * arr.length)]; }

var MAP3D = {
  ready: false,
  renderer: null,
  scene: null,
  camera: null,
  canvas: null,
  raycaster: null,
  pointer: null,
  nodeGroups: {},
  pickMeshes: [],
  cars: [],
  craneArm: null,
  secondHqTop: null,
  secondHqFlag: null,
  ceo: { group: null, x: -4.2, z: -1.8, tx: -4.2, tz: -1.8, moving: false },
  cam: {
    mode: 'OVERVIEW',
    zoom: 1.0,
    targetZoom: 1.0,
    lookX: 0,
    lookZ: 0,
    targetLookX: 0,
    targetLookZ: 0,
    offsetY: 0,
    targetOffsetY: 0,
    manualBias: 0,
    durMs: 500
  },
  lastFrameTime: 0,
  rafId: 0,
  onNodeTap: null,
  throttled: false,
  dpr: 1,
  t: 0
};

function setCameraMode(mode, nodeId) {
  var c = MAP3D.cam;
  c.mode = mode || 'OVERVIEW';
  if (mode === 'OVERVIEW') {
    c.targetZoom = 1.0;
    c.targetLookX = 0;
    c.targetLookZ = 0;
    c.targetOffsetY = 0;
    c.durMs = 520;
  } else if (mode === 'FOLLOW') {
    c.targetZoom = 1.32;
    c.targetLookX = MAP3D.ceo.tx * 0.65;
    c.targetLookZ = MAP3D.ceo.tz * 0.65;
    c.targetOffsetY = 0.05;
    c.durMs = 450;
  } else if (mode === 'NODE_ZOOM') {
    var nd = getNodeDef(nodeId || 'hq');
    c.targetZoom = 1.72;
    c.targetLookX = nd.x * 0.85;
    c.targetLookZ = nd.z * 0.85;
    c.targetOffsetY = 0.14;
    c.durMs = 480;
  } else if (mode === 'NEGOTIATION') {
    var cl = getNodeDef('client');
    c.targetZoom = 1.58;
    c.targetLookX = cl.x * 0.85;
    c.targetLookZ = cl.z * 0.85;
    c.targetOffsetY = 0.20;
    c.durMs = 450;
  }
  syncCamDebugState();
}

function adjustCameraZoom(delta) {
  MAP3D.cam.manualBias = clampNum(MAP3D.cam.manualBias + delta, -0.35, 0.65);
  syncCamDebugState();
}

function resetCameraView() {
  MAP3D.cam.manualBias = 0;
  setCameraMode('OVERVIEW');
}

function moveCeoToNode(nodeId) {
  var nd = getNodeDef(nodeId || 'hq');
  MAP3D.ceo.tx = nd.x + (nd.x < 0 ? 1.15 : -1.15);
  MAP3D.ceo.tz = nd.z + 0.95;
  MAP3D.ceo.moving = true;
}

function syncCamDebugState() {
  var c = MAP3D.cam;
  window.__camState = {
    mode: c.mode,
    zoom: Number(c.zoom.toFixed(2)),
    targetZoom: Number(c.targetZoom.toFixed(2)),
    lookX: Number(c.lookX.toFixed(2)),
    lookZ: Number(c.lookZ.toFixed(2)),
    offsetY: Number(c.offsetY.toFixed(2)),
    targetOffsetY: Number(c.targetOffsetY.toFixed(2)),
    durMs: c.durMs,
    dpr: MAP3D.dpr,
    nodeCount: SANDBOX_NODES.length,
    visualRngState: visualRngState
  };
}

function buildBox(T, w, h, d, color, x, y, z) {
  var geo = new T.BoxGeometry(w, h, d);
  var mat = new T.MeshStandardMaterial({ color: color, roughness: 0.72, metalness: 0.08 });
  var mesh = new T.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildCityEnvironment(T, scene) {
  // Base warm desert-stone city plinth
  var ground = buildBox(T, 16, 0.6, 15, 0x2a312c, 0, -0.32, 0);
  ground.castShadow = false;
  scene.add(ground);

  var plaza = buildBox(T, 13.6, 0.08, 12.6, 0x3b4239, 0, 0.02, 0);
  plaza.castShadow = false;
  scene.add(plaza);

  // Clean sunlit avenues connecting all 6 nodes
  var roadMat = new T.MeshStandardMaterial({ color: 0x25282c, roughness: 0.88 });
  var r1 = new T.Mesh(new T.BoxGeometry(13.2, 0.1, 1.35), roadMat);
  r1.position.set(0, 0.03, 0.0);
  r1.receiveShadow = true;
  scene.add(r1);

  var r2 = new T.Mesh(new T.BoxGeometry(1.35, 0.1, 12.2), roadMat);
  r2.position.set(0, 0.03, 0.0);
  r2.receiveShadow = true;
  scene.add(r2);

  // Subtle dashed amber lane markings
  var dashMat = new T.MeshStandardMaterial({ color: 0xe0a33e, roughness: 0.6 });
  for (var i = -5.5; i <= 5.5; i += 1.6) {
    if (Math.abs(i) < 0.8) continue;
    var dx = new T.Mesh(new T.BoxGeometry(0.65, 0.02, 0.08), dashMat);
    dx.position.set(i, 0.09, 0);
    scene.add(dx);
    var dz = new T.Mesh(new T.BoxGeometry(0.08, 0.02, 0.65), dashMat);
    dz.position.set(0, 0.09, i);
    scene.add(dz);
  }

  // Decorative sunlit trees using visual-only PRNG
  var treeSpots = [
    [-6.0, -4.6], [-2.5, -5.0], [2.4, -5.1], [6.0, -5.1],
    [-6.0, 0.9], [6.0, 0.2], [-2.4, 5.2], [2.8, 5.2], [5.8, 4.7]
  ];
  for (var ti = 0; ti < treeSpots.length; ti++) {
    var tx = treeSpots[ti][0], tz = treeSpots[ti][1];
    var h = visualRnd(0.65, 1.05);
    var trunk = buildBox(T, 0.18, h * 0.6, 0.18, 0x5c4033, tx, h * 0.3, tz);
    var crown = new T.Mesh(
      new T.DodecahedronGeometry(0.42 + visualRnd(0, 0.12), 0),
      new T.MeshStandardMaterial({ color: visualPick([0x5a7f4e, 0x6b9259, 0x4e7044]), roughness: 0.85 })
    );
    crown.position.set(tx, h * 0.72 + 0.2, tz);
    crown.castShadow = true;
    scene.add(trunk);
    scene.add(crown);
  }
}

function createNodeArchitecture(T, nd) {
  var g = new T.Group();
  g.position.set(nd.x, 0, nd.z);

  // Highlight pad underneath node
  var pad = new T.Mesh(
    new T.BoxGeometry(2.8, 0.12, 2.6),
    new T.MeshStandardMaterial({ color: 0x4a453c, roughness: 0.8 })
  );
  pad.position.set(0, 0.06, 0);
  pad.receiveShadow = true;
  g.add(pad);

  // Glowing accent trim ring
  var trim = new T.Mesh(
    new T.BoxGeometry(2.92, 0.06, 2.72),
    new T.MeshStandardMaterial({ color: nd.color, emissive: nd.color, emissiveIntensity: 0.28, roughness: 0.45 })
  );
  trim.position.set(0, 0.04, 0);
  g.add(trim);

  if (nd.id === 'hq') {
    g.add(buildBox(T, 1.9, 1.8, 1.5, 0xe8dfd0, 0, 0.96, 0));
    g.add(buildBox(T, 2.02, 0.22, 1.62, 0xe0a33e, 0, 1.92, 0));
    g.add(buildBox(T, 1.4, 0.45, 0.08, 0x5c9ead, 0, 1.25, 0.76));
    g.add(buildBox(T, 0.65, 0.55, 0.08, 0x2f3439, 0, 0.35, 0.76));
  } else if (nd.id === 'site') {
    // Active contracting site with steel frame & rotating crane
    g.add(buildBox(T, 2.1, 0.45, 1.7, 0x8f887d, 0, 0.28, 0));
    g.add(buildBox(T, 0.95, 1.05, 0.95, 0xa89f91, -0.4, 0.95, -0.15));
    g.add(buildBox(T, 0.55, 0.28, 0.45, 0xb86f3d, 0.65, 0.64, 0.45));
    // Crane tower + jib
    var mast = buildBox(T, 0.16, 2.45, 0.16, 0xe0a33e, 0.78, 1.32, -0.58);
    g.add(mast);
    var armGroup = new T.Group();
    armGroup.position.set(0.78, 2.52, -0.58);
    var jib = buildBox(T, 2.1, 0.12, 0.16, 0xe0a33e, -0.65, 0, 0);
    var cable = buildBox(T, 0.04, 0.65, 0.04, 0x222629, -1.45, -0.35, 0);
    armGroup.add(jib);
    armGroup.add(cable);
    g.add(armGroup);
    MAP3D.craneArm = armGroup;
  } else if (nd.id === 'client') {
    // Sleek corporate client tower
    g.add(buildBox(T, 1.65, 2.45, 1.65, 0x3b5b78, 0, 1.28, 0));
    g.add(buildBox(T, 1.75, 0.18, 1.75, 0x8ecae6, 0, 2.56, 0));
    g.add(buildBox(T, 1.35, 1.5, 0.06, 0x99d6f0, 0, 1.45, 0.84));
  } else if (nd.id === 'property') {
    // Second HQ commercial property (visually grows when leased/owned!)
    g.add(buildBox(T, 1.85, 1.05, 1.55, 0xc7c3b8, 0, 0.58, 0));
    var topFloor = buildBox(T, 1.8, 0.95, 1.5, 0x9dbb7a, 0, 1.58, 0);
    topFloor.visible = false;
    g.add(topFloor);
    MAP3D.secondHqTop = topFloor;
    var sign = buildBox(T, 0.85, 0.42, 0.12, 0x9dbb7a, 0.5, 1.32, 0.72);
    g.add(sign);
    MAP3D.secondHqFlag = sign;
  } else if (nd.id === 'bank_supplier') {
    // Bank vault + supplier warehouse twin block
    g.add(buildBox(T, 1.25, 1.35, 1.4, 0xd8d3c8, -0.45, 0.72, 0));
    g.add(buildBox(T, 1.35, 0.22, 1.5, 0xc98a5e, -0.45, 1.48, 0));
    g.add(buildBox(T, 1.0, 0.82, 1.2, 0x7c5a43, 0.68, 0.47, 0.1));
  } else if (nd.id === 'apartment') {
    // Warm cozy residential block (25yo single start)
    g.add(buildBox(T, 1.55, 1.25, 1.35, 0xd9b89c, 0, 0.68, 0));
    g.add(buildBox(T, 1.72, 0.24, 1.52, 0x8c5a3c, 0, 1.38, 0));
    g.add(buildBox(T, 0.45, 0.42, 0.08, 0xf7d08a, -0.35, 0.82, 0.69));
    g.add(buildBox(T, 0.45, 0.42, 0.08, 0xf7d08a, 0.35, 0.82, 0.69));
  }

  // Invisible generous hit-box for effortless touch raycasting
  var hit = new T.Mesh(
    new T.BoxGeometry(3.0, 2.8, 2.8),
    new T.MeshBasicMaterial({ visible: false })
  );
  hit.position.set(0, 1.3, 0);
  hit.userData = { nodeId: nd.id };
  g.add(hit);
  MAP3D.pickMeshes.push(hit);

  return g;
}

function createCeoToken(T) {
  var g = new T.Group();
  var body = new T.Mesh(
    new T.CylinderGeometry(0.24, 0.32, 0.72, 12),
    new T.MeshStandardMaterial({ color: 0xe0a33e, roughness: 0.35, metalness: 0.3 })
  );
  body.position.y = 0.44;
  body.castShadow = true;
  g.add(body);
  var head = new T.Mesh(
    new T.SphereGeometry(0.22, 12, 10),
    new T.MeshStandardMaterial({ color: 0xf0c29e, roughness: 0.55 })
  );
  head.position.y = 0.96;
  head.castShadow = true;
  g.add(head);
  var ring = new T.Mesh(
    new T.RingGeometry(0.36, 0.52, 20),
    new T.MeshBasicMaterial({ color: 0xffd166, side: T.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.11;
  g.add(ring);
  g.position.set(MAP3D.ceo.x, 0, MAP3D.ceo.z);
  return g;
}

function createAmbientCars(T, scene) {
  var colors = [0xe07a5f, 0xf2cc8f, 0x81b29a, 0x8ecae6, 0xd4a373];
  for (var i = 0; i < 4; i++) {
    var axis = i < 2 ? 'x' : 'z';
    var dir = (i % 2 === 0) ? 1 : -1;
    var mesh = buildBox(T, axis === 'x' ? 0.62 : 0.34, 0.24, axis === 'x' ? 0.34 : 0.62, visualPick(colors), 0, 0.19, 0);
    var pos = visualRnd(-5.5, 5.5);
    var lane = dir * 0.34;
    mesh.position.set(axis === 'x' ? pos : lane, 0.19, axis === 'x' ? lane : pos);
    scene.add(mesh);
    MAP3D.cars.push({ mesh: mesh, axis: axis, dir: dir, pos: pos, lane: lane, speed: visualRnd(1.0, 1.8) });
  }
}

function initCityMap(canvas, onNodeTap) {
  if (!canvas || typeof THREE === 'undefined') return false;
  if (MAP3D.ready) { MAP3D.onNodeTap = onNodeTap; return true; }
  var T = THREE;
  MAP3D.canvas = canvas;
  MAP3D.onNodeTap = onNodeTap;
  MAP3D.dpr = Math.min(window.devicePixelRatio || 1, 1.5);

  try {
    var renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'low-power' });
    renderer.setPixelRatio(MAP3D.dpr);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.setClearColor(0x1f2523, 1);
    MAP3D.renderer = renderer;
  } catch (e) {
    return false;
  }

  var scene = new T.Scene();
  scene.fog = new T.Fog(0x1f2523, 24, 52);
  MAP3D.scene = scene;

  var cam = new T.OrthographicCamera(-9, 9, 9, -9, 0.1, 80);
  cam.position.set(13, 14, 13);
  cam.lookAt(0, 0, 0);
  MAP3D.camera = cam;

  // Warm sunlit lighting
  var hemi = new T.HemisphereLight(0xfff1d6, 0x2b3633, 1.05);
  scene.add(hemi);
  var sun = new T.DirectionalLight(0xffe0a8, 1.45);
  sun.position.set(12, 18, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -10;
  sun.shadow.camera.right = 10;
  sun.shadow.camera.top = 10;
  sun.shadow.camera.bottom = -10;
  scene.add(sun);

  buildCityEnvironment(T, scene);
  for (var i = 0; i < SANDBOX_NODES.length; i++) {
    var nd = SANDBOX_NODES[i];
    var grp = createNodeArchitecture(T, nd);
    MAP3D.nodeGroups[nd.id] = grp;
    scene.add(grp);
  }
  MAP3D.ceo.group = createCeoToken(T);
  scene.add(MAP3D.ceo.group);
  createAmbientCars(T, scene);

  MAP3D.raycaster = new T.Raycaster();
  MAP3D.pointer = new T.Vector2();

  canvas.addEventListener('pointerdown', function (ev) {
    if (!MAP3D.ready || !MAP3D.onNodeTap) return;
    var rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    MAP3D.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    MAP3D.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    MAP3D.raycaster.setFromCamera(MAP3D.pointer, MAP3D.camera);
    var hits = MAP3D.raycaster.intersectObjects(MAP3D.pickMeshes, false);
    if (hits && hits.length > 0 && hits[0].object.userData && hits[0].object.userData.nodeId) {
      MAP3D.onNodeTap(hits[0].object.userData.nodeId);
    }
  });

  window.addEventListener('resize', resizeCityMap);
  resizeCityMap();
  MAP3D.ready = true;
  syncCamDebugState();
  MAP3D.lastFrameTime = performance.now();
  animateCityMap(MAP3D.lastFrameTime);
  return true;
}

function resizeCityMap() {
  if (!MAP3D.renderer || !MAP3D.canvas || !MAP3D.camera) return;
  var parent = MAP3D.canvas.parentElement;
  var w = parent ? parent.clientWidth : window.innerWidth;
  var h = parent ? parent.clientHeight : window.innerHeight;
  if (w <= 0 || h <= 0) return;
  MAP3D.renderer.setSize(w, h, false);
  var aspect = w / h;
  var frustum = aspect < 0.72 ? 15.2 : 12.2;
  MAP3D.camera.left = (-frustum * aspect) / 2;
  MAP3D.camera.right = (frustum * aspect) / 2;
  MAP3D.camera.top = frustum / 2;
  MAP3D.camera.bottom = -frustum / 2;
  MAP3D.camera.updateProjectionMatrix();
}

function updateNodePins() {
  var wrap = document.getElementById('mapPins');
  if (!wrap || !MAP3D.ready || !MAP3D.camera || !MAP3D.canvas) return;
  var rect = MAP3D.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  var T = THREE;
  var proj = new T.Vector3();

  for (var i = 0; i < SANDBOX_NODES.length; i++) {
    var nd = SANDBOX_NODES[i];
    var pin = wrap.querySelector('[data-node-id="' + nd.id + '"]');
    if (!pin) continue;
    proj.set(nd.x, 2.35, nd.z);
    proj.project(MAP3D.camera);
    var px = (proj.x * 0.5 + 0.5) * rect.width;
    var py = (-proj.y * 0.5 + 0.5) * rect.height;
    // Clamp strictly clear of screen edges, top HUD & camera buttons
    px = clampNum(px, 62, rect.width - 56);
    py = clampNum(py, 30, rect.height - 28);
    pin.style.left = px.toFixed(1) + 'px';
    pin.style.top = py.toFixed(1) + 'px';

    // Dynamic contextual pip (zero clutter)
    var pip = pin.querySelector('.pin-pip');
    if (pip && S) {
      var badge = '';
      var cls = 'pin-pip';
      if (nd.id === 'site') {
        var ps = priorityInspectSite();
        if (ps && ps.unbilledScope > 0) { badge = '!'; cls += ' warn'; }
        else if (ps && !ps.materialsBought) { badge = 'خام'; cls += ' info'; }
      } else if (nd.id === 'property' && S.secondHq && S.secondHq.status !== 'available') {
        badge = S.secondHq.status === 'owned' ? 'ملك' : 'مؤجر';
        cls += ' good';
      } else if (nd.id === 'apartment' && S.energy < 35) {
        badge = '⚡';
        cls += ' warn';
      } else if (nd.id === 'client' && activeSites().length < S.capacity) {
        badge = '+';
        cls += ' good';
      }
      pip.textContent = badge;
      pip.className = cls;
      pip.hidden = !badge;
    }
  }
}

function animateCityMap(now) {
  MAP3D.rafId = requestAnimationFrame(animateCityMap);
  var minInterval = MAP3D.throttled ? 33 : 16;
  var elapsed = now - MAP3D.lastFrameTime;
  if (elapsed < minInterval) return;
  var dt = Math.min(elapsed / 1000, 0.05);
  MAP3D.lastFrameTime = now;
  MAP3D.t += dt;

  // Smooth camera transition
  var c = MAP3D.cam;
  var k = 1 - Math.exp(-dt * 7.5);
  var goalZoom = clampNum(c.targetZoom + c.manualBias, 0.72, 2.3);
  c.zoom += (goalZoom - c.zoom) * k;
  c.lookX += (c.targetLookX - c.lookX) * k;
  c.lookZ += (c.targetLookZ - c.lookZ) * k;
  c.offsetY += (c.targetOffsetY - c.offsetY) * k;

  MAP3D.camera.zoom = c.zoom;
  MAP3D.camera.position.set(13 + c.lookX, 14, 13 + c.lookZ);
  MAP3D.camera.lookAt(c.lookX, c.offsetY * 6.5, c.lookZ);
  MAP3D.camera.updateProjectionMatrix();

  // Animate CEO token gliding smoothly
  var ceo = MAP3D.ceo;
  if (ceo.group) {
    var dx = ceo.tx - ceo.x, dz = ceo.tz - ceo.z;
    var dist = Math.hypot(dx, dz);
    if (dist > 0.04) {
      var step = Math.min(dist, dt * 4.5);
      ceo.x += (dx / dist) * step;
      ceo.z += (dz / dist) * step;
      ceo.group.position.set(ceo.x, Math.abs(Math.sin(MAP3D.t * 10)) * 0.14, ceo.z);
    } else {
      ceo.moving = false;
      ceo.group.position.set(ceo.x, Math.sin(MAP3D.t * 2.5) * 0.04, ceo.z);
    }
  }

  // Crane gentle sway + second HQ visual upgrade
  if (MAP3D.craneArm) {
    MAP3D.craneArm.rotation.y = Math.sin(MAP3D.t * 0.45) * 0.42;
  }
  if (MAP3D.secondHqTop && S && S.secondHq) {
    MAP3D.secondHqTop.visible = S.secondHq.status !== 'available';
    if (MAP3D.secondHqFlag) {
      MAP3D.secondHqFlag.material.color.setHex(S.secondHq.status === 'owned' ? 0xe0a33e : 0x9dbb7a);
    }
  }

  // Visual-only ambient cars
  for (var i = 0; i < MAP3D.cars.length; i++) {
    var car = MAP3D.cars[i];
    car.pos += car.dir * car.speed * dt;
    if (car.pos > 6.2) car.pos = -6.2;
    if (car.pos < -6.2) car.pos = 6.2;
    car.mesh.position.set(
      car.axis === 'x' ? car.pos : car.lane,
      0.19,
      car.axis === 'x' ? car.lane : car.pos
    );
  }

  MAP3D.renderer.render(MAP3D.scene, MAP3D.camera);
  updateNodePins();
  syncCamDebugState();
}

function runVisualRngSmokeCheck(iterations) {
  var beforeSim = S ? S.rngState : 0;
  var beforeVis = visualRngState;
  for (var i = 0; i < (iterations || 200); i++) {
    visualRnd(0, 1);
    visualPick(['a', 'b', 'c']);
  }
  return {
    simUnchanged: (S ? S.rngState : 0) === beforeSim,
    visualMoved: visualRngState !== beforeVis
  };
}
