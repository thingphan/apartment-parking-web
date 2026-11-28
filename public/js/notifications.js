// 김명관 / 60220889
// 알림은 이 전용 목록 한 곳에서 조회·읽음 처리.
const noticeBox = $('#noticeList');
let unreadOnly = false;
async function loadNotices() {
  const result = await api('/notifications' + (unreadOnly ? '?unread=true' : ''));
  if (!result.ok) { noticeBox.replaceChildren(emptyState('info', '알림을 불러오지 못했어요', errorText(result))); return; }
  noticeBox.replaceChildren(h('div', { class: 'list' }, result.data.length
    ? result.data.map((notice) => noticeRow(notice))
    : emptyState('bell', unreadOnly ? '읽지 않은 알림이 없어요' : '받은 알림이 없어요')));
}
$('#filter').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  unreadOnly = button.dataset.unread === 'true';
  $('#filter').querySelectorAll('button').forEach((item) => {
    item.classList.toggle('active', item === button);
    item.setAttribute('aria-pressed', String(item === button));
  });
  loadNotices();
});
$('#readAll').addEventListener('click', async (event) => {
  const result = await withLoading(event.currentTarget, () => api('/notifications/read-all', { method: 'PATCH' }));
  if (!result.ok) { toastError(result); return; }
  toast('모든 알림을 읽음으로 표시했어요.');
  loadNotices();
  checkNotifications();
});
noticeBox.replaceChildren(skeletonList(3));
initPage().then((user) => { if (user) loadNotices(); });
window.addEventListener('new-notification', loadNotices);
