// 节日氛围：斋月、开斋节、古尔邦节等日子，首页换一句问候语和一个小装饰（颜色微调、一个小图标），不改版面。
// 日期按伊斯兰历推算（跟随当地宣布的调整），和斋月页、封斋页用的是同一套。
// 问候语只用穆斯林之间通用的祝福，不附加教法说法：
//   开斋节、古尔邦节："愿真主接受我们和你们的功修"（تَقَبَّلَ اللَّهُ مِنَّا وَمِنْكُمْ，圣门弟子过节时互相这样祝福）
import { toHijri } from './hijri.js';
import { addDays } from './clock.js';

/**
 * 今天是什么日子：{ id, ar, tone } 或 null。
 * id：ramadan / qadr（斋月最后十天）/ fitr（开斋节 1–3 日）/ dhul（都尔黑哲月头八天）/ arafah / adha（古尔邦节 4 天）/ newyear / ashura
 * tone：首页颜色的微调（night 夜蓝、gold 金色、green 绿色）
 */
export function festivalOf(ymd, adjust = 0) {
  const h = toHijri(ymd, adjust);
  if (h.m === 9) return h.d >= 21 ? { id: 'qadr', ar: 'رَمَضَانُ مُبَارَك', tone: 'night' } : { id: 'ramadan', ar: 'رَمَضَانُ مُبَارَك', tone: 'night' };
  if (h.m === 10 && h.d <= 3) return { id: 'fitr', ar: 'تَقَبَّلَ اللَّهُ مِنَّا وَمِنْكُمْ', tone: 'gold' };
  if (h.m === 12 && h.d <= 8) return { id: 'dhul', ar: '', tone: 'green' };
  if (h.m === 12 && h.d === 9) return { id: 'arafah', ar: '', tone: 'green' };
  if (h.m === 12 && h.d >= 10 && h.d <= 13) return { id: 'adha', ar: 'تَقَبَّلَ اللَّهُ مِنَّا وَمِنْكُمْ', tone: 'gold' };
  if (h.m === 1 && h.d === 1) return { id: 'newyear', ar: '', tone: 'green', y: h.y };
  if (h.m === 1 && h.d === 10) return { id: 'ashura', ar: '', tone: 'green' };
  return null;
}

/**
 * 今天首页要不要放一张"季节念词"卡片：
 *   takbir：塔什利克大赞，都尔黑哲月 9 日到 13 日（13 日昏礼一到就结束：最后一番是 13 日的晡礼）
 *           day = 第几天（1–5）
 *   qadr：  斋月最后十天的夜里寻找盖德尔夜。night = 今晚（日落后）是斋月第几夜，odd = 是不是单数夜
 *           （伊斯兰历的一天从日落开始：公历这一天日落后，就是下一天的夜）
 * afterSunset：现在是不是已经日落（昏礼时间到了）
 */
export function seasonOf(ymd, adjust = 0, afterSunset = false) {
  const h = toHijri(ymd, adjust);
  if (h.m === 12 && h.d >= 9 && h.d <= 13 && !(h.d === 13 && afterSunset)) return { id: 'takbir', day: h.d - 8 };
  const nx = toHijri(addDays(ymd, 1), adjust);
  if (nx.m === 9 && nx.d >= 21) return { id: 'qadr', night: nx.d, odd: nx.d % 2 === 1, tonight: afterSunset };
  return null;
}
