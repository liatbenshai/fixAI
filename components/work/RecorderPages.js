'use client';
// דפי המקליט המקוריים על המסך, בחלון צף שאפשר לגרור ולהגדיל, עם סימון המקום שבו אני נמצאת בדף.
// הדפים נשמרים במחשב הזה (lib/recPages.js). הסימון נשמר עם העבודה (meta.recPos, meta.recDone).
import {useEffect,useRef,useState,useCallback} from 'react';
import {createPortal} from 'react-dom';
import {getPages,putPages,addPages} from '../../lib/recPages.js';

export default function RecorderPages({workId,pos,done,speakers,numOf,box:saved,onBox,onMark,onClose}){
  const [pages,setPages]=useState(null);          // [{name,blob}]
  const [urls,setUrls]=useState([]);
  const [cur,setCur]=useState(()=>pos&&pos.p!=null?pos.p:0);
  const [zoom,setZoom]=useState(1);
  const [tick,setTick]=useState(false);           // מצב ✓: לחיצה מוסיפה סימון "נקרא"
  const [busy,setBusy]=useState('');const [err,setErr]=useState('');
  // מקום וגודל החלון (כמו חלון הסרטון): גרירה מהכותרת, שינוי גודל מכל קצה ופינה, כפתורי גודל. נשמר בהגדרות
  const [live,setLive]=useState(null);
  const vw=typeof innerWidth==='undefined'?1200:innerWidth,vh=typeof innerHeight==='undefined'?800:innerHeight;
  const b0=live||{x:saved&&saved.x!=null?+saved.x:16,y:saved&&saved.y!=null?+saved.y:90,w:saved&&saved.w?+saved.w:Math.min(460,vw*0.92),h:saved&&saved.h?+saved.h:Math.min(vh*0.7,640)};
  const W=Math.max(260,Math.min(b0.w,vw-8)),H=Math.max(220,Math.min(b0.h,vh-8));
  const at={x:Math.max(0,Math.min(b0.x,vw-W)),y:Math.max(0,Math.min(b0.y,vh-H)),w:W,h:H};
  const save=b=>{setLive(null);onBox&&onBox({x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.w),h:Math.round(b.h)});};
  const scroller=useRef(null);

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
    e.preventDefault();
    const sx=e.clientX,sy=e.clientY,o=at;
    const nb=ev=>({...o,x:Math.max(0,Math.min(vw-80,o.x+ev.clientX-sx)),y:Math.max(0,Math.min(vh-40,o.y+ev.clientY-sy))});
    const mv=ev=>setLive(nb(ev));
    const up=ev=>{window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);save(nb(ev));};
    window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);
  }
  // שינוי גודל מכל צד ומכל פינה; הצד הנגדי נשאר במקומו
  function resize(dir){return e=>{
    e.preventDefault();e.stopPropagation();
    const sx=e.clientX,sy=e.clientY,o=at;
    const nb=ev=>{
      const dx=ev.clientX-sx,dy=ev.clientY-sy;let {x,y,w,h}=o;
      if(dir.includes('e'))w=o.w+dx;
      if(dir.includes('w')){w=o.w-dx;}
      if(dir.includes('s'))h=o.h+dy;
      if(dir.includes('n')){h=o.h-dy;}
      w=Math.max(260,Math.min(vw-8,w));h=Math.max(220,Math.min(vh-8,h));
      if(dir.includes('w'))x=o.x+o.w-w;
      if(dir.includes('n'))y=o.y+o.h-h;
      return {x,y,w,h};
    };
    const mv=ev=>setLive(nb(ev));
    const up=ev=>{window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);save(nb(ev));};
    window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);
  };}
  const sizeTo=(w,h)=>{w=Math.max(260,Math.min(vw-8,Math.round(w)));h=Math.max(220,Math.min(vh-8,Math.round(h)));
    save({x:Math.max(0,Math.min(vw-w,at.x)),y:Math.max(0,Math.min(vh-h,at.y)),w,h});};
  function jump(){
    if(!pos)return;setCur(pos.p);
    setTimeout(()=>{const s=scroller.current;if(s)s.scrollTop=Math.max(0,pos.y*s.scrollHeight-s.clientHeight/2);},60);
  }
  const has=pages&&pages.length>0;
  const here=pos&&pos.p===cur?pos:null;
  const dirs=['n','s','e','w','ne','nw','se','sw'];
  const el=(
    <div className="recpg" style={{left:at.x,top:at.y,width:at.w,height:at.h}} role="dialog" aria-label="דפי מקליט">
      <div className="recpg-h" onPointerDown={drag} title="גוררים מהכותרת כדי להזיז. אפשר למשוך כל קצה וכל פינה לשינוי גודל">
        <b>דפי מקליט</b>
        {has&&<span className="recpg-n">עמוד {cur+1} מתוך {pages.length}</span>}
        <span className="recpg-sz">
          <button type="button" onClick={()=>sizeTo(at.w*0.8,at.h*0.8)} title="הקטנת החלון">−</button>
          <button type="button" onClick={()=>sizeTo(at.w*1.25,at.h*1.25)} title="הגדלת החלון">+</button>
          <button type="button" onClick={()=>sizeTo(300,300)} title="קטן">S</button>
          <button type="button" onClick={()=>sizeTo(460,520)} title="בינוני">M</button>
          <button type="button" onClick={()=>sizeTo(700,vh*0.85)} title="גדול">L</button>
          <button type="button" onClick={()=>sizeTo(vw-8,vh-8)} title="הכי גדול שנכנס במסך">⛶</button>
        </span>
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
      {speakers.some(s=>numOf(s))&&<div className="recpg-l" title="מספר הדובר בדפי המקליט, והאות שלו להקלדה">
        {speakers.filter(s=>numOf(s)).sort((a,b)=>(+numOf(a)||0)-(+numOf(b)||0)).map(s=>
          <span key={s.name} style={{color:s.color}}><b>{numOf(s)}</b>{s.code&&<b className="recpg-code" title="האות להקלדה בתמליל">{s.code}</b>} {s.name}</span>)}</div>}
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
      {dirs.map(d=><div key={d} className={'vrs vrs-'+d} onPointerDown={resize(d)}/>)}
    </div>
  );
  return typeof document==='undefined'?null:createPortal(el,document.body);
}
