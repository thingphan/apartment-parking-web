// 김명관 / 60220889 — 차곡차곡: 내 차 상태와 처리할 요청을 먼저 안내

function moveCountdown(expectedMoveAt) {
  const remaining = new Date(expectedMoveAt).getTime() - Date.now();
  if (remaining <= 0 && remaining > -60_000) return '방금 지남';
  const minutes = remaining > 0 ? Math.ceil(remaining / 60_000) : Math.floor(-remaining / 60_000);
  const hours = Math.floor(minutes / 60);
  const duration = hours ? `${hours}시간${minutes % 60 ? ` ${minutes % 60}분` : ''}` : `${minutes}분`;
  return remaining > 0 ? duration : `${duration} 지남`;
}

async function loadBanner() {
  const result = await api('/double-parkings/blocked');
  const box = $('#banner');
  if (!result.ok) {
    box.replaceChildren(h('div', { class: 'status-card' }, emptyState('info', '내 차 소식을 불러오지 못했어요', errorText(result))));
    return;
  }
  const blocked = result.data;
  if (!blocked.length) {
    box.replaceChildren(h('div', { class: 'status-card clear' },
      h('div', { class: 'clear-status' }, icon('check', 22), h('h3', {}, '내 차를 막은 차량이 없어요')),
      h('a', { class: 'text-link', href: '/vehicles.html' }, '내 차량', icon('chevronRight', 16))));
    return;
  }
  const first = blocked[0];
  const dp = first.doubleParking;
  const latest = first.moveRequests[0];
  const pending = latest?.status === 'PENDING';
  const proposed = latest?.status === 'PROPOSED';
  const agreed = latest?.status === 'AGREED' || latest?.status === 'ACCEPTED';
  const overdue = isOverdue(dp);
  const cta = overdue ? '상태 확인' : proposed ? '제안 확인' : pending || agreed ? '요청 보기' : '이동 요청';
  box.replaceChildren(h('article', { class: 'status-card blocked' },
    h('div', { class: 'status-topline' }, h('span', { class: 'status-caption' }, icon('car', 18), `내 차 ${first.blockedVehicle.plate}`),
      overdue ? badge('예정 시각 지남', 'danger') : proposed ? badge('새 제안', 'warning') : pending ? badge('응답 대기', 'warning') : agreed ? badge('시간 확정', 'success') : badge('확인 필요', 'warning')),
    h('h3', {}, '내 차 앞에 이중주차가 있어요'),
    h('div', { class: 'status-body' },
      h('div', { class: 'status-vehicle' },
        h('div', { class: 'blocking-car' }, plate(dp.vehicle.plate)),
        dp.locationMemo ? h('p', { class: 'status-location' }, icon('pin', 14), dp.locationMemo) : null),
      h('div', { class: 'move-countdown' },
        h('span', { class: 'countdown-label' }, overdue ? '예정 시각 초과' : '이동 예정까지'),
        h('strong', { class: `countdown-value${overdue ? ' overdue' : ''}` }, moveCountdown(dp.expectedMoveAt)))),
    h('div', { class: 'status-bottom' },
      h('span', { class: 'status-schedule' }, icon('clock', 15), `${fmtWhen(dp.expectedMoveAt)} 이동 예정`),
      h('a', { class: 'btn', href: `/move-request.html?targetId=${first.id}` }, cta)),
    blocked.length > 1 ? h('a', { class: 'status-extra', href: '/blocks.html' }, `막고 있는 차량 ${blocked.length - 1}대 더 보기`, icon('chevronRight', 16)) : null));
}

// 내가 이중주차한 뒤 받은 요청도 홈에서 확인.
async function loadPendingRequests() {
  const result = await api('/double-parkings/mine');
  const box = $('#pendingRequests');
  if (!result.ok) return;
  const requests = result.data.filter((item) => item.status === 'ACTIVE').flatMap((item) =>
    item.targets.filter((target) => target.moveRequests[0]?.status === 'PENDING'));
  box.hidden = requests.length === 0;
  box.replaceChildren(...requests.map((target) => h('a', {
    class: 'pending-request', href: `/move-request.html?targetId=${target.id}`,
  }, icon('message', 20), h('span', {}, h('strong', {}, `${target.blockedVehicle.plate} 차주의 이동 요청`),
    h('small', {}, `${fmtWhen(target.moveRequests[0].desiredAt)}까지`)),
  badge('응답 필요', 'warning'), icon('chevronRight', 17))));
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
  loadPendingRequests();
  loadBanner();
  loadAvailability();
});
window.addEventListener('new-notification', () => {
  loadBanner();
  loadPendingRequests();
});

window.addEventListener('parking-time-tick', loadBanner);
