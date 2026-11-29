// 김명관 / 60220889 — 아이소메트릭 스타일 차량 모델 (차종: 세단 · 해치백 · SUV · 승합차)
// 차량의 옆모습을 도형으로 그린 뒤 너비만큼 밀어내(Extrude) 둥근 차체를 만듦. 앞쪽이 +Z 방향.
import * as THREE from '/vendor/three/three.module.js';

const WHEEL_Z = 1.42;
const WHEEL_RADIUS = 0.46;

// [z(앞뒤), y(높이)] 목록. 아래쪽 선에는 바퀴 자리(반원)를 파냄
function bodyShape(top) {
  const shape = new THREE.Shape();
  shape.moveTo(-2.22, 0.42);
  for (const [z, y] of top) shape.lineTo(z, y);
  shape.lineTo(2.22, 0.42);
  shape.lineTo(WHEEL_Z + 0.56, 0.42);
  shape.absarc(WHEEL_Z, 0.42, 0.56, 0, Math.PI, false);
  shape.lineTo(-WHEEL_Z + 0.56, 0.42);
  shape.absarc(-WHEEL_Z, 0.42, 0.56, 0, Math.PI, false);
  shape.lineTo(-2.22, 0.42);
  return shape;
}

const polygon = (points) => {
  const shape = new THREE.Shape();
  points.forEach(([z, y], i) => (i ? shape.lineTo(z, y) : shape.moveTo(z, y)));
  shape.closePath();
  return shape;
};

// 옆모습 도형을 차 너비(width)만큼 밀어낸 뒤 X축 가운데에 맞춤
function extrude(shape, width, bevel = 0.07) {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel,
    bevelSegments: 3, curveSegments: 8, steps: 1,
  });
  geometry.rotateY(-Math.PI / 2);
  geometry.translate((width - bevel * 2) / 2, 0, 0);
  return geometry;
}

const MODELS = {
  sedan: {
    body: [[-2.3, 0.62], [-2.28, 0.96], [-2.12, 1.1], [-1.35, 1.14], [1.1, 1.14], [2.05, 0.98], [2.3, 0.8], [2.28, 0.5]],
    glass: [[-1.55, 1.1], [-0.95, 1.76], [0.4, 1.76], [1.12, 1.1]],
    roof: [[-1.02, 1.74], [0.46, 1.74], [0.34, 1.86], [-0.88, 1.86]],
    pillars: [-0.22],
  },
  hatch: {
    body: [[-2.24, 0.62], [-2.26, 1.04], [-2.1, 1.16], [1.1, 1.14], [2.0, 0.98], [2.24, 0.8], [2.22, 0.5]],
    glass: [[-2.05, 1.12], [-1.72, 1.82], [0.35, 1.82], [1.1, 1.12]],
    roof: [[-1.78, 1.8], [0.42, 1.8], [0.28, 1.93], [-1.66, 1.93]],
    pillars: [-0.35, -1.45],
  },
  suv: {
    body: [[-2.28, 0.64], [-2.3, 1.12], [-2.14, 1.26], [1.06, 1.24], [2.02, 1.1], [2.28, 0.9], [2.26, 0.5]],
    glass: [[-2.14, 1.22], [-1.92, 2.02], [0.42, 2.02], [1.08, 1.22]],
    roof: [[-1.98, 2.0], [0.5, 2.0], [0.36, 2.14], [-1.86, 2.14]],
    pillars: [-0.3, -1.4],
    rails: true,
  },
  van: {
    body: [[-2.3, 0.64], [-2.32, 1.2], [-2.18, 1.32], [1.5, 1.3], [2.2, 1.12], [2.34, 0.9], [2.3, 0.5]],
    glass: [[-2.22, 1.28], [-2.14, 2.28], [0.98, 2.28], [1.7, 1.28]],
    roof: [[-2.18, 2.26], [1.04, 2.26], [0.9, 2.42], [-2.06, 2.42]],
    pillars: [0.2, -0.95],
    rack: true,
  },
};

/**
 * create(scene helpers) — materials: color → 재질 (같은 색은 재질을 공유)
 */
export function createCarFactory(material, shadow) {
  const box = (group, w, h, d, x, y, z, color) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material(color));
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };
  const disc = (group, radius, width, x, y, z, color) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 28), material(color));
    mesh.rotation.z = Math.PI / 2;
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };
  // 앞유리 · 뒷유리 기둥처럼 비스듬한 선을 따라 놓는 얇은 막대
  const strip = (group, x, [z1, y1], [z2, y2], color, thickness = 0.1) => {
    const length = Math.hypot(z2 - z1, y2 - y1);
    const mesh = box(group, 0.07, thickness, length, x, (y1 + y2) / 2, (z1 + z2) / 2, color);
    mesh.rotation.x = -Math.atan2(y2 - y1, z2 - z1);
    return mesh;
  };

  return function car({ type = 'sedan', color = '#4a86d8' }) {
    const model = MODELS[type] ?? MODELS.sedan;
    const group = new THREE.Group();
    const paint = material(color);
    const glassColor = '#456078';

    const body = new THREE.Mesh(extrude(bodyShape(model.body), 2.08, 0.09), paint);
    group.add(body);
    // 하단 가니시
    box(group, 2.02, 0.16, 2.0, 0, 0.5, 0, '#2d3438');

    group.add(new THREE.Mesh(extrude(polygon(model.glass), 1.82, 0.04), material(glassColor)));
    group.add(new THREE.Mesh(extrude(polygon(model.roof), 1.84, 0.05), paint));

    const [rearBase, rearTop, frontTop, frontBase] = model.glass;
    for (const side of [-1, 1]) {
      const x = side * 0.925;
      strip(group, x, rearBase, rearTop, color, 0.12);
      strip(group, x, frontTop, frontBase, color, 0.1);
      for (const z of model.pillars) {
        box(group, 0.07, frontTop[1] - rearBase[1] - 0.02, 0.12, x, (frontTop[1] + rearBase[1]) / 2, z, color);
      }
      // 창 아래 몰딩, 손잡이, 문 경계선
      box(group, 0.04, 0.05, frontBase[0] - rearBase[0] - 0.1, side * 0.935, frontBase[1] + 0.02, (frontBase[0] + rearBase[0]) / 2, '#2f3a41');
      box(group, 0.03, 0.06, 0.28, side * 1.045, 0.98, 0.2, '#dfe5e8');
      box(group, 0.03, 0.06, 0.28, side * 1.045, 0.98, -0.9, '#dfe5e8');
      box(group, 0.02, 0.5, 0.035, side * 1.05, 0.82, -0.18, '#00000033');
      // 사이드 미러
      box(group, 0.24, 0.14, 0.22, side * 1.17, frontBase[1] + 0.1, frontBase[0] - 0.12, color);
      box(group, 0.12, 0.05, 0.08, side * 1.05, frontBase[1] + 0.06, frontBase[0] - 0.12, '#2f3a41');
    }
    // 앞유리 반사광
    strip(group, 0.45, [frontTop[0] + 0.12, frontTop[1] - 0.1], [frontBase[0] - 0.14, frontBase[1] + 0.14], '#9fc2da', 0.02);

    for (const side of [-1, 1]) {
      for (const z of [-WHEEL_Z, WHEEL_Z]) {
        disc(group, WHEEL_RADIUS, 0.34, side * 0.94, WHEEL_RADIUS, z, '#252a2e');
        disc(group, 0.28, 0.36, side * 0.95, WHEEL_RADIUS, z, '#d9dee2');
        disc(group, 0.1, 0.38, side * 0.955, WHEEL_RADIUS, z, '#7d878e');
      }
    }

    const front = type === 'van' ? 2.38 : 2.33;
    const rear = type === 'van' ? -2.38 : -2.33;
    for (const side of [-1, 1]) {
      box(group, 0.46, 0.17, 0.08, side * 0.66, 0.84, front - 0.03, '#fff6d8');
      box(group, 0.42, 0.16, 0.08, side * 0.68, 0.9, rear + 0.03, '#e0463f');
    }
    box(group, 0.72, 0.16, 0.06, 0, 0.68, front - 0.02, '#262d31');
    box(group, 1.9, 0.18, 0.12, 0, 0.52, front - 0.08, '#d3d8db');
    box(group, 1.9, 0.18, 0.12, 0, 0.54, rear + 0.08, '#d3d8db');
    box(group, 0.56, 0.17, 0.04, 0, 0.55, front + 0.0, '#ffffff');
    box(group, 0.56, 0.17, 0.04, 0, 0.78, rear - 0.0, '#ffffff');

    if (model.rails) {
      for (const side of [-1, 1]) box(group, 0.08, 0.07, 2.0, side * 0.68, model.roof[2][1] + 0.1, -0.75, '#3a4247');
    }
    if (model.rack) {
      for (const side of [-1, 1]) box(group, 0.08, 0.08, 2.9, side * 0.7, model.roof[2][1] + 0.12, -0.6, '#2f363a');
      for (const z of [-1.7, -0.9, -0.1, 0.6]) box(group, 1.5, 0.06, 0.08, 0, model.roof[2][1] + 0.2, z, '#2f363a');
    }

    group.add(shadow(3.3, 5.6));
    return group;
  };
}
