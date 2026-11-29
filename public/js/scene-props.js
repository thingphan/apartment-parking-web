// 김명관 / 60220889 — 아파트 지상 주차장 배경 (바닥 · 주차선 · 나무 · 가로등 · 아파트 동) — 장식용
import * as THREE from '/vendor/three/three.module.js';
import { FRONT_ROW_Z, MAIN_ROW_Z, MAIN_SLOTS, SLOT_WIDTH, hashText } from './scene-layout.js';

// 낮 · 밤 색상표 — 다크 모드에서는 밤 장면
export const PALETTES = {
  day: {
    lawn: '#a9d374', lawnDark: '#97c562', asphalt: '#6b6f76', asphaltEdge: '#5c6067', line: '#f4f6f6',
    curb: '#dfe2df', walk: '#d9d6ce', walkLine: '#c7c3b9', trunk: '#9a6a42', leaves: ['#8dcc4f', '#77bb45', '#a6d95e'],
    pine: ['#5fae4e', '#6fbd55'], pole: '#8c98a1', lamp: '#fdf6dc', sign: '#2b74d9', wood: '#b98552',
    flowers: ['#f07b8b', '#f6c649', '#ffffff', '#c78be0'], bush: '#76b94a', stopper: '#c9ced1',
    walls: ['#f0e6d6', '#e3ebf2', '#f2ddd2'], wallSide: ['#d9cdb9', '#c9d5df', '#d9c3b7'], roof: '#b9c1c6',
    window: '#9cc3dd', windowLit: '#9cc3dd', frame: '#ffffff', accent: '#6aa6c9',
    ambient: 1.9, sun: 1.7, sunColor: '#fff6e4', ambientColor: '#ffffff', shadow: 0.26,
  },
  night: {
    lawn: '#223a2b', lawnDark: '#1c3125', asphalt: '#323842', asphaltEdge: '#272c35', line: '#a9b5bf',
    curb: '#59636a', walk: '#444c52', walkLine: '#3a4147', trunk: '#4a3a30', leaves: ['#35603a', '#2e5433', '#3d6c41'],
    pine: ['#2c5537', '#33603f'], pole: '#5b6872', lamp: '#ffe8a3', sign: '#2f62b8', wood: '#6d5340',
    flowers: ['#7c4c62', '#8b7439', '#8d94a4', '#66528b'], bush: '#2f5636', stopper: '#68717a',
    walls: ['#454a57', '#3b4657', '#4c4350'], wallSide: ['#353a46', '#2d3647', '#3b343f'], roof: '#2b323c',
    window: '#26313f', windowLit: '#ffd77e', frame: '#59636f', accent: '#3d5d78',
    ambient: 1.35, sun: 0.85, sunColor: '#a9c4ff', ambientColor: '#8fa6d4', shadow: 0.34,
  },
};

// 색마다 재질을 한 번만 만들어 공유. '#rrggbbaa'는 반투명
export function createMaterials() {
  const cache = new Map();
  return function material(color) {
    if (!cache.has(color)) {
      const alpha = color.length === 9 ? parseInt(color.slice(7), 16) / 255 : 1;
      const value = new THREE.MeshLambertMaterial({ color: color.slice(0, 7) });
      if (alpha < 1) Object.assign(value, { transparent: true, opacity: alpha, depthWrite: false });
      cache.set(color, value);
    }
    return cache.get(color);
  };
}

// 가운데가 진하고 가장자리로 옅어지는 원 — 부드러운 그림자와 가로등 빛에 사용
function radialTexture(inner, outer) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(64, 64, 6, 64, 64, 62);
  gradient.addColorStop(0, inner);
  gradient.addColorStop(1, outer);
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createShadowFactory(strength) {
  const texture = radialTexture(`rgba(12,22,18,${strength + 0.18})`, 'rgba(12,22,18,0)');
  const shared = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
  return (width, depth, y = 0.04) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), shared);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = y;
    mesh.renderOrder = 1;
    return mesh;
  };
}

export function buildEnvironment(scene, theme, material, shadow) {
  const colors = PALETTES[theme];
  const night = theme === 'night';
  const group = new THREE.Group();
  scene.add(group);

  const box = (w, h, d, x, y, z, color, target = group) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material(color));
    mesh.position.set(x, y, z);
    target.add(mesh);
    return mesh;
  };
  const flat = (w, d, x, y, z, color) => box(w, 0.04, d, x, y, z, color);
  const place = (object, x, y, z) => {
    object.position.set(x, y, z);
    group.add(object);
    return object;
  };

  // ── 바닥: 잔디 → 보도 → 아스팔트 → 연석 ───────────────
  box(220, 0.2, 180, 0, -0.2, 0, colors.lawn);
  flat(100, 2.2, 0, -0.07, -7.8, colors.walk);
  flat(100, 2.4, 0, -0.07, 14.2, colors.walk);
  for (let x = -48; x <= 48; x += 2.2) {
    flat(0.06, 2.2, x, -0.045, -7.8, colors.walkLine);
    flat(0.06, 2.4, x, -0.045, 14.2, colors.walkLine);
  }
  flat(100, 18.7, 0, -0.04, 3.1, colors.asphalt);
  box(100, 0.34, 0.45, 0, 0.1, -6.4, colors.curb);
  box(100, 0.34, 0.45, 0, 0.1, 12.6, colors.curb);

  // ── 주차선과 바퀴 멈춤턱 ─────────────────────────
  for (const slot of [...MAIN_SLOTS, MAIN_SLOTS.at(-1) + 1]) {
    const x = (slot - 0.5) * SLOT_WIDTH;
    flat(0.1, 5.6, x, 0.0, MAIN_ROW_Z, colors.line);
    flat(0.1, 5.6, x, 0.0, FRONT_ROW_Z, colors.line);
  }
  const lotWidth = (MAIN_SLOTS.length) * SLOT_WIDTH;
  flat(lotWidth, 0.1, 0, 0.0, MAIN_ROW_Z - 2.8, colors.line);
  flat(lotWidth, 0.1, 0, 0.0, FRONT_ROW_Z + 2.8, colors.line);
  for (const slot of MAIN_SLOTS) {
    box(1.7, 0.16, 0.24, slot * SLOT_WIDTH, 0.08, MAIN_ROW_Z - 2.35, colors.stopper);
    box(1.7, 0.16, 0.24, slot * SLOT_WIDTH, 0.08, FRONT_ROW_Z + 2.35, colors.stopper);
  }

  // 통로 방향 화살표
  const arrow = new THREE.Shape();
  [[-1.2, -0.12], [0.25, -0.12], [0.25, -0.42], [1.2, 0], [0.25, 0.42], [0.25, 0.12], [-1.2, 0.12]]
    .forEach(([x, y], i) => (i ? arrow.lineTo(x, y) : arrow.moveTo(x, y)));
  const arrowGeometry = new THREE.ShapeGeometry(arrow);
  for (const x of [-22, -9, 12, 25]) {
    const mesh = new THREE.Mesh(arrowGeometry, material(colors.line));
    mesh.rotation.x = -Math.PI / 2;
    place(mesh, x, 0.03, 3.9);
  }

  // ── 나무 ──────────────────────────────────────
  const roundTree = (x, z, scale = 1) => {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.7, 10), material(colors.trunk));
    trunk.position.y = 0.85;
    tree.add(trunk);
    const crown = new THREE.IcosahedronGeometry(1, 2);
    [[0, 2.75, 0, 1.15], [-0.78, 2.2, 0.15, 0.78], [0.78, 2.25, -0.1, 0.82], [0.2, 2.1, 0.6, 0.66]]
      .forEach(([dx, y, dz, r], i) => {
        const ball = new THREE.Mesh(crown, material(colors.leaves[i % 3]));
        ball.scale.setScalar(r);
        ball.position.set(dx, y, dz);
        tree.add(ball);
      });
    tree.add(shadow(3.2, 3.2));
    tree.scale.setScalar(scale);
    place(tree, x, 0, z);
  };
  const pineTree = (x, z, scale = 1) => {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.8, 8), material(colors.trunk));
    trunk.position.y = 0.4;
    tree.add(trunk);
    [[1.25, 0.95, 2.1], [1.85, 0.74, 1.7]].forEach(([y, r, height], i) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, height, 14), material(colors.pine[i]));
      cone.position.y = y + height / 2 - 0.5;
      tree.add(cone);
    });
    tree.add(shadow(2.3, 2.3));
    tree.scale.setScalar(scale);
    place(tree, x, 0, z);
  };
  const bush = (x, z, scale = 1) => {
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6, 1), material(colors.bush));
    mesh.scale.set(scale, scale * 0.72, scale);
    place(mesh, x, 0.32 * scale, z);
  };

  // 뒤쪽 잔디에 나무를 번갈아 심고, 사이사이에 낮은 수풀
  for (let i = -15; i <= 15; i++) {
    const x = i * 3.5 + ((hashText(`tx${i}`) % 10) / 10 - 0.5);
    const z = -10.2 - (hashText(`tz${i}`) % 18) / 10;
    if (Math.abs(i) % 3 === 2) pineTree(x, z, 1 + (hashText(`ps${i}`) % 4) / 10);
    else if (Math.abs(i) % 3 === 0) roundTree(x, z, 0.92 + (hashText(`rs${i}`) % 4) / 10);
    else bush(x, -9.5, 0.9);
    if (i % 2 === 0) bush(x + 1.7, -9.3, 0.55);
  }
  // 앞쪽 가장자리 — 가운데(상황이 보이는 곳)는 비워 가리지 않게 함
  for (const x of [-30, -24, -17.5, 18, 24.5, 31]) roundTree(x, 17.4 + (hashText(`f${x}`) % 10) / 10, 1);
  for (let x = -40; x <= 40; x += 2.6) bush(x, 15.9, 0.5 + (hashText(`b${x}`) % 4) / 10);

  // ── 꽃 화단 ───────────────────────────────────
  for (const [x, z] of [[-14, -9.2], [7.5, -9.1], [-27, -9.3], [20, -9.2]]) {
    box(3.6, 0.22, 1.1, x, 0.1, z, colors.curb);
    box(3.3, 0.1, 0.85, x, 0.22, z, colors.lawnDark);
    for (let i = 0; i < 18; i++) {
      const hash = hashText(`${x}-${i}`);
      const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), material(colors.flowers[hash % colors.flowers.length]));
      place(bloom, x - 1.5 + (i % 9) * 0.37, 0.38, z - 0.2 + (i > 8 ? 0.38 : 0) + (hash % 3) / 20);
    }
  }

  // ── 벤치 ──────────────────────────────────────
  for (const x of [-7.5, 15]) {
    box(2.3, 0.14, 0.62, x, 0.62, -8.2, colors.wood);
    box(2.3, 0.52, 0.12, x, 1.05, -8.5, colors.wood);
    for (const side of [-0.95, 0.95]) box(0.12, 0.6, 0.55, x + side, 0.3, -8.2, colors.pole);
  }

  // ── 낮은 울타리 ────────────────────────────────
  for (let x = -48; x <= 48; x += 1.5) box(0.1, 0.78, 0.1, x, 0.38, -13.4, colors.frame);
  for (const y of [0.36, 0.7]) box(97, 0.07, 0.07, 0, y, -13.4, colors.frame);

  // ── 가로등 — 밤에는 등과 바닥 빛이 켜짐 ───────────
  const glow = night ? radialTexture('rgba(255,221,130,0.55)', 'rgba(255,210,110,0)') : null;
  const glowMaterial = glow && new THREE.MeshBasicMaterial({
    map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const lamp = (x, z, direction) => {
    const post = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 4.4, 10), material(colors.pole));
    pole.position.y = 2.2;
    post.add(pole);
    box(0.09, 0.09, 1.0, 0, 4.38, direction * 0.45, colors.pole, post);
    box(0.5, 0.14, 0.72, 0, 4.36, direction * 1.05, colors.pole, post);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.6),
      night ? new THREE.MeshBasicMaterial({ color: colors.lamp }) : material(colors.lamp));
    bulb.position.set(0, 4.25, direction * 1.05);
    post.add(bulb);
    post.add(shadow(0.9, 0.9));
    if (night) {
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), glowMaterial);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(0, 0.09, direction * 2.2);
      pool.renderOrder = 2;
      post.add(pool);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      halo.scale.setScalar(1.9);
      halo.position.set(0, 4.2, direction * 1.05);
      post.add(halo);
    }
    place(post, x, 0, z);
  };
  for (const x of [-25, -12.4, 0.1, 12.6, 25]) lamp(x, -6.9, 1);
  for (const x of [-27, -15, 15, 27]) lamp(x, 13.2, -1);

  // ── P 표지판 ────────────────────────────────────
  const signPost = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.1, 10), material(colors.pole));
  pole.position.y = 1.55;
  signPost.add(pole);
  const signCanvas = document.createElement('canvas');
  signCanvas.width = signCanvas.height = 128;
  const sign = signCanvas.getContext('2d');
  sign.fillStyle = colors.sign;
  sign.fillRect(0, 0, 128, 128);
  sign.fillStyle = '#fff';
  sign.font = 'bold 96px Arial';
  sign.textAlign = 'center';
  sign.textBaseline = 'middle';
  sign.fillText('P', 64, 70);
  const signTexture = new THREE.CanvasTexture(signCanvas);
  signTexture.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.MeshBasicMaterial({ map: signTexture });
  const side = material(colors.sign);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 0.14), [side, side, side, side, face, side]);
  plate.position.y = 3.45;
  plate.rotation.y = Math.PI / 4;
  signPost.add(plate);
  signPost.add(shadow(1, 1));
  place(signPost, 9.6, 0, -6.9);

  // ── 아파트 동 — 창문은 캔버스에 그린 그림을 벽에 붙임 ──
  function wallTexture(base, floors, columns, seed, label) {
    const canvas = document.createElement('canvas');
    canvas.width = 64 * columns;
    canvas.height = 64 * floors;
    const context = canvas.getContext('2d');
    context.fillStyle = base;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = colors.accent;
    context.fillRect(0, 0, 14, canvas.height);
    for (let row = 0; row < floors; row++) {
      for (let column = 0; column < columns; column++) {
        const lit = night && hashText(`${seed}-${row}-${column}`) % 10 < 4;
        context.fillStyle = colors.frame;
        context.fillRect(column * 64 + 14, row * 64 + 14, 38, 34);
        context.fillStyle = lit ? colors.windowLit : colors.window;
        context.fillRect(column * 64 + 17, row * 64 + 17, 32, 28);
        context.fillStyle = colors.frame;
        context.fillRect(column * 64 + 32, row * 64 + 17, 2, 28);
        context.fillRect(column * 64 + 10, row * 64 + 49, 46, 4);
      }
    }
    if (label) {
      context.fillStyle = night ? '#dfe8f4' : '#38566b';
      context.font = 'bold 44px sans-serif';
      context.fillText(label, 24, 46);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }
  const building = (x, z, width, depth, floors, tone, label) => {
    const height = floors * 1.25;
    const front = new THREE.MeshLambertMaterial({ map: wallTexture(colors.walls[tone], floors, Math.round(width / 1.7), `${x}f`, label) });
    const side = new THREE.MeshLambertMaterial({ map: wallTexture(colors.wallSide[tone], floors, Math.round(depth / 1.7), `${x}s`) });
    if (night) {
      // 불 켜진 창문은 어두운 곳에서도 밝게 보이도록 스스로 빛나게 함
      for (const mat of [front, side]) {
        mat.emissive = new THREE.Color('#ffffff');
        mat.emissiveMap = mat.map;
        mat.emissiveIntensity = 0.22;
      }
    }
    const top = material(colors.roof);
    const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), [side, side, top, top, front, front]);
    place(body, x, height / 2, z);
    box(width + 0.35, 0.3, depth + 0.35, x, height + 0.15, z, colors.roof);
    box(width * 0.28, 0.9, depth * 0.45, x - width * 0.18, height + 0.7, z, colors.wallSide[tone]);
    box(2.4, 1.5, 0.3, x, 0.75, z + depth / 2 + 0.1, colors.accent);
    box(1.3, 1.1, 0.1, x, 0.55, z + depth / 2 + 0.28, '#33454f');
    const base = shadow(width * 1.35, depth * 1.7, 0.02);
    place(base, x, 0.02, z + 0.4);
  };
  building(-31, -18.5, 11, 6.4, 8, 1, '103동');
  building(-14.5, -19.5, 12, 6.4, 7, 0, '101동');
  building(3.5, -19.5, 11.5, 6.4, 9, 2, '102동');
  building(21, -19, 12, 6.4, 7, 0, '104동');
  building(38, -18, 10, 6.4, 8, 1, '105동');

  return group;
}
