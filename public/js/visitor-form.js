// 김명관 / 60220889 — 방문차량 등록·수정 (고유③ 구역 미리 보기)
const form = $('#form');
const message = $('#message');
const guide = $('#guide');
const id = qs('id');   // id가 있으면 수정 모드
let previewSequence = 0;

// 방문 시간이 바뀔 때마다 이용 가능한 구역을 미리 보여 줌
async function preview() {
  const { startAt, endAt } = form.elements;
  if (!startAt.value || !endAt.value) return;
  const sequence = ++previewSequence;
  const params = new URLSearchParams({
    startAt: localInputToIso(startAt.value),
    endAt: localInputToIso(endAt.value),
  });
  const result = await api(`/zones/guide?${params}`);
  if (sequence !== previewSequence) return;   // 늦게 도착한 이전 응답은 무시
  if (!result.ok) {
    guide.replaceChildren(el('p', errorText(result), 'msg error'));
    return;
  }
  renderGuide(guide, result.data);
}

async function loadExisting() {
  const result = await api(`/visitors/${encodeURIComponent(id)}`);
  if (!result.ok) {
    showMessage(message, errorText(result), true);
    return;
  }
  const visitor = result.data;
  form.elements.plate.value = visitor.plate;
  form.elements.startAt.value = isoToLocalInput(visitor.startAt);
  form.elements.endAt.value = isoToLocalInput(visitor.endAt);
  form.elements.memo.value = visitor.memo;
  preview();
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const body = {
    plate: form.elements.plate.value,
    startAt: localInputToIso(form.elements.startAt.value),
    endAt: localInputToIso(form.elements.endAt.value),
    memo: form.elements.memo.value,
  };
  const result = id
    ? await api(`/visitors/${encodeURIComponent(id)}`, { method: 'PATCH', body })
    : await api('/visitors', { method: 'POST', body });
  if (!result.ok) {
    showMessage(message, errorText(result), true);
    return;
  }
  location.href = `/visitor-detail.html?id=${result.data.id}`;
});

form.elements.startAt.addEventListener('change', preview);
form.elements.endAt.addEventListener('change', preview);

requireUser().then((user) => {
  if (!user || !id) return;
  $('#title').textContent = '방문차량 수정';
  loadExisting();
});
