// 김명관 / 60220889 — 내 차량 (주민 차량 등록 · 삭제)
const form = $('#form');
const submit = $('#submit');
const list = $('#list');

async function removeVehicle(vehicle, button) {
  const ok = await confirmDialog({
    title: `${vehicle.plate} 차량을 삭제할까요?`,
    message: '삭제하면 이 번호로 이중주차 알림을 받을 수 없습니다.',
    confirmText: '삭제', danger: true,
  });
  if (!ok) return;
  const result = await withLoading(button, () => api(`/vehicles/${vehicle.id}`, { method: 'DELETE' }));
  if (!result.ok) {
    toastError(result);
    return;
  }
  toast('차량을 삭제했습니다.');
  load();
}

async function load() {
  const result = await api('/vehicles');
  if (!result.ok) {
    list.replaceChildren(h('div', { class: 'list' }, emptyState('info', '불러오지 못했습니다', errorText(result))));
    return;
  }
  $('#count').textContent = result.data.length || '';
  if (result.data.length === 0) {
    list.replaceChildren(h('div', { class: 'list' },
      emptyState('car', '등록한 차량이 없습니다', '차량을 등록해야 이중주차 알림을 받을 수 있어요.')));
    return;
  }
  list.replaceChildren(h('div', { class: 'list' }, result.data.map((vehicle) => {
    const del = h('button', { type: 'button', class: 'btn danger sm' }, icon('trash', 16), '삭제');
    del.addEventListener('click', () => removeVehicle(vehicle, del));
    return h('div', { class: 'list-row' },
      h('span', { class: 'row-icon' }, icon('car', 20)),
      h('div', { class: 'grow' },
        h('div', { class: 'title' }, plate(vehicle.plate)),
        h('div', { class: 'sub' }, `${new Date(vehicle.createdAt).toLocaleDateString('ko-KR')} 등록`)),
      del);
  })));
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const input = form.elements.plate;
  if (!input.value.trim()) {
    formError(form, '차량번호를 입력해 주세요.');
    input.focus();
    return;
  }
  formError(form, null);
  const result = await withLoading(submit, () => api('/vehicles', {
    method: 'POST', body: { plate: input.value },
  }));
  if (!result.ok) {
    formError(form, result.status === 409 ? '우리 단지에 이미 등록된 차량번호입니다.' : errorText(result));
    return;
  }
  toast(`${result.data.plate} 차량을 등록했습니다.`);
  form.reset();
  load();
});

list.replaceChildren(skeletonList(2));
initPage();
load();
