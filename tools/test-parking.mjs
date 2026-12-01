// 김명관 / 60220889
// 별도 PostgreSQL 스키마와 임시 소스 사본에서 검증. 기존 테이블·데이터는 변경하지 않는다.
import { cp, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import pg from 'pg';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const schema = 'chagok_qa_' + randomUUID().replaceAll('-', '');
assert.match(schema, /^chagok_qa_[a-f0-9]+$/);
const work = await mkdtemp(path.join(root, '.qa-parking-'));
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
let server;
let createdSchema = false;
let checks = 0;
function pass(label) { checks++; console.log('PASS ' + label); }
function run(file, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, file, { cwd: root, env: { ...process.env, ...env }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; });
    child.on('error', reject);
    child.on('exit', (code) => code === 0 ? resolve(output) : reject(new Error(output || `Child exited ${code}`)));
  });
}
try {
  await db.connect();
  await db.query(`CREATE SCHEMA "${schema}"`);
  createdSchema = true;
  await db.query(`SET search_path TO "${schema}"`);
  const migration = await readFile(path.join(root, 'prisma/migrations/20261128133342_init/migration.sql'), 'utf8');
  await db.query(migration);
  await cp(path.join(root, 'src'), path.join(work, 'src'), { recursive: true });
  await cp(path.join(root, 'prisma'), path.join(work, 'prisma'), { recursive: true });
  await cp(path.join(root, 'public'), path.join(work, 'public'), { recursive: true });
  let connection = (await readFile(path.join(work, 'src/db.ts'), 'utf8')).replaceAll('\r\n', '\n');
  connection = connection.replace('  keepAlive: true,\n});', `  keepAlive: true,\n}, { schema: '${schema}' });`);
  assert.ok(connection.includes(`schema: '${schema}'`), 'Test adapter must use the isolated schema');
  await writeFile(path.join(work, 'src/db.ts'), connection);
  await run(['--import', 'tsx', path.join(work, 'prisma/seed.ts')]);
  assert.equal((await db.query('SELECT COUNT(*)::int AS count FROM users')).rows[0].count, 5);
  pass('Isolated schema seeded');

  const portProbe = createServer();
  portProbe.listen(0, '127.0.0.1');
  await once(portProbe, 'listening');
  const port = portProbe.address().port;
  await new Promise((resolve) => portProbe.close(resolve));
  const base = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ['--import', 'tsx', path.join(work, 'src/app.ts')], {
    cwd: root, env: { ...process.env, PORT: String(port) }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverErrors = '';
  server.stderr.on('data', (chunk) => { serverErrors += chunk; });
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Test server did not start: ' + serverErrors)), 20_000);
    server.stdout.on('data', (chunk) => { if (String(chunk).includes('http://localhost:')) { clearTimeout(timeout); resolve(); } });
    server.on('error', (error) => { clearTimeout(timeout); reject(error); });
    server.on('exit', (code) => { clearTimeout(timeout); reject(new Error('Test server exited: ' + code + ' ' + serverErrors)); });
  });
  const regression = await run(['tools/run-requests.mjs'], { BASE_URL: base });
  console.log(regression.trim());
  pass('requests.http 01–98');

  async function call(cookie, method, url, body, expected) {
    const response = await fetch(base + url, {
      method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json();
    if (expected !== undefined) assert.equal(response.status, expected, `${method} ${url}: ${JSON.stringify(data)}`);
    return { response, data };
  }
  async function login(email) {
    const result = await call('', 'POST', '/auth/login', { email, password: 'pass1234' }, 200);
    return result.response.headers.getSetCookie()[0].split(';')[0];
  }
  // 인증(Passport) — 실패 응답 형식, 세션 id 재발급, 로그아웃
  const loginBody = { email: 'a@test.com', password: 'pass1234' };
  for (const [body, status] of [
    [{}, 400], [{ email: 1, password: 'pass1234' }, 400], [{ email: '', password: '' }, 400],
    [{ ...loginBody, password: 'wrong-pass' }, 401], [{ ...loginBody, email: 'none@test.com' }, 401],
  ]) {
    const failed = await call('', 'POST', '/auth/login', body, status);
    assert.equal(typeof failed.data.message, 'string');
  }
  const first = await login('a@test.com');
  const relogin = await call(first, 'POST', '/auth/login', loginBody, 200);
  const second = relogin.response.headers.getSetCookie()[0].split(';')[0];
  assert.notEqual(second, first, 'Login must issue a new session id');
  await call(first, 'GET', '/auth/me', undefined, 401);
  const me = (await call(second, 'GET', '/auth/me', undefined, 200)).data;
  assert.deepEqual(Object.keys(me).sort(), ['complexId', 'complexName', 'email', 'id', 'name', 'role']);
  assert.ok(!('passwordHash' in relogin.data.user));
  await call(second, 'POST', '/auth/logout', undefined, 200);
  await call(second, 'GET', '/auth/me', undefined, 401);
  const page = await fetch(base + '/login.html');
  assert.equal(page.status, 200);
  pass('Passport login failures, session id rotation, req.user fields and logout');

  const a = await login('a@test.com');
  const c = await login('c@test.com');
  const admin = await login('admin@test.com');
  const d = await login('d@test.com');
  const later = (hours) => new Date(Date.now() + hours * 3_600_000).toISOString();
  const created = (await call(c, 'POST', '/double-parkings', {
    vehicleId: 4, blockedPlates: ['34나5678'], expectedMoveAt: later(6),
  }, 201)).data;
  const targetId = created.targets[0].id;
  let move = (await call(a, 'POST', `/targets/${targetId}/move-requests`, { desiredAt: later(2) }, 201)).data;
  const race = await Promise.all([
    call(a, 'POST', `/move-requests/${move.id}/cancel`),
    call(c, 'POST', `/move-requests/${move.id}/accept`),
  ]);
  assert.deepEqual(race.map((item) => item.response.status).sort(), [200, 409]);
  const state = (await db.query('SELECT status FROM move_requests WHERE id=$1', [move.id])).rows[0].status;
  assert.ok(['CANCELLED', 'ACCEPTED'].includes(state));
  assert.equal((await db.query("SELECT COUNT(*)::int AS count FROM notifications WHERE move_request_id=$1 AND type IN ('REQUEST_CANCELLED','REQUEST_ACCEPTED')", [move.id])).rows[0].count, 1);
  pass('Cancel versus accept: exactly one state change and one notification');

  const duplicate = await Promise.all([
    call(a, 'POST', `/targets/${targetId}/move-requests`, { desiredAt: later(1) }),
    call(a, 'POST', `/targets/${targetId}/move-requests`, { desiredAt: later(1) }),
  ]);
  assert.deepEqual(duplicate.map((item) => item.response.status).sort(), [201, 409]);
  move = duplicate.find((item) => item.response.status === 201).data;
  await db.query("UPDATE move_requests SET desired_at=NOW()-INTERVAL '1 minute' WHERE id=$1", [move.id]);
  await call(a, 'POST', `/move-requests/${move.id}/cancel`, undefined, 200);
  pass('Concurrent duplicate requests and cancellation after desired time');

  await db.query("UPDATE double_parkings SET expected_move_at=NOW()-INTERVAL '1 minute' WHERE id=$1", [created.id]);
  const reminders = await Promise.all([
    call(a, 'POST', `/targets/${targetId}/remind`), call(a, 'POST', `/targets/${targetId}/remind`),
  ]);
  assert.deepEqual(reminders.map((item) => item.response.status).sort(), [201, 429]);
  const throttled = reminders.find((item) => item.response.status === 429);
  assert.ok(Number(throttled.response.headers.get('Retry-After')) > 0);
  assert.ok(new Date(throttled.data.retryAt).getTime() > Date.now());
  assert.equal((await db.query("SELECT COUNT(*)::int AS count FROM notifications WHERE double_parking_id=$1 AND type='MOVE_REMINDER'", [created.id])).rows[0].count, 1);
  assert.equal((await db.query('SELECT status FROM double_parkings WHERE id=$1', [created.id])).rows[0].status, 'ACTIVE');
  await call(c, 'POST', `/targets/${targetId}/remind`, undefined, 403);
  await db.query("UPDATE notifications SET created_at=NOW()-INTERVAL '6 minutes' WHERE double_parking_id=$1 AND type='MOVE_REMINDER'", [created.id]);
  await call(a, 'POST', `/targets/${targetId}/remind`, undefined, 201);
  pass('Overdue reminder, concurrent cooldown, Retry-After and cooldown expiry');

  await call('', 'POST', '/auth/signup', { email: 'qa-other@test.com', password: 'pass1234', name: '격리 검증', complexId: 2 }, 201);
  const other = await login('qa-other@test.com');
  await call(other, 'POST', '/vehicles', { plate: '91바0001' }, 201);
  const otherParking = (await call(d, 'POST', '/double-parkings', { vehicleId: 6, blockedPlates: ['91바0001'], expectedMoveAt: later(3) }, 201)).data;
  await db.query("INSERT INTO users (email,name,role,complex_id,password_hash) SELECT 'qa-admin2@test.com','단지2 관리','ADMIN',2,password_hash FROM users WHERE email='admin@test.com'");
  const admin2 = await login('qa-admin2@test.com');
  const firstReport = (await call(admin, 'GET', '/double-parkings/active', undefined, 200)).data;
  assert.ok(firstReport.items.some((item) => item.id === created.id));
  assert.ok(!firstReport.items.some((item) => item.id === otherParking.id));
  assert.equal(firstReport.summary.overdue, 1);
  const secondReport = (await call(admin2, 'GET', '/double-parkings/active', undefined, 200)).data;
  assert.deepEqual(secondReport.items.map((item) => item.id), [otherParking.id]);
  await call(a, 'GET', '/double-parkings/active', undefined, 403);
  await call('', 'GET', '/double-parkings/active', undefined, 401);
  pass('Administrator reports isolate complexes and reject resident/anonymous access');

  await call(c, 'POST', `/double-parkings/${created.id}/complete`, undefined, 200);
  await call(a, 'POST', `/targets/${targetId}/remind`, undefined, 409);
  await call('', 'POST', `/move-requests/${move.id}/cancel`, undefined, 401);
  await call(a, 'POST', '/move-requests/invalid/cancel', undefined, 400);
  await call(a, 'POST', '/targets/invalid/remind', undefined, 400);
  pass('Completion, authentication and ID validation');
  console.log(`Completed 98 HTTP regression requests and ${checks} integration groups.`);
} finally {
  if (server && server.exitCode === null) {
    const exited = once(server, 'exit');
    server.kill();
    await exited;
  }
  if (createdSchema) {
    await db.query('SET search_path TO public');
    await db.query(`DROP SCHEMA "${schema}" CASCADE`);
  }
  await db.end();
  assert.equal(path.dirname(path.resolve(work)), root);
  assert.ok(path.basename(work).startsWith('.qa-parking-'));
  await rm(work, { recursive: true, force: true });
  console.log('Removed isolated schema and temporary source copy.');
}
