// 预留的盈利方式（合作方）和季节念词：默认什么也没有；只有签名配置里写了、格式对、发给这个城市、用户没关掉时才显示
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sanitizeConfig, SPONSOR_PLACES } from '../shared/remote-config.js';
import { activeNotices, sponsorFor, servicesFor, hasPartners, forCity, cachedRemote } from '../src/core/remote.js';
import { seasonOf } from '../src/core/festival.js';
import { TAKBIR, QADR } from '../src/content/season.js';
import { CITY_DATA } from '../src/content/cities-data.js';
import { getCity } from '../src/core/cities.js';

const IDS = CITY_DATA.map((c) => c.id);
const base = { v: 1, issued: '2026-12-01T00:00:00Z' };
const dushanbe = getCity('dushanbe');
const khujand = getCity('khujand');
const moscow = getCity('moscow');
const day = '2027-02-27';

test('合作方：默认没有（没有配置、空配置都什么也不显示）', () => {
  const empty = cachedRemote();
  assert.deepEqual(empty.sponsors, []);
  assert.deepEqual(empty.services, []);
  assert.equal(hasPartners(empty), false);
  const c = sanitizeConfig(base, IDS);
  assert.deepEqual(c.sponsors, []);
  assert.deepEqual(c.services, []);
  for (const p of SPONSOR_PLACES) assert.equal(sponsorFor(c, p, dushanbe, day, {}), null);
  assert.deepEqual(servicesFor(c, dushanbe, day, {}), []);
});

test('赞助一行字：只能放在斋月页、时间表、分享图片；名字里不能有网址；最多 3 条', () => {
  const c = sanitizeConfig(
    {
      ...base,
      sponsors: [
        { id: 'a', name: { zh: '某清真食品厂' }, at: ['home', 'pray', 'quran', 'ramadan'] },
        { id: 'b', name: { zh: '看这里 https://x.example' }, at: ['times'] },
        { id: 'c', name: { ru: 'www.example.ru' }, at: ['times'] },
        { id: 'd', name: { zh: '<b>粗</b>' }, at: ['times'] },
        { id: 'e', name: { zh: '只写了不认识的地方' }, at: ['home'] },
        { id: 'f', name: { zh: '第 6 条不看' }, at: ['times'] },
      ],
    },
    IDS,
  );
  assert.deepEqual(
    c.sponsors.map((x) => [x.id, x.at]),
    [['a', ['ramadan']]],
  );
  assert.deepEqual(SPONSOR_PLACES, ['ramadan', 'times', 'share']);
  const long = sanitizeConfig({ ...base, sponsors: [{ id: 'l', name: { zh: '长'.repeat(200) }, at: ['times'] }] }, IDS);
  assert.equal(long.sponsors[0].name.zh.length, 60);
});

test('赞助：按日期、按国家城市、用户关掉后不显示', () => {
  const c = sanitizeConfig(
    {
      ...base,
      sponsors: [
        { id: 'tj', name: { zh: '塔吉克的赞助方' }, at: ['ramadan', 'share'], cc: ['TJ'], from: '2027-02-01', until: '2027-03-10' },
        { id: 'ru', name: { zh: '莫斯科的赞助方' }, at: ['times'], cities: ['moscow'] },
      ],
    },
    IDS,
  );
  assert.equal(sponsorFor(c, 'ramadan', dushanbe, day, {}).id, 'tj');
  assert.equal(sponsorFor(c, 'ramadan', khujand, day, {}).id, 'tj');
  assert.equal(sponsorFor(c, 'ramadan', moscow, day, {}), null);
  assert.equal(sponsorFor(c, 'ramadan', dushanbe, '2027-04-01', {}), null, '过期');
  assert.equal(sponsorFor(c, 'ramadan', dushanbe, '2027-01-01', {}), null, '还没开始');
  assert.equal(sponsorFor(c, 'times', moscow, day, {}).id, 'ru');
  assert.equal(sponsorFor(c, 'times', dushanbe, day, {}), null);
  assert.equal(sponsorFor(c, 'ramadan', dushanbe, day, { partners: false }), null, '设置里关掉');
  // "我的位置"按最近的城市算
  const nearMoscow = getCity('here', { lat: 55.8, lon: 37.7, utcOffset: 3 });
  assert.equal(nearMoscow.near, 'moscow');
  assert.equal(sponsorFor(c, 'times', nearMoscow, day, {}).id, 'ru');
});

test('发给谁：写了范围但拼错（一个都不认识）时整条不用，不会错发给所有人', () => {
  const c = sanitizeConfig(
    {
      ...base,
      notices: [
        { id: 'typo', text: { zh: '只给塔吉克' }, cc: ['TJK'] },
        { id: 'city', text: { zh: '只给苦盏' }, cities: ['khujand', 'nowhere'], by: { zh: '苦盏清真寺' } },
        { id: 'all', text: { zh: '所有人' }, cc: [] },
      ],
      sponsors: [{ id: 's', name: { zh: 'x' }, at: ['times'], cities: ['atlantis'] }],
      services: [{ id: 'v', cat: 'food', name: { zh: 'x' }, checked: { zh: 'y' }, cc: ['XX'] }],
    },
    IDS,
  );
  assert.deepEqual(
    c.notices.map((n) => n.id),
    ['city', 'all'],
  );
  assert.deepEqual(c.notices[0].cities, ['khujand']);
  assert.deepEqual(c.notices[0].by, { zh: '苦盏清真寺' });
  assert.deepEqual(c.sponsors, []);
  assert.deepEqual(c.services, []);
  assert.deepEqual(
    activeNotices(c, day, dushanbe).map((n) => n.id),
    ['all'],
  );
  assert.deepEqual(
    activeNotices(c, day, khujand).map((n) => n.id),
    ['city', 'all'],
  );
  assert.equal(forCity({ cc: ['TJ'] }, null), false);
  assert.equal(forCity({}, null), true);
});

test('服务目录：必须写明谁核实的；分类只认几种；网址只要 https；电话格式；最多 30 家', () => {
  const svc = (o) => ({ id: 'v' + Math.random().toString(36).slice(2, 8), cat: 'food', name: { zh: '清真餐馆' }, checked: { zh: '2027-01 核实' }, ...o });
  const c = sanitizeConfig(
    {
      ...base,
      services: [
        svc({ id: 'ok', url: 'https://halal.example.tj/menu', phone: '+992 (37) 221-00-00', desc: { zh: '介'.repeat(300) } }),
        svc({ id: 'nocheck', checked: undefined }),
        svc({ id: 'badcat', cat: 'casino' }),
        svc({ id: 'js', url: 'javascript:alert(1)', phone: 'call me' }),
        svc({ id: 'http', url: 'http://plain.example.com' }),
        svc({ id: 'cred', url: 'https://user:pass@example.com' }),
        svc({ id: 'nameurl', name: { zh: '去 www.x.com' } }),
      ],
    },
    IDS,
  );
  assert.deepEqual(
    c.services.map((x) => x.id),
    ['ok', 'js', 'http', 'cred'],
  );
  const ok = c.services[0];
  assert.equal(ok.url, 'https://halal.example.tj/menu');
  assert.equal(ok.phone, '+992 (37) 221-00-00');
  assert.equal(ok.desc.zh.length, 200);
  for (const x of c.services.slice(1)) assert.equal(x.url, null, x.id);
  assert.equal(c.services[1].phone, null);
  const many = sanitizeConfig({ ...base, services: Array.from({ length: 40 }, (_, i) => svc({ id: 's' + i })) }, IDS);
  assert.equal(many.services.length, 30);
  assert.equal(hasPartners(many), true);
});

test('服务目录：过期的不显示；按城市；用户关掉后一家也没有', () => {
  const c = sanitizeConfig(
    {
      ...base,
      services: [
        { id: 'a', cat: 'legal', name: { ru: 'Юрист' }, checked: { ru: 'проверено' }, cities: ['moscow'] },
        { id: 'b', cat: 'hajj', name: { tg: 'Ҳаҷ' }, checked: { tg: 'санҷида' }, cc: ['TJ'], until: '2027-01-31' },
      ],
    },
    IDS,
  );
  assert.deepEqual(
    servicesFor(c, moscow, day, {}).map((x) => x.id),
    ['a'],
  );
  assert.deepEqual(servicesFor(c, dushanbe, day, {}), [], 'b 已过期');
  assert.deepEqual(
    servicesFor(c, dushanbe, '2027-01-15', {}).map((x) => x.id),
    ['b'],
  );
  assert.deepEqual(servicesFor(c, moscow, day, { partners: false }), []);
});

test('合作方只出现在约定的地方：首页、礼拜、古兰经等页面的代码里不引用赞助和服务目录', () => {
  const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
  const banned = ['src/pages/home.js', 'src/pages/pray/hub.js', 'src/pages/pray/guide.js', 'src/pages/pray/wudu.js', 'src/pages/pray/qibla.js', 'src/pages/pray/tasbih.js', 'src/pages/pray/adhkar.js', 'src/pages/pray/duas.js', 'src/pages/pray/names.js', 'src/pages/pray/jumuah.js', 'src/pages/quran/index.js', 'src/pages/quran/read.js', 'src/pages/ramadan/tarawih.js'];
  for (const f of banned) assert.doesNotMatch(read(f), /sponsorFor|sponsorLine|servicesFor/, f);
  // 赞助一行字只在这三处
  assert.match(read('src/pages/ramadan/index.js'), /sponsorLine\(ctx, 'ramadan'\)/);
  assert.match(read('src/pages/times.js'), /sponsorLine\(ctx, 'times'\)/);
  const card = read('src/ui/share-card.js');
  assert.match(card, /sponsorFor\(ctx\.remote, 'share'/);
  // 经文图片（drawAyahCard）里没有赞助
  const ayah = card.slice(card.indexOf('export async function drawAyahCard'));
  assert.doesNotMatch(ayah, /sponsor/);
});

test('季节念词：塔什利克大赞（都尔黑哲月 9–13 日，13 日昏礼后结束）、盖德尔夜（斋月最后十夜）', () => {
  const d = (s) => {
    const [y, m, dd] = s.split('-').map(Number);
    return { y, m, d: dd, wd: new Date(Date.UTC(y, m - 1, dd)).getUTCDay() };
  };
  // 1448 年斋月：2027-02-08 起（计算值）；2027-02-27 是 20 日，日落后是第 21 夜
  assert.equal(seasonOf(d('2027-02-26'), 0, true), null);
  assert.deepEqual(seasonOf(d('2027-02-27'), 0, false), { id: 'qadr', night: 21, odd: true, tonight: false });
  assert.deepEqual(seasonOf(d('2027-02-27'), 0, true), { id: 'qadr', night: 21, odd: true, tonight: true });
  assert.equal(seasonOf(d('2027-02-28'), 0, true).odd, false);
  assert.equal(seasonOf(d('2027-03-08'), 0, false), null, '斋月最后一天：今晚是开斋节之夜');
  // 跟随当地宣布：晚一天开始，就晚一天出现
  assert.equal(seasonOf(d('2027-02-27'), -1, false), null);
  // 1448 年都尔黑哲月 9 日 = 2027-05-15
  assert.deepEqual(seasonOf(d('2027-05-14'), 0, true), null);
  assert.deepEqual(seasonOf(d('2027-05-15'), 0, false), { id: 'takbir', day: 1 });
  assert.deepEqual(seasonOf(d('2027-05-19'), 0, false), { id: 'takbir', day: 5 });
  assert.equal(seasonOf(d('2027-05-19'), 0, true), null, '13 日晡礼是最后一番');
  assert.equal(seasonOf(d('2027-05-20'), 0, false), null);
  // 内容：念词和意思五种语言都有；盖德尔夜的祈祷词出处是提尔密济 3513
  assert.match(TAKBIR.ar, /وَلِلَّهِ الْحَمْدُ$/);
  for (const l of ['zh', 'tg', 'ru', 'uz', 'ky']) assert.ok(TAKBIR.mean[l] && QADR.mean[l], l);
  assert.equal(QADR.src.zh, '提尔密济 3513');
  const bare = (x) => x.replace(/[\u064B-\u0652\u0670\u0640]/g, '');
  assert.equal(bare(QADR.ar), 'اللهم إنك عفو كريم تحب العفو فاعف عني');
});
