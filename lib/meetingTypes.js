'use client';
/* סוג הישיבה (דירקטוריון, ועדת כספים...): רשימה לכל לקוח (folder.meetingTypes), ובחירה לכל עבודה (meta.meetingType).
   אם בדף הייצוא יש שדה של סוג ישיבה, הבחירה נכנסת אליו. */
export const TYPE_FIELD=/סוג\s*(ה)?(ישיבה|דיון|הליך|אסיפה|פגישה)/;
export const typeFieldOf=fields=>((fields||[]).find(f=>!f.main&&TYPE_FIELD.test(f.name))||{}).name||'';
export const typesOf=f=>((f&&f.meetingTypes)||[]).filter(Boolean);
export const parseTypes=t=>[...new Set(String(t||'').split(/[\n,;]+/).map(x=>x.trim()).filter(Boolean))];
// הערכים של העבודה עם סוג הישיבה בשדה של הדף (אם יש שדה כזה)
export function varsWithType(vars,fields,type){
  const k=typeFieldOf(fields);const v={...(vars||{})};
  if(!k)return v;
  if(type)v[k]=type;else delete v[k];
  return v;
}
