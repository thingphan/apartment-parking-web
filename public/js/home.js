// 김명관 / 60220889 — 홈: 내 차 차단 상태, 단지 여유 면수, 다가오는 방문차량, 최근 알림

// 고유④ 여유 면수 카드 — 홈과 지도 화면이 함께 사용
function availabilityCard(a) {
  const used = a.totalSpaces ? Math.min(100, Math.round((a.estimatedVehicles / a.totalSpaces) * 100)) : 0;
  const level = used >= 95 ? 'full' : used >= 80 ? 'high' : '';
  return [
    h('p', { class: 'stat-label' }, '지금 주차할 수 있는 자리 (추정)'),
    h('div', { class: 'stat-number' }, String(a.availableSpaces), h('small', {}, `면 / ${a.totalSpaces}면`)),
    h('div', { class: `meter ${level}` }, h('i', { style: `width:${used}%` })),
    h('div', { class: 'meter-legend' }, h('span', {}, `사용률 ${used}%`), h('span', {}, `${fmtTime(a.calculatedAt)} 기준`)),
  ];
}

async function loadBanner() {
  const result = await api('/double-parkings/blocked');
  const box = $('#banner');
  if (!result.ok) {
    box.replaceChildren();
    return;
  }
  const blocked = result.data;
  if (blocked.length === 0) {
    box.replaceChildren(h('div', { class: 'banner calm' },
      h('span', { class: 'row-icon' }, icon('check', 22, 2)),
      h('div', { class: 'grow' }, h('strong', {}, '내 차를 막은 차량이 없어요'),
        h('p', {}, '이중주차가 생기면 바로 알려 드릴게요.'))));
    return;
  }
  const first = blocked[0];
  const dp = first.doubleParking;
  const extra = blocked.length > 1 ? ` 외 ${blocked.length - 1}건` : '';
  box.replaceChildren(h('div', { class: 'banner' },
    h('span', { class: 'row-icon' }, icon('alert', 22)),
    h('div', { class: 'grow' },
      h('strong', {}, `${dp.vehicle.plate} 차량이 내 차를 막고 있어요${extra}`),
      h('p', {}, `내 차 ${first.blockedVehicle.plate} · ${fmtWhen(dp.expectedMoveAt)} 이동 예정 (${fmtUntil(dp.expectedMoveAt)})`)),
    h('a', { class: 'btn sm', href: `/move-request.html?targetId=${first.id}` }, '이동 요청')));
}

async function loadAvailability() {
  const result = await api('/parking/availability');
  const box = $('#avail');
  if (!result.ok) {
    box.replaceChildren(emptyState('parking', '여유 면수 정보가 없습니다',
      result.status === 404 ? '이 단지는 입·출차 집계를 제공하지 않습니다.' : errorText(result)));
    return;
  }
  box.replaceChildren(...availabilityCard(result.data));
}

async function loadVisitors(user) {
  const box = $('#visitors');
  box.replaceChildren(skeletonList(2));
  const result = await api('/visitors');
  if (!result.ok) {
    box.replaceChildren(h('div', { class: 'list' }, emptyState('info', '불러오지 못했습니다', errorText(result))));
    return;
  }
  const upcoming = result.data.filter((v) => new Date(v.endAt).getTime() > Date.now()).slice(0, 4);
  if (upcoming.length === 0) {
    box.replaceChildren(h('div', { class: 'list' }, emptyState('visitor', '예정된 방문차량이 없습니다',
      '손님이 오시기 전에 미리 등록해 두세요.',
      user.role === 'ADMIN' ? null : h('a', { class: 'btn soft sm', href: '/visitor-form.html' }, '방문차량 등록'))));
    return;
  }
  box.replaceChildren(h('div', { class: 'list' }, upcoming.map((v) => h('a', {
    class: 'list-row', href: `/visitor-detail.html?id=${v.id}`,
  },
  h('div', { class: 'grow' },
    h('div', { class: 'title' }, plate(v.plate, 'sm'), visitState(v)),
    h('div', { class: 'sub' }, fmtRange(v.startAt, v.endAt))),
  h('span', { class: 'chev' }, icon('chevronRight', 18))))));
}

async function loadNotices() {
  const box = $('#notices');
  const result = await api('/notifications');
  if (!result.ok) return;
  const recent = result.data.slice(0, 4);
  box.replaceChildren(h('div', { class: 'list' }, recent.length
    ? recent.map((n) => noticeRow(n))
    : emptyState('bell', '아직 받은 알림이 없습니다')));
}

const userReady = initPage();
// 사용자 확인과 데이터 조회를 동시에 시작 — 화면이 더 빨리 채워짐
userReady.then((user) => {
  if (!user) return;
  const hour = new Date().getHours();
  const hello = hour < 11 ? '좋은 아침이에요' : hour < 18 ? '안녕하세요' : '편안한 저녁 되세요';
  $('#greet').textContent = `${user.name}님, ${hello}`;
  $('#complexName').textContent = user.complexName;
  if (user.role === 'ADMIN') {
    const quick = $('#quickVisitor');
    quick.href = '/admin-closures.html';
    quick.replaceChildren(h('span', { class: 'row-icon warning' }, icon('cone')),
      h('strong', {}, '구역 통제 등록'), h('span', {}, '청소·공사 일정을 알려요'));
    $('#visitorsLink').href = '/admin-visitors.html';
  }
  loadVisitors(user);
});
loadBanner();
loadAvailability();
loadNotices();
window.addEventListener('new-notification', () => {
  loadBanner();
  loadNotices();
});
