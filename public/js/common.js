// 김명관 / 60220889
// 모든 화면이 공통으로 사용하는 함수 — fetch 요청, 로그인 확인, 상단 메뉴, 알림
// 서버에서 받은 값은 textContent로만 화면에 넣음 (HTML로 해석되지 않도록 — XSS 방지)

const POLL_INTERVAL_MS = 20_000;

const REQUEST_STATUS_LABEL = {
  PENDING: '응답 대기', PROPOSED: '대체 시각 제안됨', ACCEPTED: '수락됨',
  AGREED: '합의됨', DECLINED: '제안 거절', CLOSED: '종료',
};
const ZONE_TYPE_LABEL = { ALL: '전체 이용', RESIDENT: '입주민 전용', VISITOR: '방문차량 전용' };

// fetch 요청 — JSON 요청과 응답. 로그인이 풀렸으면(401) 로그인 화면으로 이동
async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    return { ok: false, status: 0, data: { message: '서버에 연결할 수 없음' } };
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  const onLoginPage = location.pathname.endsWith('/login.html');
  if (res.status === 401 && !onLoginPage) location.href = '/login.html';
  return { ok: res.ok, status: res.status, data };
}

// 요소 생성 — 글자는 textContent로 설정
function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined && text !== null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text, onClick, className = 'btn') {
  const node = el('button', text, className);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

function link(text, href, className) {
  const node = el('a', text, className);
  node.href = href;
  return node;
}

const $ = (selector) => document.querySelector(selector);

function fmt(iso) {
  return new Date(iso).toLocaleString('ko-KR', {
    month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

// <input type="datetime-local"> 값(브라우저의 현지 시각) ↔ 서버의 ISO 문자열
function localInputToIso(value) {
  return new Date(value).toISOString();
}
function isoToLocalInput(iso) {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString().slice(0, 16);
}

function showMessage(target, text, isError = false) {
  target.textContent = text;
  target.className = isError ? 'msg error' : 'msg ok';
}

function errorText(result) {
  return result.data?.message ?? `요청 실패 (${result.status})`;
}

function qs(name) {
  return new URLSearchParams(location.search).get(name);
}

// 로그인 확인 후 상단 메뉴와 알림 확인을 시작 — 로그인하지 않았으면 null
async function requireUser({ adminOnly = false } = {}) {
  const result = await api('/auth/me');
  if (!result.ok) return null;
  const user = result.data;
  if (adminOnly && user.role !== 'ADMIN') {
    location.href = '/map.html';
    return null;
  }
  renderNav(user);
  startNotificationPolling(user);
  return user;
}

function renderNav(user) {
  const header = $('#nav');
  header.className = 'nav';
  const inner = el('div', null, 'nav-inner');
  inner.append(link(`${user.complexName} 주차장`, '/map.html', 'brand'));

  const menus = [
    ['/map.html', '주차장 지도'],
    ['/vehicles.html', '내 차량'],
    ['/double-parking.html', '이중주차'],
    ['/blocks.html', '차단 현황·알림'],
    ['/visitors.html', '방문차량'],
  ];
  if (user.role === 'ADMIN') {
    menus.push(['/admin-closures.html', '구역 통제'], ['/admin-visitors.html', '방문차량 조회']);
  }
  for (const [href, text] of menus) {
    const item = link(text, href);
    if (location.pathname === href) item.className = 'active';
    if (href === '/blocks.html') {
      const badge = el('span', '', 'badge');
      badge.id = 'noticeBadge';
      badge.hidden = true;
      item.append(badge);
    }
    inner.append(item);
  }

  inner.append(el('span', null, 'spacer'), el('span', `${user.name} 님`, 'who'));

  // 알림 권한은 사용자의 클릭으로 요청해야 브라우저가 허용함
  if ('Notification' in window && Notification.permission === 'default') {
    const allow = button('🔔 알림 켜기', async () => {
      await Notification.requestPermission();
      if (Notification.permission !== 'default') allow.remove();
    }, 'btn secondary');
    inner.append(allow);
  }

  inner.append(button('로그아웃', async () => {
    await api('/auth/logout', { method: 'POST' });
    location.href = '/login.html';
  }, 'btn secondary'));

  header.replaceChildren(inner);
}

// ── 알림: 배지 숫자와 브라우저 팝업 ─────────────────────

// 저장소를 사용할 수 없는 환경에서도 화면이 동작하도록 try로 감쌈
function readStorage(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function writeStorage(key, value) {
  try { localStorage.setItem(key, value); } catch { /* 저장하지 않아도 동작 */ }
}

let currentUserId = null;
let checking = false;

// 안 읽은 알림 수를 갱신하고, 새로 도착한 알림은 브라우저 팝업으로 표시
async function checkNotifications() {
  if (checking) return;   // 이전 확인이 끝나기 전의 중복 실행(같은 팝업 두 번) 방지
  checking = true;
  try {
    const result = await api('/notifications/unread-count');
    if (!result.ok) return;
    const { count, latestId } = result.data;

    const badge = $('#noticeBadge');
    if (badge) {
      badge.textContent = count;
      badge.hidden = count === 0;
    }

    const key = `lastNotifiedId:${currentUserId}`;
    const stored = readStorage(key);
    // 처음 접속했거나 DB를 초기화한 경우에는 기준값만 저장 (지난 알림을 팝업으로 띄우지 않음)
    if (stored === null || latestId < Number(stored)) {
      writeStorage(key, String(latestId));
      return;
    }
    if (latestId === Number(stored)) return;
    writeStorage(key, String(latestId));

    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const list = await api('/notifications?unread=true');
    if (!list.ok) return;
    for (const notice of list.data.filter((n) => n.id > Number(stored))) {
      const popup = new Notification('주차 알림', { body: notice.message, tag: `n${notice.id}` });
      popup.onclick = () => {
        window.focus();
        location.href = '/blocks.html';
      };
    }
    // 알림함을 보고 있으면 새 알림이 바로 보이도록 화면에 알림
    window.dispatchEvent(new Event('new-notification'));
  } finally {
    checking = false;
  }
}

function startNotificationPolling(user) {
  currentUserId = user.id;
  checkNotifications();
  setInterval(checkNotifications, POLL_INTERVAL_MS);
}

// ── 고유③ 구역 안내 표시 — 상세 화면과 등록 화면이 함께 사용 ──
function renderGuide(container, guide) {
  const title = el('p', guide.message);

  const ok = el('div', null, 'guide-box ok');
  ok.append(el('h3', '이용 가능한 구역'));
  const okList = el('ul');
  for (const zone of guide.available) {
    okList.append(el('li',
      `${zone.floor} ${zone.name} · ${zone.spaceCount}면 (${ZONE_TYPE_LABEL[zone.allowedType]})`));
  }
  ok.append(guide.available.length ? okList : el('p', '없음'));

  container.replaceChildren(title, ok);

  if (guide.restricted.length) {
    const limit = el('div', null, 'guide-box limit');
    limit.append(el('h3', '통제로 이용이 제한되는 구역'));
    const list = el('ul');
    for (const zone of guide.restricted) {
      const times = zone.closures
        .map((c) => `${fmt(c.startAt)} ~ ${fmt(c.endAt)} ${c.reason}`).join(', ');
      list.append(el('li', `${zone.floor} ${zone.name} — ${times}`));
    }
    limit.append(list);
    container.append(limit);
  }
}

// 방문차량 표 — 입주민 목록과 관리사무소 조회 화면이 함께 사용
function renderVisitorRows(tbody, visitors, { showOwner = false } = {}) {
  tbody.replaceChildren();
  for (const visitor of visitors) {
    const row = el('tr', null, 'clickable');
    const href = `/visitor-detail.html?id=${visitor.id}`;
    const plateCell = el('td');
    plateCell.append(link(visitor.plate, href));
    if (showOwner) row.append(el('td', visitor.user.name));
    row.append(
      plateCell,
      el('td', `${fmt(visitor.startAt)} ~ ${fmt(visitor.endAt)}`),
      el('td', visitor.memo),
    );
    row.addEventListener('click', () => { location.href = href; });
    tbody.append(row);
  }
}
