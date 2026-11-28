// 김명관 / 60220889 — 회원가입 화면
const form = $('#form');
const submit = $('#submit');

async function loadComplexes() {
  const result = await api('/complexes');
  if (!result.ok) {
    formError(form, errorText(result));
    return;
  }
  form.elements.complexId.replaceChildren(
    h('option', { value: '', disabled: true, selected: true }, '단지를 선택하세요'),
    ...result.data.map((c) => h('option', { value: c.id }, c.name)),
  );
}

// 서버와 같은 규칙을 화면에서 먼저 확인해 바로 알려 줌 (최종 검증은 서버)
function validate() {
  const { complexId, name, email, password } = form.elements;
  if (!complexId.value) return [complexId, '단지를 선택해 주세요.'];
  if (!name.value.trim()) return [name, '이름을 입력해 주세요.'];
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) return [email, '이메일 형식을 확인해 주세요.'];
  if (password.value.length < 8) return [password, '비밀번호는 8자 이상이어야 합니다.'];
  return null;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const invalid = validate();
  if (invalid) {
    formError(form, invalid[1]);
    invalid[0].focus();
    return;
  }
  formError(form, null);
  const { complexId, name, email, password } = form.elements;
  const result = await withLoading(submit, () => api('/auth/signup', {
    method: 'POST',
    body: {
      complexId: Number(complexId.value),
      name: name.value.trim(),
      email: email.value.trim(),
      password: password.value,
    },
  }));
  if (!result.ok) {
    formError(form, result.status === 409 ? '이미 가입된 이메일입니다.' : errorText(result));
    return;
  }
  // 가입한 계정으로 바로 로그인
  const login = await api('/auth/login', {
    method: 'POST', body: { email: email.value.trim(), password: password.value },
  });
  location.href = login.ok ? '/vehicles.html' : '/login.html';
});

loadComplexes();
