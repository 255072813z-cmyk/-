// 后台抗压：往每个对外接口发大量乱七八糟的请求（随机 JSON、超长、错类型、怪字符、错方法），
// 确认服务器从不出错（没有 500），也不会被乱数据弄坏（之后正常请求照样能用）。
// 用法：npm i --no-save miniflare@3.20250718.3 && node server/fuzz-worker.mjs
import { Miniflare } from 'miniflare';

const repo = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const SITE = 'https://example.org';
const mf = new Miniflare({
  modules: true,
  scriptPath: repo + '/server/worker.js',
  modulesRoot: repo,
  modulesRules: [{ type: 'ESModule', include: ['**/*.js'] }],
  compatibilityDate: '2025-06-01',
  durableObjects: { ROOMS: 'Room', HUB: 'Hub', CIRCLE: 'Circle' },
  bindings: { ALLOWED_ORIGINS: SITE, ADMIN_TOKEN: 'fuzz-admin-token-0123456789abcdef', ADMIN_TOTP: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP' },
});
let seed = 12345;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const weird = ['', ' ', 'null', 'true', '0', '-1', '1e309', 'NaN', '__proto__', 'constructor', '<script>alert(1)</script>', "'; DROP TABLE x;--", '‮evil', '\u0000\u0001', '💥'.repeat(50), 'a'.repeat(5000), '../../etc/passwd', '%00', '{"$gt":""}'];
function value(depth = 0) {
  const r = rnd();
  if (depth > 3 || r < 0.25) return pick(weird);
  if (r < 0.4) return Math.floor(rnd() * 2 ** 40) * (rnd() < 0.5 ? -1 : 1);
  if (r < 0.5) return pick([true, false, null, 1.5, -0]);
  if (r < 0.7) return Array.from({ length: Math.floor(rnd() * 6) }, () => value(depth + 1));
  const o = {};
  const keys = ['d', 'v', 'p', 'l', 'c', 'f', 'fs', 'ad', 'pk', 'msg', 'where', 'code', 'uid', 'secret', 'nick', 'to', 'kind', 'day', 'locked', 'name', '__proto__', 'constructor', 'prototype', 'x'.repeat(300)];
  for (let i = 0; i < Math.floor(rnd() * 8); i++) o[pick(keys)] = value(depth + 1);
  return o;
}
function body() {
  const r = rnd();
  if (r < 0.1) return pick(weird);
  if (r < 0.15) return '{'.repeat(500);
  if (r < 0.2) return 'x'.repeat(200000);
  return JSON.stringify(value());
}
const POSTS = ['/hit', '/err', ...['create', 'join', 'state', 'checkin', 'hide', 'rename', 'nudge', 'remove', 'lock', 'leave'].map((o) => '/circle/' + o), '/admin/api/login', '/admin/api/config'];
const GETS = ['/counts', '/config', '/admin/', '/admin/api/stats', '/admin/api/history', '/admin/api/security', '/room/hall', '/room/nope', '/nope', '/admin/../config', '/%2e%2e/', '/circle/state'];
const statuses = {};
let bad = [];
const N = Number(process.env.FUZZ_N || 3000);
for (let i = 0; i < N; i++) {
  const post = rnd() < 0.75;
  const path = post ? pick(POSTS) : pick(GETS);
  const headers = { 'cf-connecting-ip': '10.' + Math.floor(rnd() * 255) + '.' + Math.floor(rnd() * 255) + '.1' };
  if (rnd() < 0.8) headers.Origin = pick([SITE, SITE, 'capacitor://localhost', 'https://evil.example', 'null']);
  // 请求头里只能放可见的英文字符（浏览器、手机发不出别的），所以这里只用合法的乱值
  if (rnd() < 0.3) headers.authorization = 'Bearer ' + pick(['x', 'null', '0'.repeat(300), String(Date.now() + 3600e3) + '.' + 'A'.repeat(43), '<script>', "' OR 1=1 --", '../../']);
  let res;
  try {
    res = await mf.dispatchFetch('http://localhost' + path, post ? { method: pick(['POST', 'POST', 'PUT', 'DELETE']), headers, body: body() } : { method: pick(['GET', 'GET', 'HEAD', 'OPTIONS']), headers });
  } catch (e) {
    bad.push(`${path} 抛出 ${e.message}`);
    continue;
  }
  statuses[res.status] = (statuses[res.status] || 0) + 1;
  if (res.status >= 500) bad.push(`${path} → ${res.status} ${(await res.text()).slice(0, 80)}`);
  else await res.arrayBuffer();
}
// 乱请求之后，正常请求照样能用
const after = [
  (await mf.dispatchFetch('http://localhost/counts')).status === 200,
  [200, 204].includes((await mf.dispatchFetch('http://localhost/config')).status),
  (await mf.dispatchFetch('http://localhost/hit', { method: 'POST', headers: { Origin: SITE, 'cf-connecting-ip': '10.9.9.9' }, body: JSON.stringify({ v: '1.0.0', p: 'web', l: 'tg', c: 'dushanbe' }) })).status === 204,
];
console.log('状态码分布', JSON.stringify(statuses));
console.log(bad.length ? '出错：\n' + bad.slice(0, 20).join('\n') : `${N} 个乱请求：没有一次服务器出错（500）`);
console.log(after.every(Boolean) ? '乱请求之后正常请求照样能用' : '乱请求之后正常请求出问题 ' + after.join(','));
await mf.dispose();
process.exit(bad.length || !after.every(Boolean) ? 1 : 0);
