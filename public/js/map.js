// 김명관 / 60220889 — 주차장 지도 · 구역 상세 · 고유④ 단지 전체 추정 여유 면수
const floorsBox = $('#floors');
const availBox = $('#avail');
const detailBox = $('#detail');
let isAdmin = false;
let selectedZoneId = null;

function availabilityView(a) {
  const used = a.totalSpaces ? Math.min(100, Math.round((a.estimatedVehicles / a.totalSpaces) * 100)) : 0;
  const level = used >= 95 ? 'full' : used >= 80 ? 'high' : '';
  const nodes = [
    h('p', { class: 'stat-label' }, '지금 주차할 수 있는 자리 (추정)'),
    h('div', { class: 'stat-number' }, String(a.availableSpaces), h('small', {}, `면 / ${a.totalSpaces}면`)),
    h('div', { class: `meter ${level}` }, h('i', { style: `width:${used}%` })),
    h('div', { class: 'meter-legend' }, h('span', {}, `사용률 ${used}%`), h('span', {}, `${fmtTime(a.calculatedAt)} 기준`)),
    h('div', { class: 'stat-grid' },
      h('div', {}, h('strong', {}, String(a.estimatedVehicles)), h('span', {}, '추정 차량')),
      h('div', {}, h('strong', {}, `+${a.inCount}`), h('span', {}, '입차')),
      h('div', {}, h('strong', {}, `−${a.outCount}`), h('span', {}, '출차'))),
    h('p', { class: 'muted', style: 'margin-top:12px' },
      `${fmtWhen(a.baselineStartedAt)} ${a.baselineCount}대 기준 집계`
      + (a.closedSpacesNow ? ` · 통제 중 ${a.closedSpacesNow}면` : '')),
  ];
  // 관리사무소: 모의 입·출차 기록 (시연용)
  if (isAdmin) {
    const make = (type, label) => {
      const btn = h('button', { type: 'button', class: 'btn secondary sm' }, label);
      btn.addEventListener('click', () => recordLog(type, btn));
      return btn;
    };
    nodes.push(h('div', { class: 'card-divider' }),
      h('p', { class: 'muted', style: 'margin-bottom:8px' }, '입·출차 기록 (관리사무소)'),
      h('div', { class: 'actions' }, make('IN', '입차 +1'), make('OUT', '출차 −1')));
  }
  return nodes;
}

async function loadAvailability() {
  const result = await api('/parking/availability');
  if (!result.ok) {
    availBox.replaceChildren(emptyState('parking', '여유 면수 정보가 없습니다',
      result.status === 404 ? '이 단지는 입·출차 집계를 제공하지 않습니다.' : errorText(result)));
    return;
  }
  availBox.replaceChildren(...availabilityView(result.data));
}

async function recordLog(type, button) {
  const result = await withLoading(button, () => api('/parking/logs', { method: 'POST', body: { type } }));
  if (!result.ok) {
    toastError(result);
    return;
  }
  availBox.replaceChildren(...availabilityView(result.data.availability));
  toast(type === 'IN' ? '입차 1대를 기록했습니다.' : '출차 1대를 기록했습니다.');
}

function zoneTile(zone) {
  const classes = ['zone', `t-${zone.allowedType.toLowerCase()}`];
  if (zone.closedNow) classes.push('closed');
  if (zone.id === selectedZoneId) classes.push('selected');
  const tile = h('button', { type: 'button', class: classes.join(' '), 'data-zone': zone.id },
    h('span', { class: 'zone-name' }, zone.name),
    h('span', { class: 'zone-spaces' }, `${zone.spaceCount}면`),
    h('span', { class: 'zone-type' }, zone.closedNow
      ? badge(`통제 중 · ${zone.currentClosure.reason}`, 'warning')
      : zoneTypeBadge(zone.allowedType)));
  tile.addEventListener('click', () => showZone(zone));
  return tile;
}

async function loadZones() {
  const result = await api('/zones');
  if (!result.ok) {
    floorsBox.replaceChildren(emptyState('info', '구역을 불러오지 못했습니다', errorText(result)));
    return;
  }
  const byFloor = new Map();
  for (const zone of result.data) {
    if (!byFloor.has(zone.floor)) byFloor.set(zone.floor, []);
    byFloor.get(zone.floor).push(zone);
  }
  floorsBox.replaceChildren(...[...byFloor].map(([floor, zones]) => h('section', { class: 'floor' },
    h('div', { class: 'floor-head' },
      h('span', { class: 'floor-name' }, floor === '지상' ? '지상' : `지하 ${floor.replace('B', '')}층 (${floor})`),
      h('span', { class: 'muted' }, `${zones.reduce((sum, z) => sum + z.spaceCount, 0)}면`)),
    h('div', { class: 'zone-grid' }, zones.map(zoneTile)))));
  if (!selectedZoneId && result.data[0]) showZone(result.data.find((z) => z.closedNow) ?? result.data[0]);
}

// 구역 상세 — 면수, 이용 대상, 예정된 통제
async function showZone(zone) {
  selectedZoneId = zone.id;
  document.querySelectorAll('.zone').forEach((t) => t.classList.toggle('selected', Number(t.dataset.zone) === zone.id));
  detailBox.replaceChildren(h('div', { class: 'card-body' }, h('div', { class: 'skeleton', style: 'height:120px' })));
  const result = await api(`/zones/${zone.id}`);
  if (selectedZoneId !== zone.id) return;   // 다른 구역을 그사이 눌렀으면 무시
  if (!result.ok) {
    detailBox.replaceChildren(h('div', { class: 'card-body' }, errorText(result)));
    return;
  }
  const z = result.data;
  const closures = z.closures.length
    ? h('div', { class: 'guide' }, z.closures.map((c) => h('div', { class: 'zone-line limit' },
      h('span', { class: 'row-icon' }, icon('cone', 18)),
      h('div', { class: 'grow' }, h('strong', {}, c.reason), h('div', { class: 'sub' }, fmtRange(c.startAt, c.endAt))))))
    : h('p', { class: 'muted' }, '예정된 통제가 없습니다.');
  detailBox.replaceChildren(h('div', { class: 'card-body' },
    h('div', { class: 'card-head' },
      h('div', {}, h('p', { class: 'muted' }, z.floor), h('p', { class: 'card-title' }, z.name)),
      zoneTypeBadge(z.allowedType)),
    h('dl', { class: 'kv', style: 'margin:16px 0' },
      h('dt', {}, '주차면'), h('dd', {}, `${z.spaceCount}면`),
      h('dt', {}, '이용 대상'), h('dd', {}, ZONE_TYPE[z.allowedType][0])),
    h('p', { class: 'field-label', style: 'margin-bottom:10px' }, '진행 중 · 예정 통제'),
    closures));
}

initPage().then((user) => {
  if (!user) return;
  isAdmin = user.role === 'ADMIN';
  loadAvailability();
});
loadZones();
setInterval(loadAvailability, 60_000);
