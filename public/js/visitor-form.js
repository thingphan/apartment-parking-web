// 김명관 / 60220889 — 방문차량 등록·수정 (고유③ 구역 미리 보기)
const form = $('#form');
const submit = $('#submit');
const guideBox = $('#guide');
const id = qs('id');   // id가 있으면 수정 모드
const { startAt, endAt } = form.elements;
let previewSequence = 0;

function guidePlaceholder() {
  guideBox.replaceChildren(emptyState('calendar', '방문 시간을 입력해 주세요'));
}

// 방문 시간이 바뀔 때마다 이용 가능한 구역을 미리 보여 줌
async function preview() {
  // 값이 비었거나 잘못된 경우에도 번호를 올려, 늦게 도착한 이전 응답이 화면을 덮지 못하게 함
  const sequence = ++previewSequence;
  if (!startAt.value || !endAt.value) {
    guidePlaceholder();
    return;
  }
  if (new Date(endAt.value) <= new Date(startAt.value)) {
    guideBox.replaceChildren(h('div', { class: 'alert' }, icon('info', 18), h('span', {}, '종료 시각이 시작 시각보다 늦어야 해요.')));
    return;
  }
  guideBox.replaceChildren(h('div', { class: 'skeleton', style: 'height:160px' }));
  const params = new URLSearchParams({ startAt: localInputToIso(startAt.value), endAt: localInputToIso(endAt.value) });
  const result = await api(`/zones/guide?${params}`);
  if (sequence !== previewSequence) return;   // 늦게 도착한 이전 응답은 무시
  if (!result.ok) {
    guideBox.replaceChildren(h('div', { class: 'alert' }, icon('info', 18), h('span', {}, errorText(result))));
    return;
  }
  renderGuide(guideBox, result.data);
}

// 머무는 시간 버튼 — 시작 시각 기준으로 종료 시각을 채움 (시작이 비어 있으면 다음 정시부터)
function durationChips() {
  const wrap = h('div', { class: 'chips' });
  for (const [label, hours] of [['2시간', 2], ['4시간', 4], ['하루', 24], ['1박 2일', 30]]) {
    const chip = h('button', { type: 'button', class: 'chip' }, label);
    chip.addEventListener('click', () => {
      if (!startAt.value) {
        const next = new Date();
        next.setHours(next.getHours() + 1, 0, 0, 0);
        startAt.value = dateToLocalInput(next);
      }
      endAt.value = dateToLocalInput(new Date(new Date(startAt.value).getTime() + hours * 3_600_000));
      wrap.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === chip));
      preview();
    });
    wrap.append(chip);
  }
  endAt.addEventListener('input', () => wrap.querySelectorAll('.chip').forEach((c) => c.classList.remove('active')));
  return wrap;
}

async function loadExisting() {
  const result = await api(`/visitors/${encodeURIComponent(id)}`);
  if (!result.ok) {
    formError(form, errorText(result));
    submit.disabled = true;
    return;
  }
  const visitor = result.data;
  form.elements.plate.value = visitor.plate;
  startAt.value = isoToLocalInput(visitor.startAt);
  endAt.value = isoToLocalInput(visitor.endAt);
  form.elements.memo.value = visitor.memo;
  renderGuide(guideBox, visitor.zoneGuide);
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  formError(form, null);
  const plateInput = form.elements.plate;
  if (!plateInput.value.trim()) {
    formError(form, '방문 차량번호를 입력해 주세요.');
    plateInput.focus();
    return;
  }
  if (!startAt.value || !endAt.value) {
    formError(form, '방문 시작과 종료 시각을 입력해 주세요.');
    return;
  }
  const body = {
    plate: plateInput.value,
    startAt: localInputToIso(startAt.value),
    endAt: localInputToIso(endAt.value),
    memo: form.elements.memo.value,
  };
  const result = await withLoading(submit, () => (id
    ? api(`/visitors/${encodeURIComponent(id)}`, { method: 'PATCH', body })
    : api('/visitors', { method: 'POST', body })));
  if (!result.ok) {
    formError(form, errorText(result));
    return;
  }
  location.href = `/visitor-detail.html?id=${result.data.id}`;
});

startAt.addEventListener('change', preview);
endAt.addEventListener('change', preview);
$('#durationChips').append(durationChips());

initPage();
if (id) {
  $('#title').textContent = '방문차량 수정';
  document.title = `방문차량 수정 · ${BRAND}`;
  submit.textContent = '수정 저장';
  guideBox.replaceChildren(h('div', { class: 'skeleton', style: 'height:160px' }));
  loadExisting();
} else {
  guidePlaceholder();
  form.elements.plate.focus();
}
