// 김명관 / 60220889 — 이중주차 등록·수정 (고유① 알림 자동 생성, 고유② 이동 완료)
const form = $('#form');
const submit = $('#submit');
const mineBox = $('#mine');
const platesBox = $('#plates');
const MAX_PLATES = 5;
let editing = null;   // 수정 중인 이중주차 (없으면 등록 모드)
let vehicles = [];

// ── 등록 폼 ─────────────────────────────────────────
function addPlateInput(value = '') {
  if (platesBox.children.length >= MAX_PLATES) return;
  const input = h('input', {
    class: 'input plate-input plate-field', placeholder: '예: 12가3456', 'aria-label': '내가 앞을 막은 차량번호', autocomplete: 'off', value,
  });
  input.addEventListener('input', () => input.classList.remove('invalid'));
  const remove = h('button', { type: 'button', class: 'icon-btn', 'aria-label': '이 번호 삭제' }, icon('x', 18));
  const row = h('div', { class: 'input-group' }, input, remove);
  remove.addEventListener('click', () => {
    if (platesBox.children.length > 1) row.remove();
    else input.value = '';
    syncPlateControls();
  });
  platesBox.append(row);
  syncPlateControls();
  return input;
}

function syncPlateControls() {
  $('#addPlate').hidden = platesBox.children.length >= MAX_PLATES;
  platesBox.querySelectorAll('.icon-btn').forEach((b) => { b.hidden = platesBox.children.length === 1; });
}

function resetForm() {
  editing = null;
  form.reset();
  formError(form, null);
  platesBox.replaceChildren();
  addPlateInput();
  $('#createFields').hidden = false;
  $('#cancelEdit').hidden = true;
  $('#formTitle').textContent = '이중주차 등록';
  $('#formLead').hidden = true;
  submit.textContent = '등록하고 알림 보내기';
  $('#timeChips .chip.active')?.classList.remove('active');
}

// 수정 모드 — 이동 예정 시각과 위치만 변경 가능
function startEdit(item) {
  editing = item;
  formError(form, null);
  $('#createFields').hidden = true;
  $('#cancelEdit').hidden = false;
  $('#formTitle').textContent = `${item.vehicle.plate} 이중주차 수정`;
  $('#formLead').textContent = '이동 시각을 바꾸면 막힌 차주에게 다시 알립니다.';
  $('#formLead').hidden = false;
  submit.textContent = '수정 저장';
  form.elements.expectedMoveAt.value = isoToLocalInput(item.expectedMoveAt);
  form.elements.locationMemo.value = item.locationMemo ?? '';
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ── 내 이중주차 목록 ─────────────────────────────────
async function completeParking(item, button) {
  const ok = await confirmDialog({
    title: '차량을 옮기셨나요?',
    message: '이동 완료로 처리하면 막힌 차주에게 알림이 가고, 진행 중인 요청도 함께 종료됩니다.',
    confirmText: '이동 완료',
  });
  if (!ok) return;
  const result = await withLoading(button, () => api(`/double-parkings/${item.id}/complete`, { method: 'POST' }));
  if (!result.ok) {
    toastError(result);
    return;
  }
  toast('이동 완료로 처리했습니다. 막힌 차주에게 알렸어요.');
  if (editing?.id === item.id) resetForm();
  loadMine();
}

function targetRow(target) {
  const latest = target.moveRequests[0];
  const needsAnswer = latest?.status === 'PENDING';
  const row = h(latest ? 'a' : 'div', {
    class: 'list-row', href: latest ? `/move-request.html?targetId=${target.id}` : null, style: 'padding:12px 14px',
  },
  h('div', { class: 'grow' },
    h('div', { class: 'title' }, plate(target.blockedVehicle.plate, 'sm'),
      h('span', { class: 'muted' }, target.blockedVehicle.owner.name)),
    needsAnswer ? h('div', { class: 'sub' }, `${fmtWhen(latest.desiredAt)}까지 이동 요청을 받았어요`) : null),
  latest ? requestBadge(latest.status, 'PARKER') : h('span', { class: 'muted' }, '요청 없음'),
  latest ? h('span', { class: 'chev' }, icon('chevronRight', 18)) : null);
  return row;
}

function activeCard(item) {
  const edit = h('button', { type: 'button', class: 'btn secondary', onclick: () => startEdit(item) }, icon('edit', 18), '수정');
  const done = h('button', { type: 'button', class: 'btn' }, icon('check', 18, 2), '이동 완료');
  done.addEventListener('click', () => completeParking(item, done));
  const pending = item.targets.filter((t) => t.moveRequests[0]?.status === 'PENDING').length;
  return h('article', { class: 'card' }, h('div', { class: 'card-body' },
    h('div', { class: 'card-head' },
      h('div', { class: 'title', style: 'display:flex;gap:10px;align-items:center' }, plate(item.vehicle.plate, 'lg')),
      pending ? badge(`응답 필요 ${pending}`, 'warning', true) : isOverdue(item) ? badge('예정 시각 지남', 'danger') : badge('진행 중', 'primary', true)),
    h('div', { class: 'meta', style: 'margin-top:14px' },
      h('span', {}, icon('clock', 16), `${fmtWhen(item.expectedMoveAt)} 이동 예정 · ${fmtUntil(item.expectedMoveAt)}`),
      item.locationMemo ? h('span', {}, icon('pin', 16), item.locationMemo) : null),
    h('p', { class: 'field-label', style: 'margin:18px 0 8px' }, `막고 있는 차량 ${item.targets.length}대`),
    h('div', { class: 'list', style: 'box-shadow:none' }, item.targets.map(targetRow)),
    isOverdue(item) ? h('p', { class: 'overdue-note' }, '이동 예정 시각이 지났어요. 차량을 옮겼다면 이동 완료를 눌러 주세요. 아직이라면 예정 시각을 수정해 주세요.') : null,
    h('div', { class: 'actions end', style: 'margin-top:16px' }, edit, done)));
}

function historyRow(item) {
  return h('div', { class: 'list-row' },
    h('span', { class: 'row-icon' }, icon('check', 18)),
    h('div', { class: 'grow' },
      h('div', { class: 'title' }, plate(item.vehicle.plate, 'sm'),
        h('span', { class: 'muted' }, `차량 ${item.targets.length}대 차단`)),
      h('div', { class: 'sub' }, `${fmtWhen(item.completedAt ?? item.createdAt)} 이동 완료`)),
    badge('완료'));
}

async function loadMine() {
  const result = await api('/double-parkings/mine');
  if (!result.ok) {
    mineBox.replaceChildren(h('div', { class: 'list' }, emptyState('info', '불러오지 못했습니다', errorText(result))));
    return;
  }
  const active = result.data.filter((d) => d.status === 'ACTIVE');
  $('#parkingLayout').classList.toggle('form-first', active.length === 0);
  const done = result.data.filter((d) => d.status !== 'ACTIVE').slice(0, 5);
  const nodes = active.length
    ? active.map(activeCard)
    : [h('div', { class: 'list' }, emptyState('layers', '진행 중인 이중주차가 없습니다'))];
  if (done.length) {
    nodes.push(h('div', { class: 'section-head', style: 'margin-top:28px' }, h('h2', {}, '지난 기록')),
      h('div', { class: 'list' }, done.map(historyRow)));
  }
  mineBox.replaceChildren(...nodes);
}

async function loadVehicles() {
  const result = await api('/vehicles');
  if (!result.ok) return;
  vehicles = result.data;
  const select = form.elements.vehicleId;
  select.replaceChildren(...vehicles.map((v) => h('option', { value: v.id }, v.plate)));
  if (vehicles.length === 0) {
    formError(form, '먼저 "내 차량"에서 차량을 등록해 주세요.');
    submit.disabled = true;
  }
}

// ── 저장 ─────────────────────────────────────────
async function submitCreate() {
  const inputs = [...platesBox.querySelectorAll('.plate-field')];
  const blockedPlates = inputs.map((i) => i.value.trim()).filter(Boolean);
  if (blockedPlates.length === 0) {
    formError(form, '막고 있는 차량번호를 입력해 주세요.');
    inputs[0].focus();
    return;
  }
  const result = await withLoading(submit, () => api('/double-parkings', {
    method: 'POST',
    body: {
      vehicleId: Number(form.elements.vehicleId.value),
      blockedPlates,
      expectedMoveAt: localInputToIso(form.elements.expectedMoveAt.value),
      locationMemo: form.elements.locationMemo.value,
    },
  }));
  if (!result.ok) {
    const unmatched = result.data?.unmatchedPlates;
    if (unmatched) {
      // 같은 단지에 없는 번호를 표시 (입력값의 띄어쓰기는 무시하고 비교)
      inputs.forEach((i) => i.classList.toggle('invalid', unmatched.includes(i.value.replace(/\s+/g, ''))));
      formError(form, `우리 단지에 등록되지 않은 번호입니다: ${unmatched.join(', ')}`);
    } else {
      formError(form, errorText(result));
    }
    return;
  }
  toast(`막힌 차량 ${result.data.targets.length}대의 차주에게 알림을 보냈어요.`);
  resetForm();
  loadMine();
}

async function submitEdit() {
  const body = {};
  const time = form.elements.expectedMoveAt.value;
  // 바꾼 항목만 전송 — 시각을 보내면 막힌 차주에게 변경 알림이 생성됨
  if (time !== isoToLocalInput(editing.expectedMoveAt)) body.expectedMoveAt = localInputToIso(time);
  const memo = form.elements.locationMemo.value.trim();
  if (memo !== (editing.locationMemo ?? '')) body.locationMemo = memo;
  if (Object.keys(body).length === 0) {
    formError(form, '바뀐 내용이 없습니다.');
    return;
  }
  const result = await withLoading(submit, () => api(`/double-parkings/${editing.id}`, { method: 'PATCH', body }));
  if (!result.ok) {
    formError(form, errorText(result));
    return;
  }
  toast(body.expectedMoveAt ? '이동 시각을 바꾸고 막힌 차주에게 알렸어요.' : '수정했습니다.');
  resetForm();
  loadMine();
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  formError(form, null);
  if (!form.elements.expectedMoveAt.value) {
    formError(form, '이동 예정 시각을 선택해 주세요.');
    form.elements.expectedMoveAt.focus();
    return;
  }
  if (editing) submitEdit();
  else submitCreate();
});

$('#addPlate').addEventListener('click', () => addPlateInput()?.focus());
$('#cancelEdit').addEventListener('click', resetForm);
$('#timeChips').append(timeChips(form.elements.expectedMoveAt, [
  { label: '30분 후', at: after(30) },
  { label: '1시간 후', at: after(60) },
  { label: '2시간 후', at: after(120) },
  { label: '내일 07:00', at: tomorrowAt(7) },
  { label: '내일 08:00', at: tomorrowAt(8) },
]));

mineBox.replaceChildren(skeletonList(2));
resetForm();
initPage();
loadVehicles();
loadMine();
window.addEventListener('new-notification', loadMine);
window.addEventListener('parking-time-tick', loadMine);

// "이중주차 알리기" — 등록 양식으로 이동해 첫 번째 차량번호 칸에 바로 입력 (다른 탭에서 #form으로 온 경우 포함)
function focusRegisterForm() {
  if (editing) resetForm();
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  platesBox.querySelector('.plate-field')?.focus({ preventScroll: true });
}
$('#toForm').addEventListener('click', (event) => {
  event.preventDefault();
  focusRegisterForm();
});
if (location.hash === '#form') setTimeout(focusRegisterForm, 0);
