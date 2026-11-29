// 김명관 / 60220889 — 라이트 · 다크 테마 (시스템 설정을 따르며 직접 바꿀 수도 있음)
// <head>에서 먼저 실행해, 화면이 그려진 뒤 색이 바뀌는 깜빡임을 막음
(() => {
  const KEY = 'theme';   // 'system' | 'light' | 'dark'
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  let preference = 'system';
  try { preference = localStorage.getItem(KEY) ?? 'system'; } catch { /* 저장소를 못 쓰면 시스템 설정 */ }

  function apply() {
    const dark = preference === 'dark' || (preference === 'system' && system.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#121714' : '#ffffff');
    window.dispatchEvent(new CustomEvent('themechange', { detail: { dark } }));
  }

  window.AppTheme = {
    get preference() { return preference; },
    get isDark() { return document.documentElement.dataset.theme === 'dark'; },
    set(value) {
      preference = value;
      try { localStorage.setItem(KEY, value); } catch { /* 이번 화면에만 적용 */ }
      apply();
    },
  };
  system.addEventListener('change', apply);
  apply();
})();
