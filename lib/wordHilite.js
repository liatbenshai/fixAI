// הדגשת המקום המושמע בתוך פסקה. משתמשת ב-CSS Custom Highlight API: ההדגשה מצוירת על הטקסט בלי לשנות את ה-DOM,
// אז היא לא נכנסת לשמירה, לא לייצוא, לא מפריעה לעריכה ולא לסמן.
import { weight } from './wordTime';

export const HI_NAME = 'now-word';
export const hiSupported = () => typeof CSS !== 'undefined' && !!CSS.highlights && typeof Highlight !== 'undefined';

// טווח של כמה מילים סביב היחס f (0..1) של גוף הפסקה (בלי שם הדובר). count מילים, ממורכזות סביב המילה המשוערת
export function wordRangeAt(p, f, count = 3) {
  const lab = p.querySelector('b.sp');
  const nodes = [];
  const tw = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
  let n, pos = 0, text = '';
  while ((n = tw.nextNode())) {
    if (lab && lab.contains(n)) continue;
    nodes.push({ n, from: pos });
    pos += n.data.length;
    text += n.data;
  }
  const words = [];
  const re = /\S+/g;
  let m;
  while ((m = re.exec(text))) words.push([m.index, m.index + m[0].length, weight(m[0]) + 1]);
  if (!words.length) return null;
  const tot = words.reduce((a, w) => a + w[2], 0);
  const target = Math.min(1, Math.max(0, f)) * tot;
  let acc = 0, k = words.length - 1;
  for (let i = 0; i < words.length; i++) { acc += words[i][2]; if (acc >= target) { k = i; break; } }
  let a = Math.max(0, k - Math.floor((count - 1) / 2));
  let b = Math.min(words.length - 1, a + count - 1);
  a = Math.max(0, b - count + 1);
  const at = (off, end) => {
    for (const x of nodes) {
      const len = x.n.data.length;
      if (off >= x.from && (off < x.from + len || (end && off <= x.from + len))) return [x.n, off - x.from];
    }
    return null;
  };
  const s = at(words[a][0], false), e = at(words[b][1], true);
  if (!s || !e) return null;
  const r = document.createRange();
  r.setStart(s[0], s[1]);
  r.setEnd(e[0], e[1]);
  return r;
}
export function setHilite(range) {
  if (!hiSupported()) return;
  if (range) CSS.highlights.set(HI_NAME, new Highlight(range));
  else CSS.highlights.delete(HI_NAME);
}

// המילים שליאת סימנה ידנית (Alt+Y): קו מקווקו מתחתן, כדי לראות שהנקודה נשמרה
export const ANCHOR_NAME = 'anchor-pt';
export function setAnchorMarks(ranges) {
  if (!hiSupported()) return;
  if (ranges && ranges.length) CSS.highlights.set(ANCHOR_NAME, new Highlight(...ranges));
  else CSS.highlights.delete(ANCHOR_NAME);
}
