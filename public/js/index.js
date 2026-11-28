// 김명관 / 60220889 — 시작 화면: 로그인 여부에 따라 이동
(async () => {
  // 로그인하지 않았으면 api()가 로그인 화면으로 이동시킴
  const result = await api('/auth/me');
  if (result.ok) location.replace('/map.html');
})();
