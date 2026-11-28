// 김명관 / 60220889 — 로그인 화면
const form = $('#form');
const message = $('#message');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = new FormData(form);
  const result = await api('/auth/login', {
    method: 'POST',
    body: { email: data.get('email'), password: data.get('password') },
  });
  if (!result.ok) {
    showMessage(message, errorText(result), true);
    return;
  }
  location.href = '/map.html';
});
