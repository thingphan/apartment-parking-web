// 김명관 / 60220889 — 내 차량 차단 현황 · 알림함
const message = $('#message');
const blocked = $('#blocked');
const notices = $('#notices');
const unreadOnly = $('#unreadOnly');

function renderBlocked(target) {
  const { doubleParking, blockedVehicle } = target;
  const latest = target.moveRequests[0];
  const card = el('article', null, 'card');
  card.append(
    el('h3', `내 차량 ${blockedVehicle.plate} ← ${doubleParking.vehicle.plate} 이중주차`),
    el('p', `이동 예정: ${fmt(doubleParking.expectedMoveAt)}`),
    el('p', `위치: ${doubleParking.locationMemo ?? '메모 없음'}`),
  );
  if (latest) card.append(el('p', `최근 요청: ${REQUEST_STATUS_LABEL[latest.status]}`));
  const actions = el('div', null, 'actions');
  const label = latest?.status === 'PROPOSED' ? '제안 확인하기'
    : latest?.status === 'PENDING' ? '요청 보기' : '이동 요청';
  actions.append(link(label, `/move-request.html?targetId=${target.id}`, 'btn'));
  card.append(actions);
  return card;
}

async function loadBlocked() {
  const result = await api('/double-parkings/blocked');
  if (!result.ok) {
    showMessage(message, errorText(result), true);
    return;
  }
  blocked.replaceChildren(...result.data.map(renderBlocked));
  if (result.data.length === 0) {
    blocked.append(el('p', '지금 막혀 있는 차량이 없습니다.', 'card muted'));
  }
}

// 알림 클릭 → 읽음 처리, 이동 요청과 관련된 알림은 요청·응답 화면으로 이동
async function openNotice(notice) {
  if (!notice.isRead) {
    const result = await api(`/notifications/${notice.id}/read`, { method: 'PATCH' });
    if (!result.ok) {
      showMessage(message, errorText(result), true);
      return;
    }
  }
  if (notice.moveRequest) {
    location.href = `/move-request.html?targetId=${notice.moveRequest.targetId}`;
    return;
  }
  loadNotices();
  checkNotifications();
}

function renderNotice(notice) {
  const card = el('div', null, notice.isRead ? 'card notice' : 'card notice unread');
  card.append(el('div', notice.message), el('div', fmt(notice.createdAt), 'muted'));
  card.addEventListener('click', () => openNotice(notice));
  return card;
}

async function loadNotices() {
  const result = await api(`/notifications${unreadOnly.checked ? '?unread=true' : ''}`);
  if (!result.ok) {
    showMessage(message, errorText(result), true);
    return;
  }
  notices.replaceChildren(...result.data.map(renderNotice));
  if (result.data.length === 0) notices.append(el('p', '알림이 없습니다.', 'muted'));
}

unreadOnly.addEventListener('change', loadNotices);
$('#readAll').addEventListener('click', async () => {
  const result = await api('/notifications/read-all', { method: 'PATCH' });
  if (!result.ok) {
    showMessage(message, errorText(result), true);
    return;
  }
  loadNotices();
  checkNotifications();
});

requireUser().then((user) => {
  if (!user) return;
  loadBlocked();
  loadNotices();
  // 새 알림이 도착하면 새로고침 없이 목록 갱신
  window.addEventListener('new-notification', () => {
    loadBlocked();
    loadNotices();
  });
});
