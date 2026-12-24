/* Bistro Empire - Stylized 3D Renderer (Offline Three.js + Projected 2D UI Overlay)
 * Inspired by Overcooked, My Mini Mart, and PlateUp!
 * Zero external assets or CDN requests; all textures and 3D models are generated procedurally.
 */
(function () {
  'use strict';

  const SCALE = 0.025; // 40 world units = 1.0 Three.js unit
  function wx(x) { return x * SCALE; }
  function wz(y) { return y * SCALE; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* ======================= Procedural Canvas Textures ======================= */

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  function createHerringboneTexture(baseHex, darkHex) {
    const c = makeCanvas(512, 512);
    const g = c.getContext('2d');
    g.fillStyle = baseHex || '#d6a46c';
    g.fillRect(0, 0, 512, 512);

    const pw = 64, ph = 16;
    for (let row = -4; row < 40; row++) {
      for (let col = -4; col < 12; col++) {
        const even = (row + col) % 2 === 0;
        const x = col * pw + (row % 2) * (pw / 2);
        const y = row * ph;
        g.save();
        g.translate(x, y);
        const shade = ((row * 17 + col * 31) & 7) - 3;
        g.fillStyle = shade > 1 ? 'rgba(255,235,205,0.14)' : shade < -1 ? 'rgba(90,45,15,0.13)' : 'rgba(255,255,255,0.03)';
        g.fillRect(1, 1, pw - 2, ph - 2);
        // subtle wood grain
        g.strokeStyle = darkHex || 'rgba(110,60,22,0.16)';
        g.lineWidth = 1;
        for (let k = 3; k < ph - 2; k += 4) {
          g.beginPath();
          g.moveTo(2, k + (even ? 0.5 : -0.5));
          g.lineTo(pw - 2, k + (even ? -0.5 : 0.5));
          g.stroke();
        }
        // plank seam
        g.strokeStyle = 'rgba(72,38,14,0.28)';
        g.strokeRect(0.5, 0.5, pw - 1, ph - 1);
        g.restore();
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  function createKitchenTileTexture(c1, c2) {
    const c = makeCanvas(256, 256);
    const g = c.getContext('2d');
    const s = 64;
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const alt = (x + y) % 2 === 0;
        g.fillStyle = alt ? (c1 || '#f3e5cf') : (c2 || '#d88c68');
        g.fillRect(x * s, y * s, s, s);
        // subtle inner bevel highlight
        g.fillStyle = 'rgba(255,255,255,0.12)';
        g.fillRect(x * s + 3, y * s + 3, s - 6, 6);
        g.fillStyle = 'rgba(0,0,0,0.06)';
        g.fillRect(x * s + 3, y * s + s - 8, s - 6, 5);
        // grout
        g.strokeStyle = 'rgba(90,62,42,0.32)';
        g.lineWidth = 3;
        g.strokeRect(x * s + 1.5, y * s + 1.5, s - 3, s - 3);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  function createBrickTexture(wallHex) {
    const c = makeCanvas(512, 256);
    const g = c.getContext('2d');
    g.fillStyle = '#e7dac6'; // mortar
    g.fillRect(0, 0, 512, 256);
    const bw = 64, bh = 32;
    for (let row = 0; row < 8; row++) {
      const off = (row % 2) * (bw / 2);
      for (let col = -1; col < 9; col++) {
        const x = col * bw + off;
        const y = row * bh;
        g.fillStyle = wallHex || '#b84b3e';
        g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
        const v = ((row * 13 + col * 29) & 7) - 3;
        g.fillStyle = v > 0 ? 'rgba(255,230,200,' + (v * 0.04) + ')' : 'rgba(30,10,5,' + (-v * 0.045) + ')';
        g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
        g.fillStyle = 'rgba(255,255,255,0.09)';
        g.fillRect(x + 3, y + 3, bw - 6, 4);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createTableclothTexture(accentHex) {
    const c = makeCanvas(256, 256);
    const g = c.getContext('2d');
    const s = 32;
    g.fillStyle = '#fff9f0';
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const m = (x % 2) + (y % 2);
        if (m === 2) { g.fillStyle = accentHex || '#d9483b'; g.fillRect(x * s, y * s, s, s); }
        else if (m === 1) { g.fillStyle = accentHex || '#d9483b'; g.globalAlpha = 0.42; g.fillRect(x * s, y * s, s, s); g.globalAlpha = 1; }
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createMarbleTexture() {
    const c = makeCanvas(256, 256);
    const g = c.getContext('2d');
    g.fillStyle = '#f8f4ec';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(175,165,152,0.28)';
    for (let i = 0; i < 14; i++) {
      g.lineWidth = 1 + (i % 3);
      g.beginPath();
      let x = (i * 37) % 256, y = 0;
      g.moveTo(x, y);
      for (let s = 1; s <= 6; s++) {
        x += Math.sin(i * 2.1 + s * 1.4) * 28;
        y = s * 44;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createAwningTexture(accentHex) {
    const c = makeCanvas(256, 128);
    const g = c.getContext('2d');
    const w = 32;
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 === 0 ? (accentHex || '#d9483b') : '#fff7ea';
      g.fillRect(i * w, 0, w, 128);
    }
    g.fillStyle = 'rgba(0,0,0,0.14)';
    g.fillRect(0, 108, 256, 20);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createGrassTexture() {
    const c = makeCanvas(256, 256);
    const g = c.getContext('2d');
    g.fillStyle = '#5da14e';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 180; i++) {
      const x = (i * 73) % 256, y = (i * 137) % 256;
      g.fillStyle = i % 3 === 0 ? 'rgba(130,200,90,0.3)' : 'rgba(55,110,45,0.25)';
      g.beginPath();
      g.ellipse(x, y, 6 + (i % 8), 3 + (i % 4), (i % 5) * 0.4, 0, Math.PI * 2);
      g.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(14, 14);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createPatioStoneTexture() {
    const c = makeCanvas(256, 256);
    const g = c.getContext('2d');
    g.fillStyle = '#c8baa4';
    g.fillRect(0, 0, 256, 256);
    const s = 64;
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const v = ((x * 19 + y * 31) & 3) * 6;
        g.fillStyle = 'rgb(' + (205 - v) + ',' + (190 - v) + ',' + (168 - v) + ')';
        g.fillRect(x * s + 3, y * s + 3, s - 6, s - 6);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(10, 10);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }


  function createRugTexture(accentHex) {
    const c = makeCanvas(512, 512);
    const g = c.getContext('2d');
    g.fillStyle = accentHex || '#8d2b2b';
    g.fillRect(0, 0, 512, 512);
    // Warm woven pattern
    g.strokeStyle = 'rgba(255,220,150,0.55)';
    g.lineWidth = 14;
    g.strokeRect(26, 26, 460, 460);
    g.strokeStyle = 'rgba(255,235,185,0.3)';
    g.lineWidth = 4;
    g.strokeRect(48, 48, 416, 416);
    // Subtle diamond weave
    g.strokeStyle = 'rgba(255,215,140,0.12)';
    g.lineWidth = 2;
    for (let i = -512; i < 1024; i += 32) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 512, 512); g.stroke();
      g.beginPath(); g.moveTo(i, 512); g.lineTo(i + 512, 0); g.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /* ======================= Shared Materials & 3D Dish Meshes ======================= */

  function createMaterialCache() {
    const m = {};
    m.std = function (color, rough, metal, extra) {
      return new THREE.MeshStandardMaterial(Object.assign({
        color: color,
        roughness: rough !== undefined ? rough : 0.65,
        metalness: metal !== undefined ? metal : 0.05
      }, extra || {}));
    };
    m.plate = m.std(0xfffdf8, 0.25, 0.05);
    m.plateRim = m.std(0xe8d5b8, 0.3, 0.15);
    m.bun = m.std(0xdc9142, 0.72, 0.0);
    m.patty = m.std(0x5b2c1a, 0.85, 0.0);
    m.cheese = m.std(0xffc93b, 0.45, 0.0);
    m.lettuce = m.std(0x55b848, 0.65, 0.0);
    m.sauce = m.std(0xc83228, 0.4, 0.0);
    m.pepperoni = m.std(0xa9221d, 0.55, 0.0);
    m.bowl = m.std(0x2d2a38, 0.3, 0.1);
    m.broth = m.std(0xe8a038, 0.2, 0.05);
    m.noodle = m.std(0xf7dc88, 0.65, 0.0);
    m.wood = m.std(0x9a6236, 0.7, 0.0);
    m.darkWood = m.std(0x5d391e, 0.72, 0.0);
    m.hinoki = m.std(0xe6c391, 0.6, 0.0);
    m.steel = m.std(0xd2d8e0, 0.28, 0.78);
    m.darkMetal = m.std(0x323742, 0.45, 0.65);
    m.brass = m.std(0xd9a74a, 0.25, 0.82);
    m.crimson = m.std(0xc83030, 0.3, 0.25);
    m.frosting = m.std(0xff92be, 0.4, 0.0);
    m.cream = m.std(0xfff5e4, 0.5, 0.0);
    m.salmon = m.std(0xff7852, 0.3, 0.0);
    m.tuna = m.std(0xd83440, 0.3, 0.0);
    m.nori = m.std(0x1f3626, 0.8, 0.0);
    m.coffee = m.std(0x5c341a, 0.22, 0.05);
    m.cash = m.std(0x55cc5c, 0.55, 0.05);
    m.cashBand = m.std(0xffd257, 0.35, 0.3);
    m.glass = new THREE.MeshPhysicalMaterial({
      color: 0xdff5ff, roughness: 0.08, metalness: 0.05,
      transmission: 0.65, transparent: true, opacity: 0.45
    });
    m.ember = new THREE.MeshStandardMaterial({
      color: 0xff5518, emissive: 0xff3b00, emissiveIntensity: 1.6, roughness: 0.8
    });
    m.flame = new THREE.MeshBasicMaterial({ color: 0xffaa28 });
    m.flameCore = new THREE.MeshBasicMaterial({ color: 0xfff08a });
    m.candle = new THREE.MeshBasicMaterial({ color: 0xffe48a });
    return m;
  }

  function createDishMesh(type, mats) {
    const g = new THREE.Group();
    // Porcelain plate
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.05, 14), mats.plate);
    plate.position.y = 0.025;
    plate.castShadow = true;
    g.add(plate);

    if (type === 'grill') {
      const botBun = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.2, 0.07, 12), mats.bun);
      botBun.position.y = 0.08; g.add(botBun);
      const patty = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.07, 12), mats.patty);
      patty.position.y = 0.14; g.add(patty);
      const cheese = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.34), mats.cheese);
      cheese.position.y = 0.18; cheese.rotation.y = 0.4; g.add(cheese);
      const lettuce = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.03, 8), mats.lettuce);
      lettuce.position.y = 0.2; g.add(lettuce);
      const topBun = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), mats.bun);
      topBun.position.y = 0.21; g.add(topBun);
    } else if (type === 'pizza') {
      const crust = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.045, 14), mats.bun);
      crust.position.y = 0.07; g.add(crust);
      const cheese = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 14), mats.cheese);
      cheese.position.y = 0.075; g.add(cheese);
      const pepGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.02, 10);
      [[-0.08, -0.05], [0.09, -0.03], [0.0, 0.09]].forEach(function (p) {
        const pep = new THREE.Mesh(pepGeo, mats.pepperoni);
        pep.position.set(p[0], 0.105, p[1]); g.add(pep);
      });
    } else if (type === 'ramen') {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.15, 0.2, 14), mats.bowl);
      bowl.position.y = 0.14; g.add(bowl);
      const broth = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.02, 14), mats.broth);
      broth.position.y = 0.23; g.add(broth);
      const noodles = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 6), mats.noodle);
      noodles.scale.set(1, 0.35, 1); noodles.position.set(-0.03, 0.24, 0); g.add(noodles);
      const egg = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), mats.cream);
      egg.scale.set(1, 0.4, 0.8); egg.position.set(0.1, 0.25, 0.05); g.add(egg);
      const stickGeo = new THREE.CylinderGeometry(0.012, 0.016, 0.45, 6);
      for (let i = 0; i < 2; i++) {
        const st = new THREE.Mesh(stickGeo, mats.wood);
        st.position.set(0.05 + i * 0.04, 0.29, -0.04);
        st.rotation.set(0.2, 0.3, 1.25 + i * 0.1); g.add(st);
      }
    } else if (type === 'dessert') {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.14, 12), mats.bun);
      base.position.y = 0.12; g.add(base);
      const swirl1 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), mats.frosting);
      swirl1.scale.set(1, 0.65, 1); swirl1.position.y = 0.22; g.add(swirl1);
      const swirl2 = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), mats.cream);
      swirl2.position.y = 0.3; g.add(swirl2);
      const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), mats.crimson);
      cherry.position.y = 0.38; g.add(cherry);
    } else if (type === 'espresso') {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.18, 12), mats.plate);
      cup.position.y = 0.14; g.add(cup);
      const crema = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 12), mats.coffee);
      crema.position.y = 0.225; g.add(crema);
      const art = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.022, 10), mats.cream);
      art.position.y = 0.23; g.add(art);
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.018, 6, 10), mats.plate);
      handle.position.set(0.14, 0.15, 0); g.add(handle);
    } else { // sushi
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.28), mats.bowl);
      tray.position.y = 0.07; g.add(tray);
      for (let i = 0; i < 2; i++) {
        const rice = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.1), mats.plate);
        rice.position.set(-0.09 + i * 0.18, 0.12, 0); g.add(rice);
        const fish = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.11), i === 0 ? mats.salmon : mats.tuna);
        fish.position.set(-0.09 + i * 0.18, 0.165, 0); g.add(fish);
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, 0.115), mats.nori);
        band.position.set(-0.09 + i * 0.18, 0.14, 0); g.add(band);
      }
    }
    return g;
  }

  /* ======================= Detailed 3D Character Builder ======================= */

  function createCharacter(opts, mats) {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const skinMat = mats.std(opts.skin || '#f6c9a0', 0.65, 0.0);
    const shirtMat = mats.std(opts.shirt || '#ffffff', 0.7, 0.0);
    const pantsMat = mats.std(opts.pants || '#2e3545', 0.8, 0.0);
    const shoeMat = mats.std('#23252d', 0.7, 0.05);

    // Legs (pivoted at hip y = 0.52)
    const legGeo = new THREE.CylinderGeometry(0.11, 0.1, 0.44, 10);
    const shoeGeo = new THREE.BoxGeometry(0.19, 0.12, 0.28);
    function makeLeg(side) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.15, 0.5, 0);
      const leg = new THREE.Mesh(legGeo, pantsMat);
      leg.position.y = -0.22; leg.castShadow = true; pivot.add(leg);
      const shoe = new THREE.Mesh(shoeGeo, shoeMat);
      shoe.position.set(0, -0.44, 0.05); shoe.castShadow = true; pivot.add(shoe);
      return pivot;
    }
    const legL = makeLeg(-1), legR = makeLeg(1);
    bodyGroup.add(legL, legR);

    // Torso (chunky rounded)
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.34, 0.68, 14), shirtMat);
    torso.position.y = 0.84; torso.castShadow = true; torso.receiveShadow = true;
    bodyGroup.add(torso);

    // Apron (for chef / line chef / waiter)
    if (opts.apron) {
      const apronMat = mats.std(opts.apron, 0.65, 0.0);
      const apron = new THREE.Mesh(new THREE.CylinderGeometry(0.305, 0.355, 0.52, 14, 1, false, -Math.PI * 0.45, Math.PI * 0.9), apronMat);
      apron.position.y = 0.76; apron.castShadow = true;
      bodyGroup.add(apron);
      // Apron strap
      const bib = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.08), apronMat);
      bib.position.set(0, 1.0, 0.27);
      bodyGroup.add(bib);
    }

    // Bow tie for waiters
    if (opts.bowTie) {
      const bow = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.08), mats.crimson);
      bow.position.set(0, 1.12, 0.3);
      bodyGroup.add(bow);
    }

    // Arms (pivoted at shoulder y = 1.08)
    const armGeo = new THREE.CylinderGeometry(0.095, 0.085, 0.44, 10);
    const handGeo = new THREE.SphereGeometry(0.095, 10, 8);
    function makeArm(side) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.37, 1.08, 0);
      const arm = new THREE.Mesh(armGeo, shirtMat);
      arm.position.y = -0.18; arm.castShadow = true; pivot.add(arm);
      const hand = new THREE.Mesh(handGeo, skinMat);
      hand.position.y = -0.4; pivot.add(hand);
      return pivot;
    }
    const armL = makeArm(-1), armR = makeArm(1);
    bodyGroup.add(armL, armR);

    // Head
    const head = new THREE.Group();
    head.position.set(0, 1.44, 0);
    bodyGroup.add(head);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.33, 16, 14), skinMat);
    skull.castShadow = true; head.add(skull);

    // Eyes & rosy cheeks (facing +Z)
    const eyeMat = mats.std('#1b1a22', 0.2, 0.1);
    const eyeGeo = new THREE.SphereGeometry(0.045, 8, 8);
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat); eyeL.position.set(-0.11, 0.04, 0.29); head.add(eyeL);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat); eyeR.position.set(0.11, 0.04, 0.29); head.add(eyeR);

    const cheekMat = mats.std('#f58a8a', 0.7, 0.0);
    const cheekGeo = new THREE.SphereGeometry(0.055, 8, 6);
    const chL = new THREE.Mesh(cheekGeo, cheekMat); chL.scale.set(1.2, 0.7, 0.5); chL.position.set(-0.19, -0.04, 0.26); head.add(chL);
    const chR = new THREE.Mesh(cheekGeo, cheekMat); chR.scale.set(1.2, 0.7, 0.5); chR.position.set(0.19, -0.04, 0.26); head.add(chR);

    // Hat or Hair
    if (opts.hat) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.31, 0.18, 16), mats.std(opts.hatBand || '#e8543f', 0.55, 0.0));
      band.position.y = 0.27; band.castShadow = true; head.add(band);
      const puffMat = mats.std('#ffffff', 0.55, 0.0);
      const mainPuff = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), puffMat);
      mainPuff.scale.set(1.08, 0.85, 1.08); mainPuff.position.y = 0.48; mainPuff.castShadow = true; head.add(mainPuff);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), puffMat);
        p.position.set(Math.cos(a) * 0.2, 0.47, Math.sin(a) * 0.2);
        p.castShadow = true; head.add(p);
      }
    } else {
      const hairMat = mats.std(opts.hair || '#3a2a20', 0.75, 0.0);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.345, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
      cap.position.y = 0.03; cap.rotation.x = -0.2; cap.castShadow = true; head.add(cap);
      if (opts.bun) {
        const bun = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), hairMat);
        bun.position.set(0, 0.33, -0.14); head.add(bun);
      }
    }

    // Stack anchor (held in front of chest)
    const stackGroup = new THREE.Group();
    stackGroup.position.set(0, 1.02, 0.46);
    bodyGroup.add(stackGroup);

    // Optional turbo/fever ground ring
    let auraRing = null;
    if (opts.isPlayer) {
      const ringGeo = new THREE.RingGeometry(0.55, 0.74, 28);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xffe066, side: THREE.DoubleSide, transparent: true, opacity: 0.0 });
      auraRing = new THREE.Mesh(ringGeo, ringMat);
      auraRing.rotation.x = -Math.PI / 2;
      auraRing.position.y = 0.04;
      root.add(auraRing);
    }

    return {
      root: root,
      body: bodyGroup,
      legL: legL, legR: legR,
      armL: armL, armR: armR,
      head: head,
      stackGroup: stackGroup,
      stackTypes: [],
      auraRing: auraRing,
      facingAngle: 0
    };
  }

  function syncCharacterStack(charObj, stackArr, mats) {
    const want = stackArr || [];
    let same = want.length === charObj.stackTypes.length;
    if (same) {
      for (let i = 0; i < want.length; i++) if (want[i] !== charObj.stackTypes[i]) { same = false; break; }
    }
    if (same) return;
    while (charObj.stackGroup.children.length) charObj.stackGroup.remove(charObj.stackGroup.children[0]);
    charObj.stackTypes = want.slice();
    for (let i = 0; i < want.length; i++) {
      const dish = createDishMesh(want[i], mats);
      dish.position.y = i * 0.23;
      dish.scale.setScalar(0.95);
      charObj.stackGroup.add(dish);
    }
  }

  function animateCharacter(charObj, walkPhase, moving, seated, hasStack, time, dt) {
    if (seated) {
      charObj.body.position.y = -0.14;
      charObj.legL.rotation.x = -1.25;
      charObj.legR.rotation.x = -1.25;
      charObj.armL.rotation.x = -0.55;
      charObj.armR.rotation.x = -0.55;
      charObj.head.rotation.y = Math.sin(time * 1.8) * 0.12;
      return;
    }
    const swing = moving ? Math.sin(walkPhase) * 0.72 : 0;
    const bounce = moving ? Math.abs(Math.sin(walkPhase)) * 0.12 : Math.sin(time * 2.6) * 0.03;
    charObj.body.position.y = bounce;
    charObj.legL.rotation.x = swing;
    charObj.legR.rotation.x = -swing;
    if (hasStack) {
      charObj.armL.rotation.x = -1.15;
      charObj.armR.rotation.x = -1.15;
      charObj.stackGroup.rotation.z = moving ? Math.sin(walkPhase) * 0.08 : 0;
      charObj.stackGroup.rotation.x = moving ? 0.08 : 0;
    } else {
      charObj.armL.rotation.x = -swing * 0.8;
      charObj.armR.rotation.x = swing * 0.8;
    }
  }

  /* ======================= 6 Detailed 3D Stations ======================= */

  function createStationMesh(type, mats, tex) {
    const g = new THREE.Group();
    const w = 3.25, d = 1.85, h = 1.15;

    // Base cabinet
    const baseColor =
      type === 'grill' ? 0x454d5c :
      type === 'pizza' ? 0x8b4a2b :
      type === 'ramen' ? 0x7c4a28 :
      type === 'dessert' ? 0xf5c6d6 :
      type === 'espresso' ? 0x4b2f21 : 0xdcb986;

    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.std(baseColor, 0.65, 0.08));
    cabinet.position.y = h / 2; cabinet.castShadow = true; cabinet.receiveShadow = true;
    g.add(cabinet);

    // Countertop slab
    const topMat = (type === 'sushi') ? mats.hinoki : new THREE.MeshStandardMaterial({ map: tex.marble, roughness: 0.35, metalness: 0.05 });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.14, d + 0.16), topMat);
    slab.position.y = h + 0.07; slab.castShadow = true; slab.receiveShadow = true;
    g.add(slab);

    // Front kickplate
    const kick = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.18, d + 0.04), mats.darkMetal);
    kick.position.y = 0.09; g.add(kick);

    let flameMeshes = [];
    let pointLight = null;

    if (type === 'grill') {
      // Grill bed + glowing embers + grate bars + sizzling patties + overhead exhaust hood
      const pit = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 1.15), mats.darkMetal);
      pit.position.set(-0.25, h + 0.18, 0); g.add(pit);
      const embers = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.06, 0.96), mats.ember);
      embers.position.set(-0.25, h + 0.21, 0); g.add(embers);
      for (let i = -4; i <= 4; i++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 1.02), mats.steel);
        bar.position.set(-0.25 + i * 0.22, h + 0.26, 0); g.add(bar);
      }
      // Sizzling patties
      [[-0.75, -0.18], [-0.25, 0.18], [0.22, -0.15]].forEach(function (p) {
        const patty = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 12), mats.patty);
        patty.position.set(p[0], h + 0.3, p[1]); patty.castShadow = true; g.add(patty);
      });
      // Range hood pillars + canopy
      const postGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.65, 8);
      const pL = new THREE.Mesh(postGeo, mats.steel); pL.position.set(-1.35, h + 0.95, -0.75); g.add(pL);
      const pR = new THREE.Mesh(postGeo, mats.steel); pR.position.set(1.35, h + 0.95, -0.75); g.add(pR);
      const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.45, 0.65, 4), mats.steel);
      hood.rotation.y = Math.PI / 4; hood.scale.set(1.35, 1, 0.72);
      hood.position.set(-0.1, h + 2.05, -0.2); hood.castShadow = true; g.add(hood);
      pointLight = new THREE.PointLight(0xff6b22, 1.4, 5.5);
      pointLight.position.set(-0.2, h + 0.75, 0.2); g.add(pointLight);
    } else if (type === 'pizza') {
      // Domed terracotta brick oven with glowing fiery arch
      const brickMat = new THREE.MeshStandardMaterial({ map: tex.brick, roughness: 0.78 });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1.05, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), brickMat);
      dome.position.set(-0.25, h + 0.14, -0.15); dome.castShadow = true; g.add(dome);
      const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 1.0, 12), brickMat);
      chimney.position.set(-0.25, h + 1.35, -0.25); chimney.castShadow = true; g.add(chimney);
      // Fiery mouth
      const mouthBack = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.58, 0.24), mats.ember);
      mouthBack.position.set(-0.25, h + 0.44, 0.76); g.add(mouthBack);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.11, 8, 14, Math.PI), brickMat);
      arch.position.set(-0.25, h + 0.36, 0.86); g.add(arch);
      // Animated 3D flames
      for (let i = 0; i < 3; i++) {
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.32, 7), i === 1 ? mats.flameCore : mats.flame);
        fl.position.set(-0.42 + i * 0.17, h + 0.34, 0.82);
        g.add(fl); flameMeshes.push(fl);
      }
      // Wooden peel + pizza on side
      const peel = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 14), mats.wood);
      peel.position.set(1.05, h + 0.18, 0.15); g.add(peel);
      pointLight = new THREE.PointLight(0xff7d24, 2.2, 7.0);
      pointLight.position.set(-0.25, h + 0.65, 1.1); g.add(pointLight);
    } else if (type === 'ramen') {
      // Brass soup pot + broth + Japanese noren banner on wooden posts
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.5, 0.62, 16), mats.brass);
      pot.position.set(-0.45, h + 0.44, 0); pot.castShadow = true; g.add(pot);
      const broth = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.05, 16), mats.broth);
      broth.position.set(-0.45, h + 0.74, 0); g.add(broth);
      // Wooden noren frame
      const pGeo = new THREE.BoxGeometry(0.12, 1.8, 0.12);
      const p1 = new THREE.Mesh(pGeo, mats.darkWood); p1.position.set(-1.45, h + 0.95, -0.7); g.add(p1);
      const p2 = new THREE.Mesh(pGeo, mats.darkWood); p2.position.set(1.45, h + 0.95, -0.7); g.add(p2);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 0.16), mats.darkWood);
      beam.position.set(0, h + 1.8, -0.7); g.add(beam);
      // 4 hanging noren curtains
      for (let i = 0; i < 4; i++) {
        const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.55, 0.04), i % 2 === 0 ? mats.crimson : mats.cream);
        cloth.position.set(-1.05 + i * 0.7, h + 1.48, -0.66); cloth.castShadow = true; g.add(cloth);
      }
    } else if (type === 'dessert') {
      // Glass patisserie display case + tiered cake inside
      const glassBox = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.92, 1.25), mats.glass);
      glassBox.position.set(0, h + 0.6, -0.05); g.add(glassBox);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.08, 1.32), mats.brass);
      frame.position.set(0, h + 1.06, -0.05); g.add(frame);
      // Multi-tier pink & gold cake
      const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.4, 0.28, 14), mats.frosting);
      tier1.position.set(-0.6, h + 0.28, -0.05); g.add(tier1);
      const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.24, 14), mats.cream);
      tier2.position.set(-0.6, h + 0.54, -0.05); g.add(tier2);
      const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), mats.crimson);
      cherry.position.set(-0.6, h + 0.7, -0.05); g.add(cherry);
      // Cupcakes
      for (let i = 0; i < 3; i++) {
        const cc = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), i % 2 === 0 ? mats.frosting : mats.cheese);
        cc.position.set(0.25 + i * 0.4, h + 0.3, 0.05); g.add(cc);
      }
    } else if (type === 'espresso') {
      // Chrome & crimson Italian espresso machine + stacked cups
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.85, 0.9), mats.crimson);
      body.position.set(-0.45, h + 0.56, -0.2); body.castShadow = true; g.add(body);
      const chromeTop = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 0.94), mats.steel);
      chromeTop.position.set(-0.45, h + 1.02, -0.2); g.add(chromeTop);
      const drip = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.1, 0.42), mats.steel);
      drip.position.set(-0.45, h + 0.19, 0.42); g.add(drip);
      // Dual portafilters
      for (let i = 0; i < 2; i++) {
        const pf = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.12, 10), mats.darkMetal);
        pf.position.set(-0.75 + i * 0.6, h + 0.62, 0.32); g.add(pf);
        const hdl = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.32, 6), mats.darkWood);
        hdl.rotation.x = Math.PI / 2; hdl.position.set(-0.75 + i * 0.6, h + 0.62, 0.52); g.add(hdl);
      }
      // Stacked porcelain cups on top
      for (let i = 0; i < 3; i++) {
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.16, 10), mats.plate);
        cup.position.set(-0.8 + i * 0.32, h + 1.16, -0.2); g.add(cup);
      }
    } else { // sushi
      // Hinoki counter + glass display + colorful sushi pieces + bamboo mat
      const display = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.46, 0.7), mats.glass);
      display.position.set(-0.3, h + 0.37, -0.35); g.add(display);
      for (let i = 0; i < 4; i++) {
        const piece = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.18), i % 2 === 0 ? mats.salmon : mats.tuna);
        piece.position.set(-1.0 + i * 0.48, h + 0.24, -0.35); g.add(piece);
      }
      const mat = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.03, 0.55), mats.lettuce);
      mat.position.set(1.0, h + 0.16, 0.18); g.add(mat);
    }

    // Stock display tray (live cooked dishes on the front counter)
    const stockGroup = new THREE.Group();
    stockGroup.position.set(0.65, h + 0.15, 0.38);
    g.add(stockGroup);

    // Cooking progress ring on counter
    const progRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.58, 24),
      new THREE.MeshBasicMaterial({ color: 0xffe066, side: THREE.DoubleSide, transparent: true, opacity: 0 })
    );
    progRing.rotation.x = -Math.PI / 2;
    progRing.position.set(0, 0.05, 1.35);
    g.add(progRing);

    return {
      root: g,
      stockGroup: stockGroup,
      stockCount: -1,
      flames: flameMeshes,
      pointLight: pointLight,
      progRing: progRing,
      type: type
    };
  }

  /* ======================= Dining Table + Chairs + Votive ======================= */

  function createTableMesh(mats, clothMat) {
    const g = new THREE.Group();

    // Pedestal base
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.12, 14), mats.darkWood);
    base.position.y = 0.06; base.receiveShadow = true; g.add(base);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.88, 12), mats.darkWood);
    leg.position.y = 0.5; leg.castShadow = true; g.add(leg);

    // Round tabletop
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.08, 0.14, 22), mats.wood);
    top.position.y = 0.96; top.castShadow = true; top.receiveShadow = true; g.add(top);

    // Checkered tablecloth runner draped on top
    const cloth = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 0.16, 22), clothMat);
    cloth.position.y = 0.965; cloth.receiveShadow = true; g.add(cloth);

    // Tiny glowing tabletop candle votive
    const votive = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.14, 10), mats.glass);
    votive.position.set(0, 1.11, 0); g.add(votive);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), mats.candle);
    flame.scale.set(0.7, 1.4, 0.7); flame.position.set(0, 1.18, 0); g.add(flame);

    // 2 Stylized Wooden Chairs (left & right)
    [-1, 1].forEach(function (side) {
      const ch = new THREE.Group();
      ch.position.set(side * 1.48, 0, 0);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.1, 0.68), mats.wood);
      seat.position.y = 0.55; seat.castShadow = true; seat.receiveShadow = true; ch.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.72, 0.64), mats.darkWood);
      back.position.set(side * 0.3, 0.92, 0); back.castShadow = true; ch.add(back);
      const cLegGeo = new THREE.CylinderGeometry(0.045, 0.04, 0.54, 6);
      [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]].forEach(function (p) {
        const l = new THREE.Mesh(cLegGeo, mats.darkWood);
        l.position.set(p[0], 0.27, p[1]); ch.add(l);
      });
      g.add(ch);
    });

    // Served plate anchor (visible while customer is eating!)
    const plateAnchor = new THREE.Group();
    plateAnchor.position.set(0, 1.05, 0);
    g.add(plateAnchor);

    return { root: g, cloth: cloth, flame: flame, plateAnchor: plateAnchor, servedDish: null };
  }

  /* ======================= Potted Plant, Unlock Pad, Cash, Portal ======================= */

  function createPlantMesh(mats) {
    const g = new THREE.Group();
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.55, 12), mats.std(0xc86442, 0.75, 0.0));
    pot.position.y = 0.28; pot.castShadow = true; g.add(pot);
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.06, 12), mats.darkWood);
    soil.position.y = 0.54; g.add(soil);
    const leafMat1 = mats.std(0x3e9e4a, 0.65, 0.0);
    const leafMat2 = mats.std(0x5ac45e, 0.6, 0.0);
    const main = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 10), leafMat1);
    main.position.y = 0.92; main.castShadow = true; g.add(main);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), i % 2 ? leafMat1 : leafMat2);
      b.position.set(Math.cos(a) * 0.32, 0.85 + (i % 2) * 0.14, Math.sin(a) * 0.32);
      b.castShadow = true; g.add(b);
    }
    return g;
  }

  function createPadMesh(mats) {
    const g = new THREE.Group();
    const outerMat = new THREE.MeshStandardMaterial({
      color: 0x38d868, emissive: 0x1ea84a, emissiveIntensity: 0.55, roughness: 0.35
    });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.24, 0.08, 28), outerMat);
    base.position.y = 0.04; base.receiveShadow = true; g.add(base);

    const innerMat = new THREE.MeshBasicMaterial({ color: 0x9bffb2, transparent: true, opacity: 0.55 });
    const inner = new THREE.Mesh(new THREE.CircleGeometry(0.95, 28), innerMat);
    inner.rotation.x = -Math.PI / 2; inner.position.y = 0.09; g.add(inner);

    // Animated rotating outer glow ring
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.24, 1.38, 32), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.07; g.add(ring);

    // Golden progress fill disc
    const progMat = new THREE.MeshBasicMaterial({ color: 0xffdf55, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
    const progDisc = new THREE.Mesh(new THREE.CircleGeometry(0.98, 28), progMat);
    progDisc.rotation.x = -Math.PI / 2; progDisc.position.y = 0.1; progDisc.scale.set(0.001, 0.001, 1);
    g.add(progDisc);

    // Subtle rising light beam cylinder
    const beamMat = new THREE.MeshBasicMaterial({ color: 0x7eff9a, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.15, 0.9, 24, 1, true), beamMat);
    beam.position.y = 0.45; g.add(beam);

    return { root: g, baseMat: outerMat, ring: ring, progDisc: progDisc, beam: beam };
  }

  function createCashPileMesh(mats) {
    const g = new THREE.Group();
    const billGeo = new THREE.BoxGeometry(0.68, 0.12, 0.38);
    const bandGeo = new THREE.BoxGeometry(0.16, 0.13, 0.4);
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(billGeo, mats.cash);
      b.position.set((i % 2 ? 0.04 : -0.04), 0.07 + i * 0.12, (i === 1 ? 0.03 : -0.02));
      b.rotation.y = (i - 1) * 0.18; b.castShadow = true; g.add(b);
      const band = new THREE.Mesh(bandGeo, mats.cashBand);
      band.position.copy(b.position); band.rotation.copy(b.rotation); g.add(band);
    }
    const glow = new THREE.Mesh(
      new THREE.CircleGeometry(0.75, 18),
      new THREE.MeshBasicMaterial({ color: 0x7eff88, transparent: true, opacity: 0.32, depthWrite: false })
    );
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.03; g.add(glow);
    return g;
  }

  function createPortalMesh(mats) {
    const g = new THREE.Group();
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd24c, emissive: 0xff9a1a, emissiveIntensity: 0.9, roughness: 0.2, metalness: 0.85
    });
    const arch = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.16, 14, 32), goldMat);
    arch.rotation.x = Math.PI / 2; arch.position.y = 0.18; arch.castShadow = true; g.add(arch);

    const verticalArch = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.14, 12, 28, Math.PI), goldMat);
    verticalArch.position.y = 0.15; verticalArch.castShadow = true; g.add(verticalArch);

    const vortexMat = new THREE.MeshBasicMaterial({ color: 0xfff0a0, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
    const vortex = new THREE.Mesh(new THREE.CircleGeometry(1.32, 28), vortexMat);
    vortex.rotation.x = -Math.PI / 2; vortex.position.y = 0.1; g.add(vortex);

    const light = new THREE.PointLight(0xffcf40, 2.5, 9);
    light.position.y = 1.6; g.add(light);

    return { root: g, arch: arch, verticalArch: verticalArch, vortex: vortex };
  }

  /* ======================= 2D Crisp Vector Icons (Zero System Emojis!) ======================= */

  function drawDishIcon2D(ctx, type, x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    if (type === 'grill') {
      // Burger
      ctx.fillStyle = '#d98838';
      ctx.beginPath(); ctx.arc(0, -r * 0.1, r * 0.78, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#4fb848'; ctx.fillRect(-r * 0.8, -r * 0.08, r * 1.6, r * 0.22);
      ctx.fillStyle = '#ffc93b'; ctx.fillRect(-r * 0.78, r * 0.08, r * 1.56, r * 0.16);
      ctx.fillStyle = '#5e2c18'; ctx.fillRect(-r * 0.76, r * 0.22, r * 1.52, r * 0.26);
      ctx.fillStyle = '#d98838'; ctx.fillRect(-r * 0.72, r * 0.46, r * 1.44, r * 0.22);
      ctx.fillStyle = '#fff3cf';
      [[-0.3, -0.45], [0.05, -0.58], [0.35, -0.42]].forEach(function (s) {
        ctx.beginPath(); ctx.arc(s[0] * r, s[1] * r, r * 0.07, 0, Math.PI * 2); ctx.fill();
      });
    } else if (type === 'pizza') {
      ctx.fillStyle = '#f5bf38';
      ctx.beginPath(); ctx.moveTo(0, -r * 0.82); ctx.lineTo(r * 0.78, r * 0.65); ctx.lineTo(-r * 0.78, r * 0.65); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#cf8335';
      ctx.beginPath(); ctx.roundRect(-r * 0.82, r * 0.5, r * 1.64, r * 0.28, r * 0.14); ctx.fill();
      ctx.fillStyle = '#c92a22';
      [[-0.18, 0.05], [0.22, 0.18], [-0.04, -0.32]].forEach(function (p) {
        ctx.beginPath(); ctx.arc(p[0] * r, p[1] * r, r * 0.16, 0, Math.PI * 2); ctx.fill();
      });
    } else if (type === 'ramen') {
      ctx.fillStyle = '#332f42';
      ctx.beginPath(); ctx.arc(0, r * 0.05, r * 0.76, 0, Math.PI); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e89d34'; ctx.fillRect(-r * 0.72, -r * 0.02, r * 1.44, r * 0.16);
      ctx.strokeStyle = '#f7df8a'; ctx.lineWidth = Math.max(1.5, r * 0.12);
      ctx.beginPath(); ctx.arc(0, -r * 0.12, r * 0.42, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.strokeStyle = '#8b542c'; ctx.lineWidth = Math.max(1.5, r * 0.11);
      ctx.beginPath(); ctx.moveTo(-r * 0.1, -r * 0.15); ctx.lineTo(r * 0.72, -r * 0.78); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(r * 0.1, -r * 0.12); ctx.lineTo(r * 0.82, -r * 0.56); ctx.stroke();
    } else if (type === 'dessert') {
      ctx.fillStyle = '#c9884a';
      ctx.beginPath(); ctx.moveTo(-r * 0.55, r * 0.05); ctx.lineTo(r * 0.55, r * 0.05); ctx.lineTo(r * 0.42, r * 0.72); ctx.lineTo(-r * 0.42, r * 0.72); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff88b8';
      ctx.beginPath(); ctx.arc(0, -r * 0.05, r * 0.58, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#fff5e6';
      ctx.beginPath(); ctx.arc(0, -r * 0.35, r * 0.32, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d92832';
      ctx.beginPath(); ctx.arc(0, -r * 0.68, r * 0.18, 0, Math.PI * 2); ctx.fill();
    } else if (type === 'espresso') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.roundRect(-r * 0.58, -r * 0.35, r * 1.0, r * 0.92, r * 0.18); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(2, r * 0.16);
      ctx.beginPath(); ctx.arc(r * 0.42, r * 0.08, r * 0.28, -Math.PI / 2, Math.PI / 2); ctx.stroke();
      ctx.fillStyle = '#6c3e20'; ctx.fillRect(-r * 0.48, -r * 0.25, r * 0.8, r * 0.24);
      ctx.strokeStyle = 'rgba(220,210,200,0.85)'; ctx.lineWidth = Math.max(1.5, r * 0.1);
      ctx.beginPath(); ctx.moveTo(-r * 0.2, -r * 0.48); ctx.quadraticCurveTo(-r * 0.05, -r * 0.68, -r * 0.22, -r * 0.82); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(r * 0.12, -r * 0.48); ctx.quadraticCurveTo(r * 0.26, -r * 0.68, r * 0.1, -r * 0.82); ctx.stroke();
    } else { // sushi
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.roundRect(-r * 0.72, r * 0.02, r * 1.44, r * 0.52, r * 0.2); ctx.fill();
      ctx.fillStyle = '#ff724c';
      ctx.beginPath(); ctx.roundRect(-r * 0.8, -r * 0.32, r * 1.6, r * 0.46, r * 0.22); ctx.fill();
      ctx.fillStyle = '#1f3828'; ctx.fillRect(-r * 0.18, -r * 0.34, r * 0.36, r * 0.9);
    }
    ctx.restore();
  }

  function drawPadIcon2D(ctx, pad, x, y, r) {
    if (pad.type === 'station') { drawDishIcon2D(ctx, pad.target, x, y, r); return; }
    ctx.save();
    ctx.translate(x, y);
    if (pad.type === 'table') {
      ctx.fillStyle = '#d98a4a';
      ctx.beginPath(); ctx.ellipse(0, -r * 0.25, r * 0.75, r * 0.32, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8b5126'; ctx.fillRect(-r * 0.14, 0, r * 0.28, r * 0.65);
      ctx.fillRect(-r * 0.45, r * 0.55, r * 0.9, r * 0.16);
    } else if (pad.type === 'chef' || pad.type === 'waiter') {
      // Chef toque or waiter bowtie badge
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(0, -r * 0.28, r * 0.42, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(-r * 0.35, -r * 0.15, r * 0.28, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(r * 0.35, -r * 0.15, r * 0.28, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = pad.type === 'chef' ? '#3f6fd6' : '#e8543f';
      ctx.fillRect(-r * 0.45, r * 0.08, r * 0.9, r * 0.36);
    } else { // wing expansion
      ctx.fillStyle = '#ffd15c';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.72); ctx.lineTo(r * 0.72, -r * 0.1); ctx.lineTo(r * 0.52, -r * 0.1);
      ctx.lineTo(r * 0.52, r * 0.65); ctx.lineTo(-r * 0.52, r * 0.65); ctx.lineTo(-r * 0.52, -r * 0.1);
      ctx.lineTo(-r * 0.72, -r * 0.1); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  /* ======================= Main 3D Renderer Class ======================= */

  function createBistro3D(gameCanvas, overlayCanvas, config) {
    const renderer = new THREE.WebGLRenderer({
      canvas: gameCanvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false
    });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x5da14e);
    scene.fog = new THREE.Fog(0x7ac068, 36, 68);

    const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 110);

    // Lighting rig
    const hemi = new THREE.HemisphereLight(0xfff6e5, 0x7d5d44, 0.92);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff0d4, 1.48);
    sun.position.set(16, 26, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 65;
    const sc = 18;
    sun.shadow.camera.left = -sc; sun.shadow.camera.right = sc;
    sun.shadow.camera.top = sc; sun.shadow.camera.bottom = -sc;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.025;
    scene.add(sun);
    scene.add(sun.target);

    // Subtle warm fill light from opposite angle
    const fillLight = new THREE.DirectionalLight(0xffd7a8, 0.35);
    fillLight.position.set(-14, 12, -10);
    scene.add(fillLight);

    const mats = createMaterialCache();
    const tex = {
      wood: createHerringboneTexture('#cf9556', 'rgba(92,48,16,0.22)'),
      kitchen: createKitchenTileTexture('#f5e7d0', '#d88c68'),
      brick: createBrickTexture('#b8453f'),
      cloth: createTableclothTexture('#d9534f'),
      marble: createMarbleTexture(),
      awning: createAwningTexture('#d9534f'),
      grass: createGrassTexture(),
      patio: createPatioStoneTexture()
    };

    const clothMat = new THREE.MeshStandardMaterial({ map: tex.cloth, roughness: 0.72, metalness: 0.02 });
    const brickMat = new THREE.MeshStandardMaterial({ map: tex.brick, roughness: 0.82 });
    const awningMat = new THREE.MeshStandardMaterial({ map: tex.awning, roughness: 0.65 });
    const woodFloorMat = new THREE.MeshStandardMaterial({ map: tex.wood, roughness: 0.58, metalness: 0.04 });
    const kitchenFloorMat = new THREE.MeshStandardMaterial({ map: tex.kitchen, roughness: 0.42, metalness: 0.06 });

    /* ---------- Environment & Restaurant Shell ---------- */
    const envGroup = new THREE.Group();
    scene.add(envGroup);

    // Lush exterior grass plane
    const grassPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(110, 110),
      new THREE.MeshStandardMaterial({ map: tex.grass, roughness: 0.92 })
    );
    grassPlane.rotation.x = -Math.PI / 2;
    grassPlane.position.set(wx(570), -0.18, wz(660));
    grassPlane.receiveShadow = true;
    envGroup.add(grassPlane);

    // Stone patio walkway framing the restaurant
    const patio = new THREE.Mesh(
      new THREE.BoxGeometry(wx(1380), 0.14, wz(1560)),
      new THREE.MeshStandardMaterial({ map: tex.patio, roughness: 0.85 })
    );
    patio.position.set(wx(570), -0.1, wz(680));
    patio.receiveShadow = true;
    envGroup.add(patio);

    // Exterior decorative shrubs around perimeter
    const shrubMat = mats.std(0x3f8f3c, 0.75, 0.0);
    const shrubMat2 = mats.std(0x5ab24c, 0.7, 0.0);
    [[-65, 220], [-65, 580], [-65, 960], [-65, 1260], [1205, 260], [1205, 680], [1205, 1120], [120, 1390], [620, 1390], [980, 1390]].forEach(function (p, i) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.85 + (i % 3) * 0.2, 10, 8), i % 2 ? shrubMat : shrubMat2);
      s.scale.set(1.2, 0.75, 1.1);
      s.position.set(wx(p[0]), 0.45, wz(p[1]));
      s.castShadow = true;
      envGroup.add(s);
    });

    // Base restaurant floor: Kitchen (y 120..520) + Dining (y 520..1320)
    tex.kitchen.repeat.set(6, 3.5);
    const baseKitchenFloor = new THREE.Mesh(new THREE.BoxGeometry(wx(720), 0.16, wz(400)), kitchenFloorMat);
    baseKitchenFloor.position.set(wx(360), -0.08, wz(320));
    baseKitchenFloor.receiveShadow = true;
    envGroup.add(baseKitchenFloor);

    tex.wood.repeat.set(4.5, 5.0);
    const baseDiningFloor = new THREE.Mesh(new THREE.BoxGeometry(wx(720), 0.16, wz(800)), woodFloorMat);
    baseDiningFloor.position.set(wx(360), -0.08, wz(920));
    baseDiningFloor.receiveShadow = true;
    envGroup.add(baseDiningFloor);

    // Brass divider strip between kitchen and dining
    const dividerStrip = new THREE.Mesh(new THREE.BoxGeometry(wx(720), 0.04, 0.14), mats.brass);
    dividerStrip.position.set(wx(360), 0.01, wz(520));
    envGroup.add(dividerStrip);

    // Expandable right wing (x 720..1140)
    const wingGroup = new THREE.Group();
    scene.add(wingGroup);

    const wingKitchenFloor = new THREE.Mesh(new THREE.BoxGeometry(wx(420), 0.16, wz(560)), kitchenFloorMat);
    wingKitchenFloor.position.set(wx(930), -0.08, wz(400));
    wingKitchenFloor.receiveShadow = true;
    wingGroup.add(wingKitchenFloor);

    const wingDiningFloor = new THREE.Mesh(new THREE.BoxGeometry(wx(420), 0.16, wz(640)), woodFloorMat);
    wingDiningFloor.position.set(wx(930), -0.08, wz(1000));
    wingDiningFloor.receiveShadow = true;
    wingGroup.add(wingDiningFloor);

    const wingBackWall = new THREE.Mesh(new THREE.BoxGeometry(wx(420), 3.1, 0.55), brickMat);
    wingBackWall.position.set(wx(930), 1.55, wz(110));
    wingBackWall.castShadow = true; wingBackWall.receiveShadow = true;
    wingGroup.add(wingBackWall);

    const wingRightWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.2, wz(1220)), brickMat);
    wingRightWall.position.set(wx(1140), 1.1, wz(710));
    wingRightWall.castShadow = true; wingRightWall.receiveShadow = true;
    wingGroup.add(wingRightWall);

    // Locked wing patio fence (shown when wing is NOT open)
    const lockedFence = new THREE.Group();
    const fenceRail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.9, wz(1180)), mats.wood);
    fenceRail.position.set(wx(720), 0.45, wz(710)); fenceRail.castShadow = true;
    lockedFence.add(fenceRail);
    scene.add(lockedFence);

    // Main Back Wall + Left Wall + Striped Awning Valance
    tex.brick.repeat.set(6, 1.5);
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(wx(720) + 0.5, 3.1, 0.55), brickMat);
    backWall.position.set(wx(360), 1.55, wz(110));
    backWall.castShadow = true; backWall.receiveShadow = true;
    envGroup.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.2, wz(1220)), brickMat);
    leftWall.position.set(0, 1.1, wz(710));
    leftWall.castShadow = true; leftWall.receiveShadow = true;
    envGroup.add(leftWall);

    // Striped Café Awning along top back wall
    tex.awning.repeat.set(5, 1);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(wx(720), 0.14, 1.45), awningMat);
    awning.position.set(wx(360), 3.05, wz(135));
    awning.rotation.x = 0.24;
    awning.castShadow = true;
    envGroup.add(awning);

    const wingAwning = new THREE.Mesh(new THREE.BoxGeometry(wx(420), 0.14, 1.45), awningMat);
    wingAwning.position.set(wx(930), 3.05, wz(135));
    wingAwning.rotation.x = 0.24;
    wingAwning.castShadow = true;
    wingGroup.add(wingAwning);

    // Wall shelves with decorative spice jars & copper pans on back wall
    for (let i = 0; i < 2; i++) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 0.45), mats.darkWood);
      shelf.position.set(wx(200 + i * 310), 2.15, wz(132));
      shelf.castShadow = true; envGroup.add(shelf);
      for (let j = 0; j < 4; j++) {
        const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.28, 8), j % 2 === 0 ? mats.crimson : mats.brass);
        jar.position.set(wx(160 + i * 310 + j * 30), 2.34, wz(132));
        envGroup.add(jar);
      }
    }

    // Warm woven bistro area rug under main dining room
    const rugTex = createRugTexture('#8e2e2a');
    const diningRug = new THREE.Mesh(
      new THREE.BoxGeometry(wx(520), 0.03, wz(560)),
      new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.92, metalness: 0.0 })
    );
    diningRug.position.set(wx(345), 0.015, wz(820));
    diningRug.receiveShadow = true;
    envGroup.add(diningRug);

    // Warm glowing brass wall sconces along back brick wall
    [130, 345, 560].forEach(function (sx) {
      const mount = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.16), mats.brass);
      mount.position.set(wx(sx), 2.1, wz(122));
      envGroup.add(mount);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), mats.candle);
      bulb.position.set(wx(sx), 2.28, wz(128));
      envGroup.add(bulb);
    });

    // Entrance welcome mat
    const welcomeMat = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.05, 1.2),
      mats.std(0x9a342b, 0.9, 0.0)
    );
    welcomeMat.position.set(wx(360), 0.03, wz(1300));
    welcomeMat.receiveShadow = true;
    envGroup.add(welcomeMat);

    // Decorative potted plants inside corners
    const plant1 = createPlantMesh(mats);
    plant1.position.set(wx(46), 0, wz(165)); envGroup.add(plant1);
    const plant2 = createPlantMesh(mats);
    plant2.position.set(wx(670), 0, wz(1260)); envGroup.add(plant2);
    const plant3 = createPlantMesh(mats);
    plant3.position.set(wx(1090), 0, wz(1260)); wingGroup.add(plant3);

    /* ---------- Dynamic World Entity Registries ---------- */
    const stationMeshes = {};
    const tableMeshes = {};
    const padMeshes = {};
    const customerMeshes = new Map();
    const staffMeshes = new Map();
    const pileMeshes = new Map();
    let portalObj = null;

    // Player chef
    const chefObj = createCharacter({
      skin: '#f6c9a0', shirt: '#ffffff', apron: '#e8543f', pants: '#2f3340',
      hat: true, hatBand: '#e8543f', isPlayer: true
    }, mats);
    scene.add(chefObj.root);

    // Pooled 3D particle & flyer meshes
    const fxGroup = new THREE.Group();
    scene.add(fxGroup);
    const particlePool = [];
    const sphereGeo = new THREE.SphereGeometry(0.14, 7, 6);
    const confettiGeo = new THREE.BoxGeometry(0.18, 0.04, 0.24);
    const flyerBillGeo = new THREE.BoxGeometry(0.45, 0.06, 0.24);
    const flyerPool = [];

    function getPoolMesh(pool, idx, geo, mat) {
      if (!pool[idx]) {
        const m = new THREE.Mesh(geo, mat.clone());
        fxGroup.add(m);
        pool[idx] = m;
      }
      pool[idx].visible = true;
      return pool[idx];
    }

    // Track current venue theme so we only repaint textures on venue change
    let activeVenueIdx = -1;
    function applyVenueTheme(v) {
      if (activeVenueIdx === v.index) return;
      activeVenueIdx = v.index;

      // Update brick, awning, tablecloth, and floor tones
      tex.brick.dispose(); tex.brick = createBrickTexture(v.wall); tex.brick.repeat.set(6, 1.5); brickMat.map = tex.brick; brickMat.needsUpdate = true;
      tex.awning.dispose(); tex.awning = createAwningTexture(v.accent); tex.awning.repeat.set(5, 1); awningMat.map = tex.awning; awningMat.needsUpdate = true;
      tex.cloth.dispose(); tex.cloth = createTableclothTexture(v.accent); clothMat.map = tex.cloth; clothMat.needsUpdate = true;

      if (v.dark) {
        // Neon Sushi Hall night vibe!
        scene.background.setHex(0x1f1833);
        scene.fog.color.setHex(0x1f1833);
        hemi.color.setHex(0xd8b8ff);
        hemi.groundColor.setHex(0x3a2455);
        sun.color.setHex(0xffd8f8);
        sun.intensity = 1.25;
        tex.wood.dispose(); tex.wood = createHerringboneTexture('#3c335a', 'rgba(20,12,38,0.4)'); tex.wood.repeat.set(4.5, 5); woodFloorMat.map = tex.wood; woodFloorMat.needsUpdate = true;
        tex.kitchen.dispose(); tex.kitchen = createKitchenTileTexture('#4b406e', '#352d52'); tex.kitchen.repeat.set(6, 3.5); kitchenFloorMat.map = tex.kitchen; kitchenFloorMat.needsUpdate = true;
      } else {
        scene.background.setHex(0x6ab558);
        scene.fog.color.setHex(0x7ec26c);
        hemi.color.setHex(0xfff6e5);
        hemi.groundColor.setHex(0x7d5d44);
        sun.color.setHex(0xfff0d4);
        sun.intensity = 1.48;
        tex.wood.dispose(); tex.wood = createHerringboneTexture(v.floor[1], 'rgba(92,48,16,0.22)'); tex.wood.repeat.set(4.5, 5); woodFloorMat.map = tex.wood; woodFloorMat.needsUpdate = true;
        tex.kitchen.dispose(); tex.kitchen = createKitchenTileTexture('#f5e7d0', v.floor[1]); tex.kitchen.repeat.set(6, 3.5); kitchenFloorMat.map = tex.kitchen; kitchenFloorMat.needsUpdate = true;
      }
    }

    /* ---------- Sizing & Camera ---------- */
    let vw = 390, vh = 680, dpr = 1;
    const octx = overlayCanvas.getContext('2d');
    const projVec = new THREE.Vector3();

    function resize(w, h) {
      vw = Math.max(240, w);
      vh = Math.max(240, h);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(dpr);
      renderer.setSize(vw, vh, false);

      overlayCanvas.width = Math.round(vw * dpr);
      overlayCanvas.height = Math.round(vh * dpr);

      const aspect = vw / vh;
      camera.aspect = aspect;
      // Wider FOV on narrow cover screens (344px) so full kitchen breadth stays comfortably framed
      camera.fov = aspect < 0.48 ? 44 : aspect > 0.85 ? 36 : 40;
      camera.updateProjectionMatrix();
    }

    function projectToScreen(x3, y3, z3) {
      projVec.set(x3, y3, z3);
      projVec.project(camera);
      return {
        x: (projVec.x * 0.5 + 0.5) * vw,
        y: (-projVec.y * 0.5 + 0.5) * vh,
        visible: projVec.z < 1
      };
    }

    /* ---------- Main Sync & Render Function ---------- */
    const camPos = { x: wx(360), z: wz(680) };

    function renderFrame(snap) {
      const world = snap.world;
      const state = snap.state;
      const v = snap.venue;
      const time = world.time;
      const dt = snap.dt || 0.016;

      applyVenueTheme(v);

      // Wing visibility
      const wing = snap.wingOpen;
      wingGroup.visible = wing;
      lockedFence.visible = !wing;
      welcomeMat.position.x = wx(wing ? 570 : 360);

      // Fever mode golden lighting shift
      const fever = snap.feverActive;
      renderer.toneMappingExposure = fever ? 1.24 + Math.sin(time * 8) * 0.05 : 1.14;

      // Smooth camera follow chef
      const targetX = wx(snap.cam.x);
      const targetZ = wz(snap.cam.y);
      camPos.x = lerp(camPos.x, targetX, Math.min(1, dt * 8));
      camPos.z = lerp(camPos.z, targetZ, Math.min(1, dt * 8));

      // Camera shake
      let sx = 0, sz = 0;
      if (world.shake > 0) {
        sx = (Math.random() - 0.5) * 0.35 * world.shake;
        sz = (Math.random() - 0.5) * 0.35 * world.shake;
      }

      const aspect = vw / vh;
      const distMult = aspect < 0.48 ? 1.18 : aspect > 0.85 ? 0.96 : 1.05;
      const camH = 17.6 * distMult;
      const camBack = 14.5 * distMult;

      camera.position.set(camPos.x + sx, camH, camPos.z + camBack + sz);
      camera.lookAt(camPos.x + sx, 0.4, camPos.z - 0.6 + sz);

      // Keep sun shadow frustum centered near camera
      sun.position.set(camPos.x + 14, 26, camPos.z + 12);
      sun.target.position.set(camPos.x, 0, camPos.z);

      /* --- Sync Stations --- */
      world.stations.forEach(function (s) {
        let obj = stationMeshes[s.type];
        if (!obj) {
          obj = createStationMesh(s.type, mats, tex);
          scene.add(obj.root);
          stationMeshes[s.type] = obj;
        }
        obj.root.visible = !!s.unlocked;
        if (!s.unlocked) return;
        obj.root.position.set(wx(s.x), 0, wz(s.y));
        const popScale = 1 + (s.pop || 0) * 0.08;
        obj.root.scale.set(popScale, popScale, popScale);

        // Animate pizza oven flames & flickering point lights
        if (obj.flames.length) {
          obj.flames.forEach(function (fl, i) {
            fl.scale.y = 0.8 + Math.sin(time * 14 + i * 2.1) * 0.32;
            fl.scale.x = 0.9 + Math.cos(time * 11 + i) * 0.14;
          });
        }
        if (obj.pointLight) {
          obj.pointLight.intensity = (s.type === 'pizza' ? 2.1 : 1.35) + Math.sin(time * 13 + s.x) * 0.25;
        }

        // Sync cooked stock plates sitting on counter
        if (obj.stockCount !== s.stock) {
          obj.stockCount = s.stock;
          while (obj.stockGroup.children.length) obj.stockGroup.remove(obj.stockGroup.children[0]);
          const shown = Math.min(s.stock, 6);
          for (let i = 0; i < shown; i++) {
            const dish = createDishMesh(s.type, mats);
            dish.position.set((i % 2) * 0.48 - 0.1, Math.floor(i / 2) * 0.22, 0);
            dish.scale.setScalar(0.88);
            obj.stockGroup.add(dish);
          }
        }

        // Cooking progress ring pulse
        if (s.cookT > 0.02) {
          obj.progRing.material.opacity = 0.7;
          obj.progRing.scale.setScalar(0.85 + Math.sin(time * 10) * 0.1);
        } else {
          obj.progRing.material.opacity = 0;
        }
      });

      /* --- Sync Tables --- */
      world.tables.forEach(function (t) {
        let obj = tableMeshes[t.id];
        if (!obj) {
          obj = createTableMesh(mats, clothMat);
          scene.add(obj.root);
          tableMeshes[t.id] = obj;
        }
        obj.root.visible = !!t.unlocked;
        if (!t.unlocked) return;
        obj.root.position.set(wx(t.x), 0, wz(t.y));
        obj.flame.scale.y = 1.25 + Math.sin(time * 12 + t.x) * 0.25;

        // Show actual 3D plate on table when customer is eating!
        const eatingDish = (t.customer && t.customer.state === 'eating') ? t.customer.order : null;
        if (obj.servedDish !== eatingDish) {
          obj.servedDish = eatingDish;
          while (obj.plateAnchor.children.length) obj.plateAnchor.remove(obj.plateAnchor.children[0]);
          if (eatingDish) {
            const dish = createDishMesh(eatingDish, mats);
            dish.position.set((t.customer.seatSide || 1) * 0.45, 0, 0);
            obj.plateAnchor.add(dish);
          }
        }
      });

      /* --- Sync Unlock Pads --- */
      world.pads.forEach(function (p) {
        let obj = padMeshes[p.id];
        if (!obj) {
          obj = createPadMesh(mats);
          scene.add(obj.root);
          padMeshes[p.id] = obj;
        }
        obj.root.visible = !!p.visible;
        if (!p.visible) return;
        obj.root.position.set(wx(p.x), 0, wz(p.y));
        const pulse = 1 + Math.sin(time * 3.5 + p.x) * 0.04;
        obj.root.scale.set(pulse, 1, pulse);
        obj.ring.rotation.z = time * 0.9;
        const cost = snap.padCost(p);
        const paid = Number(state.padPaid[p.id]) || 0;
        const prog = clamp(paid / Math.max(1, cost), 0, 1);
        const pScale = Math.max(0.001, prog);
        obj.progDisc.scale.set(pScale, pScale, 1);
        const afford = state.cash > 0;
        obj.baseMat.color.setHex(afford ? 0x38d868 : 0x6c8f74);
        obj.baseMat.emissiveIntensity = afford ? 0.5 + Math.sin(time * 4) * 0.15 : 0.15;
        obj.beam.material.opacity = afford ? 0.16 + Math.sin(time * 4) * 0.05 : 0.05;
      });

      /* --- Sync Chef --- */
      const c = world.chef;
      chefObj.root.position.set(wx(c.x), 0, wz(c.y));
      // Smooth yaw toward movement direction
      if (c.moving && (snap.inputVec.dx !== 0 || snap.inputVec.dy !== 0)) {
        const targetAng = Math.atan2(snap.inputVec.dx, snap.inputVec.dy);
        let diff = targetAng - chefObj.facingAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        chefObj.facingAngle += diff * Math.min(1, dt * 14);
      } else {
        // Default slight face forward
        const idleAng = c.face < 0 ? -0.35 : 0.35;
        chefObj.facingAngle = lerp(chefObj.facingAngle, idleAng, Math.min(1, dt * 4));
      }
      chefObj.root.rotation.y = chefObj.facingAngle;
      syncCharacterStack(chefObj, c.stack, mats);
      animateCharacter(chefObj, c.walk, c.moving, false, c.stack.length > 0, time, dt);
      if (chefObj.auraRing) {
        const showAura = snap.turboActive || fever;
        chefObj.auraRing.material.opacity = showAura ? 0.55 + Math.sin(time * 9) * 0.2 : 0;
        chefObj.auraRing.material.color.setHex(fever ? 0xff7b29 : 0xffe066);
        chefObj.auraRing.scale.setScalar(1 + Math.sin(time * 8) * 0.08);
      }

      /* --- Sync Staff (Waiters & Line Chefs) --- */
      const aliveStaff = new Set();
      world.staff.forEach(function (s, idx) {
        const key = s.role + '_' + (s.station || s.idx || idx);
        aliveStaff.add(key);
        let obj = staffMeshes.get(key);
        if (!obj) {
          if (s.role === 'chef') {
            obj = createCharacter({
              skin: '#e8b088', shirt: '#ffffff', apron: '#3f6fd6', pants: '#2f3340',
              hat: true, hatBand: '#3f6fd6'
            }, mats);
          } else {
            obj = createCharacter({
              skin: '#f9d8b8', shirt: '#2b3040', apron: '#f5ebd8', pants: '#1f222c',
              hair: '#4a3222', bowTie: true
            }, mats);
          }
          scene.add(obj.root);
          staffMeshes.set(key, obj);
        }
        if (s.role === 'chef') {
          const st = snap.stationByType(s.station);
          obj.root.visible = !!(st && st.unlocked);
          obj.root.position.set(wx(s.x), 0, wz(s.y));
          obj.root.rotation.y = 0; // face front toward station
          animateCharacter(obj, s.bob, false, false, false, time, dt);
        } else {
          obj.root.visible = true;
          const prevX = obj.root.position.x, prevZ = obj.root.position.z;
          const nx = wx(s.x), nz = wz(s.y);
          const dx = nx - prevX, dz = nz - prevZ;
          if (Math.abs(dx) + Math.abs(dz) > 0.002) {
            obj.facingAngle = Math.atan2(dx, dz);
          }
          obj.root.position.set(nx, 0, nz);
          obj.root.rotation.y = obj.facingAngle;
          syncCharacterStack(obj, s.stack, mats);
          animateCharacter(obj, s.walk, Math.abs(dx) + Math.abs(dz) > 0.002, false, (s.stack && s.stack.length > 0), time, dt);
        }
      });
      staffMeshes.forEach(function (obj, key) {
        if (!aliveStaff.has(key)) { scene.remove(obj.root); staffMeshes.delete(key); }
      });

      /* --- Sync Customers --- */
      const aliveCust = new Set();
      world.customers.forEach(function (cust) {
        aliveCust.add(cust);
        let obj = customerMeshes.get(cust);
        if (!obj) {
          obj = createCharacter({
            skin: cust.skin, shirt: cust.shirt, hair: cust.hair,
            pants: '#3a4254', bun: (Math.random() > 0.6)
          }, mats);
          scene.add(obj.root);
          customerMeshes.set(cust, obj);
        }
        const seated = (cust.state === 'waiting' || cust.state === 'eating');
        if (seated && cust.table) {
          const seatX = cust.table.x + cust.seatSide * 58;
          const seatY = cust.table.y;
          obj.root.position.set(wx(seatX), 0, wz(seatY));
          // Face inward toward the table
          obj.root.rotation.y = cust.seatSide > 0 ? -Math.PI / 2 : Math.PI / 2;
          animateCharacter(obj, 0, false, true, false, time, dt);
        } else {
          const nx = wx(cust.x), nz = wz(cust.y);
          const dx = nx - obj.root.position.x, dz = nz - obj.root.position.z;
          if (Math.abs(dx) + Math.abs(dz) > 0.002) obj.facingAngle = Math.atan2(dx, dz);
          obj.root.position.set(nx, 0, nz);
          obj.root.rotation.y = obj.facingAngle;
          animateCharacter(obj, cust.walk, true, false, false, time, dt);
        }
      });
      customerMeshes.forEach(function (obj, cust) {
        if (!aliveCust.has(cust)) { scene.remove(obj.root); customerMeshes.delete(cust); }
      });

      /* --- Sync Cash Piles --- */
      const alivePiles = new Set();
      world.piles.forEach(function (p) {
        alivePiles.add(p);
        let obj = pileMeshes.get(p);
        if (!obj) {
          obj = createCashPileMesh(mats);
          scene.add(obj);
          pileMeshes.set(p, obj);
        }
        const pop = 1 + (p.pop || 0) * 0.5;
        obj.position.set(wx(p.x), 0.06 + Math.sin(time * 5 + p.x) * 0.06, wz(p.y));
        obj.scale.setScalar(pop);
        obj.rotation.y = Math.sin(time * 1.5 + p.x) * 0.25;
      });
      pileMeshes.forEach(function (obj, p) {
        if (!alivePiles.has(p)) { scene.remove(obj); pileMeshes.delete(p); }
      });

      /* --- Sync Golden Portal --- */
      if (world.portal) {
        if (!portalObj) { portalObj = createPortalMesh(mats); scene.add(portalObj.root); }
        portalObj.root.visible = true;
        portalObj.root.position.set(wx(world.portal.x), 0, wz(world.portal.y));
        portalObj.arch.rotation.z = time * 1.4;
        portalObj.vortex.material.opacity = 0.42 + Math.sin(time * 5) * 0.16;
      } else if (portalObj) {
        portalObj.root.visible = false;
      }

      /* --- Sync 3D Particles & Flyers --- */
      let pIdx = 0;
      world.particles.forEach(function (p) {
        if (pIdx >= 120) return;
        const a = clamp(1 - p.t / p.life, 0, 1);
        const m = getPoolMesh(particlePool, pIdx++, sphereGeo, mats.plate);
        const lift = p.steam ? 1.5 + p.t * 1.8 : p.heart ? 1.6 + p.t * 1.6 : 0.8 + Math.max(0, 1 - p.t * 2) * 0.9;
        m.position.set(wx(p.x), lift, wz(p.y));
        const sc = p.steam ? (0.7 + p.t * 1.3) : p.heart ? 1.0 : clamp((p.size || 5) / 6, 0.4, 1.5) * a;
        m.scale.setScalar(Math.max(0.05, sc));
        m.material.color.set(p.heart ? '#ff4f7a' : p.steam ? '#ffffff' : (p.color || '#ffe066'));
        m.material.transparent = true;
        m.material.opacity = p.steam ? a * 0.55 : a;
      });
      world.confetti.forEach(function (cf) {
        if (pIdx >= 160) return;
        const a = clamp(1 - cf.t / cf.life, 0, 1);
        const m = getPoolMesh(particlePool, pIdx++, confettiGeo, mats.plate);
        m.position.set(wx(cf.x), 2.4 * a + 0.2, wz(cf.y));
        m.rotation.set(cf.rot, cf.rot * 0.7, cf.rot * 1.3);
        m.scale.setScalar(1);
        m.material.color.set(cf.color || '#ffd055');
        m.material.transparent = true;
        m.material.opacity = a;
      });
      for (let i = pIdx; i < particlePool.length; i++) particlePool[i].visible = false;

      let fIdx = 0;
      world.flyers.forEach(function (f) {
        if (fIdx >= 40) return;
        const t = clamp(f.t / f.dur, 0, 1);
        const fx = lerp(f.sx, f.tx, t), fy = lerp(f.sy, f.ty, t);
        const h = 1.0 + Math.sin(t * Math.PI) * 2.2;
        const m = getPoolMesh(flyerPool, fIdx++, flyerBillGeo, mats.cash);
        m.position.set(wx(fx), h, wz(fy));
        m.rotation.set(t * 4, t * 8, 0);
        m.material.color.set(f.dish ? '#ffffff' : '#55cc5c');
      });
      for (let i = fIdx; i < flyerPool.length; i++) flyerPool[i].visible = false;

      /* --- Render 3D Scene --- */
      renderer.render(scene, camera);

      /* --- Render Crisp Projected 2D UI Overlay --- */
      octx.setTransform(dpr, 0, 0, dpr, 0, 0);
      octx.clearRect(0, 0, vw, vh);

      // 1. Unlock Pad Floating Badges (Crisp vector icon + name + remaining cost)
      world.pads.forEach(function (p) {
        if (!p.visible) return;
        const pos = projectToScreen(wx(p.x), 0.55, wz(p.y));
        if (!pos.visible || pos.x < -80 || pos.x > vw + 80 || pos.y < -60 || pos.y > vh + 60) return;
        const cost = snap.padCost(p);
        const paid = Number(state.padPaid[p.id]) || 0;
        const rem = Math.max(0, Math.ceil(cost - paid));
        const afford = state.cash > 0;

        octx.save();
        octx.translate(pos.x, pos.y);
        const bw = 96, bh = 44;
        // Shadow
        octx.fillStyle = 'rgba(18,10,5,0.45)';
        octx.beginPath(); octx.roundRect(-bw / 2, -bh / 2 + 3, bw, bh, 12); octx.fill();
        // Pill background
        octx.fillStyle = afford ? 'rgba(28,58,34,0.92)' : 'rgba(42,32,26,0.88)';
        octx.beginPath(); octx.roundRect(-bw / 2, -bh / 2, bw, bh, 12); octx.fill();
        octx.strokeStyle = afford ? '#7ef08a' : 'rgba(255,220,170,0.4)';
        octx.lineWidth = 2; octx.stroke();

        // Vector icon on left
        drawPadIcon2D(octx, p, -bw / 2 + 18, 0, 12);

        // Label + Cost on right
        octx.textAlign = 'left'; octx.textBaseline = 'middle';
        octx.fillStyle = '#fff5e2'; octx.font = '800 10px system-ui, sans-serif';
        const shortLabel = p.label.replace('Expand Dining Wing', 'New Wing').replace('Espresso Machine', 'Espresso').replace('Dessert Counter', 'Desserts').replace('Hire Line Chef', 'Line Chef').replace('Hire Waiter', 'Waiter');
        octx.fillText(shortLabel, -bw / 2 + 34, -7);
        octx.fillStyle = afford ? '#9dff9e' : '#ffd27a';
        octx.font = '900 13px system-ui, sans-serif';
        octx.fillText('$' + snap.fmt(rem), -bw / 2 + 34, 9);
        octx.restore();
      });

      // 2. Customer Order Speech Bubbles (Crisp custom-drawn dish icons + patience bar)
      world.tables.forEach(function (t) {
        if (!t.unlocked || !t.customer || t.customer.state !== 'waiting') return;
        const cust = t.customer;
        const seatX = t.x + cust.seatSide * 58;
        const pos = projectToScreen(wx(seatX), 2.35, wz(t.y));
        if (!pos.visible) return;
        const bob = Math.sin(time * 4.5 + t.x) * 3;
        const bx = pos.x, by = pos.y - 16 + bob;

        octx.save();
        octx.translate(bx, by);
        // Drop shadow
        octx.fillStyle = 'rgba(20,10,5,0.38)';
        octx.beginPath(); octx.roundRect(-24, -22, 48, 44, 14); octx.fill();
        // White speech bubble
        octx.fillStyle = '#fffdf8';
        octx.beginPath(); octx.roundRect(-24, -25, 48, 44, 14); octx.fill();
        // Bubble pointer
        octx.beginPath(); octx.moveTo(-6, 18); octx.lineTo(6, 18); octx.lineTo(0, 26); octx.closePath(); octx.fill();
        // Patience ring / border color
        const pat = clamp(cust.patience / cust.maxPatience, 0, 1);
        const pCol = pat > 0.5 ? '#43c967' : pat > 0.25 ? '#f5b832' : '#e84848';
        octx.strokeStyle = pCol; octx.lineWidth = 3;
        octx.beginPath(); octx.roundRect(-24, -25, 48, 44, 14); octx.stroke();

        // Custom crisp dish vector icon
        drawDishIcon2D(octx, cust.order, 0, -5, 13);

        // Mini patience bar at bottom of bubble
        octx.fillStyle = 'rgba(0,0,0,0.14)';
        octx.fillRect(-16, 12, 32, 4);
        octx.fillStyle = pCol;
        octx.fillRect(-16, 12, 32 * pat, 4);
        octx.restore();
      });

      // 3. Portal Badge
      if (world.portal) {
        const pos = projectToScreen(wx(world.portal.x), 2.1, wz(world.portal.y));
        if (pos.visible) {
          octx.save();
          octx.translate(pos.x, pos.y + Math.sin(time * 4) * 4);
          octx.fillStyle = 'rgba(42,24,6,0.92)';
          octx.beginPath(); octx.roundRect(-64, -18, 128, 36, 18); octx.fill();
          octx.strokeStyle = '#ffd557'; octx.lineWidth = 2.5; octx.stroke();
          octx.fillStyle = '#ffe588'; octx.font = '900 12px system-ui, sans-serif';
          octx.textAlign = 'center'; octx.textBaseline = 'middle';
          octx.fillText('NEXT VENUE!', 0, 0);
          octx.restore();
        }
      }

      // 4. Floating Cash / Combo Popups
      world.floaters.forEach(function (f) {
        const a = clamp(1 - f.t / f.life, 0, 1);
        const pos = projectToScreen(wx(f.x), 2.0 + f.t * 1.4, wz(f.y));
        if (!pos.visible) return;
        octx.save();
        octx.globalAlpha = a;
        octx.font = '900 ' + Math.round((f.size || 18) * 0.9) + 'px system-ui, sans-serif';
        octx.textAlign = 'center'; octx.textBaseline = 'middle';
        octx.lineWidth = 4; octx.strokeStyle = 'rgba(26,12,4,0.85)';
        octx.strokeText(f.text, pos.x, pos.y);
        octx.fillStyle = f.color || '#ffffff';
        octx.fillText(f.text, pos.x, pos.y);
        octx.restore();
      });

      // 5. Fever Mode subtle golden edge glow / Daily Rush amber frame
      if (fever) {
        const grd = octx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.35, vw / 2, vh / 2, Math.max(vw, vh) * 0.72);
        grd.addColorStop(0, 'rgba(255,180,60,0)');
        grd.addColorStop(1, 'rgba(255,150,40,0.22)');
        octx.fillStyle = grd;
        octx.fillRect(0, 0, vw, vh);
      } else if (world.daily) {
        octx.strokeStyle = 'rgba(255,205,90,0.45)';
        octx.lineWidth = 6;
        octx.strokeRect(3, 3, vw - 6, vh - 6);
      }

      // 6. Floating Translucent Thumbstick
      const inp = snap.input;
      if (inp && inp.active) {
        octx.save();
        octx.globalAlpha = 0.28; octx.fillStyle = '#ffffff';
        octx.beginPath(); octx.arc(inp.ox, inp.oy, snap.joyR, 0, Math.PI * 2); octx.fill();
        octx.globalAlpha = 0.65; octx.strokeStyle = '#fff5dc'; octx.lineWidth = 2.5; octx.stroke();
        octx.globalAlpha = 0.85; octx.fillStyle = '#ffe59c';
        octx.beginPath(); octx.arc(inp.ox + inp.dx * snap.joyR, inp.oy + inp.dy * snap.joyR, 24, 0, Math.PI * 2); octx.fill();
        octx.restore();
      }
    }

    return {
      resize: resize,
      render: renderFrame,
      isWebGL: function () { return !!renderer.getContext(); },
      renderer: renderer,
      scene: scene,
      camera: camera
    };
  }

  window.Bistro3D = { create: createBistro3D };
})();
