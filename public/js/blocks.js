// 김명관 / 60220889
// 내 차가 막힌 상황. 내가 이중주차한 차량과 받은 요청은 '내가 막았어요' 탭에서 확인.
const blockedBox = $('#blocked');
function blockedCard(target) {
  const dp = target.doubleParking;
  const latest = target.moveRequests[0];
  const open = latest && ['PENDING', 'PROPOSED'].includes(latest.status);
  const overdue = isOverdue(dp);
  const cta = overdue ? '상태 확인하기' : latest?.status === 'PROPOSED' ? '제안 확인하기' : open ? '요청 보기' : '이동 요청하기';
  return h('article', { class: 'card' }, h('div', { class: 'card-body' },
    h('div', { class: 'card-head' },
      h('div', {}, h('p', { class: 'muted', style: 'margin-bottom:8px' }, '내 차'), plate(target.blockedVehicle.plate, 'lg')),
      overdue ? badge('예정 시각 지남', 'danger') : latest ? requestBadge(latest.status) : badge('막힘', 'warning')),
    h('div', { class: 'zone-line', style: 'margin-top:16px' },
      h('span', { class: 'row-icon warning' }, icon('alert', 18)),
      h('div', { class: 'grow' }, h('strong', {}, dp.vehicle.plate + ' 차량이 막고 있어요'),
        h('div', { class: 'sub' }, fmtWhen(dp.expectedMoveAt) + ' 이동 예정' + (dp.locationMemo ? ' · ' + dp.locationMemo : '')))),
    overdue ? h('p', { class: 'overdue-note' }, '예정 시각이 지났어요. 실제 이동 여부를 확인하고 차주에게 다시 알려 주세요.') : null,
    h('div', { class: 'actions end', style: 'margin-top:16px' }, overdue ? reminderButton(target.id) : null,
      h('a', { class: 'btn', href: '/move-request.html?targetId=' + target.id }, cta))));
}
async function loadBlocked() {
  const result = await api('/double-parkings/blocked');
  if (!result.ok) { blockedBox.replaceChildren(emptyState('info', '불러오지 못했어요', errorText(result))); return; }
  blockedBox.replaceChildren(...(result.data.length ? result.data.map(blockedCard) : [h('div', { class: 'banner calm' },
    h('span', { class: 'row-icon' }, icon('check', 22)), h('div', { class: 'grow' },
      h('strong', {}, '내 차를 막은 차량이 없어요'), h('p', {}, '이중주차가 생기면 알림으로 알려 드릴게요.')))]));
}
if (location.hash === '#notices') location.replace('/notifications.html');
blockedBox.replaceChildren(skeletonList(1));
initPage().then((user) => { if (user) loadBlocked(); });
window.addEventListener('new-notification', loadBlocked);
window.addEventListener('parking-time-tick', loadBlocked);
