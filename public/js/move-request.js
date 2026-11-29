// 김명관 / 60220889 — 이동 요청·응답 (고유②) — 요청과 응답을 대화 형태로 보여 줌
const targetId = qs('targetId');
const threadBox = $('#thread');
const summaryBox = $('#summary');
const actionBox = $('#action');
let lastSnapshot = '';

// ── 대화 ─────────────────────────────────────────
function bubble({ mine, who, text, time, sub }) {
  return h('div', { class: `msg-item ${mine ? 'me' : ''}` },
    h('span', { class: 'who' }, mine ? '나' : who),
    h('div', { class: 'bubble' }, text, time ? h('span', { class: 'time-big' }, fmtWhen(time)) : null, sub ?? null));
}
const system = (text) => h('div', { class: 'system-msg' }, text);

function buildThread(target) {
  const dp = target.doubleParking;
  const iAmParker = target.viewerRole === 'PARKER';
  const parker = { mine: iAmParker, who: `${dp.vehicle.plate} 차주` };
  const owner = { mine: !iAmParker, who: `${target.blockedVehicle.plate} 차주` };

  const items = [system(`${fmtWhen(dp.createdAt)} · ${dp.vehicle.plate} 차량이 ${target.blockedVehicle.plate} 차량 앞에 이중주차`)];
  for (const r of [...target.moveRequests].reverse()) {
    items.push(bubble({
      ...owner, text: '이 시각까지 차를 빼 주실 수 있을까요?', time: r.desiredAt,
      sub: r.message ? h('span', { style: 'display:block;margin-top:6px' }, r.message) : null,
    }));
    if (r.status === 'ACCEPTED') {
      items.push(bubble({ ...parker, text: '네, 그 시각까지 옮길게요.' }));
    }
    if (r.proposedAt) {
      items.push(bubble({ ...parker, text: '그 시각은 어려워요. 이 시각은 어떠세요?', time: r.proposedAt }));
    }
    if (r.status === 'AGREED') items.push(bubble({ ...owner, text: '좋아요, 그 시각으로 할게요.' }));
    if (r.status === 'DECLINED') items.push(bubble({ ...owner, text: '제안하신 시각은 어려워요.' }));
    if (r.status === 'CLOSED') items.push(system('차량이 이동해 요청이 종료되었습니다'));
    if (r.status === 'CANCELLED') items.push(system('요청자가 이동 요청을 취소했습니다'));
  }
  if (dp.status !== 'ACTIVE') items.push(system(`${dp.completedAt ? fmtWhen(dp.completedAt) : ''} 이동 완료`.trim()));
  else if (target.moveRequests.length === 0) {
    items.push(system(iAmParker ? '아직 받은 이동 요청이 없어요' : '더 일찍 나가야 하면 이동 요청을 보내 보세요'));
  }
  return items;
}

function progress(target) {
  const latest = target.moveRequests[0];
  if (target.doubleParking.status !== 'ACTIVE') return 4;
  if (!latest) return 0;
  if (latest.status === 'CANCELLED') return 0;
  return { PENDING: 1, PROPOSED: 2, DECLINED: 2, ACCEPTED: 3, AGREED: 3, CLOSED: 3 }[latest.status] ?? 1;
}

// ── 응답 동작 ─────────────────────────────────────
async function send(button, path, body, successText) {
  const result = await withLoading(button, () => api(path, { method: 'POST', body }));
  if (!result.ok) {
    toastError(result);
    return;
  }
  toast(successText);
  await load();
  checkNotifications();
}

function timeForm({ label, hint, buttonText, presets, onSubmit }) {
  const input = h('input', { class: 'input', id: 'requestTime', type: 'datetime-local', required: true });
  const button = h('button', { class: 'btn block' }, icon('send', 18), buttonText);
  const form = h('form', { class: 'form', novalidate: true },
    h('div', { class: 'field' }, h('label', { for: 'requestTime' }, label), input, timeChips(input, presets), hint ? h('span', { class: 'hint' }, hint) : null));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    formError(form, null);
    if (!input.value) {
      formError(form, '시각을 선택해 주세요.');
      return;
    }
    onSubmit(localInputToIso(input.value), button);
  });
  return { form, button, append: (...nodes) => { form.append(...nodes, button); } };
}

// 막고 있는 시각보다 이른 시각만 보낼 수 있으므로 그 사이의 선택지만 보여 줌
function presetsBefore(limitIso) {
  const limit = new Date(limitIso).getTime();
  return [
    { label: '30분 후', at: after(30) },
    { label: '1시간 후', at: after(60) },
    { label: '내일 07:00', at: tomorrowAt(7) },
    { label: '내일 07:30', at: tomorrowAt(7, 30) },
  ].filter((p) => p.at().getTime() < limit);
}

function requestForm(target) {
  const message = h('input', { class: 'input', id: 'requestMessage', maxlength: 100, placeholder: '예: 아침 7시에 출근해야 해요' });
  const f = timeForm({
    label: '희망 이동 시각',
    hint: `지금 안내된 ${fmtWhen(target.doubleParking.expectedMoveAt)}보다 이른 시각으로 요청할 수 있어요.`,
    buttonText: '이동 요청 보내기',
    presets: presetsBefore(target.doubleParking.expectedMoveAt),
    onSubmit: (desiredAt, button) => send(button, `/targets/${targetId}/move-requests`,
      { desiredAt, message: message.value }, '이동 요청을 보냈어요. 응답이 오면 알려 드릴게요.'),
  });
  f.append(h('div', { class: 'field' }, h('label', { for: 'requestMessage' }, '메시지 ', h('span', { class: 'muted' }, '(선택)')), message));
  return [h('p', { class: 'card-title' }, '더 일찍 나가야 하나요?'), h('p', { class: 'muted', style: 'margin:4px 0 16px' }, '상대 차주에게 원하는 시각을 보내요.'), f.form];
}

function respondBox(request, target, canAccept = true) {
  const accept = h('button', { type: 'button', class: 'btn block' }, icon('check', 18, 2), `${fmtWhen(request.desiredAt)}에 옮길게요`);
  accept.addEventListener('click', () => send(accept, `/move-requests/${request.id}/accept`, undefined,
    '요청을 수락했어요. 막힌 차주들에게 새 시각을 알렸어요.'));
  const f = timeForm({
    label: '다른 시각 제안',
    hint: `현재 예정(${fmtWhen(target.doubleParking.expectedMoveAt)})보다 이른 시각이어야 해요.`,
    buttonText: '이 시각으로 제안',
    presets: presetsBefore(target.doubleParking.expectedMoveAt),
    onSubmit: (proposedAt, button) => send(button, `/move-requests/${request.id}/propose`,
      { proposedAt }, '다른 시각을 제안했어요.'),
  });
  f.button.className = 'btn secondary block';
  f.append();
  return [
    h('p', { class: 'card-title' }, canAccept ? '이동 요청이 왔어요' : '희망 시각이 지난 요청이에요'),
    h('p', { class: 'muted', style: 'margin:4px 0 16px' }, `${fmtWhen(request.desiredAt)}까지 차를 빼 달라는 요청이에요.`),
    ...(canAccept ? [accept] : []),
    h('div', { class: 'card-divider' }),
    f.form,
  ];
}

function proposalBox(request) {
  const agree = h('button', { type: 'button', class: 'btn block' }, icon('check', 18, 2), '이 시각으로 할게요');
  agree.addEventListener('click', () => send(agree, `/move-requests/${request.id}/agree`, undefined,
    '제안에 동의했어요. 이동 예정 시각이 바뀌었어요.'));
  const decline = h('button', { type: 'button', class: 'btn secondary block' }, '거절하기');
  decline.addEventListener('click', () => send(decline, `/move-requests/${request.id}/decline`, undefined,
    '제안을 거절했어요. 새 요청을 보낼 수 있어요.'));
  return [
    h('p', { class: 'card-title' }, '다른 시각을 제안받았어요'),
    h('div', { class: 'stat-number', style: 'font-size:28px;margin:14px 0 4px' }, fmtWhen(request.proposedAt)),
    h('p', { class: 'muted', style: 'margin-bottom:16px' }, fmtUntil(request.proposedAt)),
    h('div', { class: 'form', style: 'gap:8px' }, agree, decline),
  ];
}

function waiting(title, text) {
  return [h('div', { class: 'empty', style: 'padding:24px 8px' },
    h('div', { class: 'empty-icon' }, icon('clock', 24)), h('strong', {}, title), h('p', {}, text))];
}

function cancelButton(request) {
  return h('button', { type: 'button', class: 'btn secondary block', onclick: async (event) => {
    const button = event.currentTarget;
    if (!await confirmDialog({ title: '이동 요청을 취소할까요?', message: '안내된 이동 예정 시각은 그대로 유지됩니다. 필요한 경우 새 요청을 보낼 수 있어요.', confirmText: '요청 취소' })) return;
    await send(button, `/move-requests/${request.id}/cancel`, undefined, '이동 요청을 취소했어요.');
  } }, '요청 취소하기');
}

// 역할(viewerRole)과 최근 요청 상태에 따라 가능한 동작
function actionView(target) {
  const latest = target.moveRequests[0];
  const open = latest && (latest.status === 'PENDING' || latest.status === 'PROPOSED');
  if (target.doubleParking.status !== 'ACTIVE') return waiting('이동이 완료되었어요', '이제 출차할 수 있습니다.');
  if (target.viewerRole === 'BLOCKED_OWNER') {
    if (isOverdue(target.doubleParking)) return [
      h('p', { class: 'card-title' }, '예정 시각이 지났어요'),
      h('p', { class: 'muted', style: 'margin:8px 0 16px' }, '차량 이동을 확인하고, 아직 막혀 있다면 차주에게 다시 알려 주세요. 재알림은 5분에 한 번 보낼 수 있어요.'),
      reminderButton(target.id), open ? cancelButton(latest) : null,
    ];
    if (!open) return requestForm(target);
    if (latest.status === 'PROPOSED') {
      const valid = latest.proposedAt && new Date(latest.proposedAt).getTime() > Date.now();
      return [...(valid ? proposalBox(latest) : waiting('제안받은 시각이 지났어요', '기존 요청을 취소하고 새 이동 시각을 요청할 수 있어요.')), cancelButton(latest)];
    }
    const passed = new Date(latest.desiredAt).getTime() <= Date.now();
    return [...waiting(passed ? '희망 시각이 지났어요' : '응답을 기다리고 있어요',
      passed ? '기존 요청을 취소하고 새 이동 시각을 요청할 수 있어요.' : '응답이 없으면 요청을 취소하고 다시 보낼 수 있어요.'), cancelButton(latest)];
  }
  if (isOverdue(target.doubleParking)) return [
    ...waiting('이동 예정 시각이 지났어요', '차량을 옮겼다면 이동 완료를 눌러 주세요. 아직이라면 예정 시각을 수정해 주세요.'),
    h('a', { class: 'btn block', href: '/double-parking.html' }, '내 이중주차 관리'),
  ];
  if (open && latest.status === 'PENDING' && new Date(latest.desiredAt).getTime() <= Date.now()) {
    return respondBox(latest, target, false);
  }
  if (!open) return waiting('받은 요청이 없어요', '막힌 차주가 요청을 보내면 알려 드려요.');
  if (latest.status === 'PENDING') return respondBox(latest, target);
  return waiting('상대의 답을 기다리고 있어요', `${fmtWhen(latest.proposedAt)}으로 제안했어요.`);
}

function summaryView(target) {
  const dp = target.doubleParking;
  return [
    h('p', { class: 'stat-label' }, dp.status === 'ACTIVE' ? '현재 이동 예정' : '이동 완료'),
    h('div', { class: 'stat-number', style: 'font-size:30px;margin:6px 0 2px' }, fmtWhen(dp.status === 'ACTIVE' ? dp.expectedMoveAt : (dp.completedAt ?? dp.expectedMoveAt))),
    dp.status === 'ACTIVE' ? h('p', { class: 'muted' }, fmtUntil(dp.expectedMoveAt)) : null,
    isOverdue(dp) ? h('p', { class: 'overdue-note' }, '예정 시각 지남 · 이동 완료 확인이 필요해요') : null,
    h('div', { class: 'card-divider' }),
    h('dl', { class: 'kv' },
      h('dt', {}, '이중주차'), h('dd', {}, plate(dp.vehicle.plate, 'sm')),
      h('dt', {}, '막힌 차량'), h('dd', {}, plate(target.blockedVehicle.plate, 'sm')),
      h('dt', {}, '위치'), h('dd', {}, dp.locationMemo ?? '정보 없음')),
  ];
}

async function load() {
  const result = await api(`/targets/${encodeURIComponent(targetId)}`);
  if (!result.ok) {
    threadBox.replaceChildren(emptyState('info', '요청 정보를 불러오지 못했습니다', errorText(result),
      h('a', { class: 'btn secondary sm', href: '/blocks.html' }, '이동 요청 목록으로')));
    summaryBox.replaceChildren();
    actionBox.replaceChildren();
    return;
  }
  // 내용이 바뀐 경우에만 다시 그림 — 입력 중인 값이 지워지지 않게 함
  const clockRequest = result.data.moveRequests[0];
  const requestTimePassed = clockRequest && new Date(clockRequest.proposedAt ?? clockRequest.desiredAt).getTime() <= Date.now();
  const snapshot = JSON.stringify(result.data) + ':' + isOverdue(result.data.doubleParking) + ':' + requestTimePassed;
  if (snapshot === lastSnapshot) return;
  lastSnapshot = snapshot;
  const target = result.data;
  const dp = target.doubleParking;

  if (target.viewerRole === 'PARKER') {
    $('#back').href = '/double-parking.html';
    $('#back span').textContent = '내가 막았어요';
    $('#title').textContent = `${target.blockedVehicle.plate} 차주의 이동 요청`;
  } else {
    $('#back').href = '/blocks.html';
    $('#back span').textContent = '내 차가 막혔어요';
    $('#title').textContent = `${dp.vehicle.plate} 차량 이동 요청`;
  }
  document.title = `${$('#title').textContent} · ${BRAND}`;
  const latest = target.moveRequests[0];
  $('#statusBadge').replaceChildren(dp.status !== 'ACTIVE' ? badge('이동 완료', 'success') : latest ? requestBadge(latest.status, target.viewerRole) : badge('진행 중', 'primary', true));

  const step = progress(target);
  $('#steps').replaceChildren(...['요청', '응답', '합의', '이동 완료'].map((label, i) =>
    h('div', { class: `step ${i < step ? 'done' : ''}` }, h('i'), label)));
  threadBox.replaceChildren(...buildThread(target));
  // 조건에 따라 null인 항목은 빼고 넣음 (replaceChildren은 null을 "null" 글자로 표시함)
  summaryBox.replaceChildren(...summaryView(target).filter(Boolean));
  actionBox.replaceChildren(h('div', { class: 'card-body' }, ...actionView(target)));
}

initPage();
if (!targetId) {
  threadBox.replaceChildren(emptyState('info', '대상이 지정되지 않았습니다', '이동 요청 목록에서 차량을 선택해 주세요.',
    h('a', { class: 'btn secondary sm', href: '/blocks.html' }, '이동 요청 목록으로')));
} else {
  load();
  window.addEventListener('new-notification', load);
  window.addEventListener('parking-time-tick', load);
}
