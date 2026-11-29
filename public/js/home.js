// 김명관 / 60220889 — 홈 화면: 주차 상황판 시작, 여유 면수와 다가오는 방문 요약(고유④)

// 이동 예정까지 남은 시간 (지났으면 "N분 지남")
function moveCountdown(expectedMoveAt) {
  const remaining = new Date(expectedMoveAt).getTime() - Date.now();
  if (remaining <= 0 && remaining > -60_000) return '방금 지남';
  const minutes = remaining > 0 ? Math.ceil(remaining / 60_000) : Math.floor(-remaining / 60_000);
  const hours = Math.floor(minutes / 60);
  const duration = hours ? `${hours}시간${minutes % 60 ? ` ${minutes % 60}분` : ''}` : `${minutes}분`;
  return remaining > 0 ? `${duration} 남음` : `${duration} 지남`;
}

async function loadAvailability() {
  const result = await api('/parking/availability');
  const box = $('#avail');
  if (!result.ok) {
    box.textContent = result.status === 404 ? '주차 집계 없는 단지' : '여유 면수를 불러오지 못함';
    return;
  }
  const a = result.data;
  box.replaceChildren('주차 여유 ', h('strong', {}, `${a.availableSpaces}면`),
    h('small', {}, `추정 · 전체 ${a.totalSpaces}면`));
}

async function loadVisitors() {
  const box = $('#visitors');
  const result = await api('/visitors');
  if (!result.ok) {
    box.textContent = '방문 일정을 불러오지 못함';
    return;
  }
  const next = result.data.filter((v) => new Date(v.endAt).getTime() > Date.now())
    .sort((a, b) => new Date(a.startAt) - new Date(b.startAt))[0];
  if (!next) {
    box.textContent = '예정된 방문 없음';
    return;
  }
  box.replaceChildren('다음 방문 ', h('strong', {}, next.plate), h('small', {}, fmtWhen(next.startAt)));
  $('#visitChip').href = `/visitor-detail.html?id=${next.id}`;
}

initPage().then((user) => {
  if (!user) return;
  $('#complexName').textContent = user.complexName;
  if (user.role === 'ADMIN') {
    // 관리사무소는 방문 목록 대신 단지 관리 바로가기
    $('#quickVisitor').href = '/admin-closures.html';
    $('#quickVisitor').replaceChildren(icon('cone', 19), h('span', {}, '구역 통제'));
    $('#reportButton').href = '/admin-double-parking.html';
    $('#reportButton').replaceChildren(icon('layers', 19), h('span', {}, '단지 이중주차 현황'));
    $('#visitChip').href = '/admin-visitors.html';
  }
  loadVisitors();
  initParkingHome(user);
  loadAvailability();
  window.addEventListener('new-notification', loadAvailability);
});
