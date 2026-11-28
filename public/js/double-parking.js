// 김명관 / 60220889 — 이중주차 등록·수정 화면 (고유① 알림 생성, 고유② 이동 완료)
const form = $('#form');
const message = $('#message');
const mine = $('#mine');
const plates = $('#plates');
const MAX_PLATES = 5;
let editing = null;   // 수정 중인 이중주차 (없으면 등록 모드)

// 막힌 차량번호 입력칸 추가
function addPlateInput() {
  if (plates.children.length >= MAX_PLATES) return;
  const row = el('div', null, 'plate-row');
  const input = el('input');
  input.className = 'plate';
  input.placeholder = '예: 12가3456';
  row.append(input, button('✕', () => {
    if (plates.children.length > 1) row.remove();
    $('#addPlate').hidden = plates.children.length >= MAX_PLATES;
  }, 'btn secondary'));
  plates.append(row);
  $('#addPlate').hidden = plates.children.length >= MAX_PLATES;
}

function resetForm() {
  editing = null;
  form.reset();
  plates.replaceChildren();
  addPlateInput();
  $('#createFields').hidden = false;
  $('#cancelEdit').hidden = true;
  $('#formTitle').textContent = '이중주차 등록';
  $('#submitButton').textContent = '등록하고 알림 보내기';
}

// 수정 모드 — 이동 예정 시각과 위치 메모만 변경 가능
function startEdit(item) {
  editing = item;
  $('#createFields').hidden = true;
  $('#cancelEdit').hidden = false;
  $('#formTitle').textContent = `이중주차 수정 (${item.vehicle.plate})`;
  $('#submitButton').textContent = '수정 저장';
  form.elements.expectedMoveAt.value = isoToLocalInput(item.expectedMoveAt);
  form.elements.locationMemo.value = item.locationMemo ?? '';
  form.scrollIntoView({ behavior: 'smooth' });
}

async function completeParking(item) {
  if (!confirm('차량을 옮기셨나요? 이동 완료 처리하면 진행 중인 요청도 종료됩니다.')) return;
  const result = await api(`/double-parkings/${item.id}/complete`, { method: 'POST' });
  if (!result.ok) {
    showMessage(message, errorText(result), true);
    return;
  }
  showMessage(message, '이동 완료 처리했습니다. 막힌 차주에게 알림을 보냈습니다.');
  resetForm();
  loadMine();
}

function renderParking(item) {
  const active = item.status === 'ACTIVE';
  const card = el('article', null, 'card');
  const head = el('div', null, 'card-head');
  head.append(
    el('h3', `${item.vehicle.plate} 이중주차`),
    el('span', active ? '진행 중' : '이동 완료', active ? 'tag active' : 'tag done'),
  );
  card.append(head,
    el('p', `이동 예정: ${fmt(item.expectedMoveAt)}`),
    el('p', `위치: ${item.locationMemo ?? '메모 없음'}`),
  );

  const list = el('ul');
  for (const target of item.targets) {
    const latest = target.moveRequests[0];
    const li = el('li', `${target.blockedVehicle.plate} (${target.blockedVehicle.owner.name}) `);
    if (latest) {
      li.append(el('span', REQUEST_STATUS_LABEL[latest.status],
        latest.status === 'PENDING' ? 'tag active' : 'tag'), ' ');
      li.append(link('요청 보기', `/move-request.html?targetId=${target.id}`));
    }
    list.append(li);
  }
  card.append(el('p', '막고 있는 차량', 'muted'), list);

  if (active) {
    const actions = el('div', null, 'actions');
    actions.append(
      button('수정', () => startEdit(item), 'btn secondary'),
      button('이동 완료', () => completeParking(item)),
    );
    card.append(actions);
  }
  return card;
}

async function loadMine() {
  const result = await api('/double-parkings/mine');
  if (!result.ok) {
    showMessage(message, errorText(result), true);
    return;
  }
  mine.replaceChildren(...result.data.map(renderParking));
  if (result.data.length === 0) mine.append(el('p', '등록한 이중주차가 없습니다.', 'muted'));
}

async function loadVehicles() {
  const result = await api('/vehicles');
  if (!result.ok) return;
  const select = form.elements.vehicleId;
  select.replaceChildren();
  for (const vehicle of result.data) {
    const option = el('option', vehicle.plate);
    option.value = vehicle.id;
    select.append(option);
  }
  if (result.data.length === 0) {
    showMessage(message, '먼저 "내 차량"에서 차량을 등록해 주세요.', true);
  }
}

async function submitCreate() {
  const blockedPlates = [...plates.querySelectorAll('.plate')]
    .map((input) => input.value.trim()).filter(Boolean);
  return api('/double-parkings', {
    method: 'POST',
    body: {
      vehicleId: Number(form.elements.vehicleId.value),
      blockedPlates,
      expectedMoveAt: localInputToIso(form.elements.expectedMoveAt.value),
      locationMemo: form.elements.locationMemo.value,
    },
  });
}

async function submitEdit() {
  const body = {};
  const time = form.elements.expectedMoveAt.value;
  // 시각을 바꾼 경우에만 전송 — 보내면 막힌 차주에게 변경 알림이 생성됨
  if (time !== isoToLocalInput(editing.expectedMoveAt)) {
    body.expectedMoveAt = localInputToIso(time);
  }
  const memo = form.elements.locationMemo.value.trim();
  if (memo !== (editing.locationMemo ?? '')) body.locationMemo = memo;
  if (Object.keys(body).length === 0) return null;
  return api(`/double-parkings/${editing.id}`, { method: 'PATCH', body });
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const wasEditing = editing !== null;
  const submit = $('#submitButton');
  submit.disabled = true;
  const result = wasEditing ? await submitEdit() : await submitCreate();
  submit.disabled = false;

  if (result === null) {
    showMessage(message, '변경한 내용이 없습니다.', true);
    return;
  }
  if (!result.ok) {
    const unmatched = result.data?.unmatchedPlates;
    showMessage(message,
      unmatched ? `${errorText(result)}: ${unmatched.join(', ')}` : errorText(result), true);
    return;
  }
  showMessage(message, wasEditing
    ? '수정했습니다.'
    : `등록했습니다. 막힌 차량 ${result.data.targets.length}대의 차주에게 알림을 보냈습니다.`);
  resetForm();
  loadVehicles();
  loadMine();
});

$('#addPlate').addEventListener('click', addPlateInput);
$('#cancelEdit').addEventListener('click', () => {
  resetForm();
  loadVehicles();
});

requireUser().then((user) => {
  if (!user) return;
  resetForm();
  loadVehicles();
  loadMine();
  window.addEventListener('new-notification', loadMine);
});
