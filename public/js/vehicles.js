// 김명관 / 60220889 — 주민 차량 등록 화면
const form = $('#form');
const message = $('#message');
const rows = $('#rows');

async function load() {
  const result = await api('/vehicles');
  if (!result.ok) {
    showMessage(message, errorText(result), true);
    return;
  }
  rows.replaceChildren();
  for (const vehicle of result.data) {
    const row = el('tr');
    const action = el('td');
    action.append(button('삭제', () => removeVehicle(vehicle), 'btn danger'));
    row.append(
      el('td', vehicle.plate),
      el('td', new Date(vehicle.createdAt).toLocaleDateString('ko-KR')),
      action,
    );
    rows.append(row);
  }
  if (result.data.length === 0) {
    const row = el('tr');
    const cell = el('td', '등록한 차량이 없습니다.');
    cell.colSpan = 3;
    row.append(cell);
    rows.append(row);
  }
}

async function removeVehicle(vehicle) {
  if (!confirm(`${vehicle.plate} 차량을 삭제할까요?`)) return;
  const result = await api(`/vehicles/${vehicle.id}`, { method: 'DELETE' });
  if (!result.ok) {
    showMessage(message, errorText(result), true);
    return;
  }
  showMessage(message, '삭제했습니다.');
  load();
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const result = await api('/vehicles', {
    method: 'POST', body: { plate: new FormData(form).get('plate') },
  });
  if (!result.ok) {
    const text = result.status === 409
      ? '우리 단지에 이미 등록된 차량번호입니다.' : errorText(result);
    showMessage(message, text, true);
    return;
  }
  showMessage(message, `${result.data.plate} 차량을 등록했습니다.`);
  form.reset();
  load();
});

requireUser().then((user) => { if (user) load(); });
