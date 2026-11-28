// 김명관 / 60220889 — 방문차량 상세 (고유③ 구역 안내 포함)
const id = qs('id');

async function removeVisitor(visitor, button) {
  const ok = await confirmDialog({
    title: '방문 등록을 삭제할까요?',
    message: `${visitor.plate} · ${fmtRange(visitor.startAt, visitor.endAt)}`,
    confirmText: '삭제', danger: true,
  });
  if (!ok) return;
  const result = await withLoading(button, () => api(`/visitors/${visitor.id}`, { method: 'DELETE' }));
  if (!result.ok) {
    toastError(result);
    return;
  }
  location.href = '/visitors.html';
}

async function load() {
  const [result, user] = await Promise.all([api(`/visitors/${encodeURIComponent(id)}`), initPage()]);
  if (!user) return;
  if (!result.ok) {
    $('#title').textContent = '방문차량';
    $('#guide').replaceChildren(h('div', { class: 'list' }, emptyState('info', '방문차량을 찾을 수 없습니다', errorText(result),
      h('a', { class: 'btn secondary sm', href: '/visitors.html' }, '목록으로'))));
    $('#info').closest('.card').hidden = true;
    return;
  }
  const visitor = result.data;
  if (user.role === 'ADMIN' && visitor.userId !== user.id) {
    $('#back').href = '/admin-visitors.html';
  }
  $('#title').replaceChildren(plate(visitor.plate, 'lg'));
  document.title = `${visitor.plate} · ${BRAND}`;

  // 작성자 본인에게만 수정·삭제 버튼 표시 (서버에서도 403으로 확인)
  if (visitor.userId === user.id) {
    const del = h('button', { type: 'button', class: 'btn danger' }, icon('trash', 18), '삭제');
    del.addEventListener('click', () => removeVisitor(visitor, del));
    $('#actions').replaceChildren(
      h('a', { class: 'btn secondary', href: `/visitor-form.html?id=${visitor.id}` }, icon('edit', 18), '수정'), del);
  }

  $('#info').replaceChildren(
    h('div', { class: 'card-head', style: 'margin-bottom:16px' }, h('p', { class: 'card-title' }, '방문 정보'), visitState(visitor)),
    h('dl', { class: 'kv' },
      h('dt', {}, '방문 시작'), h('dd', {}, fmtWhen(visitor.startAt)),
      h('dt', {}, '방문 종료'), h('dd', {}, fmtWhen(visitor.endAt)),
      h('dt', {}, '메모'), h('dd', {}, visitor.memo || '없음'),
      h('dt', {}, '등록 주민'), h('dd', {}, visitor.user.name)));
  renderGuide($('#guide'), visitor.zoneGuide);
}

if (id) load();
else location.replace('/visitors.html');
