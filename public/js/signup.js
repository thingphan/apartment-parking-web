// 김명관 / 60220889 — 회원가입 화면
const form = $('#form');
const message = $('#message');

async function loadComplexes() {
  const result = await api('/complexes');
  if (!result.ok) {
    showMessage(message, errorText(result), true);
    return;
  }
  for (const complex of result.data) {
    const option = el('option', complex.name);
    option.value = complex.id;
    form.elements.complexId.append(option);
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = new FormData(form);
  const result = await api('/auth/signup', {
    method: 'POST',
    body: {
      email: data.get('email'),
      password: data.get('password'),
      name: data.get('name'),
      complexId: Number(data.get('complexId')),
    },
  });
  if (!result.ok) {
    const text = result.status === 409 ? '이미 가입된 이메일입니다.' : errorText(result);
    showMessage(message, text, true);
    return;
  }
  showMessage(message, '가입이 완료되었습니다. 로그인 화면으로 이동합니다.');
  setTimeout(() => { location.href = '/login.html'; }, 1200);
});

loadComplexes();
