// 김명관 / 60220889 — 시작: 로그인 여부에 따라 홈 또는 로그인 화면으로 이동
fetch('/auth/me')
  .then((res) => location.replace(res.ok ? '/home.html' : '/login.html'))
  .catch(() => location.replace('/login.html'));
