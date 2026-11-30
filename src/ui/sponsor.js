// 合作方"由××支持"一行字（预留的盈利方式，默认没有）。
// 只在三处出现：斋月页、月度时间表、分享出去的礼拜时间图片（SPONSOR_PLACES）。
// 只有名字，不能点、不跳转、不弹窗；用户可以在设置里关掉。
import { sponsorFor } from '../core/remote.js';
import { ymdKey } from '../core/clock.js';
import { t } from '../i18n/index.js';
import { remoteText } from '../i18n/format.js';

export function sponsorLine(ctx, place) {
  const sp = sponsorFor(ctx.remote, place, ctx.city, ymdKey(ctx.sched.today), ctx.settings);
  if (!sp) return '';
  return `<p class="sponsor-line" data-sponsor="${place}"><span class="sponsor-tag">${t('sponsor.tag')}</span>${t('sponsor.line', { name: remoteText(sp.name) })}</p>`;
}
