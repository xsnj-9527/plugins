/* UI Studio · theme-toon · toon-scene.js
   A reusable cel-shading kit for three.js. The STYLE is fixed; the SUBJECT is yours.
   - MeshToonMaterial + 2-step gradient map: lit band + ONE hard shadow band
   - inverted-hull outlines in warm charcoal #3B3A38; width per object (near/important = thicker)
   - flat blob contact shadows, flat single-colour background, no textures, no post effects
   - the pinned section's scroll progress turns the stage; idle drift; drag to nudge

   Usage:
     <section data-toon-pin><div class="stage"><canvas id="toon" data-toon-preset="object"></canvas></div></section>
     <script type="module" src="toon-scene.js"></script>
   Variant (data-toon-variant): "clean" (default: Abeto-style thick charcoal hull outlines, 2 bands)
     or "sketch" (optional hand-drawn finish via vendored three-anime-style: 3 bands, pen contours,
     brush-painted scenery, light grain). Needs three r186.
   Presets (data-toon-preset): "object" (one hero thing on a turntable, default),
     "diorama" (a small block of world: room, street corner, desk, garden), "planet" (tiny world).
   Your own subject: import { createToonStage } from './toon-scene.js' and build with kit.mesh / kit.blob,
     or load a glTF and call kit.toonify(gltf.scene). Needs an importmap for "three" and "three/addons/". */
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const C = {
  sky: 0x66C2BC, ground: 0xAAB5A8, grass: 0x88968A, pale: 0xC5CCC1, paper: 0xE3E8DC,
  wall: 0xE3E8DC, wall2: 0xC8BEB3, red: 0xBE4630, teal: 0x66C2BC, yellow: 0xF2C244,
  leaf: 0x6E9A57, wood: 0x8A6A4E, white: 0xF7F6F1, line: 0x3B3A38
};

export function createToonStage(canvas, { background = C.sky, fit = 4.4, tilt = [0.35, -0.15], turn = Math.PI * 1.5, variant = 'clean' } = {}) {
  const sketch = variant === 'sketch';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let gl;
  try { gl = canvas.getContext('webgl2') || canvas.getContext('webgl'); } catch (e) {}
  if (!gl) { document.documentElement.classList.add('no-webgl'); return null; }

  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(background);          // flat: no gradient, no HDRI
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
  scene.add(new THREE.AmbientLight(0xffffff, 1.25));       // flat ambient + ONE directional step
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-4, 6, 5); scene.add(sun);

  const ramp = new THREE.DataTexture(new Uint8Array([120, 120, 120, 255, 255, 255, 255, 255]), 2, 1);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
  const mats = {};
  const toon = hex => mats[hex] ||= new THREE.MeshToonMaterial({ color: hex, gradientMap: ramp });
  const outlineMat = w => new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { w: { value: w }, col: { value: new THREE.Color(C.line) } },
    vertexShader: `uniform float w; void main(){ vec3 p = position + normal * w; gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.); }`,
    fragmentShader: `uniform vec3 col; void main(){ gl_FragColor = vec4(col,1.); }`
  });
  const hullGeo = g => { const h = g.clone(); for (const k of Object.keys(h.attributes)) if (k !== 'position') h.deleteAttribute(k); const m = mergeVertices(h); m.computeVertexNormals(); return m; };

  const kit = {
    THREE, scene, camera, C,
    root: new THREE.Group(), fit, renderer, variant, composer: null,
    /** flat-shaded mesh + charcoal outline. w: outline width in world units (0 = none) */
    mesh(geo, hex, w = 0.035) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(geo, toon(hex)));
      if (w > 0 && !sketch) g.add(new THREE.Mesh(hullGeo(geo), outlineMat(w)));
      return g;
    },
    /** flat oval contact shadow, lying on y=0 of its parent */
    blob(r, hex = C.grass, sy = 1) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(r, 28), new THREE.MeshBasicMaterial({ color: hex }));
      m.rotation.x = -Math.PI / 2; m.scale.y = sy; m.position.y = 0.01; return m;
    },
    /** convert any loaded model (glTF etc.) to the toon look: keeps base colours, drops textures, adds outlines */
    toonify(obj, w = 0.03) {
      const list = []; obj.traverse(o => o.isMesh && list.push(o));
      list.forEach(o => {
        const hex = o.material?.color ? o.material.color.getHex() : C.pale;
        o.material = toon(hex);
        if (w > 0 && !sketch) { const h = new THREE.Mesh(hullGeo(o.geometry), outlineMat(w)); o.add(h); }
      });
      return obj;
    }
  };
  scene.add(kit.root);

  // scroll + drag input
  const pin = canvas.closest('[data-toon-pin]');
  let progress = 0, shown = 0, drag = 0, dragV = 0, down = null;
  const onScroll = () => {
    if (!pin) return;
    const r = pin.getBoundingClientRect();
    progress = THREE.MathUtils.clamp(-r.top / Math.max(1, r.height - innerHeight), 0, 1);
    document.documentElement.style.setProperty('--toon-p', progress.toFixed(3));
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  canvas.addEventListener('pointerdown', e => { down = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (down !== null) { dragV = (e.clientX - down) * 0.006; down = e.clientX; } });
  canvas.addEventListener('pointerup', () => { down = null; });

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false); kit.composer?.setSize(w, h); camera.aspect = w / h;
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const f = kit.fit; camera.position.set(0, f * 0.35, Math.max(f / t, (f * 0.95) / (t * camera.aspect)));   // fits any aspect, phones included
    camera.lookAt(0, 0.3, 0);
    camera.updateProjectionMatrix();
  }
  kit.resize = resize; new ResizeObserver(resize).observe(canvas); resize();

  const clock = new THREE.Timer(); clock.connect?.(document);
  kit.onFrame = null;   // optional per-frame hook (dt, progress)
  renderer.setAnimationLoop(() => {
    clock.update(); const dt = Math.min(clock.getDelta(), 0.05); const elapsed = clock.getElapsed();
    shown += (progress - shown) * (reduce ? 1 : 0.08);      // soft follow, never snaps
    drag += dragV; dragV *= 0.9;
    kit.root.rotation.y = (reduce ? 0 : elapsed * 0.05) + shown * turn + drag;
    kit.root.rotation.x = tilt[0] + shown * tilt[1];
    kit.onFrame && kit.onFrame(reduce ? 0 : dt, shown);
    kit.composer ? kit.composer.render(dt) : renderer.render(scene, camera);
  });
  document.documentElement.classList.add('webgl-ready');
  return kit;
}

/* ---------- optional sketch finish (three-anime-style, MIT, vendored) ----------
   Call AFTER the subject is built. Mark scenery meshes (ground, plinth, walls) with
   obj.userData.inkPaint = true to get brush-painted shading; everything else gets 3 cel bands.
   Colours stay in the toon palette: pen = warm charcoal, bands tinted toward sage, grain kept low. */
export async function enableSketch(kit, { penWidth = 2, grain = 0.12, acrylic = 0.18, brush = 0.7 } = {}) {
  const [{ applyInk, InkPass, createBrushTexture }, { EffectComposer }, { RenderPass }, { OutputPass }] = await Promise.all([
    import('./vendor/three-anime-style/index.js'),
    import('three/addons/postprocessing/EffectComposer.js'),
    import('three/addons/postprocessing/RenderPass.js'),
    import('three/addons/postprocessing/OutputPass.js'),
  ]);
  const { renderer, scene, camera, root } = kit;
  const paintSet = new Set();
  root.traverse(o => { if (o.userData.inkPaint) o.traverse(m => m.isMesh && paintSet.add(m)); });
  const ink = applyInk(root, {
    shadow: '#7f8a86', mid: '#cdd3cb', light: '#fffaf0',            // sage-tinted bands, never purple
    paint: { map: createBrushTexture(), strength: brush, scale: 0.3, select: m => paintSet.has(m) },
  });
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new InkPass(scene, camera, { penWidth, penColor: '#3B3A38', grain, acrylic, pixelRatio: renderer.getPixelRatio() }));
  composer.addPass(new OutputPass());
  kit.composer = composer; kit.ink = ink; kit.resize();
  document.documentElement.classList.add('toon-sketch');
  return kit;
}

/* ---------- presets: examples of subjects. Swap freely; the style stays. ---------- */
const box = (k, w, h, d, hex, ol) => k.mesh(new THREE.BoxGeometry(w, h, d), hex, ol);

export const presets = {
  // one hero thing on a turntable (product, mascot, gadget, book, cup...). Here: a postbox with floating letters.
  object(k) {
    const g = new THREE.Group(); k.root.add(g); g.position.y = -1.6;
    const plinth = k.mesh(new THREE.CylinderGeometry(2.4, 2.5, 0.35, 48), C.pale, 0.05); plinth.position.y = -0.18; plinth.userData.inkPaint = true; g.add(plinth);
    g.add(k.blob(1.25, C.ground, 1));
    const body = k.mesh(new THREE.CylinderGeometry(1, 1, 2.6, 40), C.red, 0.06); body.position.y = 1.3; g.add(body);
    const cap = k.mesh(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), C.red, 0.06); cap.position.y = 2.6; g.add(cap);
    const slot = box(k, 1.1, 0.16, 0.2, C.line, 0); slot.position.set(0, 2.05, 0.93); g.add(slot);
    const plate = box(k, 0.9, 0.55, 0.08, C.white, 0.03); plate.position.set(0, 1.3, 1.0); g.add(plate);
    const letters = [];
    for (let i = 0; i < 3; i++) {
      const l = box(k, 0.9, 0.6, 0.05, i === 1 ? C.yellow : C.white, 0.03);
      const a = i / 3 * Math.PI * 2; l.position.set(Math.cos(a) * 2.1, 2.6 + i * 0.4, Math.sin(a) * 2.1); l.rotation.set(0.2, -a, 0.15);
      g.add(l); letters.push([l, a, i]);
    }
    k.onFrame = (dt) => { const t = performance.now() / 1000; letters.forEach(([l, a, i]) => { l.position.y = 2.6 + i * 0.4 + Math.sin(t * 0.9 + i) * 0.12; }); };
    return { fit: 3.6 };
  },

  // a small block of world: room corner, street, desk, garden. Here: a street corner island.
  diorama(k) {
    const g = new THREE.Group(); k.root.add(g); g.position.y = -0.9;
    const ground = box(k, 5, 0.6, 5, C.ground, 0.05); ground.position.y = -0.3; ground.userData.inkPaint = true; g.add(ground);
    const road = box(k, 5.02, 0.04, 1.2, C.pale, 0); road.position.set(0, 0.02, 0.9); g.add(road);
    const house = (x, z, w, h, roof, wall) => {
      const b = box(k, w, h, 1.3, wall, 0.045); b.position.set(x, h / 2, z); g.add(b);
      const r = k.mesh(new THREE.ConeGeometry(w * 0.78, 0.7, 4), roof, 0.045); // pyramid roof
      r.rotation.y = Math.PI / 4; r.scale.z = 1.3 / w; r.position.set(x, h + 0.35, z); g.add(r);
      const door = box(k, 0.3, 0.55, 0.05, C.yellow, 0.02); door.position.set(x, 0.28, z + 0.67); g.add(door);
    };
    house(-1.4, -1.2, 1.4, 1.3, C.red, C.wall); house(0.4, -1.3, 1.2, 1.7, C.teal, C.wall2); house(1.8, -1.1, 1, 1.1, C.red, C.wall);
    [[-2, 1.9], [-0.6, 2], [1.2, 1.9], [2.1, 1.8]].forEach(([x, z], i) => {
      const t = new THREE.Group(); t.position.set(x, 0, z); g.add(t);
      t.add(k.blob(0.35));
      const tr = k.mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.5, 6), C.wood, 0.025); tr.position.y = 0.25; t.add(tr);
      const c = k.mesh(new THREE.IcosahedronGeometry(0.4 + (i % 2) * 0.1, 1), C.leaf, 0.04); c.position.y = 0.8; t.add(c);
    });
    return { fit: 3.8 };
  },

  // tiny world: props planted on a sphere
  planet(k) {
    const R = 3, up = new THREE.Vector3(0, 1, 0);
    const globe = k.mesh(new THREE.SphereGeometry(R, 48, 32), C.ground, 0.05); globe.userData.inkPaint = true; k.root.add(globe);
    const plant = (o, lat, lon) => { const n = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - lat), THREE.MathUtils.degToRad(lon)); o.position.copy(n).multiplyScalar(R); o.quaternion.setFromUnitVectors(up, n); k.root.add(o); };
    const house = (roof, wall) => { const g = new THREE.Group(); const b = box(k, 0.6, 0.5, 0.55, wall); b.position.y = 0.25; const r = k.mesh(new THREE.ConeGeometry(0.52, 0.38, 4), roof); r.position.y = 0.69; r.rotation.y = Math.PI / 4; g.add(k.blob(0.48), b, r); return g; };
    const tree = s => { const g = new THREE.Group(); const t = k.mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.35, 6), C.wood, 0.025); t.position.y = 0.17; const c = k.mesh(new THREE.IcosahedronGeometry(0.3, 1), C.leaf); c.position.y = 0.55; g.add(k.blob(0.3), t, c); g.scale.setScalar(s); return g; };
    [[62, 10, C.red], [48, 40, C.teal], [55, -30, C.red], [30, 70, C.yellow], [70, 120, C.teal], [20, 150, C.red], [40, -90, C.yellow], [10, -150, C.teal], [-10, 20, C.red], [-25, 100, C.teal]]
      .forEach(([la, lo, r], i) => plant(house(r, i % 3 ? C.wall : C.wall2), la, lo));
    for (let i = 0; i < 26; i++) plant(tree(0.7 + (i % 4) * 0.12), (i * 47) % 150 - 70, (i * 83) % 360);
    return { fit: 4.4 };
  }
};

// auto-boot when a canvas#toon is on the page
const canvas = document.getElementById('toon');
if (canvas && !canvas.dataset.toonManual) {
  const name = canvas.dataset.toonPreset || 'object';
  const variant = canvas.dataset.toonVariant || new URLSearchParams(location.search).get('variant') || 'clean';
  const kit = createToonStage(canvas, { variant });
  if (kit) {
    const o = (presets[name] || presets.object)(kit) || {}; if (o.fit) { kit.fit = o.fit; kit.resize(); }
    if (variant === 'sketch') enableSketch(kit).catch(e => console.warn('sketch finish unavailable, keeping clean bands', e));
  }
}
