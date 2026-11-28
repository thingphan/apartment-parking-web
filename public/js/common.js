// 김명관 / 60220889
// 모든 화면이 공통으로 사용하는 모듈 — fetch 요청, 화면 요소 생성, 헤더·탭바, 알림, 토스트, 확인창
// 서버에서 받은 값은 textContent로만 넣음 (HTML로 해석되지 않도록 — XSS 방지)

const BRAND = '단지주차';
const POLL_INTERVAL_MS = 20_000;

const REQUEST_STATUS = {
  PENDING: ['응답 대기', 'warning'],
  PROPOSED: ['시각 제안됨', 'primary'],
  ACCEPTED: ['수락됨', 'success'],
  AGREED: ['합의됨', 'success'],
  DECLINED: ['제안 거절', ''],
  CLOSED: ['종료', ''],
};
const ZONE_TYPE = {
  ALL: ['전체 이용', ''],
  RESIDENT: ['입주민 전용', 'primary'],
  VISITOR: ['방문차량 전용', 'success'],
};
const NOTICE_STYLE = {
  DOUBLE_PARKED: ['alert', 'warning'],
  TIME_CHANGED: ['clock', 'primary'],
  MOVE_REQUESTED: ['message', 'primary'],
  TIME_PROPOSED: ['clock', 'primary'],
  REQUEST_ACCEPTED: ['check', 'success'],
  PROPOSAL_AGREED: ['check', 'success'],
  PROPOSAL_DECLINED: ['x', 'danger'],
  MOVED: ['car', 'success'],
};

// ── 아이콘 (24×24, 선 아이콘) ─────────────────────────
const ICONS = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  parking: 'M4 4h16v16H4zM10 16V8h3a2.5 2.5 0 0 1 0 5h-3',
  car: 'M5 17h14M6.5 17v2.5M17.5 17v2.5M3 17v-4l2.2-5.5A2 2 0 0 1 7.1 6h9.8a2 2 0 0 1 1.9 1.5L21 13v4M3 13h18M7 14.5h1M16 14.5h1',
  alert: 'M12 3.5 2.5 20h19zM12 10v4.5M12 17.2h.01',
  visitor: 'M15 20a6 6 0 0 0-12 0M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M19 8v6M16 11h6',
  bell: 'M6 9a6 6 0 1 1 12 0c0 6.5 2.5 8.5 2.5 8.5h-17S6 15.5 6 9M10.3 21a2 2 0 0 0 3.4 0',
  calendar: 'M4 6.5A1.5 1.5 0 0 1 5.5 5h13A1.5 1.5 0 0 1 20 6.5v13a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19.5zM16 3v4M8 3v4M4 10h16',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7.5V12l3 2',
  pin: 'M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12M12 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5 10 17.5l9-10',
  x: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  chevronRight: 'M9.5 6l6 6-6 6',
  chevronLeft: 'M14.5 6l-6 6 6 6',
  logout: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16.5 5.5 12 10 7.5M5.5 12H15',
  shield: 'M12 3 4.5 6v6c0 4.6 3.2 7.8 7.5 9 4.3-1.2 7.5-4.4 7.5-9V6z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M20 20l-4-4',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  message: 'M4 5.5h16v11H9l-5 4z',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 11v5M12 7.8h.01',
  cone: 'M12 3 18 20H6zM8.2 14h7.6M9.8 9h4.4M4 20h16',
  arrowRight: 'M5 12h14M13 6l6 6-6 6',
  send: 'M20.5 3.5 10 14M20.5 3.5 14 20.5l-4-6.5-6.5-4z',
  layers: 'M12 3 3 8l9 5 9-5zM3 13l9 5 9-5',
};

function icon(name, size = 20, strokeWidth = 1.8) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', strokeWidth);
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', ICONS[name] ?? '');
  svg.append(path);
  return svg;
}

// ── 화면 요소 생성 ───────────────────────────────────
// h('div', { class: 'card', onclick }, '글자', 자식요소) — 글자는 텍스트 노드로만 추가
function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'text') node.textContent = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child === undefined || child === null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

const $ = (selector, root = document) => root.querySelector(selector);

function plate(value, size = '') {
  return h('span', { class: `plate ${size}`.trim() }, value);
}

function badge(text, tone = '', withDot = false) {
  return h('span', { class: `badge ${tone}`.trim() }, withDot ? h('i', { class: 'dot' }) : null, text);
}

function requestBadge(status) {
  const [text, tone] = REQUEST_STATUS[status] ?? [status, ''];
  return badge(text, tone, status === 'PENDING' || status === 'PROPOSED');
}

function zoneTypeBadge(type) {
  const [text, tone] = ZONE_TYPE[type] ?? [type, ''];
  return badge(text, tone);
}

function emptyState(iconName, title, description, action) {
  return h('div', { class: 'empty' },
    h('div', { class: 'empty-icon' }, icon(iconName, 24)),
    h('strong', {}, title),
    description ? h('p', {}, description) : null,
    action ?? null);
}

function skeletonList(rows = 3) {
  return h('div', { class: 'list' }, Array.from({ length: rows }, () => h('div', { class: 'skeleton-row' },
    h('div', { class: 'skeleton', style: 'width:40px;height:40px;border-radius:12px' }),
    h('div', { style: 'flex:1' },
      h('div', { class: 'skeleton', style: 'width:42%;height:15px' }),
      h('div', { class: 'skeleton', style: 'width:64%;height:13px;margin-top:8px' })))));
}

// ── 시간 표시 ─────────────────────────────────────
const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];
const pad2 = (n) => String(n).padStart(2, '0');

function fmtTime(iso) {
  const d = new Date(iso);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
function fmtDate(iso) {
  const d = new Date(iso);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAY[d.getDay()]})`;
}
function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}
// 오늘 · 내일은 날짜 대신 단어로 — 예) "내일 07:30", "12월 20일 (일) 09:00"
function fmtWhen(iso) {
  const d = new Date(iso);
  const today = new Date();
  const tomorrow = new Date(today.getTime() + 86_400_000);
  if (sameDay(d, today)) return `오늘 ${fmtTime(iso)}`;
  if (sameDay(d, tomorrow)) return `내일 ${fmtTime(iso)}`;
  return `${fmtDate(iso)} ${fmtTime(iso)}`;
}
function fmtRange(startIso, endIso) {
  const s = new Date(startIso);
  const e = new Date(endIso);
  if (sameDay(s, e)) return `${fmtDate(startIso)} ${fmtTime(startIso)} – ${fmtTime(endIso)}`;
  return `${fmtDate(startIso)} ${fmtTime(startIso)} – ${fmtDate(endIso)} ${fmtTime(endIso)}`;
}
function fmtAgo(iso) {
  const sec = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (sec < 60) return '방금 전';
  if (sec < 3600) return `${Math.floor(sec / 60)}분 전`;
  if (sec < 86_400) return `${Math.floor(sec / 3600)}시간 전`;
  return fmtDate(iso);
}
// 남은 시간 — 예) "2시간 10분 후"
function fmtUntil(iso) {
  const min = Math.round((new Date(iso).getTime() - Date.now()) / 60_000);
  if (min <= 0) return '시간 지남';
  if (min < 60) return `${min}분 후`;
  const hours = Math.floor(min / 60);
  return min % 60 ? `${hours}시간 ${min % 60}분 후` : `${hours}시간 후`;
}

// <input type="datetime-local"> 값(브라우저 현지 시각) ↔ 서버의 ISO 문자열
function localInputToIso(value) {
  return new Date(value).toISOString();
}
function isoToLocalInput(iso) {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
function dateToLocalInput(date) {
  return isoToLocalInput(date.toISOString());
}

// 시각 빠른 선택 — "+1시간", "내일 07:00"을 누르면 입력칸을 채움
function timeChips(input, presets, onPick) {
  const wrap = h('div', { class: 'chips' });
  for (const preset of presets) {
    const chip = h('button', {
      type: 'button', class: 'chip',
      onclick: () => {
        input.value = dateToLocalInput(preset.at());
        input.dispatchEvent(new Event('change'));
        wrap.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === chip));
        onPick?.();
      },
    }, preset.label);
    wrap.append(chip);
  }
  input.addEventListener('input', () => wrap.querySelectorAll('.chip').forEach((c) => c.classList.remove('active')));
  return wrap;
}
const after = (minutes) => () => {
  const d = new Date(Date.now() + minutes * 60_000);
  d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5, 0, 0);   // 5분 단위로 맞춤
  return d;
};
const tomorrowAt = (hour, minute = 0) => () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(hour, minute, 0, 0);
  return d;
};

// ── 서버 요청 ─────────────────────────────────────
async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    return { ok: false, status: 0, data: { message: '서버에 연결할 수 없습니다. 네트워크를 확인해 주세요.' } };
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  // 로그인이 풀렸으면 로그인 화면으로 (원래 보던 화면으로 돌아올 수 있게 주소 전달)
  if (res.status === 401 && !location.pathname.endsWith('/login.html')) {
    try { sessionStorage.removeItem('me'); } catch { /* 무시 */ }
    location.href = `/login.html?next=${encodeURIComponent(location.pathname + location.search)}`;
  }
  return { ok: res.ok, status: res.status, data };
}

function errorText(result) {
  return result.data?.message ?? `요청을 처리하지 못했습니다 (${result.status})`;
}

function qs(name) {
  return new URLSearchParams(location.search).get(name);
}

// 버튼을 누르면 로딩 표시 — 처리하는 동안 중복 클릭 방지
async function withLoading(button, task) {
  if (!button || button.classList.contains('loading')) return undefined;
  button.classList.add('loading');
  button.disabled = true;
  try {
    return await task();
  } finally {
    button.classList.remove('loading');
    button.disabled = false;
  }
}

// ── 토스트 · 확인창 ──────────────────────────────────
function toast(message, type = 'success') {
  let area = $('#toastArea');
  if (!area) {
    area = h('div', { id: 'toastArea', class: 'toast-area', role: 'status', 'aria-live': 'polite' });
    document.body.append(area);
  }
  const item = h('div', { class: `toast ${type === 'error' ? 'error' : ''}` },
    icon(type === 'error' ? 'info' : 'check', 18, 2), message);
  area.append(item);
  setTimeout(() => {
    item.classList.add('out');
    setTimeout(() => item.remove(), 220);
  }, type === 'error' ? 4200 : 2600);
}

function toastError(result) {
  toast(errorText(result), 'error');
}

function confirmDialog({ title, message, confirmText = '확인', danger = false }) {
  return new Promise((resolve) => {
    const dialog = h('dialog', { class: 'modal' });
    const close = (value) => {
      dialog.close();
      dialog.remove();
      resolve(value);
    };
    dialog.append(
      h('div', { class: 'modal-body' }, h('h3', {}, title), message ? h('p', {}, message) : null),
      h('div', { class: 'modal-foot' },
        h('button', { type: 'button', class: 'btn secondary', onclick: () => close(false) }, '취소'),
        h('button', { type: 'button', class: `btn ${danger ? 'danger-solid' : ''}`, onclick: () => close(true) }, confirmText)),
    );
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      close(false);
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}

// 폼 아래 오류 메시지
function formError(form, text) {
  let box = $('.form-error', form);
  if (!text) {
    box?.remove();
    return;
  }
  if (!box) {
    box = h('div', { class: 'alert form-error', role: 'alert' });
    form.prepend(box);
  }
  box.replaceChildren(icon('info', 18), h('span', {}, text));
}

// ── 헤더 · 탭바 · 로그인 확인 ─────────────────────────
function navItems(user) {
  const items = [
    ['/home.html', '홈', 'home'],
    ['/map.html', '주차장', 'parking'],
    ['/double-parking.html', '이중주차', 'layers'],
    ['/blocks.html', '차단 현황', 'alert'],
    [user.role === 'ADMIN' ? '/admin-visitors.html' : '/visitors.html', '방문차량', 'visitor'],
    ['/vehicles.html', '내 차량', 'car'],
  ];
  if (user.role === 'ADMIN') items.push(['/admin-closures.html', '구역 통제', 'cone']);
  return items;
}

// 화면마다 메뉴의 어떤 항목을 켤지 (상세 화면은 상위 메뉴)
const ACTIVE_ALIAS = {
  '/visitor-detail.html': '/visitors.html',
  '/visitor-form.html': '/visitors.html',
  '/move-request.html': '/blocks.html',
  '/': '/home.html',
  '/index.html': '/home.html',
};

function isActive(href) {
  const path = ACTIVE_ALIAS[location.pathname] ?? location.pathname;
  if (path === href) return true;
  return href === '/admin-visitors.html' && path === '/visitors.html';
}

let openPopover = null;
function closePopover() {
  openPopover?.remove();
  openPopover = null;
}
document.addEventListener('click', (event) => {
  if (openPopover && !openPopover.contains(event.target) && !event.target.closest('[data-popover]')) closePopover();
});
document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closePopover(); });

function renderHeader(user) {
  let header = $('#appHeader');
  if (!header) {
    header = h('header', { id: 'appHeader' });
    document.body.prepend(header);
  }
  header.className = 'app-header';

  const nav = h('nav', { class: 'main-nav', 'aria-label': '주요 메뉴' });
  navItems(user).forEach(([href, text], index, all) => {
    if (user.role === 'ADMIN' && index === all.length - 1) nav.append(h('span', { class: 'divider' }));
    nav.append(h('a', { href, class: isActive(href) ? 'active' : '' }, text));
  });

  const bell = h('button', {
    type: 'button', class: 'icon-btn', 'aria-label': '알림', 'data-popover': 'notice',
    onclick: () => (openPopover?.dataset.kind === 'notice' ? closePopover() : showNoticePopover()),
  }, icon('bell', 22), h('span', { id: 'noticeBadge', class: 'dot-badge', hidden: true }));

  const avatar = h('button', {
    type: 'button', class: 'avatar-btn', 'aria-label': '내 정보', 'data-popover': 'user',
    onclick: () => (openPopover?.dataset.kind === 'user' ? closePopover() : showUserPopover(user)),
  }, h('span', { class: 'avatar' }, user.name.slice(0, 1)), h('span', { class: 'who' }, user.name));

  header.replaceChildren(h('div', { class: 'header-inner' },
    h('a', { class: 'brand', href: '/home.html' },
      h('span', { class: 'brand-mark' }, 'P'),
      h('span', {}, BRAND, h('small', {}, user.complexName))),
    nav,
    h('div', { class: 'header-actions' }, bell, avatar)));

  // 모바일 하단 탭바 — 자주 쓰는 다섯 메뉴
  let tabBar = $('#tabBar');
  if (!tabBar) {
    tabBar = h('nav', { id: 'tabBar', class: 'tab-bar', 'aria-label': '하단 메뉴' });
    document.body.append(tabBar);
  }
  const tabs = navItems(user).filter(([href]) => href !== '/blocks.html' && href !== '/admin-closures.html');
  tabBar.replaceChildren(...tabs.map(([href, text, iconName]) =>
    h('a', { href, class: isActive(href) ? 'active' : '' }, icon(iconName, 22), text)));
}

function showUserPopover(user) {
  closePopover();
  const items = [
    h('div', { class: 'user-card' },
      h('strong', {}, `${user.name}${user.role === 'ADMIN' ? ' · 관리사무소' : ''}`),
      h('span', {}, `${user.email} · ${user.complexName}`)),
  ];
  if (user.role === 'ADMIN') {
    items.push(h('a', { class: 'menu-item', href: '/admin-closures.html' }, icon('cone', 18), '구역 통제 관리'));
    items.push(h('a', { class: 'menu-item', href: '/admin-visitors.html' }, icon('shield', 18), '방문차량 조회'));
  }
  if ('Notification' in window && Notification.permission === 'default') {
    items.push(h('button', {
      type: 'button', class: 'menu-item',
      onclick: async () => {
        closePopover();
        const result = await Notification.requestPermission();
        toast(result === 'granted' ? '브라우저 알림을 켰습니다.' : '브라우저 알림이 차단되었습니다.',
          result === 'granted' ? 'success' : 'error');
      },
    }, icon('bell', 18), '브라우저 알림 켜기'));
  }
  items.push(h('button', {
    type: 'button', class: 'menu-item',
    onclick: async () => {
      await api('/auth/logout', { method: 'POST' });
      try { sessionStorage.removeItem('me'); } catch { /* 무시 */ }
      location.href = '/login.html';
    },
  }, icon('logout', 18), '로그아웃'));
  openPopover = h('div', { class: 'popover', 'data-kind': 'user', style: 'width:280px' }, items);
  document.body.append(openPopover);
}

function noticeRow(notice, { compact = false } = {}) {
  const [iconName, tone] = NOTICE_STYLE[notice.type] ?? ['bell', ''];
  return h('button', {
    type: 'button', class: `notice-row ${notice.isRead ? '' : 'unread'}`,
    onclick: () => openNotice(notice),
  },
  h('span', { class: `row-icon ${tone}` }, icon(iconName, 18)),
  h('span', { class: 'body' }, notice.message, h('span', { class: 'time' }, fmtAgo(notice.createdAt))),
  !notice.isRead && !compact ? h('span', { class: 'unread-dot' }) : null);
}

// 알림을 누르면 읽음 처리 후 관련 화면으로 이동
async function openNotice(notice) {
  if (!notice.isRead) {
    notice.isRead = true;   // 화면은 바로 바꾸고 서버에는 이어서 저장 (기다리지 않음)
    api(`/notifications/${notice.id}/read`, { method: 'PATCH' }).then(checkNotifications);
  }
  closePopover();
  const target = notice.moveRequest
    ? `/move-request.html?targetId=${notice.moveRequest.targetId}`
    : (notice.type === 'DOUBLE_PARKED' || notice.type === 'TIME_CHANGED' || notice.type === 'MOVED')
      ? '/blocks.html' : '/double-parking.html';
  if (location.pathname + location.search === target) window.dispatchEvent(new Event('new-notification'));
  else location.href = target;
}

async function showNoticePopover() {
  closePopover();
  const list = h('div', { class: 'popover-list' }, skeletonList(3));
  openPopover = h('div', { class: 'popover', 'data-kind': 'notice' },
    h('div', { class: 'popover-head' }, h('strong', {}, '알림'),
      h('button', {
        type: 'button', class: 'btn ghost sm',
        onclick: async (event) => {
          await withLoading(event.currentTarget, () => api('/notifications/read-all', { method: 'PATCH' }));
          list.querySelectorAll('.unread').forEach((row) => row.classList.remove('unread'));
          checkNotifications();
          window.dispatchEvent(new Event('new-notification'));
        },
      }, '모두 읽음')),
    list,
    h('div', { class: 'popover-foot' }, h('a', { href: '/blocks.html#notices' }, '알림 전체 보기')));
  document.body.append(openPopover);

  const result = await api('/notifications');
  if (!result.ok) {
    list.replaceChildren(emptyState('info', '알림을 불러오지 못했습니다', errorText(result)));
    return;
  }
  list.replaceChildren(...(result.data.length
    ? result.data.slice(0, 8).map((n) => noticeRow(n, { compact: true }))
    : [emptyState('bell', '새 알림이 없습니다', '이중주차와 이동 요청 소식이 여기에 표시됩니다.')]));
}

// ── 알림 배지 · 브라우저 팝업 ─────────────────────────
function readStorage(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function writeStorage(key, value) {
  try { localStorage.setItem(key, value); } catch { /* 저장하지 않아도 동작 */ }
}

let currentUser = null;
let checking = false;

async function checkNotifications() {
  if (checking || !currentUser) return;
  checking = true;
  try {
    const result = await api('/notifications/unread-count');
    if (!result.ok) return;
    const { count, latestId } = result.data;
    const badgeEl = $('#noticeBadge');
    if (badgeEl) {
      badgeEl.textContent = count > 99 ? '99+' : count;
      badgeEl.hidden = count === 0;
    }

    const key = `lastNotifiedId:${currentUser.id}`;
    const stored = readStorage(key);
    // 처음 접속했거나 DB를 초기화한 경우에는 기준값만 저장 (지난 알림을 팝업으로 띄우지 않음)
    if (stored === null || latestId < Number(stored)) {
      writeStorage(key, String(latestId));
      return;
    }
    if (latestId === Number(stored)) return;
    writeStorage(key, String(latestId));
    window.dispatchEvent(new Event('new-notification'));

    const fresh = await api('/notifications?unread=true');
    if (!fresh.ok) return;
    const newOnes = fresh.data.filter((n) => n.id > Number(stored));
    if (newOnes[0]) toast(newOnes[0].message);
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    for (const notice of newOnes) {
      const popup = new Notification(BRAND, { body: notice.message, tag: `n${notice.id}` });
      popup.onclick = () => {
        window.focus();
        openNotice(notice);
      };
    }
  } finally {
    checking = false;
  }
}

// 화면 시작 — 로그인 확인, 헤더 표시, 알림 확인 시작. 로그인하지 않았으면 null
// 직전에 받은 사용자 정보로 헤더를 먼저 그려 화면이 바로 보이게 하고, 서버 확인은 이어서 진행
async function initPage({ adminOnly = false } = {}) {
  let cached = null;
  try { cached = JSON.parse(sessionStorage.getItem('me') ?? 'null'); } catch { /* 무시 */ }
  if (cached && !(adminOnly && cached.role !== 'ADMIN')) renderHeader(cached);

  const result = await api('/auth/me');
  if (!result.ok) return null;
  const user = result.data;
  try { sessionStorage.setItem('me', JSON.stringify(user)); } catch { /* 무시 */ }
  if (adminOnly && user.role !== 'ADMIN') {
    location.replace('/home.html');
    return null;
  }
  if (JSON.stringify(user) !== JSON.stringify(cached)) renderHeader(user);
  currentUser = user;
  checkNotifications();
  setInterval(checkNotifications, POLL_INTERVAL_MS);
  // 다른 탭에서 돌아왔을 때 바로 확인
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkNotifications(); });
  return user;
}

// ── 공통 화면 조각 ─────────────────────────────────
// 고유③ 구역 안내 — 상세 화면과 등록 화면이 함께 사용
function renderGuide(container, guide) {
  const rows = [];
  for (const zone of guide.available) {
    rows.push(h('div', { class: 'zone-line ok' },
      h('span', { class: 'row-icon' }, icon('check', 18, 2.2)),
      h('div', { class: 'grow' },
        h('strong', {}, `${zone.floor} ${zone.name}`),
        h('div', { class: 'sub' }, `${zone.spaceCount}면 · ${ZONE_TYPE[zone.allowedType][0]}`))));
  }
  for (const zone of guide.restricted) {
    rows.push(h('div', { class: 'zone-line limit' },
      h('span', { class: 'row-icon' }, icon('cone', 18)),
      h('div', { class: 'grow' },
        h('strong', {}, `${zone.floor} ${zone.name}`),
        ...zone.closures.map((c) => h('div', { class: 'sub' },
          `${fmtTime(c.startAt)}–${fmtTime(c.endAt)} ${c.reason}${sameDay(new Date(c.startAt), new Date(guide.startAt)) ? '' : ` (${fmtDate(c.startAt)})`}`))),
      badge('통제', 'warning')));
  }
  const summary = guide.available.length
    ? h('div', { class: 'alert info' }, icon('info', 18), h('span', {}, `방문 시간 동안 ${guide.available.length}개 구역에 주차할 수 있습니다.`))
    : h('div', { class: 'alert' }, icon('info', 18), h('span', {}, guide.message));
  container.replaceChildren(h('div', { class: 'guide' }, summary, ...rows));
}

// 방문 상태 — 예정 · 방문 중 · 종료
function visitState(visitor) {
  const now = Date.now();
  if (new Date(visitor.endAt).getTime() <= now) return badge('종료');
  if (new Date(visitor.startAt).getTime() <= now) return badge('방문 중', 'success', true);
  return badge('방문 예정', 'primary');
}

// HTML에 표시해 둔 아이콘 자리(<i data-icon="이름">)를 실제 아이콘으로 교체
document.querySelectorAll('[data-icon]').forEach((node) => {
  node.replaceWith(icon(node.dataset.icon, Number(node.dataset.size ?? 20)));
});
