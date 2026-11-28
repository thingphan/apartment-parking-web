// 김명관 / 60220889 — 차단 현황 · 알림함
const blockedBox = $('#blocked');
const noticeBox = $('#noticeList');
let unreadOnly = false;

function blockedCard(target) {
  const dp = target.doubleParking;
  const latest = target.moveRequests[0];
  const open = latest && (latest.status === 'PENDING' || latest.status === 'PROPOSED');
  const cta = latest?.status === 'PROPOSED' ? '제안 확인하기' : open ? '요청 보기' : '이동 요청하기';
  return h('article', { class: 'card' }, h('div', { class: 'card-body' },
    h('div', { class: 'card-head' },
      h('div', {},
        h('p', { class: 'muted', style: 'margin-bottom:8px' }, '내 차'),
        plate(target.blockedVehicle.plate, 'lg')),
      latest ? requestBadge(latest.status) : badge('막힘', 'danger', true)),
    h('div', { class: 'zone-line', style: 'margin-top:16px' },
      h('span', { class: 'row-icon danger', style: 'width:34px;height:34px;border-radius:10px' }, icon('alert', 18)),
      h('div', { class: 'grow' },
        h('strong', {}, h('span', {}, `${dp.vehicle.plate} 차량이 막고 있어요`)),
        h('div', { class: 'sub' }, `${fmtWhen(dp.expectedMoveAt)} 이동 예정 · ${fmtUntil(dp.expectedMoveAt)}`
          + (dp.locationMemo ? ` · ${dp.locationMemo}` : '')))),
    h('div', { class: 'actions end', style: 'margin-top:16px' },
      h('a', { class: `btn ${latest?.status === 'PROPOSED' || !open ? '' : 'secondary'}`, href: `/move-request.html?targetId=${target.id}` },
        cta))));
}

async function loadBlocked() {
  const result = await api('/double-parkings/blocked');
  if (!result.ok) {
    blockedBox.replaceChildren(h('div', { class: 'list' }, emptyState('info', '불러오지 못했습니다', errorText(result))));
    return;
  }
  blockedBox.replaceChildren(...(result.data.length
    ? result.data.map(blockedCard)
    : [h('div', { class: 'banner calm' },
      h('span', { class: 'row-icon' }, icon('check', 22, 2)),
      h('div', { class: 'grow' }, h('strong', {}, '내 차를 막은 차량이 없어요'),
        h('p', {}, '이중주차가 생기면 알림으로 바로 알려 드릴게요.')))]));
}

async function loadNotices() {
  const result = await api(`/notifications${unreadOnly ? '?unread=true' : ''}`);
  if (!result.ok) {
    noticeBox.replaceChildren(h('div', { class: 'list' }, emptyState('info', '불러오지 못했습니다', errorText(result))));
    return;
  }
  noticeBox.replaceChildren(h('div', { class: 'list' }, result.data.length
    ? result.data.map((n) => noticeRow(n))
    : emptyState('bell', unreadOnly ? '읽지 않은 알림이 없습니다' : '받은 알림이 없습니다')));
}

async function loadIncomingRequests() {
  const box = $('#incoming');
  const result = await api('/double-parkings/mine');
  if (!result.ok) {
    box.replaceChildren(emptyState('info', '이동 요청을 불러오지 못했어요', errorText(result)));
    return;
  }
  const targets = result.data.filter((item) => item.status === 'ACTIVE')
    .flatMap((item) => item.targets.filter((target) => target.moveRequests.length > 0));
  box.replaceChildren(h('div', { class: 'list' }, targets.length ? targets.map((target) => {
    const latest = target.moveRequests[0];
    return h('a', { class: 'list-row', href: `/move-request.html?targetId=${target.id}` },
      h('span', { class: 'row-icon primary' }, icon('message', 21)),
      h('div', { class: 'grow' },
        h('div', { class: 'title' }, plate(target.blockedVehicle.plate), requestBadge(latest.status)),
        h('div', { class: 'sub' }, `${fmtWhen(latest.desiredAt)}까지 이동 요청`)),
      icon('chevronRight', 18));
  }) : emptyState('message', '받은 이동 요청이 없어요', '내가 이중주차한 차량의 이동 요청을 여기에서 확인해요.')));
}

$('#filter').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  unreadOnly = button.dataset.unread === 'true';
  $('#filter').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === button));
  loadNotices();
});

$('#readAll').addEventListener('click', async (event) => {
  const result = await withLoading(event.currentTarget, () => api('/notifications/read-all', { method: 'PATCH' }));
  if (!result.ok) {
    toastError(result);
    return;
  }
  toast(result.data.updated ? `알림 ${result.data.updated}개를 읽음으로 표시했어요.` : '모든 알림을 이미 읽었어요.');
  loadNotices();
  checkNotifications();
});

blockedBox.replaceChildren(skeletonList(1));
noticeBox.replaceChildren(skeletonList(3));
initPage();
loadBlocked();
loadIncomingRequests();
loadNotices();
// 새 알림이 오면 새로고침 없이 갱신
window.addEventListener('new-notification', () => {
  loadBlocked();
  loadIncomingRequests();
  loadNotices();
});
