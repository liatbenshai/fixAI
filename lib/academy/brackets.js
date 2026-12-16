// כלל אקדמיה: סוגריים צמודים לטקסט שבתוכם, ומופרדים ברווח מהטקסט שבחוץ ( אמר (בצחוק) ולא אמר(בצחוק) ).
export const id='acBrackets';
export const label='רווחים סביב סוגריים';
export const hint='אמר(בצחוק) ← אמר (בצחוק)  •  ( בצחוק ) ← (בצחוק)';
export function fix(s){
  return s
    .replace(/\(\s+(?=\S)/g,'(')
    .replace(/(?<=\S)\s+\)/g,')')
    .replace(/(?<=[א-תA-Za-z])\((?=[א-תA-Za-z])/g,' (')
    .replace(/(?<=[א-ת])\)(?=[א-תA-Za-z])/g,') ');
}
