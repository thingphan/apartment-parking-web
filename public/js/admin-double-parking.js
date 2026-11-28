// 김명관 / 60220889
// 관리자에게 허용된 단지 범위는 서버에서 결정. 화면은 조회만 제공.
let parkingItems = [];
let scope = 'all';
const pendingCount = (item) => item.targets.filter((target) => target.moveRequests[0]?.status === 'PENDING').length;
function renderList() {
  const items = parkingItems.filter((item) => scope === 'overdue' ? isOverdue(item) : scope === 'pending' ? pendingCount(item) > 0 : true);
  $('#list').replaceChildren(...(items.length ? items.map((item) => h('article', { class: 'card' }, h('div', { class: 'card-body' },
    h('div', { class: 'card-head' }, h('div', { class: 'meta' }, plate(item.vehicle.plate, 'lg'), h('span', {}, item.vehicle.owner.name)),
      isOverdue(item) ? badge('예정 시각 지남', 'danger') : badge('진행 중', 'primary')),
    h('div', { class: 'meta', style: 'margin-top:16px' }, h('span', {}, icon('clock', 16), fmtWhen(item.expectedMoveAt) + ' 이동 예정'),
      item.locationMemo ? h('span', {}, icon('pin', 16), item.locationMemo) : null),
    h('p', { class: 'field-label', style: 'margin:20px 0 8px' }, '막힌 차량 ' + item.targets.length + '대'),
    h('div', { class: 'list' }, item.targets.map((target) => h('div', { class: 'list-row' },
      h('div', { class: 'grow' }, h('div', { class: 'title' }, plate(target.blockedVehicle.plate, 'sm'),
        h('span', { class: 'muted' }, target.blockedVehicle.owner.name))),
      target.moveRequests[0] ? requestBadge(target.moveRequests[0].status, 'PARKER') : h('span', { class: 'muted' }, '요청 없음')))))))
    : [emptyState('layers', scope === 'all' ? '진행 중인 이중주차가 없어요' : '해당하는 이중주차가 없어요')]));
}
async function loadDashboard() {
  const result = await api('/double-parkings/active');
  if (!result.ok) { $('#list').replaceChildren(emptyState('info', '현황을 불러오지 못했어요', errorText(result))); return; }
  parkingItems = result.data.items;
  const summary = result.data.summary;
  $('#summary').replaceChildren(...[['진행 중', summary.active], ['예정 시각 지남', summary.overdue], ['응답 필요 요청', summary.pending]].map(([label, count]) =>
    h('div', {}, h('span', {}, label), h('strong', {}, String(count), h('small', {}, '건')))));
  $('#updatedAt').textContent = fmtTime(result.data.calculatedAt) + ' 기준 · 1분마다 갱신';
  renderList();
}
$('#filter').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  scope = button.dataset.scope;
  $('#filter').querySelectorAll('button').forEach((item) => { item.classList.toggle('active', item === button); item.setAttribute('aria-pressed', String(item === button)); });
  renderList();
});
$('#refresh').addEventListener('click', (event) => withLoading(event.currentTarget, loadDashboard));
$('#list').replaceChildren(skeletonList(2));
initPage({ adminOnly: true }).then((user) => {
  if (!user) return;
  loadDashboard();
  window.addEventListener('parking-time-tick', loadDashboard);
  window.addEventListener('new-notification', loadDashboard);
});
