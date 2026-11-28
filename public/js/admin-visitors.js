// 김명관 / 60220889 — 관리사무소 방문차량 조회 (날짜 · 차량번호 검색)
const filter = $('#filter');
const listBox = $('#list');

async function load() {
  const entries = [...new FormData(filter)].filter(([, value]) => value.trim() !== '');
  const query = new URLSearchParams(entries).toString();
  listBox.replaceChildren(skeletonList(4));
  const result = await api(`/visitors${query ? `?${query}` : ''}`);
  if (!result.ok) {
    listBox.replaceChildren(h('div', { class: 'list' }, emptyState('info', '불러오지 못했습니다', errorText(result))));
    return;
  }
  if (result.data.length === 0) {
    listBox.replaceChildren(h('div', { class: 'list' }, emptyState('search', '조건에 맞는 방문차량이 없습니다')));
    return;
  }
  const rows = result.data.map((v) => {
    const row = h('tr', { class: 'clickable' },
      h('td', {}, plate(v.plate, 'sm')),
      h('td', {}, v.user.name),
      h('td', {}, fmtRange(v.startAt, v.endAt)),
      h('td', { class: 'hide-sm' }, v.memo || '—'),
      h('td', {}, visitState(v)));
    row.addEventListener('click', () => { location.href = `/visitor-detail.html?id=${v.id}`; });
    return row;
  });
  listBox.replaceChildren(
    h('p', { class: 'muted', style: 'margin-bottom:10px' }, `${result.data.length}건`),
    h('div', { class: 'list table-wrap' }, h('table', { class: 'table' },
      h('thead', {}, h('tr', {}, h('th', {}, '차량번호'), h('th', {}, '등록 주민'), h('th', {}, '방문 기간'),
        h('th', { class: 'hide-sm' }, '메모'), h('th', {}, '상태'))),
      h('tbody', {}, rows))));
}

filter.addEventListener('submit', (event) => {
  event.preventDefault();
  load();
});
filter.addEventListener('reset', () => setTimeout(load, 0));
filter.elements.date.addEventListener('change', load);

initPage({ adminOnly: true }).then((user) => { if (user) load(); });
