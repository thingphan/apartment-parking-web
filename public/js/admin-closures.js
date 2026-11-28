// 김명관 / 60220889 — 관리사무소 구역 통제 등록·삭제
const form = $('#form');
const message = $('#message');
const rows = $('#rows');

async function loadZones() {
  const result = await api('/zones');
  if (!result.ok) return;
  for (const zone of result.data) {
    const option = el('option', `${zone.floor} ${zone.name} (${ZONE_TYPE_LABEL[zone.allowedType]})`);
    option.value = zone.id;
    form.elements.zoneId.append(option);
  }
}

function closureState(closure) {
  const now = new Date();
  if (new Date(closure.endAt) <= now) return ['종료', 'tag'];
  if (new Date(closure.startAt) <= now) return ['진행 중', 'tag active'];
  return ['예정', 'tag done'];
}

async function removeClosure(closure) {
  if (!confirm(`${closure.reason} 통제 일정을 삭제할까요?`)) return;
  const result = await api(`/zones/closures/${closure.id}`, { method: 'DELETE' });
  if (!result.ok) {
    showMessage(message, errorText(result), true);
    return;
  }
  showMessage(message, '삭제했습니다.');
  loadClosures();
}

async function loadClosures() {
  const result = await api('/zones/closures');
  if (!result.ok) {
    showMessage(message, errorText(result), true);
    return;
  }
  rows.replaceChildren();
  for (const closure of result.data) {
    const [label, className] = closureState(closure);
    const stateCell = el('td');
    stateCell.append(el('span', label, className));
    const actionCell = el('td');
    actionCell.append(button('삭제', () => removeClosure(closure), 'btn danger'));
    const row = el('tr');
    row.append(
      stateCell,
      el('td', `${closure.zone.floor} ${closure.zone.name}`),
      el('td', `${fmt(closure.startAt)} ~ ${fmt(closure.endAt)}`),
      el('td', closure.reason),
      actionCell,
    );
    rows.append(row);
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const { zoneId, startAt, endAt, reason } = form.elements;
  const result = await api(`/zones/${zoneId.value}/closures`, {
    method: 'POST',
    body: {
      startAt: localInputToIso(startAt.value),
      endAt: localInputToIso(endAt.value),
      reason: reason.value,
    },
  });
  if (!result.ok) {
    showMessage(message, errorText(result), true);
    return;
  }
  showMessage(message, '통제 일정을 등록했습니다.');
  form.reset();
  loadClosures();
});

requireUser({ adminOnly: true }).then((user) => {
  if (!user) return;
  loadZones();
  loadClosures();
});
