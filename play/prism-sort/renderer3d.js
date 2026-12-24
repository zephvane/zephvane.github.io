/* Prism Sort — Stylized 3D Crystalline Hex Engine (Offline Three.js r170)
 * Inspired by Hexa Sort & Monument Valley: beveled gemstone prisms, sunlit marble pedestal,
 * real-time soft shadows, PMREM studio reflections, 3D flipping merge arcs, and shattering crystal shards.
 */
(function () {
  'use strict';

  var SQRT3 = Math.sqrt(3);
  var HEX_R = 1.0;        // hex grid center-to-vertex spacing in world units
  var TILE_R = 0.84;      // beveled tile outer radius
  var TILE_H = 0.21;      // extrusion body height
  var TILE_BEVEL = 0.032; // chamfer bevel thickness
  var TILE_STEP = 0.235;  // vertical stacking stride per tile

  // Rich jewel-toned PBR palette matching COLORS[0..7] in game.js
  var GEM_PALETTE = [
    { name: 'Coral',  hex: 0xf02e4b, light: '#ff7086', base: '#e82946', dark: '#961227', emissive: 0x33050d, sym: 'circle' },
    { name: 'Amber',  hex: 0xf58e0b, light: '#ffcc66', base: '#f08a0a', dark: '#9e4c00', emissive: 0x2e1500, sym: 'triangle' },
    { name: 'Lime',   hex: 0x38b824, light: '#8ae870', base: '#34b520', dark: '#19690d', emissive: 0x092404, sym: 'square' },
    { name: 'Teal',   hex: 0x0ab3a6, light: '#5ee8dc', base: '#09ab9e', dark: '#045e57', emissive: 0x02211e, sym: 'diamond' },
    { name: 'Sky',    hex: 0x1c75f0, light: '#73b4ff', base: '#1a70eb', dark: '#0c3e8c', emissive: 0x041430, sym: 'star' },
    { name: 'Violet', hex: 0x7e3df5, light: '#b78cff', base: '#7935f0', dark: '#411594', emissive: 0x180638, sym: 'plus' },
    { name: 'Pink',   hex: 0xe62ea5, light: '#ff85d4', base: '#e0289f', dark: '#8a105e', emissive: 0x2e041f, sym: 'cross' },
    { name: 'Pearl',  hex: 0xd8d3eb, light: '#f6f4ff', base: '#cfc8e6', dark: '#756e9c', emissive: 0x171426, sym: 'ring' }
  ];

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeInOutQuad(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function easeOutBack(t) { var c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

  function hexToWorld(q, r) {
    return {
      x: HEX_R * SQRT3 * (q + r * 0.5),
      z: HEX_R * 1.5 * r
    };
  }

  /* ===================== Procedural Studio Textures ===================== */

  function createMarbleTexture() {
    var c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    var g = c.getContext('2d');
    var grad = g.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, '#f7f4fc');
    grad.addColorStop(0.5, '#ede7f6');
    grad.addColorStop(1, '#e1d9ee');
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 512);

    // Subtle Monument Valley alabaster veins
    g.save();
    for (var i = 0; i < 18; i++) {
      g.beginPath();
      var sx = (i * 73) % 512, sy = (i * 41) % 512;
      g.moveTo(sx - 120, sy - 60);
      g.bezierCurveTo(
        sx + 60, sy - 30 + Math.sin(i) * 40,
        sx + 160, sy + 50 + Math.cos(i) * 40,
        sx + 320, sy + 110
      );
      g.strokeStyle = i % 3 === 0 ? 'rgba(155, 140, 188, 0.14)' : 'rgba(255, 255, 255, 0.35)';
      g.lineWidth = i % 3 === 0 ? 2.2 : 1.4;
      g.stroke();
    }
    g.restore();

    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createSoftShadowTexture() {
    var c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    var g = c.getContext('2d');
    var rad = g.createRadialGradient(128, 128, 18, 128, 128, 124);
    rad.addColorStop(0, 'rgba(34, 24, 62, 0.42)');
    rad.addColorStop(0.55, 'rgba(34, 24, 62, 0.18)');
    rad.addColorStop(1, 'rgba(34, 24, 62, 0.0)');
    g.fillStyle = rad;
    g.fillRect(0, 0, 256, 256);
    var tex = new THREE.CanvasTexture(c);
    return tex;
  }

  function drawSymbol2D(g, cx, cy, r, sym) {
    g.beginPath();
    if (sym === 'circle') {
      g.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
      g.fill();
    } else if (sym === 'ring') {
      g.arc(cx, cy, r * 0.74, 0, Math.PI * 2);
      g.stroke();
    } else if (sym === 'triangle') {
      g.moveTo(cx, cy - r * 0.85);
      g.lineTo(cx + r * 0.82, cy + r * 0.65);
      g.lineTo(cx - r * 0.82, cy + r * 0.65);
      g.closePath();
      g.fill();
    } else if (sym === 'square') {
      var s = r * 1.24;
      g.roundRect ? g.roundRect(cx - s / 2, cy - s / 2, s, s, r * 0.22) : g.rect(cx - s / 2, cy - s / 2, s, s);
      g.fill();
    } else if (sym === 'diamond') {
      g.moveTo(cx, cy - r * 0.92);
      g.lineTo(cx + r * 0.78, cy);
      g.lineTo(cx, cy + r * 0.92);
      g.lineTo(cx - r * 0.78, cy);
      g.closePath();
      g.fill();
    } else if (sym === 'star') {
      for (var i = 0; i < 10; i++) {
        var ang = -Math.PI / 2 + i * Math.PI / 5;
        var rad = i % 2 ? r * 0.44 : r * 0.95;
        var x = cx + Math.cos(ang) * rad, y = cy + Math.sin(ang) * rad;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath();
      g.fill();
    } else if (sym === 'plus') {
      g.moveTo(cx - r * 0.78, cy); g.lineTo(cx + r * 0.78, cy);
      g.moveTo(cx, cy - r * 0.78); g.lineTo(cx, cy + r * 0.78);
      g.stroke();
    } else if (sym === 'cross') {
      var d = r * 0.64;
      g.moveTo(cx - d, cy - d); g.lineTo(cx + d, cy + d);
      g.moveTo(cx + d, cy - d); g.lineTo(cx - d, cy + d);
      g.stroke();
    }
  }

  function createGemTopTexture(pal) {
    var c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    var g = c.getContext('2d');
    var cx = 128, cy = 128;

    // Rich radial gemstone base gradient
    var grad = g.createRadialGradient(cx - 26, cy - 30, 10, cx, cy, 134);
    grad.addColorStop(0, pal.light);
    grad.addColorStop(0.55, pal.base);
    grad.addColorStop(1, pal.dark);
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);

    // Subtle hexagonal crystal facet bevel lines
    g.save();
    for (var i = 0; i < 6; i++) {
      var a1 = Math.PI / 6 + i * Math.PI / 3;
      var a2 = a1 + Math.PI / 3;
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(cx + Math.cos(a1) * 140, cy + Math.sin(a1) * 140);
      g.lineTo(cx + Math.cos(a2) * 140, cy + Math.sin(a2) * 140);
      g.closePath();
      g.fillStyle = (i === 0 || i === 5) ? 'rgba(255,255,255,0.13)' : (i === 2 || i === 3) ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.04)';
      g.fill();
    }
    // Inner chamfer ring
    g.beginPath();
    for (var k = 0; k < 6; k++) {
      var ak = Math.PI / 6 + k * Math.PI / 3;
      var rx = cx + Math.cos(ak) * 94, ry = cy + Math.sin(ak) * 94;
      if (k === 0) g.moveTo(rx, ry); else g.lineTo(rx, ry);
    }
    g.closePath();
    g.strokeStyle = 'rgba(255,255,255,0.34)';
    g.lineWidth = 3;
    g.stroke();

    // Engraved color-blind-safe geometric emblem
    var isPearl = pal.name === 'Pearl';
    g.fillStyle = isPearl ? 'rgba(72, 62, 118, 0.42)' : 'rgba(255, 255, 255, 0.56)';
    g.strokeStyle = isPearl ? 'rgba(72, 62, 118, 0.46)' : 'rgba(255, 255, 255, 0.62)';
    g.lineWidth = 10;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    drawSymbol2D(g, cx, cy, 38, pal.sym);
    g.restore();

    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  /* ===================== Custom Rounded-Hex Geometry ===================== */

  function makeRoundedHexShape(radius, cornerR) {
    var shape = new THREE.Shape();
    var pts = [];
    for (var i = 0; i < 6; i++) {
      // Pointy-top hex in 2D shape space (which becomes XZ when rotated -PI/2 around X)
      var a = -Math.PI / 2 + i * Math.PI / 3;
      pts.push(new THREE.Vector2(Math.cos(a) * radius, Math.sin(a) * radius));
    }
    var cr = Math.min(cornerR, radius * 0.25);
    for (var j = 0; j < 6; j++) {
      var prev = pts[(j + 5) % 6];
      var curr = pts[j];
      var next = pts[(j + 1) % 6];
      var v1 = prev.clone().sub(curr).normalize().multiplyScalar(cr);
      var v2 = next.clone().sub(curr).normalize().multiplyScalar(cr);
      var p1 = curr.clone().add(v1);
      var p2 = curr.clone().add(v2);
      if (j === 0) shape.moveTo(p1.x, p1.y); else shape.lineTo(p1.x, p1.y);
      shape.quadraticCurveTo(curr.x, curr.y, p2.x, p2.y);
    }
    shape.closePath();
    return shape;
  }

  function createBeveledHexTileGeometry() {
    var shape = makeRoundedHexShape(TILE_R - TILE_BEVEL, 0.14);
    var geo = new THREE.ExtrudeGeometry(shape, {
      depth: TILE_H - TILE_BEVEL * 2,
      bevelEnabled: true,
      bevelThickness: TILE_BEVEL,
      bevelSize: TILE_BEVEL,
      bevelSegments: 3,
      curveSegments: 6
    });
    // Rotate so extrusion goes upward along +Y, and base rests at y = 0
    geo.rotateX(-Math.PI / 2);
    geo.computeBoundingBox();
    var minY = geo.boundingBox.min.y;
    geo.translate(0, -minY, 0);

    // Normalize UVs on cap faces so the 256x256 gem top texture centers cleanly on the hex
    var pos = geo.attributes.position;
    var uv = geo.attributes.uv;
    var span = TILE_R * 2.04;
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i);
      var z = pos.getZ(i);
      uv.setXY(i, 0.5 + x / span, 0.5 - z / span);
    }
    uv.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  function createHexRingGeometry(innerR, outerR, height) {
    var outer = makeRoundedHexShape(outerR, 0.12);
    var hole = new THREE.Path();
    var pts = [];
    for (var i = 0; i < 6; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 3;
      pts.push(new THREE.Vector2(Math.cos(a) * innerR, Math.sin(a) * innerR));
    }
    hole.moveTo(pts[0].x, pts[0].y);
    for (var k = 1; k < 6; k++) hole.lineTo(pts[k].x, pts[k].y);
    hole.closePath();
    outer.holes.push(hole);
    var geo = new THREE.ExtrudeGeometry(outer, { depth: height, bevelEnabled: false, curveSegments: 4 });
    geo.rotateX(-Math.PI / 2);
    return geo;
  }

  function createStudioEnvironment(renderer) {
    try {
      var pmrem = new THREE.PMREMGenerator(renderer);
      var envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0xe6dff4);

      var lightPanelMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      var warmPanelMat = new THREE.MeshBasicMaterial({ color: 0xfff0d8 });
      var coolPanelMat = new THREE.MeshBasicMaterial({ color: 0xcfe2ff });

      var topPanel = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), lightPanelMat);
      topPanel.position.set(0, 10, 0);
      topPanel.rotation.x = Math.PI / 2;
      envScene.add(topPanel);

      var leftPanel = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), warmPanelMat);
      leftPanel.position.set(-10, 4, 4);
      leftPanel.lookAt(0, 0, 0);
      envScene.add(leftPanel);

      var rightPanel = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), coolPanelMat);
      rightPanel.position.set(10, 3, -5);
      rightPanel.lookAt(0, 0, 0);
      envScene.add(rightPanel);

      var rt = pmrem.fromScene(envScene, 0.04);
      pmrem.dispose();
      return rt.texture;
    } catch (e) {
      return null;
    }
  }

  /* ===================== PrismRenderer3D Class ===================== */

  function PrismRenderer3D(canvas) {
    this.canvas = canvas;
    this.is3D = false;
    this.width = 390;
    this.height = 600;
    this.radius = 2;
    this.boardBottomPx = 460;
    this.trayZ = 5.4;
    this.traySlotsWorld = [];
    this.tempSlotWorld = { x: 3.1, z: 5.4 };

    if (typeof THREE === 'undefined' || !canvas) return;

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true
      });
    } catch (e) {
      return;
    }

    this.is3D = true;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    var envTex = createStudioEnvironment(this.renderer);
    if (envTex) this.scene.environment = envTex;

    this.camera = new THREE.PerspectiveCamera(35, 1, 0.5, 120);
    this.cameraTarget = new THREE.Vector3(0, 0, 1.0);
    this.cameraBasePos = new THREE.Vector3(0, 16, 11);

    this.raycaster = new THREE.Raycaster();
    this.boardPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.35);
    this._ndc = new THREE.Vector2();
    this._hitVec = new THREE.Vector3();
    this._projVec = new THREE.Vector3();

    this._initLights();
    this._initSharedAssets();

    this.boardGroup = new THREE.Group();
    this.scene.add(this.boardGroup);

    this.trayGroup = new THREE.Group();
    this.scene.add(this.trayGroup);

    this.dynamicGroup = new THREE.Group();
    this.scene.add(this.dynamicGroup);

    this.fxGroup = new THREE.Group();
    this.scene.add(this.fxGroup);

    this.socketMeshes = {};
    this.ringMeshes = {};
    this.lockMeshes = {};
    this.trayPedestals = [];
    this.tempPedestal = null;
    this.tempLockIcon = null;
    this.tempGlowRing = null;

    // Pooled beveled tile meshes per color
    this.tilePools = [];
    for (var c = 0; c < GEM_PALETTE.length; c++) this.tilePools.push({ meshes: [], used: 0 });
    this.ghostPool = { meshes: [], used: 0 };

    // Drag shadow blob
    this.dragShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 2.3),
      new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, opacity: 0.55, depthWrite: false })
    );
    this.dragShadow.rotation.x = -Math.PI / 2;
    this.dragShadow.position.y = 0.03;
    this.dragShadow.visible = false;
    this.fxGroup.add(this.dragShadow);

    // 3D crystal shatter shards & expanding shockwave rings
    this.shards = [];
    this.shockRings = [];

    this._buildBoardPedestal(2);
    this._buildTrayShelf(2);
  }

  PrismRenderer3D.prototype._initLights = function () {
    // Warm sunlit key light with soft dramatic shadows
    var key = new THREE.DirectionalLight(0xfff4e4, 1.65);
    key.position.set(-9.5, 14.5, 9.5);
    key.castShadow = true;
    key.shadow.mapSize.width = 2048;
    key.shadow.mapSize.height = 2048;
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 42;
    var d = 11.5;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 3.2;
    this.scene.add(key);
    this.keyLight = key;

    // Soft lavender-slate hemisphere ambient fill
    var hemi = new THREE.HemisphereLight(0xf2ebff, 0x62558a, 0.68);
    this.scene.add(hemi);

    // Cool crystalline rim light from rear-right
    var rim = new THREE.DirectionalLight(0xb8d4ff, 0.72);
    rim.position.set(10, 9, -10);
    this.scene.add(rim);

    // Subtle warm bounce from front
    var bounce = new THREE.PointLight(0xffead8, 0.45, 30);
    bounce.position.set(0, 6, 12);
    this.scene.add(bounce);
  };

  PrismRenderer3D.prototype._initSharedAssets = function () {
    this.marbleTex = createMarbleTexture();
    this.shadowTex = createSoftShadowTexture();
    this.tileGeo = createBeveledHexTileGeometry();
    this.ringGeo = createHexRingGeometry(TILE_R * 0.94, TILE_R * 1.08, 0.055);
    this.shardGeo = new THREE.OctahedronGeometry(0.16, 0);

    // Pedestal & socket materials (crisp contrast so recessed sockets read immediately)
    this.marbleMat = new THREE.MeshStandardMaterial({
      map: this.marbleTex,
      color: 0xece6f7,
      roughness: 0.42,
      metalness: 0.04
    });
    this.pedestalUnderMat = new THREE.MeshStandardMaterial({
      color: 0x998cc0,
      roughness: 0.5,
      metalness: 0.12
    });
    this.goldTrimMat = new THREE.MeshStandardMaterial({
      color: 0xe2ba6e,
      roughness: 0.24,
      metalness: 0.8
    });
    this.socketWellMat = new THREE.MeshStandardMaterial({
      color: 0xbeb3db,
      roughness: 0.62,
      metalness: 0.06
    });
    this.socketRimMat = new THREE.MeshStandardMaterial({
      color: 0x9284b8,
      roughness: 0.48,
      metalness: 0.14
    });
    this.lockedCapMat = new THREE.MeshPhysicalMaterial({
      color: 0xb9c6e8,
      roughness: 0.22,
      metalness: 0.08,
      clearcoat: 0.85,
      clearcoatRoughness: 0.18,
      transparent: true,
      opacity: 0.88
    });

    // Gem materials: [topCapMat, sideBevelMat] per color
    this.gemMaterials = [];
    this.shardMaterials = [];
    for (var i = 0; i < GEM_PALETTE.length; i++) {
      var pal = GEM_PALETTE[i];
      var topTex = createGemTopTexture(pal);
      var topMat = new THREE.MeshPhysicalMaterial({
        map: topTex,
        color: 0xffffff,
        emissive: pal.emissive,
        emissiveIntensity: 0.22,
        roughness: 0.14,
        metalness: 0.05,
        clearcoat: 0.95,
        clearcoatRoughness: 0.1,
        envMapIntensity: 1.25
      });
      var sideMat = new THREE.MeshPhysicalMaterial({
        color: pal.hex,
        emissive: pal.emissive,
        emissiveIntensity: 0.28,
        roughness: 0.16,
        metalness: 0.08,
        clearcoat: 0.95,
        clearcoatRoughness: 0.12,
        envMapIntensity: 1.35
      });
      this.gemMaterials.push([topMat, sideMat]);
      this.shardMaterials.push(new THREE.MeshPhysicalMaterial({
        color: pal.hex,
        emissive: pal.emissive,
        emissiveIntensity: 0.45,
        roughness: 0.12,
        metalness: 0.1,
        clearcoat: 1.0,
        transparent: true,
        opacity: 1.0
      }));
    }

    this.ghostMat = new THREE.MeshPhysicalMaterial({
      color: 0x6dffca,
      emissive: 0x1fc78c,
      emissiveIntensity: 0.45,
      roughness: 0.2,
      transparent: true,
      opacity: 0.46
    });
    this.ghostInvalidMat = new THREE.MeshPhysicalMaterial({
      color: 0xff5a6e,
      emissive: 0xaa1c30,
      emissiveIntensity: 0.45,
      roughness: 0.2,
      transparent: true,
      opacity: 0.42
    });
  };

  PrismRenderer3D.prototype._createPadlockMesh = function () {
    var g = new THREE.Group();
    // Frosted crystal hex cap
    var capGeo = new THREE.ExtrudeGeometry(makeRoundedHexShape(TILE_R * 0.9, 0.12), {
      depth: 0.14, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2
    });
    capGeo.rotateX(-Math.PI / 2);
    var cap = new THREE.Mesh(capGeo, this.lockedCapMat);
    cap.position.y = 0.02;
    cap.castShadow = true;
    cap.receiveShadow = true;
    g.add(cap);

    // Sculpted 3D gold padlock body
    var body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.24), this.goldTrimMat);
    body.position.set(0, 0.34, 0.04);
    body.castShadow = true;
    g.add(body);

    // Padlock shackle arch
    var shackle = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.045, 10, 18, Math.PI), this.goldTrimMat);
    shackle.position.set(0, 0.51, 0.04);
    shackle.castShadow = true;
    g.add(shackle);

    // Keyhole dot
    var keyhole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.05, 10),
      new THREE.MeshBasicMaterial({ color: 0x423018 })
    );
    keyhole.rotation.x = Math.PI / 2;
    keyhole.position.set(0, 0.34, 0.16);
    g.add(keyhole);

    return g;
  };

  PrismRenderer3D.prototype._buildBoardPedestal = function (radius) {
    while (this.boardGroup.children.length) {
      this.boardGroup.remove(this.boardGroup.children[0]);
    }
    this.socketMeshes = {};
    this.ringMeshes = {};
    this.lockMeshes = {};
    this.radius = radius;

    // Outer hexagonal board pedestal (flat-top matches outer hull of pointy-top hex grid)
    var outerR = (radius + 0.85) * SQRT3 * HEX_R * 1.045;
    var pedShape = new THREE.Shape();
    var pPts = [];
    for (var i = 0; i < 6; i++) {
      var a = i * Math.PI / 3; // flat-top outer hexagon wraps pointy-top hex cluster cleanly
      pPts.push(new THREE.Vector2(Math.cos(a) * outerR, Math.sin(a) * outerR));
    }
    var cr = 0.55;
    for (var j = 0; j < 6; j++) {
      var prev = pPts[(j + 5) % 6], curr = pPts[j], next = pPts[(j + 1) % 6];
      var p1 = curr.clone().add(prev.clone().sub(curr).normalize().multiplyScalar(cr));
      var p2 = curr.clone().add(next.clone().sub(curr).normalize().multiplyScalar(cr));
      if (j === 0) pedShape.moveTo(p1.x, p1.y); else pedShape.lineTo(p1.x, p1.y);
      pedShape.quadraticCurveTo(curr.x, curr.y, p2.x, p2.y);
    }
    pedShape.closePath();

    // Main marble slab
    var slabGeo = new THREE.ExtrudeGeometry(pedShape, {
      depth: 0.42,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.09,
      bevelSegments: 3
    });
    slabGeo.rotateX(-Math.PI / 2);
    slabGeo.computeBoundingBox();
    var topY = slabGeo.boundingBox.max.y;
    slabGeo.translate(0, -topY, 0); // top deck sits cleanly at y = 0

    var slab = new THREE.Mesh(slabGeo, this.marbleMat);
    slab.receiveShadow = true;
    slab.castShadow = true;
    this.boardGroup.add(slab);

    // Lower slate-lavender tiered under-base (Monument Valley stepped plinth)
    var underGeo = new THREE.ExtrudeGeometry(pedShape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.04,
      bevelSegments: 2
    });
    underGeo.rotateX(-Math.PI / 2);
    underGeo.scale(0.95, 1, 0.95);
    underGeo.translate(0, -0.92, 0);
    var underSlab = new THREE.Mesh(underGeo, this.pedestalUnderMat);
    underSlab.castShadow = true;
    this.boardGroup.add(underSlab);

    // Continuous rounded champagne-gold metallic collar around pedestal waist
    var trimGeo = new THREE.ExtrudeGeometry(pedShape, {
      depth: 0.11,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.045,
      bevelSegments: 2
    });
    trimGeo.rotateX(-Math.PI / 2);
    trimGeo.scale(1.006, 1, 1.006);
    var trimMesh = new THREE.Mesh(trimGeo, this.goldTrimMat);
    trimMesh.position.y = -0.58;
    this.boardGroup.add(trimMesh);

    // Soft floating drop shadow underneath pedestal
    var shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(outerR * 2.55, outerR * 2.55),
      new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, opacity: 0.65, depthWrite: false })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(0.35, -1.12, 0.45);
    this.boardGroup.add(shadowPlane);

    // Individual recessed hex sockets
    var socketGeo = new THREE.ExtrudeGeometry(makeRoundedHexShape(TILE_R * 1.01, 0.13), {
      depth: 0.04, bevelEnabled: false, curveSegments: 4
    });
    socketGeo.rotateX(-Math.PI / 2);

    var socketBorderGeo = createHexRingGeometry(TILE_R * 0.98, TILE_R * 1.06, 0.045);

    for (var q = -radius; q <= radius; q++) {
      for (var r = Math.max(-radius, -q - radius); r <= Math.min(radius, -q + radius); r++) {
        var k = q + ',' + r;
        var pos = hexToWorld(q, r);

        var well = new THREE.Mesh(socketGeo, this.socketWellMat);
        well.position.set(pos.x, -0.015, pos.z);
        well.receiveShadow = true;
        this.boardGroup.add(well);
        this.socketMeshes[k] = well;

        var rim = new THREE.Mesh(socketBorderGeo, this.socketRimMat);
        rim.position.set(pos.x, -0.01, pos.z);
        rim.receiveShadow = true;
        this.boardGroup.add(rim);

        var hlMat = new THREE.MeshBasicMaterial({ color: 0x38f2a8, transparent: true, opacity: 0.0, depthWrite: false });
        var hl = new THREE.Mesh(this.ringGeo, hlMat);
        hl.position.set(pos.x, 0.03, pos.z);
        hl.visible = false;
        this.boardGroup.add(hl);
        this.ringMeshes[k] = hl;

        var lock = this._createPadlockMesh();
        lock.position.set(pos.x, 0, pos.z);
        lock.visible = false;
        this.boardGroup.add(lock);
        this.lockMeshes[k] = lock;
      }
    }
  };

  PrismRenderer3D.prototype._buildTrayShelf = function (radius) {
    while (this.trayGroup.children.length) {
      this.trayGroup.remove(this.trayGroup.children[0]);
    }
    this.trayPedestals = [];

    var boardSouthZ = (radius * 1.5 + 1.0) * HEX_R;
    var trayZ = boardSouthZ + (radius === 2 ? 2.55 : 2.85);
    this.trayZ = trayZ;

    var spanX = radius === 2 ? 2.08 : 2.48;
    var trayCenterOffset = -0.58; // shift 3 main slots slightly left to make room for Temp Slot on right
    this.traySlotsWorld = [
      { x: trayCenterOffset - spanX, z: trayZ },
      { x: trayCenterOffset, z: trayZ },
      { x: trayCenterOffset + spanX, z: trayZ }
    ];
    this.tempSlotWorld = { x: trayCenterOffset + spanX * 1.88, z: trayZ };

    // Sleek floating frosted-alabaster tray deck with clean side margins
    var deckW = spanX * 3.6 + 2.05;
    var deckD = 2.35;
    var deckShape = new THREE.Shape();
    var hw = deckW / 2, hd = deckD / 2, rr = 0.55;
    deckShape.moveTo(-hw + rr, -hd);
    deckShape.lineTo(hw - rr, -hd);
    deckShape.quadraticCurveTo(hw, -hd, hw, -hd + rr);
    deckShape.lineTo(hw, hd - rr);
    deckShape.quadraticCurveTo(hw, hd, hw - rr, hd);
    deckShape.lineTo(-hw + rr, hd);
    deckShape.quadraticCurveTo(-hw, hd, -hw, hd - rr);
    deckShape.lineTo(-hw, -hd + rr);
    deckShape.quadraticCurveTo(-hw, -hd, -hw + rr, -hd);

    var deckGeo = new THREE.ExtrudeGeometry(deckShape, {
      depth: 0.24, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2
    });
    deckGeo.rotateX(-Math.PI / 2);
    deckGeo.computeBoundingBox();
    deckGeo.translate(0, -deckGeo.boundingBox.max.y, 0);

    var deck = new THREE.Mesh(deckGeo, this.marbleMat);
    deck.position.set(0.35, -0.06, trayZ);
    deck.receiveShadow = true;
    deck.castShadow = true;
    this.trayGroup.add(deck);

    // Soft shadow under tray deck
    var trayShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(deckW * 1.15, deckD * 1.7),
      new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, opacity: 0.45, depthWrite: false })
    );
    trayShadow.rotation.x = -Math.PI / 2;
    trayShadow.position.set(0.45, -0.58, trayZ + 0.25);
    this.trayGroup.add(trayShadow);

    // 3 main slot pedestals
    var padGeo = new THREE.CylinderGeometry(0.92, 0.98, 0.08, 6);
    padGeo.rotateY(Math.PI / 6);
    for (var i = 0; i < 3; i++) {
      var sp = this.traySlotsWorld[i];
      var pad = new THREE.Mesh(padGeo, this.socketWellMat);
      pad.position.set(sp.x, -0.03, sp.z);
      pad.receiveShadow = true;
      this.trayGroup.add(pad);
      this.trayPedestals.push(pad);
    }

    // Temp slot pedestal (gold-rimmed)
    var tPad = new THREE.Mesh(padGeo, new THREE.MeshStandardMaterial({
      color: 0xd9cef0, roughness: 0.4, metalness: 0.14
    }));
    tPad.scale.set(0.86, 1, 0.86);
    tPad.position.set(this.tempSlotWorld.x, -0.03, this.tempSlotWorld.z);
    tPad.receiveShadow = true;
    this.trayGroup.add(tPad);
    this.tempPedestal = tPad;

    var tRing = new THREE.Mesh(
      createHexRingGeometry(0.76, 0.87, 0.05),
      new THREE.MeshBasicMaterial({ color: 0x38f2a8, transparent: true, opacity: 0.0, depthWrite: false })
    );
    tRing.position.set(this.tempSlotWorld.x, 0.02, this.tempSlotWorld.z);
    this.trayGroup.add(tRing);
    this.tempGlowRing = tRing;

    // Small gold "+" / lock indicator on temp slot when locked
    var plusG = new THREE.Group();
    var bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.14), this.goldTrimMat);
    var bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.5), this.goldTrimMat);
    plusG.add(bar1, bar2);
    plusG.position.set(this.tempSlotWorld.x, 0.05, this.tempSlotWorld.z);
    this.trayGroup.add(plusG);
    this.tempLockIcon = plusG;
  };

  PrismRenderer3D.prototype.setBoardRadius = function (radius) {
    if (!this.is3D) return;
    if (radius !== this.radius) {
      this._buildBoardPedestal(radius);
      this._buildTrayShelf(radius);
      this.resize(this.width, this.height);
    }
  };

  PrismRenderer3D.prototype.resize = function (w, h) {
    if (!this.is3D || !w || !h) return;
    this.width = w;
    this.height = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    // Frame the entire board pedestal + tall stacks + floating tray shelf cleanly on any aspect ratio
    var r = this.radius;
    var halfW = (r === 2 ? 5.85 : 7.75); // world half-width including tray & clean side margins
    var halfH = (r === 2 ? 6.55 : 8.25); // world vertical half-extent
    var fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    var tanHalfV = Math.tan(fovRad / 2);
    var tanHalfH = tanHalfV * this.camera.aspect;

    var distV = halfH / tanHalfV;
    var distH = halfW / tanHalfH;
    var dist = Math.max(distV, distH) * 1.03;

    // Monument Valley / Hexa Sort tilted 3/4 camera angle (~53 deg elevation)
    var pitch = THREE.MathUtils.degToRad(53.5);
    var targetZ = (r === 2 ? 1.18 : 1.38);
    this.cameraTarget.set(0.15, 0.35, targetZ);
    this.cameraBasePos.set(
      0.15,
      this.cameraTarget.y + Math.sin(pitch) * dist,
      this.cameraTarget.z + Math.cos(pitch) * dist
    );
    this.camera.position.copy(this.cameraBasePos);
    this.camera.lookAt(this.cameraTarget);
    this.camera.updateMatrixWorld();

    // Compute approximate screen Y separating board from tray
    var sep = this.projectWorld(0, 0, (this.trayZ + (r * 1.5 + 1.0) * HEX_R) * 0.5);
    this.boardBottomPx = sep.y;
  };

  /* ===================== Raycasting & Projection ===================== */

  PrismRenderer3D.prototype._setNDC = function (x, y) {
    this._ndc.x = (x / this.width) * 2 - 1;
    this._ndc.y = -(y / this.height) * 2 + 1;
  };

  PrismRenderer3D.prototype.screenToPlane = function (x, y, planeY) {
    this._setNDC(x, y);
    this.raycaster.setFromCamera(this._ndc, this.camera);
    var plane = planeY === 0 ? this.boardPlane : new THREE.Plane(new THREE.Vector3(0, 1, 0), -planeY);
    var hit = this.raycaster.ray.intersectPlane(plane, this._hitVec);
    if (!hit) return { x: 0, z: 0 };
    return { x: hit.x, z: hit.z };
  };

  PrismRenderer3D.prototype.projectWorld = function (wx, wy, wz) {
    this._projVec.set(wx, wy, wz);
    this._projVec.project(this.camera);
    return {
      x: (this._projVec.x * 0.5 + 0.5) * this.width,
      y: (-this._projVec.y * 0.5 + 0.5) * this.height
    };
  };

  PrismRenderer3D.prototype.projectCell = function (q, r, stackLen) {
    var p = hexToWorld(q, r);
    var y = (stackLen || 0) * TILE_STEP;
    return this.projectWorld(p.x, y, p.z);
  };

  PrismRenderer3D.prototype.getTrayScreenPos = function (index) {
    var sp = index === 'temp' ? this.tempSlotWorld : this.traySlotsWorld[index];
    if (!sp) return { x: this.width / 2, y: this.height * 0.85 };
    return this.projectWorld(sp.x, 0.35, sp.z);
  };

  PrismRenderer3D.prototype.hitTestTray = function (x, y, V, G) {
    if (!this.is3D) return null;
    // Check screen-space proximity to projected 3D tray pedestals (generous touch targets)
    var best = null, bd = Infinity;
    var p0 = this.projectWorld(this.traySlotsWorld[0].x, 0.3, this.traySlotsWorld[0].z);
    var p1 = this.projectWorld(this.traySlotsWorld[1].x, 0.3, this.traySlotsWorld[1].z);
    var slotSpacing = Math.abs(p1.x - p0.x) || 80;
    var hitR = Math.max(40, slotSpacing * 0.52);

    for (var i = 0; i < 3; i++) {
      if (!V.tray[i]) continue;
      var sp = this.projectWorld(this.traySlotsWorld[i].x, 0.35, this.traySlotsWorld[i].z);
      var d = Math.hypot(x - sp.x, y - sp.y);
      if (d < hitR && d < bd) { bd = d; best = { kind: 'tray', index: i }; }
    }
    var tp = this.projectWorld(this.tempSlotWorld.x, 0.35, this.tempSlotWorld.z);
    var td = Math.hypot(x - tp.x, y - tp.y);
    if (td < hitR * 0.9 && td < bd) {
      if (G.tempUnlocked && V.temp) return { kind: 'temp' };
      if (!G.tempUnlocked) return { kind: 'tempLocked' };
    }
    return best;
  };

  PrismRenderer3D.prototype.nearestCellAt = function (x, y, cells) {
    if (!this.is3D) return { key: null, dist: Infinity };
    var w = this.screenToPlane(x, y, 0.08);
    var best = null, bd = Infinity;
    var keys = Object.keys(cells);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var c = cells[k];
      var p = hexToWorld(c.q, c.r);
      var d = Math.hypot(w.x - p.x, w.z - p.z);
      if (d < bd) { bd = d; best = k; }
    }
    return { key: best, dist: bd };
  };

  PrismRenderer3D.prototype.isNearTempSlot = function (x, y) {
    var tp = this.projectWorld(this.tempSlotWorld.x, 0.2, this.tempSlotWorld.z);
    return Math.hypot(x - tp.x, y - tp.y) < 58;
  };

  /* ===================== Tile Mesh Pool & VFX ===================== */

  PrismRenderer3D.prototype._resetPools = function () {
    for (var c = 0; c < this.tilePools.length; c++) this.tilePools[c].used = 0;
    this.ghostPool.used = 0;
  };

  PrismRenderer3D.prototype._acquireTile = function (colorIdx) {
    var idx = ((colorIdx | 0) % GEM_PALETTE.length + GEM_PALETTE.length) % GEM_PALETTE.length;
    var pool = this.tilePools[idx];
    var mesh;
    if (pool.used < pool.meshes.length) {
      mesh = pool.meshes[pool.used++];
    } else {
      mesh = new THREE.Mesh(this.tileGeo, this.gemMaterials[idx]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.dynamicGroup.add(mesh);
      pool.meshes.push(mesh);
      pool.used++;
    }
    mesh.visible = true;
    mesh.rotation.set(0, 0, 0);
    mesh.scale.set(1, 1, 1);
    return mesh;
  };

  PrismRenderer3D.prototype._acquireGhost = function (valid) {
    var pool = this.ghostPool;
    var mesh;
    if (pool.used < pool.meshes.length) {
      mesh = pool.meshes[pool.used++];
    } else {
      mesh = new THREE.Mesh(this.tileGeo, this.ghostMat);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.dynamicGroup.add(mesh);
      pool.meshes.push(mesh);
      pool.used++;
    }
    mesh.material = valid ? this.ghostMat : this.ghostInvalidMat;
    mesh.visible = true;
    mesh.rotation.set(0, 0, 0);
    mesh.scale.set(1, 1, 1);
    return mesh;
  };

  PrismRenderer3D.prototype._hideUnusedPools = function () {
    for (var c = 0; c < this.tilePools.length; c++) {
      var pool = this.tilePools[c];
      for (var i = pool.used; i < pool.meshes.length; i++) pool.meshes[i].visible = false;
    }
    for (var j = this.ghostPool.used; j < this.ghostPool.meshes.length; j++) {
      this.ghostPool.meshes[j].visible = false;
    }
  };

  PrismRenderer3D.prototype.spawnShatter = function (q, r, baseIdx, count, colorIdx) {
    if (!this.is3D) return;
    var p = hexToWorld(q, r);
    var idx = ((colorIdx | 0) % GEM_PALETTE.length + GEM_PALETTE.length) % GEM_PALETTE.length;
    var shardCount = Math.min(36, 14 + count * 2);
    for (var i = 0; i < shardCount; i++) {
      var mat = this.shardMaterials[idx].clone();
      var m = new THREE.Mesh(this.shardGeo, mat);
      var y = (baseIdx + Math.random() * count) * TILE_STEP + 0.15;
      var ang = Math.random() * Math.PI * 2;
      var spd = 2.4 + Math.random() * 4.4;
      m.position.set(p.x + (Math.random() - 0.5) * 0.8, y, p.z + (Math.random() - 0.5) * 0.8);
      var sc = 0.65 + Math.random() * 0.9;
      m.scale.set(sc, sc * 1.3, sc);
      m.castShadow = true;
      this.fxGroup.add(m);
      this.shards.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: 3.6 + Math.random() * 4.5,
        vz: Math.sin(ang) * spd,
        rx: (Math.random() - 0.5) * 14,
        ry: (Math.random() - 0.5) * 14,
        rz: (Math.random() - 0.5) * 14,
        life: 0,
        max: 0.65 + Math.random() * 0.4
      });
    }

    // Expanding luminous 3D shockwave ring
    var ringMat = new THREE.MeshBasicMaterial({
      color: GEM_PALETTE[idx].hex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false
    });
    var ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.position.set(p.x, (baseIdx + count * 0.45) * TILE_STEP + 0.08, p.z);
    this.fxGroup.add(ring);
    this.shockRings.push({ mesh: ring, life: 0, max: 0.48 });
  };

  PrismRenderer3D.prototype.spawnUnlockBurst = function (q, r) {
    if (!this.is3D) return;
    var p = hexToWorld(q, r);
    var ringMat = new THREE.MeshBasicMaterial({ color: 0x6dffca, transparent: true, opacity: 0.95, depthWrite: false });
    var ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.position.set(p.x, 0.14, p.z);
    this.fxGroup.add(ring);
    this.shockRings.push({ mesh: ring, life: 0, max: 0.55 });
  };

  /* ===================== Per-Frame 3D Render ===================== */

  PrismRenderer3D.prototype.render = function (G, V, now, dt) {
    if (!this.is3D || !G || !V) return;

    this.setBoardRadius(G.cfg.radius || 2);
    this._resetPools();

    // Subtle damped camera shake on shatters
    if (V.shake > 0.05) {
      var s = V.shake * 0.022;
      this.camera.position.set(
        this.cameraBasePos.x + (Math.random() - 0.5) * s,
        this.cameraBasePos.y + (Math.random() - 0.5) * s * 0.5,
        this.cameraBasePos.z + (Math.random() - 0.5) * s
      );
    } else {
      this.camera.position.copy(this.cameraBasePos);
    }
    this.camera.lookAt(this.cameraTarget);

    // 1) Board sockets, locked caps, highlight rings & stacked 3D crystal tiles
    var keys = Object.keys(V.cells);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var cell = V.cells[k];
      var pos = hexToWorld(cell.q, cell.r);

      // Lock mesh visibility + gentle shimmer
      var lockMesh = this.lockMeshes[k];
      if (lockMesh) {
        lockMesh.visible = !!cell.locked;
        if (cell.locked) {
          lockMesh.position.y = Math.sin(now * 0.0025 + cell.q + cell.r) * 0.018;
        }
      }

      // Highlight ring state
      var ring = this.ringMeshes[k];
      if (ring) {
        var showRing = false;
        if (V.unlockPick && (cell.locked || cell.stack.length > 0)) {
          showRing = true;
          ring.material.color.setHex(0xffb84d);
          ring.material.opacity = 0.55 + Math.sin(now * 0.008) * 0.3;
        } else if (V.hover && V.hover.kind === 'cell' && V.hover.key === k) {
          showRing = true;
          ring.material.color.setHex(V.hover.valid ? 0x38f2a8 : 0xff5a6e);
          ring.material.opacity = 0.92;
        } else if (V.drag && !cell.locked && cell.stack.length === 0) {
          showRing = true;
          ring.material.color.setHex(0x88e8ff);
          ring.material.opacity = 0.24 + Math.sin(now * 0.006 + cell.q) * 0.08;
        }
        ring.visible = showRing;
      }

      // Stack tiles with landing spring bounce
      var pulse = 1.0;
      if (V.cellPulse && V.cellPulse[k]) {
        var pt = (now - V.cellPulse[k]) / 240;
        if (pt < 1) {
          pulse = 1 + Math.sin(pt * Math.PI) * 0.09;
        } else {
          delete V.cellPulse[k];
        }
      }
      var stack = cell.stack;
      for (var sIdx = 0; sIdx < stack.length; sIdx++) {
        var tile = this._acquireTile(stack[sIdx]);
        tile.position.set(pos.x, sIdx * TILE_STEP, pos.z);
        if (sIdx === stack.length - 1 && pulse !== 1.0) {
          tile.scale.set(pulse, 1 / Math.sqrt(pulse), pulse);
        }
      }
    }

    // 2) Hover ghost preview stack on target hex
    if (V.drag && V.hover && V.hover.kind === 'cell') {
      var hc = V.cells[V.hover.key];
      if (hc) {
        var hp = hexToWorld(hc.q, hc.r);
        var gBase = hc.stack.length;
        for (var gi = 0; gi < V.drag.piece.length; gi++) {
          var gm = this._acquireGhost(V.hover.valid);
          gm.position.set(hp.x, (gBase + gi) * TILE_STEP + 0.02, hp.z);
        }
      }
    }

    // 3) 3D Flying auto-merge arcs with 180-degree Hexa-Sort flip!
    for (var fi = 0; fi < V.flying.length; fi++) {
      var f = V.flying[fi];
      if (f.landed) continue;
      var el = now - f.start - f.delay;
      if (el < 0) {
        // Still waiting at source before launch
        var waitTile = this._acquireTile(f.color);
        var fp0 = hexToWorld(f.fq, f.fr);
        waitTile.position.set(fp0.x, f.fIdx * TILE_STEP, fp0.z);
        continue;
      }
      var t = clamp(el / f.dur, 0, 1);
      var e = easeInOutQuad(t);
      var fp = hexToWorld(f.fq, f.fr);
      var tp = hexToWorld(f.tq, f.tr);
      var fx = lerp(fp.x, tp.x, e);
      var fz = lerp(fp.z, tp.z, e);
      var baseY = lerp(f.fIdx * TILE_STEP, f.tIdx * TILE_STEP, e);
      var arcH = Math.max(1.5, Math.hypot(tp.x - fp.x, tp.z - fp.z) * 0.52);
      var fy = baseY + Math.sin(t * Math.PI) * arcH;

      var flyTile = this._acquireTile(f.color);
      flyTile.position.set(fx, fy, fz);

      // Flip 180 deg around axis perpendicular to travel direction
      var dx = tp.x - fp.x, dz = tp.z - fp.z;
      var yaw = Math.atan2(dx, dz);
      flyTile.rotation.order = 'YXZ';
      flyTile.rotation.y = yaw;
      flyTile.rotation.x = Math.PI * e;
      flyTile.rotation.z = 0;
    }

    // 4) Tray stacks (3 slots + Temp slot)
    var trayScale = 0.84 * (V.trayAnim > 0 ? easeOutBack(1 - V.trayAnim) : 1);
    for (var ti = 0; ti < 3; ti++) {
      var piece = V.tray[ti];
      if (!piece) continue;
      if (V.drag && V.drag.source.kind === 'tray' && V.drag.source.index === ti) continue;
      var tsp = this.traySlotsWorld[ti];
      var bob = Math.sin(now * 0.0022 + ti * 1.4) * 0.03;
      for (var pi = 0; pi < piece.length; pi++) {
        var tm = this._acquireTile(piece[pi]);
        tm.position.set(tsp.x, 0.02 + bob + pi * TILE_STEP * trayScale, tsp.z);
        tm.scale.set(trayScale, trayScale, trayScale);
      }
    }

    // Temp slot state
    if (this.tempLockIcon) this.tempLockIcon.visible = !G.tempUnlocked;
    if (this.tempGlowRing) {
      var tempHover = V.hover && V.hover.kind === 'temp';
      this.tempGlowRing.material.opacity = tempHover ? 0.95 : (G.tempUnlocked ? 0.42 : 0.0);
      this.tempGlowRing.material.color.setHex(tempHover ? 0x38f2a8 : 0x7fd8ff);
    }
    if (G.tempUnlocked && V.temp && !(V.drag && V.drag.source.kind === 'temp')) {
      for (var tpi = 0; tpi < V.temp.length; tpi++) {
        var tpm = this._acquireTile(V.temp[tpi]);
        tpm.position.set(this.tempSlotWorld.x, 0.02 + tpi * TILE_STEP * 0.78, this.tempSlotWorld.z);
        tpm.scale.set(0.78, 0.78, 0.78);
      }
    }

    // 5) Dragged stack floating above board with soft drop shadow
    if (V.drag) {
      var dw = this.screenToPlane(V.drag.x, V.drag.y, 1.35);
      var liftY = 1.45;
      for (var di = 0; di < V.drag.piece.length; di++) {
        var dm = this._acquireTile(V.drag.piece[di]);
        dm.position.set(dw.x, liftY + di * TILE_STEP * 1.04, dw.z);
        dm.scale.set(1.04, 1.04, 1.04);
        dm.rotation.set(0.12, 0, clamp((V.drag.vx || 0) * -0.008, -0.22, 0.22));
      }
      this.dragShadow.visible = true;
      this.dragShadow.position.set(dw.x + 0.18, 0.04, dw.z + 0.22);
    } else {
      this.dragShadow.visible = false;
    }

    // 6) Update 3D crystal shatter shards & shockwave rings
    for (var si = this.shards.length - 1; si >= 0; si--) {
      var sh = this.shards[si];
      sh.life += dt;
      if (sh.life >= sh.max) {
        this.fxGroup.remove(sh.mesh);
        sh.mesh.material.dispose();
        this.shards.splice(si, 1);
        continue;
      }
      var frac = sh.life / sh.max;
      sh.vy -= 14.5 * dt;
      sh.mesh.position.x += sh.vx * dt;
      sh.mesh.position.y += sh.vy * dt;
      sh.mesh.position.z += sh.vz * dt;
      sh.mesh.rotation.x += sh.rx * dt;
      sh.mesh.rotation.y += sh.ry * dt;
      sh.mesh.rotation.z += sh.rz * dt;
      sh.mesh.material.opacity = 1 - frac * frac;
      var scOut = (1 - frac * 0.55);
      sh.mesh.scale.multiplyScalar(0.985 + 0.015 * scOut);
    }

    for (var ri = this.shockRings.length - 1; ri >= 0; ri--) {
      var sr = this.shockRings[ri];
      sr.life += dt;
      if (sr.life >= sr.max) {
        this.fxGroup.remove(sr.mesh);
        sr.mesh.material.dispose();
        this.shockRings.splice(ri, 1);
        continue;
      }
      var rf = sr.life / sr.max;
      var sVal = 1 + easeOutCubic(rf) * 2.1;
      sr.mesh.scale.set(sVal, 1, sVal);
      sr.mesh.material.opacity = (1 - rf) * 0.9;
    }

    this._hideUnusedPools();
    this.renderer.render(this.scene, this.camera);
  };

  window.PrismRenderer3D = PrismRenderer3D;
})();
