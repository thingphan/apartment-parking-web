// 김명관 / 60220889 — 로그인 화면
const form = $('#form');
const submit = $('#submit');

const DEMO_ACCOUNTS = [
  ['a@test.com', '김민준 (주민 A)'],
  ['b@test.com', '이서연 (주민 B)'],
  ['c@test.com', '박지호 (주민 C)'],
  ['admin@test.com', '관리사무소'],
];

// 로그인 후 돌아갈 화면 — 같은 사이트 안의 경로만 허용 (다른 사이트로 보내는 주소 차단)
function nextPath() {
  const next = qs('next');
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/home.html';
}

async function login(email, password) {
  formError(form, null);
  const result = await withLoading(submit, () => api('/auth/login', {
    method: 'POST', body: { email, password },
  }));
  if (!result.ok) {
    formError(form, errorText(result));
    form.elements.password.select();
    return;
  }
  try { sessionStorage.removeItem('me'); } catch { /* 무시 */ }
  location.href = nextPath();
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const { email, password } = form.elements;
  if (!email.value.trim() || !password.value) {
    formError(form, '이메일과 비밀번호를 입력해 주세요.');
    (email.value.trim() ? password : email).focus();
    return;
  }
  login(email.value.trim(), password.value);
});

$('#demo').append(...DEMO_ACCOUNTS.map(([email, label]) => h('button', {
  type: 'button', class: 'chip',
  onclick: () => {
    form.elements.email.value = email;
    form.elements.password.value = 'pass1234';
    login(email, 'pass1234');
  },
}, label)));

form.elements.email.focus();
