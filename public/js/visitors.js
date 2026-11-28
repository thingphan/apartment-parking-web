// 김명관 / 60220889 — 내 방문차량 목록과 검색
const filter = $('#filter');
const message = $('#message');
const rows = $('#rows');

async function load() {
  // 입력한 검색 조건만 query string으로 전달
  const params = new URLSearchParams(
    [...new FormData(filter)].filter(([, value]) => value.trim() !== ''),
  );
  const result = await api(`/visitors?${params}`);
  if (!result.ok) {
    showMessage(message, errorText(result), true);
    return;
  }
  renderVisitorRows(rows, result.data);
  showMessage(message, `${result.data.length}건`);
}

filter.addEventListener('submit', (event) => {
  event.preventDefault();
  load();
});
// reset 이벤트는 입력값이 비워지기 전에 발생하므로 다음 차례에 조회
filter.addEventListener('reset', () => setTimeout(load, 0));

requireUser().then((user) => {
  if (!user) return;
  // 관리사무소 계정은 단지 전체가 조회되므로 전용 화면으로 이동
  if (user.role === 'ADMIN') {
    location.replace('/admin-visitors.html');
    return;
  }
  load();
});
