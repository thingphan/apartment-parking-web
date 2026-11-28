// 김명관 / 60220889
// requests.http 자동 검증 (개발용) — 첫 요청부터 순서대로 보내고 제목의 상태 코드와 비교
// 사용: 서버를 실행한 상태에서 npm run reset 후 npm run test:http

import { readFile } from 'node:fs/promises';

const text = await readFile(new URL('../requests.http', import.meta.url), 'utf8');
const lines = text.split(/\r?\n/);

const variables = {};
for (const line of lines) {
  const matched = /^@(\w+)\s*=\s*(.+)$/.exec(line);
  if (matched) variables[matched[1]] = matched[2].trim();
}
// 격리된 검증 서버를 사용할 때만 주소를 재정의.
if (process.env.BASE_URL) variables.baseUrl = process.env.BASE_URL;

// ### 로 시작하는 줄마다 새 요청
const blocks = [];
for (const line of lines) {
  if (line.startsWith('###')) blocks.push({ title: line.slice(3).trim(), lines: [] });
  else blocks.at(-1)?.lines.push(line);
}

const UNIT_MS = { m: 60_000, h: 3_600_000, d: 86_400_000 };

// {{baseUrl}} 같은 파일 변수와 REST Client의 {{$datetime iso8601 N h}}를 치환
function substitute(value) {
  return value
    .replace(/\{\{\$datetime iso8601(?:\s+(-?\d+)\s+([mhd]))?\}\}/g,
      (_, n, unit) => new Date(Date.now() + (n ? Number(n) * UNIT_MS[unit] : 0)).toISOString())
    .replace(/\{\{(\w+)\}\}/g, (_, name) => variables[name] ?? '');
}

function parseBlock(block) {
  const rest = [...block.lines];
  // 요청 줄 앞의 빈 줄과 주석 제거
  while (rest.length && (rest[0].trim() === '' || rest[0].startsWith('#'))) rest.shift();
  const [method, url] = substitute(rest.shift() ?? '').trim().split(/\s+/);
  const headers = {};
  while (rest.length && rest[0].trim() !== '') {
    const line = rest.shift();
    if (line.startsWith('#')) continue;
    const index = line.indexOf(':');
    headers[line.slice(0, index).trim()] = substitute(line.slice(index + 1).trim());
  }
  const body = substitute(rest.filter((l) => !l.startsWith('#')).join('\n').trim());
  return { method, url, headers, body };
}

let cookie = '';
let passed = 0;

for (const block of blocks) {
  const expected = Number(/→\s*(\d{3})/.exec(block.title)?.[1]);
  const { method, url, headers, body } = parseBlock(block);
  if (cookie) headers.Cookie = cookie;

  let status = 0;
  let responseText = '';
  try {
    const res = await fetch(url, { method, headers, body: body || undefined });
    status = res.status;
    responseText = await res.text();
    // 세션 쿠키 보관 — 로그아웃 응답처럼 값이 비면 삭제
    for (const setCookie of res.headers.getSetCookie()) {
      const pair = setCookie.split(';')[0];
      if (pair.startsWith('connect.sid=')) {
        cookie = pair === 'connect.sid=' ? '' : pair;
      }
    }
  } catch (err) {
    responseText = String(err.cause ?? err);
  }

  const ok = status === expected;
  if (ok) passed += 1;
  console.log(`${ok ? '✅' : '❌'} ${block.title}  (${status})`);
  if (!ok) console.log(`   ${responseText.slice(0, 300)}`);
  if (process.argv.includes('--verbose')) console.log(`   ${responseText}`);
}

console.log(`\n통과 ${passed} / 전체 ${blocks.length}`);
if (passed !== blocks.length) process.exitCode = 1;
