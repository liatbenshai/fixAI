'use client';
// דפי המקליט המקוריים על המסך, בחלון צף שאפשר לגרור ולהגדיל, עם סימון המקום שבו אני נמצאת בדף.
// הדפים נשמרים במחשב הזה (lib/recPages.js). הסימון נשמר עם העבודה (meta.recPos, meta.recDone).
import {useEffect,useRef,useState,useCallback} from 'react';
import {getPages,putPages,addPages} from '../../lib/recPages.js';

export default function RecorderPages({workId,pos,done,speakers,numOf,onMark,onClose}){
  const [pages,setPages]=useState(null);          // [{name,blob}]
  const [urls,setUrls]=useState([]);
  const [cur,setCur]=useState(()=>pos&&pos.p!=null?pos.p:0);
  const [zoom,setZoom]=useState(1);
  const [tick,setTick]=useState(false);           // מצב ✓: לחיצה מוסיפה סימון "נקרא"
  const [busy,setBusy]=useState('');const [err,setErr]=useState('');
  const [at,setAt]=useState(()=>({x:16,y:90}));
  const box=useRef(null),scroller=useRef(null);

  const load=useCallback(async()=>{setPages(await getPages(workId));},[workId]);
  useEffect(()=>{load();},[load]);
  useEffect(()=>{
    if(!pages){setUrls([]);return;}
    const u=pages.map(p=>URL.createObjectURL(p.blob));setUrls(u);
    return ()=>u.forEach(x=>URL.revokeObjectURL(x));
  },[pages]);
  useEffect(()=>{if(scroller.current)scroller.current.scrollTop=0;},[cur]);
  useEffect(()=>{if(pages&&cur>=pages.length)setCur(Math.max(0,pages.length-1));},[pages,cur]);

  async function onFiles(e){
    const fs=Array.from(e.target.files||[]);e.target.value='';if(!fs.length)return;
    setErr('');setBusy('קוראת את הדפים...');
    try{const n=await addPages(workId,fs);if(!n)setErr('לא נמצאו צילומים או PDF.');await load();}
    catch(x){setErr('לא הצלחתי לפתוח את הדפים: '+x.message);}
    setBusy('');
  }
  async function removePage(){
    if(!pages||!pages[cur]||!confirm('להסיר את הדף הזה מהתצוגה?'))return;
    const np=pages.filter((x,i)=>i!==cur);await putPages(workId,np);setPages(np);
    onMark({pos:pos&&pos.p===cur?null:pos&&pos.p>cur?{...pos,p:pos.p-1}:pos,
      done:(done||[]).filter(d=>d.p!==cur).map(d=>d.p>cur?{...d,p:d.p-1}:d)});
  }
  function click(e){
    const r=e.currentTarget.getBoundingClientRect();
    const x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
    if(tick||e.shiftKey){
      // לחיצה על ✓ קיים מסירה אותו
      const near=(done||[]).findIndex(d=>d.p===cur&&Math.abs(d.x-x)<0.03&&Math.abs(d.y-y)<0.02);
      onMark({done:near>=0?done.filter((d,i)=>i!==near):[...(done||[]),{p:cur,x,y}]});
    }else onMark({pos:{p:cur,x,y}});
  }
  function drag(e){
    if(e.target.closest('button,select,label,input'))return;
    const sx=e.clientX,sy=e.clientY,ox=at.x,oy=at.y;
    const mv=ev=>setAt({x:Math.max(0,ox+ev.clientX-sx),y:Math.max(0,oy+ev.clientY-sy)});
    const up=()=>{window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);};
    window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);
  }
  function jump(){
    if(!pos)return;setCur(pos.p);
    setTimeout(()=>{const s=scroller.current;if(s)s.scrollTop=Math.max(0,pos.y*s.scrollHeight-s.clientHeight/2);},60);
  }
  const has=pages&&pages.length>0;
  const here=pos&&pos.p===cur?pos:null;
  return (
    <div className="recpg" ref={box} style={{left:at.x,top:at.y}} role="dialog" aria-label="דפי מקליט">
      <div className="recpg-h" onPointerDown={drag} title="גוררים מהכותרת כדי להזיז. את הפינה התחתונה אפשר למשוך להגדלה">
        <b>דפי מקליט</b>
        {has&&<span className="recpg-n">עמוד {cur+1} מתוך {pages.length}</span>}
        <button className="lnk" onClick={onClose} title="סגירה (הסימון נשמר)">✕</button>
      </div>
      <div className="recpg-t">
        {has&&<>
          <button className="btn btn-ghost btn-sm" disabled={cur<=0} onClick={()=>setCur(cur-1)} title="העמוד הקודם">→</button>
          <button className="btn btn-ghost btn-sm" disabled={cur>=pages.length-1} onClick={()=>setCur(cur+1)} title="העמוד הבא">←</button>
          <button className="btn btn-ghost btn-sm" onClick={()=>setZoom(z=>Math.max(0.5,+(z-0.25).toFixed(2)))} title="הקטנה">−</button>
          <button className="btn btn-ghost btn-sm" onClick={()=>setZoom(z=>Math.min(4,+(z+0.25).toFixed(2)))} title="הגדלה">+</button>
          <button className={'btn btn-sm '+(tick?'btn-primary':'btn-ghost')} onClick={()=>setTick(t=>!t)}
            title="במצב הזה לחיצה על הדף מוסיפה ✓ (שורות שכבר תמללתי), ולחיצה על ✓ מסירה אותו. אפשר גם Shift+לחיצה">✓ סימון</button>
          <button className="btn btn-ghost btn-sm" disabled={!pos} onClick={jump} title="קופצת למקום שסימנתי">למקום שסימנתי</button>
          {pos&&<button className="lnk" onClick={()=>onMark({pos:null})} title="מסירה את סימון המקום">נקי</button>}
        </>}
        <label className="btn btn-ghost btn-sm">{has?'הוספת דפים':'פתיחת דפי מקליט (צילום או PDF)'}
          <input type="file" accept="image/*,application/pdf,.pdf" multiple hidden onChange={onFiles}/></label>
        {has&&<button className="lnk" onClick={removePage} title="מסירה את העמוד הזה">הסרת עמוד</button>}
        {busy&&<span className="hint" style={{margin:0}}>{busy}</span>}
      </div>
      {speakers.some(s=>numOf(s))&&<div className="recpg-l" title="מספר הדובר בדפי המקליט">
        {speakers.filter(s=>numOf(s)).sort((a,b)=>(+numOf(a)||0)-(+numOf(b)||0)).map(s=>
          <span key={s.name} style={{color:s.color}}><b>{numOf(s)}</b> {s.name}</span>)}</div>}
      {err&&<p className="err" style={{margin:'4px 8px'}}>{err}</p>}
      <div className="recpg-b" ref={scroller}>
        {pages==null?<p className="hint" style={{margin:8}}>טוענת...</p>
          :!has?<p className="hint" style={{margin:8}}>עוד אין דפי מקליט לעבודה הזו במחשב הזה. אפשר לפתוח כאן את הצילומים או ה-PDF של הדפים. הם נשמרים במחשב ולא עולים לענן.</p>
          :<div className="recpg-img" style={{width:(zoom*100)+'%'}} onClick={click}>
            <img src={urls[cur]} alt={pages[cur].name} draggable={false}/>
            {here&&<div className="recpg-pos" style={{top:(here.y*100)+'%'}}><span>◀ אני כאן</span></div>}
            {(done||[]).filter(d=>d.p===cur).map((d,i)=><span key={i} className="recpg-tick" style={{left:(d.x*100)+'%',top:(d.y*100)+'%'}}>✓</span>)}
          </div>}
      </div>
    </div>
  );
}
