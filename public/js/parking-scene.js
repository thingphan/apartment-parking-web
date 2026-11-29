// 김명관 / 60220889 — 아이소메트릭 주차 장면: 카메라 · 조명 · 차량 선택 · 번호판 라벨
import * as THREE from '/vendor/three/three.module.js';
import { AISLE_Z, MAIN_ROW_Z, OWN_COLOR, SLOT_WIDTH, layoutBackground, layoutScene } from './scene-layout.js';
import { PALETTES, buildEnvironment, createMaterials, createShadowFactory } from './scene-props.js';
import { createCarFactory } from './scene-cars.js';

// 카메라가 장면을 바라보는 방향 — 오른쪽 아래가 +X, 왼쪽 아래가 +Z가 되는 아이소메트릭 시점
const VIEW_DIRECTION = new THREE.Vector3(1, 1.04, 1).normalize();
const CAMERA_DISTANCE = 90;

const easeOut = (t) => 1 - (1 - t) ** 3;
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createParkingScene(container, labelLayer, onSelect, { getInsets, dark = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;   // 색을 보정하지 않고 선명하게
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  container.prepend(canvas);

  const camera = new THREE.OrthographicCamera(-10, 10, 8, -8, 0.1, 300);
  camera.position.copy(VIEW_DIRECTION).multiplyScalar(CAMERA_DISTANCE);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();

  let scene = null, material = null, carFactory = null, shadow = null;
  let theme = dark ? 'night' : 'day';
  let data = { mode: 'clear', cars: [] };
  let items = [];            // { info, group, label, selectRing }
  let selectedKey = '';
  let view = null;           // 현재 카메라 틀 { cx, cy, ppu }
  let tween = null;
  let width = 0, height = 0, framePending = false, disposed = false, introDone = false;

  // ── 장면 구성 ─────────────────────────────────────
  function disposeScene() {
    if (!scene) return;
    scene.traverse((object) => {
      object.geometry?.dispose();
      for (const mat of [object.material].flat().filter(Boolean)) {
        mat.map?.dispose();
        mat.dispose();
      }
    });
    scene = null;
  }

  function buildScene() {
    disposeScene();
    const colors = PALETTES[theme];
    scene = new THREE.Scene();
    scene.background = new THREE.Color(colors.lawn);
    // 위(햇빛)·앞·옆면의 밝기가 달라 평면 색만으로 입체감이 생김
    scene.add(new THREE.AmbientLight(colors.ambientColor, colors.ambient));
    const sun = new THREE.DirectionalLight(colors.sunColor, colors.sun);
    sun.position.set(2, 8, 5);
    scene.add(sun);
    material = createMaterials();
    shadow = createShadowFactory(colors.shadow);
    carFactory = createCarFactory(material, shadow);
    buildEnvironment(scene, theme, material, shadow);
  }

  function groundRing(w, d, thickness, color, opacity = 1) {
    const rounded = (shapeWidth, depth, radius, Class) => {
      const shape = new Class();
      const x = -shapeWidth / 2, y = -depth / 2;
      shape.moveTo(x + radius, y);
      shape.lineTo(x + shapeWidth - radius, y);
      shape.quadraticCurveTo(x + shapeWidth, y, x + shapeWidth, y + radius);
      shape.lineTo(x + shapeWidth, y + depth - radius);
      shape.quadraticCurveTo(x + shapeWidth, y + depth, x + shapeWidth - radius, y + depth);
      shape.lineTo(x + radius, y + depth);
      shape.quadraticCurveTo(x, y + depth, x, y + depth - radius);
      shape.lineTo(x, y + radius);
      shape.quadraticCurveTo(x, y, x + radius, y);
      return shape;
    };
    const outer = rounded(w, d, 0.7, THREE.Shape);
    outer.holes.push(rounded(w - thickness * 2, d - thickness * 2, 0.55, THREE.Path));
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(outer, 8),
      new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.07;
    mesh.userData.dynamic = true;
    return mesh;
  }

  // 출차가 막힌 구간 — 막힌 칸 앞 통로를 주황색 빗금으로 표시
  function blockedZone(slot) {
    const canvasElement = document.createElement('canvas');
    canvasElement.width = canvasElement.height = 128;
    const context = canvasElement.getContext('2d');
    context.fillStyle = 'rgba(255,170,40,0.20)';
    context.fillRect(0, 0, 128, 128);
    context.strokeStyle = 'rgba(255,176,46,0.85)';
    context.lineWidth = 12;
    for (let offset = -128; offset < 256; offset += 32) {
      context.beginPath();
      context.moveTo(offset, 128);
      context.lineTo(offset + 128, 0);
      context.stroke();
    }
    const texture = new THREE.CanvasTexture(canvasElement);
    texture.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.5),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(slot * SLOT_WIDTH, 0.05, MAIN_ROW_Z + 3.45);
    mesh.userData.dynamic = true;
    return mesh;
  }

  function makeLabel(info) {
    const label = document.createElement('button');
    label.type = 'button';
    label.className = `car-tag tone-${info.status?.tone ?? 'plain'}`;
    label.dataset.carKey = info.key;
    const top = document.createElement('span');
    top.className = 'car-tag-plate';
    if (info.own) {
      const mine = document.createElement('em');
      mine.textContent = '내 차';
      top.append(mine);
    }
    const plateText = document.createElement('b');
    plateText.textContent = info.plate;
    top.append(plateText);
    label.append(top);
    if (info.status?.text) {
      const state = document.createElement('span');
      state.className = 'car-tag-state';
      state.textContent = info.status.text;
      label.append(state);
    }
    label.setAttribute('aria-label', `${info.own ? '내 차' : '상대 차량'} ${info.plate} ${info.status?.text ?? ''} 정보 보기`);
    label.addEventListener('click', () => onSelect(info.source ?? info));
    return label;
  }

  function buildCars() {
    for (const item of items) item.label.remove();
    items = [];
    // 장식 · 막힘 표시 · 차량을 매번 새로 만드는 대신 배경은 그대로 두고 이 묶음만 교체
    const previous = scene.getObjectByName('cars');
    if (previous) {
      previous.traverse((object) => {
        object.geometry?.dispose();
        // 그림자·차량 재질은 공유하므로 두고, 매번 새로 만든 표시(테두리·막힘 구간)만 정리
        if (object.userData.dynamic) {
          object.material.map?.dispose();
          object.material.dispose();
        }
      });
      scene.remove(previous);
    }
    const layer = new THREE.Group();
    layer.name = 'cars';
    scene.add(layer);

    const layout = layoutScene(data.mode, data.cars);
    for (const slot of layout.blockedSlots) layer.add(blockedZone(slot));

    for (const decor of layoutBackground(layout.cars.filter((c) => c.angle === 0).map((c) => c.slot))) {
      const car = carFactory(decor);
      car.position.set(decor.x, 0, decor.z);
      car.rotation.y = decor.angle;
      layer.add(car);
    }

    for (const info of layout.cars) {
      const group = carFactory(info);
      group.position.set(info.x, 0, info.z);
      group.rotation.y = info.angle;
      group.userData.info = info.source ?? info;
      group.userData.key = info.key;
      // 내 차 바닥의 초록 테두리
      if (info.own) {
        const own = groundRing(2.9, 5.4, 0.16, OWN_COLOR);
        group.add(own);
      }
      const selectRing = groundRing(3.3, 5.8, 0.14, theme === 'night' ? '#ffe08a' : '#ffffff', 0.95);
      selectRing.position.y = 0.08;
      selectRing.visible = false;
      group.add(selectRing);
      layer.add(group);
      const label = makeLabel(info);
      labelLayer.append(label);
      items.push({ info, group, label, selectRing });
    }
    highlight();
  }

  function highlight() {
    // 좁은 화면에서 차가 많으면, 선택했거나 처리할 일이 있는 차만 상태까지 보여 라벨 겹침을 줄임
    const crowded = container.clientWidth < 700 && items.length > 3;
    for (const item of items) {
      const active = item.info.key === selectedKey;
      item.selectRing.visible = active;
      item.label.setAttribute('aria-pressed', String(active));
      const urgent = ['warn', 'danger', 'primary'].includes(item.info.status?.tone);
      item.label.classList.toggle('compact', crowded && !active && !urgent && !item.info.own);
    }
  }

  // ── 카메라 틀 계산 ───────────────────────────────
  const cameraSpace = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse);

  // 헤더 · 패널 · 하단 시트를 뺀 "안전 영역" 안에 대상 차량들이 들어오도록 확대율과 중심을 정함
  function targetView() {
    const insets = { top: 0, right: 0, bottom: 0, left: 0, ...getInsets?.() };
    const safeWidth = Math.max(width - insets.left - insets.right, 120);
    const safeHeight = Math.max(height - insets.top - insets.bottom, 120);
    const points = [];
    const focus = items.length ? items.map((item) => item.group.position) : [new THREE.Vector3(0, 0, MAIN_ROW_Z)];
    for (const position of focus) {
      for (const [dx, dz] of [[-2.2, -2.9], [2.2, -2.9], [-2.2, 2.9], [2.2, 2.9]]) {
        points.push(cameraSpace(position.x + dx, 0, position.z + dz));
        points.push(cameraSpace(position.x + dx * 0.6, 3.2, position.z + dz * 0.6));   // 차 위의 라벨 공간
      }
    }
    // 통로까지 약간 보여 상황이 이해되도록 함
    points.push(cameraSpace(focus[0].x, 0, AISLE_Z + 2.4));
    const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    let cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    let ppu;

    if (width > 960) {
      // 넓은 화면: 이중주차로 얽힌 차들(막은 차와 막힌 차)의 한가운데를 남은 영역의 중심에 둠
      if (items.length) {
        const cars = items.map((item) => cameraSpace(item.group.position.x, 1.0, item.group.position.z));
        const middle = (values) => (Math.min(...values) + Math.max(...values)) / 2;
        cx = middle(cars.map((p) => p.x));
        cy = middle(cars.map((p) => p.y));
      }
      // 그 중심을 기준으로 가장 먼 지점(라벨 포함)까지 들어오는 확대율
      ppu = Math.min(safeWidth / (Math.max(maxX - cx, cx - minX) * 2), safeHeight / (Math.max(maxY - cy, cy - minY) * 2)) * 0.96;
    } else {
      ppu = Math.min(safeWidth / (maxX - minX), safeHeight / (maxY - minY)) * 0.96;
    }
    // 차만 크게 확대하지 않고 나무·아파트가 함께 보이도록 최대 확대율을 제한
    ppu = Math.min(Math.max(ppu, width < 700 ? 20 : 26), width < 700 ? 37 : 42);

    const selected = items.find((item) => item.info.key === selectedKey);
    if (width <= 960 && selected && items.length > 2) {
      const point = cameraSpace(selected.group.position.x, 0.8, selected.group.position.z);
      cx += (point.x - cx) * 0.22;
      cy += (point.y - cy) * 0.22;
    }
    const safeCenterX = insets.left + safeWidth / 2;
    const safeCenterY = insets.top + safeHeight / 2;
    return { cx, cy, ppu, safeCenterX, safeCenterY };
  }

  function applyView(next) {
    view = next;
    camera.left = next.cx - next.safeCenterX / next.ppu;
    camera.right = camera.left + width / next.ppu;
    camera.top = next.cy + next.safeCenterY / next.ppu;
    camera.bottom = camera.top - height / next.ppu;
    camera.updateProjectionMatrix();
  }

  function moveView(to, duration) {
    if (!view || reducedMotion() || duration === 0) {
      tween = null;
      applyView(to);
      requestRender();
      return;
    }
    tween = { from: { ...view }, to, start: performance.now(), duration };
    requestRender();
  }

  function refit({ animate = true } = {}) {
    width = container.clientWidth;
    height = container.clientHeight;
    if (!width || !height || !scene) return;
    renderer.setSize(width, height, false);
    highlight();
    moveView(targetView(), animate ? 520 : 0);
  }

  // ── 그리기 — 움직임이 있을 때만 다시 그림 ─────────────
  function placeLabels() {
    for (const { group, label, info } of items) {
      const point = new THREE.Vector3(group.position.x, info.type === 'van' ? 3.0 : 2.6, group.position.z).project(camera);
      const x = (point.x * 0.5 + 0.5) * width;
      // 차가 화면 안에 있는데 라벨이 가장자리를 넘으면 안쪽으로 당기고, 꼬리표는 차를 계속 가리키게 함
      const half = label.offsetWidth / 2;
      const inside = x >= 0 && x <= width ? Math.min(Math.max(x, half + 4), width - half - 4) : x;
      label.style.setProperty('--tail', `${Math.max(-half + 12, Math.min(half - 12, x - inside))}px`);
      label.style.transform = `translate(-50%, -100%) translate(${inside}px, ${(-point.y * 0.5 + 0.5) * height}px)`;
    }
  }
  function render(now) {
    framePending = false;
    if (disposed || !scene || document.hidden) return;
    if (tween) {
      const t = Math.min(1, (now - tween.start) / tween.duration);
      const mix = (a, b) => a + (b - a) * easeOut(t);
      applyView({
        cx: mix(tween.from.cx, tween.to.cx), cy: mix(tween.from.cy, tween.to.cy), ppu: mix(tween.from.ppu, tween.to.ppu),
        safeCenterX: mix(tween.from.safeCenterX, tween.to.safeCenterX), safeCenterY: mix(tween.from.safeCenterY, tween.to.safeCenterY),
      });
      if (t >= 1) tween = null;
    }
    renderer.render(scene, camera);
    placeLabels();
    if (tween) requestRender();
  }
  function requestRender() {
    if (!framePending && !disposed) {
      framePending = true;
      requestAnimationFrame(render);
    }
  }

  // ── 차량 누르기 ──────────────────────────────────
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pressed = null;
  const pickAt = (event) => {
    const rect = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(items.map((item) => item.group), true)[0];
    let object = hit?.object;
    while (object && !object.userData.info) object = object.parent;
    return object?.userData.info ?? null;
  };
  canvas.addEventListener('pointerdown', (event) => { pressed = [event.clientX, event.clientY]; });
  canvas.addEventListener('pointerup', (event) => {
    if (!pressed || Math.hypot(event.clientX - pressed[0], event.clientY - pressed[1]) > 9) return;
    pressed = null;
    const info = pickAt(event);
    if (info) onSelect(info);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') canvas.style.cursor = pickAt(event) ? 'pointer' : 'default';
  });
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    canvas.hidden = true;
    labelLayer.hidden = true;
    container.dispatchEvent(new Event('scene-unavailable'));
  });

  const observer = new ResizeObserver(() => refit({ animate: false }));
  observer.observe(container);
  const visibility = () => { if (!document.hidden) requestRender(); };
  document.addEventListener('visibilitychange', visibility);

  buildScene();

  return {
    /** payload: { mode, cars: [{ key, plate, own, kind, status, source }] } */
    setScene(payload, key) {
      const signature = JSON.stringify(payload.cars.map((c) => [c.key, c.status, c.plate, c.own, c.kind]));
      const changed = signature !== data.signature || payload.mode !== data.mode;
      const structureChanged = payload.cars.map((c) => c.key).join() !== data.cars.map((c) => c.key).join();
      data = { ...payload, signature };
      selectedKey = key;
      if (changed) buildCars();
      else highlight();
      if (!introDone) {
        introDone = true;
        refit({ animate: false });
        if (view && !reducedMotion()) {
          const goal = { ...view };
          applyView({ ...goal, ppu: goal.ppu * 0.8 });
          moveView(goal, 900);   // 처음 들어오면 내 차 쪽으로 살짝 다가감
        }
      } else if (structureChanged) refit();
      else requestRender();
    },
    select(key) {
      selectedKey = key;
      highlight();
      if (view) moveView(targetView(), 420);
    },
    refit,
    setTheme(isDark) {
      const next = isDark ? 'night' : 'day';
      if (next === theme) return;
      theme = next;
      for (const item of items) item.label.remove();
      items = [];
      buildScene();
      buildCars();
      requestRender();
    },
    // 이동 완료 — 차가 통로를 따라 오른쪽으로 빠져나감
    depart(key) {
      const item = items.find((candidate) => candidate.info.key === key);
      if (!item || reducedMotion()) return Promise.resolve();
      item.label.hidden = true;
      const start = performance.now();
      const from = item.group.position.x;
      return new Promise((resolve) => {
        const step = (now) => {
          const t = Math.min(1, (now - start) / 900);
          item.group.position.x = from + t * t * 26;
          renderer.render(scene, camera);
          if (t < 1 && !disposed) requestAnimationFrame(step);
          else resolve();
        };
        requestAnimationFrame(step);
      });
    },
    dispose() {
      disposed = true;
      observer.disconnect();
      document.removeEventListener('visibilitychange', visibility);
      disposeScene();
      renderer.dispose();
    },
  };
}
