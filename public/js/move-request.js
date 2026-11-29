// 김명관 / 60220889 — 이동 요청·응답 (고유②) — 요청과 응답을 대화 형태로 보여 줌
const targetId = qs('targetId');
const threadBox = $('#thread');
const summaryBox = $('#summary');
const actionBox = $('#action');
let lastSnapshot = '';

// ── 대화 ─────────────────────────────────────────
const { buildThread, progress, actionView, summaryView } = ParkingRequestUI.create({ onChange: load });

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
  // 입력하던 값이 있으면 다시 그린 입력칸에 그대로 옮김
  const typed = [...actionBox.querySelectorAll('input')].filter((input) => input.id && input.value).map((input) => [input.id, input.value]);
  actionBox.replaceChildren(h('div', { class: 'card-body' }, ...actionView(target)));
  for (const [inputId, value] of typed) {
    const input = actionBox.querySelector(`#${inputId}`);
    if (input) input.value = value;
  }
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
