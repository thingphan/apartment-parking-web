// 김명관 / 60220889 — 이동 요청·응답 상세 화면 (고유②)
const message = $('#message');
const info = $('#info');
const actions = $('#actions');
const history = $('#history');
const targetId = qs('targetId');
let lastSnapshot = '';

function renderInfo(target) {
  const { doubleParking, blockedVehicle } = target;
  const active = doubleParking.status === 'ACTIVE';
  const card = el('article', null, 'card');
  const head = el('div', null, 'card-head');
  head.append(
    el('h3', `${doubleParking.vehicle.plate} 차량이 ${blockedVehicle.plate} 차량을 막고 있음`),
    el('span', active ? '진행 중' : '이동 완료', active ? 'tag active' : 'tag done'),
  );
  card.append(head,
    el('p', `현재 이동 예정: ${fmt(doubleParking.expectedMoveAt)}`),
    el('p', `위치: ${doubleParking.locationMemo ?? '메모 없음'}`),
    el('p', target.viewerRole === 'PARKER'
      ? '나는 이중주차한 차주입니다.' : '나는 막힌 차량의 차주입니다.', 'muted'),
  );
  info.replaceChildren(card);
}

function renderHistory(requests) {
  history.replaceChildren();
  // 응답은 최신순이므로 이력은 오래된 것부터 표시
  for (const request of [...requests].reverse()) {
    const item = el('li');
    item.append(
      el('strong', REQUEST_STATUS_LABEL[request.status]),
      el('div', `희망 시각: ${fmt(request.desiredAt)}`),
    );
    if (request.message) item.append(el('div', `메시지: ${request.message}`));
    if (request.proposedAt) item.append(el('div', `제안 시각: ${fmt(request.proposedAt)}`));
    item.append(el('div', `요청 ${fmt(request.createdAt)}`, 'muted'));
    history.append(item);
  }
  if (requests.length === 0) history.append(el('li', '아직 요청이 없습니다.'));
}

// 응답 버튼을 눌렀을 때 — 성공하면 화면을 다시 불러옴
async function send(path, body, successText) {
  const result = await api(path, { method: 'POST', body });
  if (!result.ok) showMessage(message, errorText(result), true);
  else showMessage(message, successText);
  await load();
  checkNotifications();
}

// 막힌 차주: 희망 시각과 메시지 보내기
function requestForm() {
  const form = el('form', null, 'card form-col');
  form.append(el('h3', '더 일찍 출차해야 하나요?'));

  const timeLabel = el('label', '희망 이동 시각 (현재 예정보다 이른 시각)');
  const time = el('input');
  time.type = 'datetime-local';
  time.required = true;
  timeLabel.append(time);

  const textLabel = el('label', '메시지 (선택)');
  const text = el('input');
  text.maxLength = 100;
  text.placeholder = '예: 아침 7시에 출근해야 해요';
  textLabel.append(text);

  form.append(timeLabel, textLabel, el('button', '이동 요청 보내기', 'btn'));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    send(`/targets/${targetId}/move-requests`,
      { desiredAt: localInputToIso(time.value), message: text.value },
      '이동 요청을 보냈습니다.');
  });
  return form;
}

// 이중주차 차주: 수락하거나 다른 시각 제안
function responseBox(request) {
  const card = el('article', null, 'card');
  card.append(
    el('h3', '이동 요청이 도착했습니다'),
    el('p', `희망 시각: ${fmt(request.desiredAt)}`),
  );
  if (request.message) card.append(el('p', `"${request.message}"`));

  const accept = el('div', null, 'actions');
  accept.append(button('요청 수락', () => send(
    `/move-requests/${request.id}/accept`, undefined, '요청을 수락했습니다.')));

  const form = el('form', null, 'form-row actions');
  const label = el('label', '다른 시각 (현재 예정보다 이른 시각)');
  const time = el('input');
  time.type = 'datetime-local';
  time.required = true;
  label.append(time);
  form.append(label, el('button', '다른 시각 제안', 'btn secondary'));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    send(`/move-requests/${request.id}/propose`,
      { proposedAt: localInputToIso(time.value) }, '다른 시각을 제안했습니다.');
  });

  card.append(accept, form);
  return card;
}

// 막힌 차주: 제안받은 시각에 동의 또는 거절
function proposalBox(request) {
  const card = el('article', null, 'card');
  card.append(
    el('h3', '상대가 다른 시각을 제안했습니다'),
    el('p', `제안 시각: ${fmt(request.proposedAt)}`),
  );
  const row = el('div', null, 'actions');
  row.append(
    button('동의', () => send(
      `/move-requests/${request.id}/agree`, undefined, '제안 시각에 동의했습니다.')),
    button('거절', () => send(
      `/move-requests/${request.id}/decline`, undefined, '제안을 거절했습니다.'), 'btn danger'),
  );
  card.append(row);
  return card;
}

// 역할(viewerRole)과 최근 요청 상태에 따라 가능한 동작을 선택
function renderActions(target) {
  const latest = target.moveRequests[0];
  const open = latest && (latest.status === 'PENDING' || latest.status === 'PROPOSED');
  const waiting = (text) => el('p', text, 'card muted');

  if (target.doubleParking.status !== 'ACTIVE') {
    return waiting('이동이 완료되어 요청이 종료되었습니다.');
  }
  if (target.viewerRole === 'BLOCKED_OWNER') {
    if (!open) return requestForm();
    if (latest.status === 'PROPOSED') return proposalBox(latest);
    return waiting('상대 차주의 응답을 기다리는 중입니다.');
  }
  if (!open) return waiting('응답할 이동 요청이 없습니다.');
  if (latest.status === 'PENDING') return responseBox(latest);
  return waiting('제안한 시각에 대한 상대의 동의를 기다리는 중입니다.');
}

async function load() {
  const result = await api(`/targets/${encodeURIComponent(targetId)}`);
  if (!result.ok) {
    showMessage(message, errorText(result), true);
    return;
  }
  // 내용이 바뀐 경우에만 다시 그림 — 입력 중인 값이 지워지지 않게 함
  const snapshot = JSON.stringify(result.data);
  if (snapshot === lastSnapshot) return;
  lastSnapshot = snapshot;
  renderInfo(result.data);
  actions.replaceChildren(renderActions(result.data));
  renderHistory(result.data.moveRequests);
}

requireUser().then((user) => {
  if (!user) return;
  if (!targetId) {
    showMessage(message, '대상이 지정되지 않았습니다. 차단 현황에서 선택해 주세요.', true);
    return;
  }
  load();
  window.addEventListener('new-notification', load);
});
