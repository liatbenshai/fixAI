'use client';
import {activityTime} from '../../lib/speakerV2/overlapActivity.js';
export default function OverlapActivityReview({result,onListen}){
  const {seg,coactivity,remoteOverlap}=result;
  const remoteSeconds=Number.isFinite(remoteOverlap)&&remoteOverlap>=0&&remoteOverlap<=seg.end-seg.start?remoteOverlap:null;
  if(!Array.isArray(coactivity)&&remoteSeconds===null)return null;
  return <div dir="rtl" style={{margin:'6px 0'}}>
    {!!coactivity?.length&&<>
      <b>חשד לפעילות בשני ערוצי ההפרדה — להאזנה</b>
      <ul>{coactivity.map(({start,end})=><li key={start}>
        <span dir="ltr">{activityTime(seg.start+start)}–{activityTime(Math.min(seg.end,seg.start+end))}</span>
        <div className="row">
          <button type="button" className="tl" onClick={()=>onListen('mix',{start,end})}>▶ מקור</button>
          <button type="button" className="tl" onClick={()=>onListen(0,{start,end})}>▶ ערוץ א׳</button>
          <button type="button" className="tl" onClick={()=>onListen(1,{start,end})}>▶ ערוץ ב׳</button>
        </div>
      </li>)}</ul>
    </>}
    {Array.isArray(coactivity)&&!coactivity.length&&<p className="hint">לא נמצאה פעילות כפולה לפי הבדיקה המקומית הראשונית. אין בכך לשלול דיבור חופף.</p>}
    {remoteSeconds!==null&&<p className="hint">שרת ההפרדה דיווח על {remoteSeconds.toFixed(1)} שניות חפיפה, בלי מיקום מדויק.</p>}
    <small>הפרדה אינה הוכחה לשני דוברים. ייתכנו רעש, הד או שאריות קול. השווי כל ערוץ למקור; יש לשמר את כל הדיבור המובן ואת סדרו. אין שינוי בתמליל.</small>
  </div>;
}
