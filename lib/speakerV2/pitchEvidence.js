// מדידת תדר יסוד בדפדפן. טווחי הקול חופפים: זו ראיה אקוסטית חלשה, לא אימות מין.
const RATE=4000, FRAME=280, HOP=800;
const loLag=10,hiLag=80;
const quantile=(a,q)=>a[Math.floor((a.length-1)*q)];
function framePitch(samples,start){
  let mean=0;const x=new Float32Array(FRAME);
  for(let j=0;j<FRAME;j++){
    const at=start+j*4;
    x[j]=(samples[at]+samples[at+1]+samples[at+2]+samples[at+3])/4;
    if(!Number.isFinite(x[j]))return null;
    mean+=x[j]/FRAME;
  }
  let power=0;for(let j=0;j<FRAME;j++){x[j]-=mean;power+=x[j]*x[j];}
  if(power/FRAME<0.000064)return null;
  const corr=new Float32Array(hiLag+2);
  for(let lag=loLag-1;lag<=hiLag+1;lag++){
    let c=0,a=0,b=0;
    for(let j=0;j<FRAME-lag;j++){const u=x[j],v=x[j+lag];c+=u*v;a+=u*u;b+=v*v;}
    corr[lag]=a&&b?c/Math.sqrt(a*b):0;
  }
  const peaks=[];
  for(let lag=loLag;lag<=hiLag;lag++)if(corr[lag]>=0.80&&corr[lag]>=corr[lag-1]&&corr[lag]>corr[lag+1])peaks.push(lag);
  if(!peaks.length)return null;
  const max=Math.max(...peaks.map(l=>corr[l])),lag=peaks.find(l=>corr[l]>=max-0.07);
  const delta=0.5*(corr[lag-1]-corr[lag+1])/(corr[lag-1]-2*corr[lag]+corr[lag+1]||1);
  return RATE/(lag+delta);
}
export function measurePitch(data,a,b,base=0){
  const start=Math.round((a-base)*16000),end=Math.round((b-base)*16000);
  if(!data||!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>data.length||end-start<16000)return null;
  const freq=[];let count=0;
  for(let s=start;s+FRAME*4<=end&&count<40;s+=HOP*4){
    count++;const f=framePitch(data,s);if(f&&f>=55&&f<=400)freq.push(f);
  }
  if(freq.length<6||freq.length/count<0.35)return null;
  freq.sort((a,b)=>a-b);
  const median=quantile(freq,.5),low=quantile(freq,.2),high=quantile(freq,.8);
  // ספים שמרניים וניסיוניים; תדר לבדו אינו מזהה מין או אדם. תחום חפיפה נשאר ללא הערכה.
  const tendency=high/low>1.35?null:median<=130&&high<=150?'m':median>=220&&low>=195?'f':null;
  return {median:Math.round(median),low:Math.round(low),high:Math.round(high),voiced:freq.length,frames:count,tendency};
}
