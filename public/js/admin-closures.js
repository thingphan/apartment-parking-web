// 김명관 / 60220889 — 관리사무소 구역 통제 등록·삭제
const form = $('#form');
const submit = $('#submit');
const listBox = $('#list');
let scope = 'upcoming';
let closures = [];

function closureState(closure) {
  const now = Date.now();
  if (new Date(closure.endAt).getTime() <= now) return badge('종료');
  if (new Date(closure.startAt).getTime() <= now) return badge('진행 중', 'warning', true);
  return badge('예정', 'primary');
}

async function removeClosure(closure, button) {
  const ok = await confirmDialog({
    title: '통제 일정을 삭제할까요?',
    message: `${closure.zone.floor} ${closure.zone.name} · ${closure.reason}`,
    confirmText: '삭제', danger: true,
  });
  if (!ok) return;
  const result = await withLoading(button, () => api(`/zones/closures/${closure.id}`, { method: 'DELETE' }));
  if (!result.ok) {
    toastError(result);
    return;
  }
  toast('통제 일정을 삭제했습니다.');
  loadClosures();
}

function render() {
  const now = Date.now();
  const rows = scope === 'all' ? closures : closures.filter((c) => new Date(c.endAt).getTime() > now);
  if (rows.length === 0) {
    listBox.replaceChildren(h('div', { class: 'list' }, emptyState('cone', scope === 'all' ? '등록한 통제 일정이 없습니다' : '진행 중이거나 예정된 통제가 없습니다')));
    return;
  }
  // 가까운 일정이 위로 오도록 시작 시각 순
  const sorted = [...rows].sort((a, b) => new Date(a.startAt) - new Date(b.startAt));
  listBox.replaceChildren(h('div', { class: 'list' }, sorted.map((c) => {
    const del = h('button', { type: 'button', class: 'icon-btn', 'aria-label': '삭제' }, icon('trash', 18));
    del.addEventListener('click', () => removeClosure(c, del));
    return h('div', { class: 'list-row' },
      h('span', { class: 'row-icon warning' }, icon('cone', 20)),
      h('div', { class: 'grow' },
        h('div', { class: 'title' }, `${c.zone.floor} ${c.zone.name}`, closureState(c)),
        h('div', { class: 'sub' }, `${fmtRange(c.startAt, c.endAt)} · ${c.reason}`)),
      del);
  })));
}

async function loadClosures() {
  const result = await api('/zones/closures');
  if (!result.ok) {
    listBox.replaceChildren(h('div', { class: 'list' }, emptyState('info', '불러오지 못했습니다', errorText(result))));
    return;
  }
  closures = result.data;
  render();
}

async function loadZones() {
  const result = await api('/zones');
  if (!result.ok) return;
  form.elements.zoneId.replaceChildren(...result.data.map((z) =>
    h('option', { value: z.id }, `${z.floor} ${z.name} · ${ZONE_TYPE[z.allowedType][0]}`)));
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  formError(form, null);
  const { zoneId, startAt, endAt, reason } = form.elements;
  if (!startAt.value || !endAt.value || !reason.value.trim()) {
    formError(form, '시작·종료 시각과 사유를 모두 입력해 주세요.');
    return;
  }
  const result = await withLoading(submit, () => api(`/zones/${zoneId.value}/closures`, {
    method: 'POST',
    body: { startAt: localInputToIso(startAt.value), endAt: localInputToIso(endAt.value), reason: reason.value },
  }));
  if (!result.ok) {
    formError(form, errorText(result));
    return;
  }
  toast('통제 일정을 등록했습니다. 방문차량 안내에 바로 반영돼요.');
  const keepZone = zoneId.value;
  form.reset();
  zoneId.value = keepZone;
  loadClosures();
});

$('#filter').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  scope = button.dataset.scope;
  $('#filter').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === button));
  render();
});

listBox.replaceChildren(skeletonList(3));
initPage({ adminOnly: true }).then((user) => {
  if (!user) return;
  loadZones();
  loadClosures();
});
