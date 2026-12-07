// מה שהופך את האתר לאפליקציה שאפשר להתקין במחשב (Chrome או Edge): אייקון, שם וחלון משלה
export default function manifest(){
  return {
    name:'מתקן תמלול לומד',short_name:'תמלול',
    description:'תיקון והגהה של תמלולים, עם פדל ולמידה',
    start_url:'/',scope:'/',display:'standalone',
    dir:'rtl',lang:'he',background_color:'#eef2f7',theme_color:'#0f2c50',
    icons:[
      {src:'/icons/icon-192.png',sizes:'192x192',type:'image/png'},
      {src:'/icons/icon-512.png',sizes:'512x512',type:'image/png'},
      {src:'/icons/maskable-512.png',sizes:'512x512',type:'image/png',purpose:'maskable'},
    ],
  };
}
