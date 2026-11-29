// 김명관 / 60220889 — 홈 주차 상황판: 서버 데이터 → 장면과 선택한 차량 패널
// 서버에 실제 주차 좌표가 없으므로, 등록된 "누가 누구를 막았는지"를 장면으로 보여 줌
async function initParkingHome(user) {
  const panel = $('#parkingPanel');
  const stage = $('#parkingStage');
  const hudTop = $('#hudTop');
  let cases = [], mode = 'blocked', currentKey = '', selected = '', scene = null;
  let refreshVersion = 0, selectionVersion = 0, panelSignature = '';
  let activeCase = null, sceneCars = [], initialized = false, importStarted = false, dirty = false;
  let userVehicles = [];
  const requestUI = ParkingRequestUI.create({ onChange: async () => { dirty = false; await refresh(); } });

  panel.addEventListener('input', () => { dirty = true; });
  stage.addEventListener('scene-unavailable', showFallback);
  $('#toggleParkingList').addEventListener('click', () => {
    const list = $('#parkingCarList');
    list.hidden = !list.hidden;
    $('#toggleParkingList').setAttribute('aria-expanded', String(!list.hidden));
  });
  // 낮·밤은 화면 테마를 따라감
  window.addEventListener('themechange', (event) => scene?.setTheme(event.detail.dark));

  function showFallback() {
    stage.classList.add('unavailable');
    $('#sceneLoading').hidden = false;
    $('#sceneLoading').textContent = '';
    $('#parkingCarList').hidden = false;
    $('#toggleParkingList').setAttribute('aria-expanded', 'true');
  }

  // ── 화면에서 패널·메뉴가 차지하는 영역 — 장면이 차량을 가려지지 않는 곳에 맞춤 ──
  function insets() {
    const mobile = window.matchMedia('(max-width: 960px)').matches;
    const header = $('#appHeader').getBoundingClientRect();
    const top = hudTop.getBoundingClientRect();
    const sheet = panel.getBoundingClientRect();
    if (mobile) {
      const chips = $('#hudSummary').getBoundingClientRect();
      return { top: Math.max(chips.bottom, top.bottom) + 4, left: 6, right: 6, bottom: window.innerHeight - sheet.top + 54 };
    }
    return { top: header.bottom + 16, left: 40, right: window.innerWidth - sheet.left + 20, bottom: 96 };
  }

  function syncLayoutVariables() {
    const root = $('.home-stage');
    root.style.setProperty('--hud-top-bottom', `${hudTop.getBoundingClientRect().bottom}px`);
    root.style.setProperty('--sheet-top', `${window.innerHeight - panel.getBoundingClientRect().top}px`);
  }
  const layoutObserver = new ResizeObserver(() => { syncLayoutVariables(); scene?.refit(); });
  layoutObserver.observe(panel);
  layoutObserver.observe(hudTop);

  // ── 라벨 · 상태 표시 ────────────────────────────
  function title(item) {
    return item.mode === 'blocked'
      ? `내 차 ${item.own.plate} · 앞차 ${item.dp.vehicle.plate}`
      : `${item.own.plate} · ${item.targets.length}대 앞에 주차`;
  }
  // 먼저 처리해야 하는 상황이 위로 — 응답할 요청 > 지연 > 그 밖
  function urgency(item) {
    const needsAnswer = item.targets.some((t) => (item.mode === 'parker' && t.moveRequests[0]?.status === 'PENDING')
      || (item.mode === 'blocked' && t.moveRequests[0]?.status === 'PROPOSED'));
    if (needsAnswer) return 2;
    return isOverdue(item.dp) ? 1 : 0;
  }
  const current = () => cases.find((c) => c.key === currentKey);

  function carStatus(car, item) {
    if (!item) return { text: '이중주차 없음', tone: 'ok' };
    const latest = car.target?.moveRequests[0];
    const overdue = isOverdue(item.dp);
    const schedule = { text: `${fmtWhen(item.dp.expectedMoveAt)} 이동 예정`, tone: 'plain' };
    if (item.mode === 'blocked') {
      if (car.kind === 'target') return { text: '출차 막힘', tone: 'warn' };
      if (overdue) return { text: '예정 시각 지남', tone: 'danger' };
      if (latest?.status === 'PROPOSED') return { text: '새 시각 제안 도착', tone: 'primary' };
      if (latest?.status === 'PENDING') return { text: '요청 보냄 · 응답 대기', tone: 'primary' };
      return schedule;
    }
    if (car.kind === 'parker-own') return overdue ? { text: '예정 시각 지남', tone: 'danger' } : schedule;
    if (latest?.status === 'PENDING') return { text: '응답 필요', tone: 'warn' };
    if (latest?.status === 'PROPOSED') return { text: '제안 보냄', tone: 'primary' };
    if (latest?.status === 'ACCEPTED' || latest?.status === 'AGREED') return { text: '시각 합의됨', tone: 'ok' };
    return { text: '출차 대기', tone: 'plain' };
  }

  function sceneData() {
    return {
      mode: activeCase?.mode ?? 'clear',
      cars: sceneCars.map((car) => ({
        key: car.key, plate: car.plate, own: car.own, kind: car.kind, status: carStatus(car, activeCase), source: car,
      })),
    };
  }
  const updateScene = () => scene?.setScene(sceneData(), selected);

  function drawControls() {
    $('#parkingModes').replaceChildren(...[['blocked', '내 차가 막힘'], ['parker', '내가 막음']].map(([key, label]) => {
      const count = cases.filter((c) => c.mode === key).length;
      return h('button', {
        type: 'button', class: mode === key ? 'active' : '', 'aria-pressed': String(mode === key),
        onclick: () => { mode = key; currentKey = cases.find((c) => c.mode === mode)?.key ?? ''; dirty = false; render(); },
      }, label, h('span', {}, String(count)));
    }));
    const available = cases.filter((c) => c.mode === mode);
    const select = h('select', {
      class: 'input', 'aria-label': '표시할 이중주차 선택',
      onchange: (event) => { currentKey = event.target.value; dirty = false; render(); },
    }, available.map((c) => h('option', { value: c.key }, title(c))));
    select.value = currentKey;
    $('#parkingCases').replaceChildren(...(available.length > 1 ? [select] : []));
  }

  // ── 차량 선택 ───────────────────────────────
  function chooseCar(car, open = true) {
    ++selectionVersion;
    selected = car.key;
    dirty = false;
    panelSignature = '';
    if (open) panel.classList.add('expanded');
    scene?.select(selected);
    document.querySelectorAll('[data-car-key]').forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.carKey === selected)));
    if (car.kind === 'parker-own') renderOwn(current());
    else if (car.kind === 'clear') renderEmpty();
    else loadTarget(car.targetId);
  }

  // ── 패널 ─────────────────────────────────
  function shell(label, vehicle, item, actionLabel = '시간 조율') {
    panel.setAttribute('aria-busy', 'false');
    const toggle = h('button', {
      type: 'button', class: 'parking-panel-toggle', 'aria-expanded': String(panel.classList.contains('expanded')),
    }, panel.classList.contains('expanded') ? '접기' : actionLabel);
    toggle.addEventListener('click', () => {
      const expanded = panel.classList.toggle('expanded');
      toggle.setAttribute('aria-expanded', String(expanded));
      toggle.textContent = expanded ? '접기' : actionLabel;
    });
    return h('div', { class: 'parking-panel-summary' },
      h('div', { class: 'parking-panel-heading' }, h('span', { class: 'stat-label' }, label), toggle),
      h('h3', {}, plate(vehicle.plate, 'lg')),
      item ? h('div', { class: 'parking-schedule' },
        h('span', {}, `${fmtWhen(item.dp.expectedMoveAt)} 이동 예정`),
        h('strong', { class: isOverdue(item.dp) ? 'overdue-note' : '', 'data-countdown': item.dp.expectedMoveAt }, moveCountdown(item.dp.expectedMoveAt))) : null,
      item?.dp.locationMemo ? h('p', { class: 'parking-location' }, icon('pin', 15), item.dp.locationMemo) : null);
  }

  function renderEmpty() {
    const noCars = !userVehicles.length;
    panel.classList.remove('expanded');
    if (user.role === 'ADMIN' && noCars) {
      panel.replaceChildren(h('div', { class: 'parking-panel-summary' },
        icon('shield', 24), h('h3', {}, '관리사무소 화면'),
        h('p', { class: 'muted' }, '진행 중인 이중주차와 구역 통제는 단지 현황에서 확인해요.'),
        h('a', { class: 'btn', href: '/admin-double-parking.html' }, '단지 이중주차 현황')));
      panel.setAttribute('aria-busy', 'false');
      return;
    }
    panel.replaceChildren(h('div', { class: 'parking-panel-summary' },
      icon(noCars ? 'car' : 'check', 24),
      h('h3', {}, noCars ? '내 차량을 등록해 주세요' : '지금은 평온해요'),
      h('p', { class: 'muted' }, noCars ? '차량을 등록하면 이중주차 알림을 받을 수 있어요.' : '등록된 이중주차가 없어요.'),
      noCars ? h('a', { class: 'btn secondary', href: '/vehicles.html' }, '차량 등록') : null));
    panel.setAttribute('aria-busy', 'false');
  }

  function renderOwn(item) {
    if (!item) return;
    const edit = h('button', { type: 'button', class: 'btn secondary', onclick: () => editOwn(item) }, '시각·위치 수정');
    const done = h('button', { type: 'button', class: 'btn' }, '이동 완료');
    done.addEventListener('click', async () => {
      if (!await confirmDialog({ title: '차량을 옮기셨나요?', message: '막힌 차주에게 알리고 진행 중인 요청을 종료합니다.', confirmText: '이동 완료' })) return;
      const result = await withLoading(done, () => api(`/double-parkings/${item.dp.id}/complete`, { method: 'POST' }));
      if (!result.ok) { toastError(result); return; }
      toast('이동 완료로 처리했어요.');
      dirty = false;
      // 서버에서 완료가 확인된 뒤에 차가 빠져나가는 장면을 보여 줌
      await scene?.depart(`own:${item.own.id}`);
      await refresh();
      checkNotifications();
    });
    panel.replaceChildren(shell('내가 이중주차한 차량', item.own, item, '수정·완료'),
      h('div', { class: 'parking-panel-body' },
        h('p', { class: 'parking-relation' }, `내 차가 ${item.targets.length}대 앞에 주차 중이에요`),
        isOverdue(item.dp) ? h('p', { class: 'overdue-note' }, '예정 시각 지남 · 차량 이동을 확인해 주세요') : null,
        h('div', { class: 'parking-own-actions' }, edit, done),
        h('p', { class: 'muted' }, '막힌 차량을 누르면 받은 요청을 확인할 수 있어요.')));
  }

  function editOwn(item) {
    dirty = true;
    const time = h('input', { id: 'homeExpectedTime', class: 'input', type: 'datetime-local', required: true, value: isoToLocalInput(item.dp.expectedMoveAt) });
    const memo = h('input', { id: 'homeLocation', class: 'input', maxlength: 100, value: item.dp.locationMemo ?? '' });
    const save = h('button', { class: 'btn', type: 'submit' }, '수정 저장');
    const form = h('form', { class: 'form' },
      h('div', { class: 'field' }, h('label', { for: 'homeExpectedTime' }, '이동 예정 시각'), time),
      timeChips(time, [{ label: '30분 후', at: after(30) }, { label: '1시간 후', at: after(60) }, { label: '내일 07:00', at: tomorrowAt(7) }]),
      h('div', { class: 'field' }, h('label', { for: 'homeLocation' }, '위치 (선택)'), memo),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn secondary', onclick: () => { dirty = false; renderOwn(current()); } }, '취소'), save));
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const body = {};
      if (time.value !== isoToLocalInput(item.dp.expectedMoveAt)) body.expectedMoveAt = localInputToIso(time.value);
      if (memo.value.trim() !== (item.dp.locationMemo ?? '')) body.locationMemo = memo.value.trim();
      if (!Object.keys(body).length) { dirty = false; renderOwn(current()); return; }
      const result = await withLoading(save, () => api(`/double-parkings/${item.dp.id}`, { method: 'PATCH', body }));
      if (!result.ok) { formError(form, errorText(result)); return; }
      dirty = false;
      toast('수정했어요.');
      await refresh();
      checkNotifications();
    });
    panel.classList.add('expanded');
    panel.replaceChildren(shell('내 이중주차 수정', item.own, item), h('div', { class: 'parking-panel-body' }, form));
  }

  async function loadTarget(id, silent = false) {
    const version = ++selectionVersion;
    if (!silent) {
      panel.setAttribute('aria-busy', 'true');
      panel.replaceChildren(h('p', { class: 'parking-panel-summary' }, '차량 정보를 불러오는 중'));
    }
    const result = await api(`/targets/${encodeURIComponent(id)}`);
    if (version !== selectionVersion) return;   // 그사이 다른 차를 눌렀으면 무시
    panel.setAttribute('aria-busy', 'false');
    if (!result.ok) {
      panel.replaceChildren(emptyState('info', '차량 정보를 불러오지 못했어요', errorText(result),
        h('button', { type: 'button', class: 'btn secondary', onclick: () => loadTarget(id) }, '다시 시도')));
      return;
    }
    if (dirty) { $('#parkingLive').textContent = '주차 상태가 갱신됐어요. 작성한 내용은 유지됩니다.'; return; }
    const target = result.data;
    const last = target.moveRequests[0];
    const signature = JSON.stringify(target) + isOverdue(target.doubleParking)
      + (last ? new Date(last.proposedAt ?? last.desiredAt).getTime() <= Date.now() : false);
    if (silent && signature === panelSignature) return;
    panelSignature = signature;
    const own = target.viewerRole === 'PARKER';
    panel.replaceChildren(
      shell(own ? '내 차에 막힌 차량' : '내 차를 막고 있는 차량', own ? target.blockedVehicle : target.doubleParking.vehicle,
        { dp: target.doubleParking }, own ? '요청 확인' : '시간 조율'),
      h('div', { class: 'parking-panel-body' },
        last ? requestBadge(last.status, target.viewerRole) : null,
        ...requestUI.actionView(target),
        h('a', { class: 'text-link', href: `/move-request.html?targetId=${target.id}` }, '전체 대화 보기')));
  }

  // ── 장면 ──────────────────────────────────
  async function startScene() {
    if (importStarted) return;
    importStarted = true;
    try {
      const module = await import('/js/parking-scene.js');
      scene = module.createParkingScene(stage, $('#carLabels'), (car) => chooseCar(car), { getInsets: insets, dark: window.AppTheme?.isDark });
      syncLayoutVariables();
      updateScene();
      $('#sceneLoading').hidden = true;
    } catch (error) {
      console.warn('3D 대신 차량 목록을 표시합니다.', error);
      showFallback();
    }
  }

  function render() {
    ++selectionVersion;
    activeCase = current();
    drawControls();
    panel.classList.remove('expanded');
    panelSignature = '';
    if (!activeCase) {
      sceneCars = userVehicles.slice(0, 1).map((v) => ({ key: `own:${v.id}`, plate: v.plate, own: true, kind: 'clear' }));
      selected = sceneCars[0]?.key ?? '';
      renderEmpty();
    } else {
      const item = activeCase;
      sceneCars = item.targets.map((t) => ({
        key: `target:${t.id}`, targetId: t.id, target: t, plate: t.blockedVehicle.plate,
        own: item.mode === 'blocked', kind: 'target',
      }));
      sceneCars.push({
        key: `own:${item.dp.vehicle.id}`, plate: item.dp.vehicle.plate, own: item.mode === 'parker',
        kind: item.mode === 'parker' ? 'parker-own' : 'blocker', targetId: item.targets[0].id, target: item.targets[0],
      });
      // 처음에는 상대 차(막힘) 또는 응답이 필요한 차(내가 막음)를 선택
      const initial = item.mode === 'parker'
        ? sceneCars.find((car) => car.target?.moveRequests[0]?.status === 'PENDING') ?? sceneCars.at(-1)
        : sceneCars.at(-1);
      selected = initial.key;
    }
    $('#parkingCarList').replaceChildren(...sceneCars.map((car) => h('button', {
      type: 'button', class: 'parking-car-row', 'data-car-key': car.key, 'aria-pressed': String(selected === car.key),
      onclick: () => chooseCar(car),
    }, plate(car.plate, 'sm'), h('span', {}, car.own ? '내 차' : '상대 차량'),
    activeCase ? badge(carStatus(car, activeCase).text) : null)));
    updateScene();
    startScene();
    const chosen = sceneCars.find((c) => c.key === selected);
    if (activeCase && chosen) chooseCar(chosen, false);
  }

  async function refresh() {
    const version = ++refreshVersion;
    const responses = await Promise.all(['/double-parkings/blocked', '/double-parkings/mine', '/vehicles'].map((path) => api(path)));
    if (version !== refreshVersion) return;
    const failed = responses.find((r) => !r.ok);
    if (failed) {
      $('#parkingLive').textContent = '주차 상태를 새로 불러오지 못했어요.';
      if (!initialized) {
        $('#sceneLoading').textContent = '주차 상태를 불러오지 못했어요';
        panel.setAttribute('aria-busy', 'false');
        panel.replaceChildren(emptyState('info', '주차 상태를 불러오지 못했어요', errorText(failed),
          h('button', { type: 'button', class: 'btn secondary', onclick: refresh }, '다시 시도')));
      } else toastError(failed);
      return;
    }
    userVehicles = responses[2].data;
    const next = [
      ...responses[0].data.map((t) => ({ key: `blocked:${t.id}`, mode: 'blocked', dp: t.doubleParking, own: t.blockedVehicle, targets: [t] })),
      ...responses[1].data.filter((d) => d.status === 'ACTIVE').map((d) => ({ key: `parker:${d.id}`, mode: 'parker', dp: d, own: d.vehicle, targets: d.targets })),
    ];
    next.sort((a, b) => urgency(b) - urgency(a));
    const structure = (items) => JSON.stringify(items.map((c) => [c.key, c.targets.map((t) => t.id)]));
    const changed = structure(next) !== structure(cases);
    cases = next;

    if (!initialized) {
      mode = cases[0]?.mode ?? 'blocked';
      currentKey = cases[0]?.key ?? '';
      initialized = true;
      render();
    } else if (changed || !current()) {
      if (!current()) currentKey = cases.find((c) => c.mode === mode)?.key ?? '';
      dirty = false;
      render();
    } else {
      activeCase = current();
      drawControls();
      // 차량 객체의 요청 정보를 최신 값으로 바꿔 라벨에 반영
      for (const car of sceneCars) {
        car.target = activeCase.targets.find((t) => t.id === car.targetId) ?? car.target;
      }
      updateScene();
      if (dirty) { $('#parkingLive').textContent = '주차 상태가 갱신됐어요. 작성한 내용은 유지됩니다.'; return; }
      const car = sceneCars.find((c) => c.key === selected);
      if (car?.kind === 'parker-own') renderOwn(activeCase);
      else if (car?.targetId) await loadTarget(car.targetId, true);
      document.querySelectorAll('[data-countdown]').forEach((el) => { el.textContent = moveCountdown(el.dataset.countdown); });
    }
  }

  $('#refreshParking').addEventListener('click', () => withLoading($('#refreshParking'), refresh));
  window.addEventListener('new-notification', refresh);
  window.addEventListener('parking-time-tick', refresh);
  window.addEventListener('pageshow', (event) => { if (event.persisted) refresh(); });
  await refresh();
}
