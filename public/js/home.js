// 김명관 / 60220889 — 차곡차곡: 내 차 상태와 처리할 요청을 먼저 안내

function moveCountdown(expectedMoveAt) {
  const remaining = new Date(expectedMoveAt).getTime() - Date.now();
  if (remaining <= 0 && remaining > -60_000) return '방금 지남';
  const minutes = remaining > 0 ? Math.ceil(remaining / 60_000) : Math.floor(-remaining / 60_000);
  const hours = Math.floor(minutes / 60);
  const duration = hours ? `${hours}시간${minutes % 60 ? ` ${minutes % 60}분` : ''}` : `${minutes}분`;
  return remaining > 0 ? duration : `${duration} 지남`;
}

async function loadAvailability() {
  const result = await api('/parking/availability');
  const box = $('#avail');
  if (!result.ok) {
    box.replaceChildren(emptyState('parking', '주차 여유 정보가 없어요',
      result.status === 404 ? '입·출차 집계를 제공하지 않는 단지예요.' : errorText(result)));
    return;
  }
  const a = result.data;
  const used = a.totalSpaces ? Math.min(100, Math.round(a.estimatedVehicles / a.totalSpaces * 100)) : 0;
  const level = used >= 95 ? 'full' : used >= 80 ? 'high' : '';
  box.replaceChildren(
    h('p', { class: 'stat-label' }, '주차 여유'),
    h('div', { class: 'availability-number' }, String(a.availableSpaces), h('small', {}, '면'), badge('추정')),
    h('div', { class: `meter ${level}` }, h('i', { style: `width:${used}%` })),
    h('div', { class: 'meter-legend' }, h('span', {}, `전체 ${a.totalSpaces}면`), h('span', {}, `사용률 ${used}%`)),
    h('p', { class: 'availability-time' }, `${fmtTime(a.calculatedAt)} 집계`));
}

async function loadVisitors(user) {
  const box = $('#visitors');
  const result = await api('/visitors');
  if (!result.ok) {
    box.replaceChildren(emptyState('info', '방문 정보를 불러오지 못했어요', errorText(result)));
    return;
  }
  const upcoming = result.data.filter((v) => new Date(v.endAt).getTime() > Date.now())
    .sort((a, b) => new Date(a.startAt) - new Date(b.startAt)).slice(0, 3);
  if (!upcoming.length) {
    box.replaceChildren(emptyState('calendar', '예정된 방문이 없어요', null,
      user.role === 'ADMIN' ? null : h('a', { class: 'text-link', href: '/visitor-form.html' }, '방문차량 등록', icon('chevronRight', 16))));
    return;
  }
  box.replaceChildren(h('div', { class: 'list' }, upcoming.map((v) => h('a', {
    class: 'list-row', href: `/visitor-detail.html?id=${v.id}`,
  }, h('div', { class: 'visit-date', 'aria-hidden': 'true' },
    h('small', {}, `${new Date(v.startAt).getMonth() + 1}월`), h('strong', {}, String(new Date(v.startAt).getDate()))),
  h('div', { class: 'grow' }, h('div', { class: 'title' }, plate(v.plate, 'sm'), visitState(v)),
    h('div', { class: 'sub' }, fmtRange(v.startAt, v.endAt))), icon('chevronRight', 16)))));
}

initPage().then((user) => {
  if (!user) return;
  $('#complexName').textContent = user.complexName;
  if (user.role === 'ADMIN') {
    const quick = $('#quickVisitor');
    quick.href = '/admin-closures.html';
    quick.replaceChildren(icon('cone', 27), h('span', {}, h('strong', {}, '구역 통제 관리')), icon('chevronRight', 18));
    $('#visitorsLink').href = '/admin-visitors.html';
    const dashboard = $('.home-car-link');
    dashboard.href = '/admin-double-parking.html';
    dashboard.replaceChildren(icon('layers', 18), '단지 이중주차 현황', icon('chevronRight', 15));
  }
  loadVisitors(user);
  initParkingHome(user);
  loadAvailability();
});
