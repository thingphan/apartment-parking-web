// 김명관 / 60220889 — 내 방문차량 목록과 검색
const filter = $('#filter');
const list = $('#list');

// 입력한 검색 조건만 query string으로 전달 (빈 값은 보내지 않음)
function queryString() {
  const entries = [...new FormData(filter)].filter(([, value]) => value.trim() !== '');
  return new URLSearchParams(entries).toString();
}

function visitorRow(v) {
  return h('a', { class: 'list-row', href: `/visitor-detail.html?id=${v.id}` },
    h('span', { class: 'row-icon success' }, icon('visitor', 20)),
    h('div', { class: 'grow' },
      h('div', { class: 'title' }, plate(v.plate, 'sm'), visitState(v)),
      h('div', { class: 'sub' }, fmtRange(v.startAt, v.endAt) + (v.memo ? ` · ${v.memo}` : ''))),
    h('span', { class: 'chev' }, icon('chevronRight', 18)));
}

async function load() {
  const query = queryString();
  list.replaceChildren(skeletonList(3));
  const result = await api(`/visitors${query ? `?${query}` : ''}`);
  if (!result.ok) {
    list.replaceChildren(h('div', { class: 'list' }, emptyState('info', '불러오지 못했습니다', errorText(result))));
    return;
  }
  if (result.data.length === 0) {
    list.replaceChildren(h('div', { class: 'list' }, query
      ? emptyState('search', '검색 결과가 없습니다', '날짜나 차량번호를 바꿔 다시 찾아보세요.')
      : emptyState('visitor', '등록한 방문차량이 없습니다', '방문 예정인 차량을 미리 등록하면 주차 구역도 안내해 드려요.',
        h('a', { class: 'btn soft sm', href: '/visitor-form.html' }, '방문차량 등록'))));
    return;
  }
  // 다가오는 방문을 먼저, 끝난 방문은 아래로
  const now = Date.now();
  const upcoming = result.data.filter((v) => new Date(v.endAt).getTime() > now);
  const past = result.data.filter((v) => new Date(v.endAt).getTime() <= now).reverse();
  const nodes = [];
  if (upcoming.length) nodes.push(h('div', { class: 'list' }, upcoming.map(visitorRow)));
  if (past.length) {
    nodes.push(h('div', { class: 'section-head', style: 'margin-top:24px' }, h('h2', {}, '지난 방문')),
      h('div', { class: 'list' }, past.map(visitorRow)));
  }
  list.replaceChildren(...nodes);
}

filter.addEventListener('submit', (event) => {
  event.preventDefault();
  load();
});
// reset 이벤트는 입력값이 비워지기 전에 발생하므로 다음 차례에 조회
filter.addEventListener('reset', () => setTimeout(load, 0));
filter.elements.date.addEventListener('change', load);

initPage().then((user) => {
  // 관리사무소 계정은 단지 전체 조회 화면 사용
  if (user?.role === 'ADMIN') location.replace('/admin-visitors.html');
});
load();
