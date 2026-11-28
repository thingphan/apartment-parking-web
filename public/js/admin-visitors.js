// 김명관 / 60220889 — 관리사무소 방문차량 조회 (날짜 · 차량번호 검색)
const filter = $('#filter');
const message = $('#message');
const rows = $('#rows');

async function load() {
  const params = new URLSearchParams(
    [...new FormData(filter)].filter(([, value]) => value.trim() !== ''),
  );
  const result = await api(`/visitors?${params}`);
  if (!result.ok) {
    showMessage(message, errorText(result), true);
    return;
  }
  renderVisitorRows(rows, result.data, { showOwner: true });
  showMessage(message, `${result.data.length}건`);
}

filter.addEventListener('submit', (event) => {
  event.preventDefault();
  load();
});
filter.addEventListener('reset', () => setTimeout(load, 0));

requireUser({ adminOnly: true }).then((user) => { if (user) load(); });
