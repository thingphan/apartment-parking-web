// 김명관 / 60220889 — 주차장 지도 · 구역 상세 · 고유④ 단지 전체 추정 여유 면수
const message = $('#message');
const summary = $('#summary');
const floors = $('#floors');
const detail = $('#detail');
let selectedZoneId = null;

async function loadAvailability() {
  const result = await api('/parking/availability');
  if (!result.ok) {
    // 집계 기준이 없는 단지는 여유 면수를 표시하지 않음
    summary.replaceChildren(el('p',
      result.status === 404 ? '이 단지는 여유 면수 정보를 제공하지 않습니다.' : errorText(result)));
    return;
  }
  const a = result.data;
  const top = el('div', null, 'summary');
  const big = el('div');
  big.append('추정 여유 ', el('span', `${a.availableSpaces}면`, 'big'), ` / 총 ${a.totalSpaces}면`);
  top.append(big);

  summary.replaceChildren(
    top,
    el('p', `추정 주차 차량 ${a.estimatedVehicles}대 · 현재 통제 중인 구역 ${a.closedSpacesNow}면`),
    el('p', `${fmt(a.baselineStartedAt)} 기준 ${a.baselineCount}대에서 입차 ${a.inCount}대, `
      + `출차 ${a.outCount}대를 반영한 추정값입니다. (${fmt(a.calculatedAt)} 계산)`, 'muted'),
  );
}

async function loadZones() {
  const result = await api('/zones');
  if (!result.ok) {
    showMessage(message, errorText(result), true);
    return;
  }
  const byFloor = new Map();
  for (const zone of result.data) {
    if (!byFloor.has(zone.floor)) byFloor.set(zone.floor, []);
    byFloor.get(zone.floor).push(zone);
  }

  floors.replaceChildren();
  for (const [floor, zones] of byFloor) {
    const grid = el('div', null, 'grid');
    for (const zone of zones) {
      const classes = ['tile', zone.allowedType.toLowerCase()];
      if (zone.closedNow) classes.push('closed');
      if (zone.id === selectedZoneId) classes.push('selected');
      const tile = button('', () => showZone(zone.id, tile), classes.join(' '));
      tile.append(
        el('strong', zone.name),
        el('span', `${zone.spaceCount}면 · ${ZONE_TYPE_LABEL[zone.allowedType]}`),
      );
      if (zone.closedNow) {
        tile.append(el('span', `통제 중 · ${zone.currentClosure.reason}`, 'closed-label'));
      }
      grid.append(tile);
    }
    const section = el('section', null, 'card');
    section.append(el('h3', floor), grid);
    floors.append(section);
  }
}

// 구역 상세 — 면수, 이용 대상, 예정된 통제
async function showZone(zoneId, tile) {
  selectedZoneId = zoneId;
  document.querySelectorAll('.tile.selected').forEach((t) => t.classList.remove('selected'));
  tile.classList.add('selected');

  const result = await api(`/zones/${zoneId}`);
  if (!result.ok) {
    showMessage(message, errorText(result), true);
    return;
  }
  const zone = result.data;
  detail.replaceChildren(
    el('h3', `${zone.floor} ${zone.name}`),
    el('p', `주차면 ${zone.spaceCount}면`),
    el('p', ZONE_TYPE_LABEL[zone.allowedType]),
    el('h3', '진행 중 · 예정된 통제'),
  );
  if (zone.closures.length === 0) {
    detail.append(el('p', '예정된 통제가 없습니다.', 'muted'));
    return;
  }
  const list = el('ul');
  for (const c of zone.closures) {
    list.append(el('li', `${fmt(c.startAt)} ~ ${fmt(c.endAt)} · ${c.reason}`));
  }
  detail.append(list);
}

// 관리사무소의 모의 입·출차 기록
document.querySelectorAll('[data-log]').forEach((node) => {
  node.addEventListener('click', async () => {
    node.disabled = true;
    const type = node.dataset.log;
    const result = await api('/parking/logs', { method: 'POST', body: { type } });
    node.disabled = false;
    if (!result.ok) {
      showMessage(message, errorText(result), true);
      return;
    }
    showMessage(message, type === 'IN' ? '입차 1대를 기록했습니다.' : '출차 1대를 기록했습니다.');
    loadAvailability();
  });
});

requireUser().then((user) => {
  if (!user) return;
  $('#adminTools').hidden = user.role !== 'ADMIN';
  loadAvailability();
  loadZones();
  setInterval(loadAvailability, 60_000);
});
