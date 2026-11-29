// 김명관 / 60220889
// 모든 화면이 공통으로 사용하는 모듈 — fetch 요청, 화면 요소 생성, 헤더·탭바, 알림, 토스트, 확인창
// 서버에서 받은 값은 textContent로만 넣음 (HTML로 해석되지 않도록 — XSS 방지)

const BRAND = '차곡차곡';
const POLL_INTERVAL_MS = 20_000;

const REQUEST_STATUS = {
  PENDING: ['응답 대기', 'warning'],
  PROPOSED: ['시각 제안됨', 'primary'],
  ACCEPTED: ['수락됨', 'success'],
  AGREED: ['합의됨', 'success'],
  DECLINED: ['제안 거절', ''],
  CLOSED: ['종료', ''],
  CANCELLED: ['요청 취소', ''],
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
  REQUEST_CANCELLED: ['x', ''],
  MOVE_REMINDER: ['bell', 'warning'],
};

// ── 아이콘 (24×24, 선 아이콘) ─────────────────────────
// Lucide 0.468.0 SVG sprite: /icons.svg; license: /licenses/lucide.txt
function icon(name, size = 20, strokeWidth = 1.75) {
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
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('class', 'icon');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `/icons.svg#${name}`);
  svg.append(use);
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

function requestBadge(status, viewerRole = 'BLOCKED_OWNER') {
  let [text, tone] = REQUEST_STATUS[status] ?? [status, ''];
  if (status === 'PENDING' && viewerRole === 'PARKER') text = '응답 필요';
  if (status === 'PROPOSED') text = viewerRole === 'PARKER' ? '동의 대기' : '제안 확인';
  return badge(text, tone, status === 'PENDING' || status === 'PROPOSED');
}

function isOverdue(parking) {
  return parking.status === 'ACTIVE' && new Date(parking.expectedMoveAt).getTime() <= Date.now();
}

const reminderCooldowns = new Map();
function reminderButton(targetId) {
  const until = reminderCooldowns.get(targetId) ?? 0;
  const cooling = until > Date.now();
  const button = h('button', { type: 'button', class: 'btn secondary', disabled: cooling },
    cooling ? '잠시 후 다시 알림' : '다시 알림 보내기');
  const resetAfter = (time) => setTimeout(() => {
    button.disabled = false;
    button.textContent = '다시 알림 보내기';
  }, Math.max(0, time - Date.now()));
  if (cooling) resetAfter(until);
  button.addEventListener('click', async () => {
    const result = await withLoading(button, () => api(`/targets/${targetId}/remind`, { method: 'POST' }));
    if (result.data?.retryAt) {
      reminderCooldowns.set(targetId, new Date(result.data.retryAt).getTime());
      button.disabled = true;
      button.textContent = '잠시 후 다시 알림';
      resetAfter(new Date(result.data.retryAt).getTime());
    }
    if (!result.ok) { toastError(result); return; }
    toast('차주에게 다시 알림을 보냈어요.');
  });
  return button;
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
        input.dispatchEvent(new Event('change', { bubbles: true }));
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
    [user.role === 'ADMIN' ? '/admin-visitors.html' : '/visitors.html', '방문차량', 'visitor'],
    ['/vehicles.html', '내 차량', 'car'],
  ];
  return items;
}

// 화면마다 메뉴의 어떤 항목을 켤지 (상세 화면은 상위 메뉴)
const ACTIVE_ALIAS = {
  '/visitor-detail.html': '/visitors.html',
  '/visitor-form.html': '/visitors.html',
  '/blocks.html': '/double-parking.html',
  '/move-request.html': '/double-parking.html',
  '/admin-double-parking.html': '/double-parking.html',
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
window.addEventListener('scroll', () => {
  $('#appHeader')?.classList.toggle('scrolled', window.scrollY > 4);
}, { passive: true });

function renderHeader(user) {
  let header = $('#appHeader');
  if (!header) {
    header = h('header', { id: 'appHeader' });
    document.body.prepend(header);
  }
  header.className = 'app-header';
  header.classList.toggle('scrolled', window.scrollY > 4);

  const nav = h('nav', { class: 'main-nav', 'aria-label': '주요 메뉴' });
  navItems(user).forEach(([href, text]) => {
    nav.append(h('a', { href, class: isActive(href) ? 'active' : '', 'aria-current': isActive(href) ? 'page' : null }, text));
  });

  const bell = h('a', {
    href: '/notifications.html', class: 'icon-btn', 'aria-label': '알림 목록',
  }, icon('bell', 22), h('span', { id: 'noticeBadge', class: 'dot-badge', hidden: true }));

  const avatar = h('button', {
    type: 'button', class: 'avatar-btn', 'aria-label': '내 정보', 'data-popover': 'user',
    onclick: () => (openPopover?.dataset.kind === 'user' ? closePopover() : showUserPopover(user)),
  }, h('span', { class: 'avatar' }, icon('user', 18)), h('span', { class: 'who' }, user.name));

  header.replaceChildren(h('div', { class: 'header-inner' },
    h('a', { class: 'brand', href: '/home.html' },
      h('img', { class: 'brand-symbol', src: '/brand-mark.svg', alt: '', width: 32, height: 32 }),
      h('span', { class: 'brand-name' }, BRAND)),
    nav,
    h('div', { class: 'header-actions' }, bell, avatar)));

  // 모바일 하단 탭바 — 자주 쓰는 다섯 메뉴
  let tabBar = $('#tabBar');
  if (!tabBar) {
    tabBar = h('nav', { id: 'tabBar', class: 'tab-bar', 'aria-label': '하단 메뉴' });
    document.body.append(tabBar);
  }
  const tabs = navItems(user);
  tabBar.replaceChildren(...tabs.map(([href, text, iconName]) => {
    const active = isActive(href);
    return h('a', { href, class: active ? 'active' : '', 'aria-current': active ? 'page' : null }, icon(iconName, 23), h('span', {}, text));
  }));
  const main = document.querySelector('main');
  if (main) {
    main.id ||= 'mainContent';
    if (!$('.skip-link')) document.body.prepend(h('a', { class: 'skip-link', href: `#${main.id}` }, '본문으로 바로가기'));
  }
}

// 화면 테마 선택 — 낮/밤 장면과 모든 화면의 색이 함께 바뀜
function themeRow() {
  const buttons = [['system', '시스템'], ['light', '라이트'], ['dark', '다크']].map(([value, label]) => {
    const button = h('button', { type: 'button', 'aria-pressed': String(window.AppTheme?.preference === value) }, label);
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      window.AppTheme?.set(value);
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === button));
    });
    return button;
  });
  return h('div', { class: 'theme-row' }, h('span', {}, '화면 테마'), h('div', { class: 'theme-switch' }, buttons));
}

function showUserPopover(user) {
  closePopover();
  const items = [
    h('div', { class: 'user-card' },
      h('strong', {}, `${user.name}${user.role === 'ADMIN' ? ' · 관리사무소' : ''}`),
      h('span', {}, `${user.email} · ${user.complexName}`)),
  ];
  if (user.role === 'ADMIN') {
    items.push(h('a', { class: 'menu-item', href: '/admin-double-parking.html' }, icon('layers', 18), '단지 이중주차 현황'));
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
  items.push(themeRow());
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

// ── 알림 배지 · 브라우저 팝업 ─────────────────────────
function readStorage(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function writeStorage(key, value) {
  try { localStorage.setItem(key, value); } catch { /* 저장하지 않아도 동작 */ }
}

let currentUser = null;
let checking = false;

let checkAgain = false;
let seenNoticeId = null;   // 이 탭의 화면에 반영한 가장 최근 알림 id
let announcedId = null;    // 이 탭에서 토스트·팝업 처리를 끝낸 가장 최근 알림 id
async function checkNotifications() {
  if (!currentUser) return;
  // 확인하는 중에 온 신호는 버리지 않고, 끝난 뒤 한 번 더 확인
  if (checking) { checkAgain = true; return; }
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

    // localStorage: 같은 브라우저의 모든 탭이 함께 쓰는 값 — "토스트·팝업으로 알려 준" 마지막 알림 id
    const key = `lastNotifiedId:${currentUser.id}`;
    // upTo: 이 탭이 서버에 있다고 확인한 가장 큰 알림 id. 저장값이 이보다 크면 DB 초기화 등으로 보고 upTo를 사용
    const readNotified = (upTo) => {
      const stored = readStorage(key);
      return stored === null || upTo < Number(stored) ? upTo : Number(stored);
    };
    if (announcedId === null) {
      // 처음 접속했거나 DB를 초기화한 경우에는 지난 알림을 띄우지 않고 지금 번호를 기준으로 저장
      announcedId = readNotified(latestId);
      seenNoticeId = announcedId;
      writeStorage(key, String(announcedId));
    }

    // ① 화면 갱신 — 탭마다 따로 기억 (다른 탭이 먼저 확인했어도 이 화면은 갱신해야 함)
    if (latestId !== seenNoticeId) {
      seenNoticeId = latestId;
      window.dispatchEvent(new Event('new-notification'));
    }

    // ② 토스트·팝업 — 내용을 가져오는 데 성공한 뒤에만 "알려 줌"으로 기록
    if (latestId <= announcedId) {
      // 이 탭이 본 번호보다 작아진 경우(DB 초기화)에만 저장값을 낮춤 — 다른 탭이 앞서 기록한 값은 그대로 둠
      if (latestId < announcedId) writeStorage(key, String(latestId));
      announcedId = latestId;
      return;
    }
    const fresh = await api('/notifications?unread=true');
    if (!fresh.ok) return;   // 다음 확인(새 신호 또는 20초 뒤)에서 다시 시도
    const newOnes = fresh.data.filter((n) => n.id > announcedId);
    // 개수를 확인한 뒤 내용을 가져오는 사이에 생긴 알림도 목록에 들어올 수 있으므로,
    // 실제로 보여 주는 알림의 id까지 "알려 줌"으로 기록해야 다음 확인에서 다시 띄우지 않음
    const shownUpTo = Math.max(latestId, ...newOnes.map((n) => n.id));
    const poppedId = readNotified(shownUpTo);   // 그사이 다른 탭이 이미 띄운 팝업은 제외
    announcedId = shownUpTo;
    writeStorage(key, String(Math.max(shownUpTo, poppedId)));
    if (newOnes[0]) toast(newOnes[0].message);
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    for (const notice of newOnes.filter((n) => n.id > poppedId)) {
      const popup = new Notification(BRAND, { body: notice.message, tag: `n${notice.id}` });
      popup.onclick = () => {
        window.focus();
        openNotice(notice);
      };
    }
  } finally {
    checking = false;
    if (checkAgain) { checkAgain = false; checkNotifications(); }
  }
}

// ── 실시간 알림 (SSE) ─────────────────────────────
// 서버가 "새 알림 있음" 신호를 보내면 바로 확인. 내용 조회와 표시는 checkNotifications가 담당
let eventStream = null;
function openEventStream() {
  if (eventStream || document.hidden || !currentUser || !('EventSource' in window)) return;
  eventStream = new EventSource('/notifications/stream');
  eventStream.onopen = () => checkNotifications();      // 연결이 끊긴 사이에 온 알림 확인
  eventStream.onmessage = () => checkNotifications();
  eventStream.onerror = () => {
    // 일시적으로 끊기면 브라우저가 다시 연결함. 로그인이 풀려 거부되면 닫힌 상태가 되므로 정리
    if (eventStream?.readyState === EventSource.CLOSED) eventStream = null;
  };
}
// 같은 서버에 동시에 열 수 있는 연결 수가 제한되므로(http는 보통 6개), 안 보이는 탭은 연결을 끊음
function closeEventStream() {
  eventStream?.close();
  eventStream = null;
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
  openEventStream();
  // 주기 확인은 예비 수단 — 실시간 연결이 안 되거나 안 보이는 탭에서도 알림을 놓치지 않음
  setInterval(() => { checkNotifications(); openEventStream(); }, POLL_INTERVAL_MS);
  setInterval(() => window.dispatchEvent(new Event('parking-time-tick')), 60_000);
  // 안 보이면 연결을 끊고, 돌아오면 다시 연결하면서 바로 확인
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { closeEventStream(); return; }
    openEventStream();
    checkNotifications();
  });
  window.addEventListener('pagehide', closeEventStream);
  window.addEventListener('pageshow', openEventStream);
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
