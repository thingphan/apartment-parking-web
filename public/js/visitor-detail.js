// 김명관 / 60220889 — 방문차량 상세 (고유③ 구역 안내 포함)
const message = $('#message');
const info = $('#info');
const id = qs('id');

async function removeVisitor(visitor) {
  if (!confirm(`${visitor.plate} 방문 등록을 삭제할까요?`)) return;
  const result = await api(`/visitors/${visitor.id}`, { method: 'DELETE' });
  if (!result.ok) {
    showMessage(message, errorText(result), true);
    return;
  }
  location.href = '/visitors.html';
}

async function load(user) {
  const result = await api(`/visitors/${encodeURIComponent(id)}`);
  if (!result.ok) {
    showMessage(message, errorText(result), true);
    return;
  }
  const visitor = result.data;
  const card = el('article', null, 'card');
  card.append(
    el('h3', visitor.plate),
    el('p', `방문 시작: ${fmt(visitor.startAt)}`),
    el('p', `방문 종료: ${fmt(visitor.endAt)}`),
    el('p', `메모: ${visitor.memo || '없음'}`),
    el('p', `등록 주민: ${visitor.user.name}`),
  );
  // 작성자 본인에게만 수정·삭제 버튼 표시 (서버에서도 403으로 확인)
  if (visitor.userId === user.id) {
    const actions = el('div', null, 'actions');
    actions.append(
      link('수정', `/visitor-form.html?id=${visitor.id}`, 'btn secondary'),
      button('삭제', () => removeVisitor(visitor), 'btn danger'),
    );
    card.append(actions);
  }
  info.replaceChildren(card);
  renderGuide($('#guide'), visitor.zoneGuide);
}

requireUser().then((user) => {
  if (!user) return;
  if (!id) {
    showMessage(message, '방문차량이 지정되지 않았습니다.', true);
    return;
  }
  load(user);
});
