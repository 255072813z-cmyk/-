// 穆斯林服务（预留的盈利方式：合作方按年付"上架费"，不按点击收费）。
// 规则：
//   - 只有后台用私钥签名发布了条目，"我的"页才出现入口；用户可以在设置里关掉
//   - 每一条都写明"合作方"、谁什么时候核实的；我们不追踪用户点了什么，合作方拿不到任何用户信息
//   - 只是一页名单：不弹窗、不推送、不出现在礼拜相关的页面里
import { SERVICE_CATS } from '../../shared/remote-config.js';
import { servicesFor } from '../core/remote.js';
import { ymdKey } from '../core/clock.js';
import { ICONS } from '../ui/art.js';
import { t } from '../i18n/index.js';
import { remoteText, esc, cityName } from '../i18n/format.js';

const host = (u) => {
  try {
    return new URL(u).hostname.replace(/^www\./, '');
  } catch (e) {
    return '';
  }
};

function item(x) {
  const tel = x.phone ? x.phone.replace(/[^\d+]/g, '') : '';
  return `<article class="card svc">
    <h3 class="svc-name"><span>${remoteText(x.name)}</span><span class="svc-tag">${t('svc.partner')}</span></h3>
    ${x.desc ? `<p class="svc-desc">${remoteText(x.desc)}</p>` : ''}
    ${
      tel || x.url
        ? `<div class="svc-actions">
      ${tel ? `<a class="btn btn-ghost btn-sm" href="tel:${esc(tel)}">${t('svc.call')} ${esc(x.phone)}</a>` : ''}
      ${x.url ? `<a class="btn btn-ghost btn-sm" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer nofollow">${esc(host(x.url))} ↗</a>` : ''}
    </div>`
        : ''
    }
    <p class="src">${t('svc.checked', { who: remoteText(x.checked) })}</p>
  </article>`;
}

export function servicesPage(ctx) {
  const list = servicesFor(ctx.remote, ctx.city, ymdKey(ctx.sched.today), ctx.settings);
  const groups = SERVICE_CATS.map((c) => ({ c, list: list.filter((x) => x.cat === c) })).filter((g) => g.list.length);
  const html = `
  <div class="page services">
    <div class="page-head"><a class="back" href="#/me" aria-label="${t('common.back')}">${ICONS.back}</a><h1>${t('svc.title')}</h1></div>
    <p class="ph-sub">${t('svc.sub', { city: cityName(ctx.city) })}</p>
    <p class="svc-note">${t('svc.note')}</p>
    ${
      groups.length
        ? `${groups.length > 1 ? `<nav class="dua-cats" aria-label="${t('svc.title')}">${groups.map((g) => `<button type="button" class="chip" data-jump="${g.c}">${t('svc.cat.' + g.c)}</button>`).join('')}</nav>` : ''}
    ${groups.map((g) => `<h2 class="sec" id="svc-${g.c}">${t('svc.cat.' + g.c)}</h2>${g.list.map(item).join('')}`).join('')}`
        : `<section class="card"><p>${t('svc.empty')}</p></section>`
    }
    <p class="note center">${t('svc.hide')} <a href="#/settings">${t('me.settings')} →</a></p>
  </div>`;
  return {
    html,
    mount(el) {
      el.querySelectorAll('[data-jump]').forEach((b) =>
        b.addEventListener('click', () => {
          const target = el.querySelector('#svc-' + b.dataset.jump);
          if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }),
      );
    },
  };
}
