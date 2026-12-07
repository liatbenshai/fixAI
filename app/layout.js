import './globals.css';
import './themes.css';
export const metadata={title:'מתקן תמלול לומד — המרכז הישראלי לתמלול והקלטה',
  appleWebApp:{capable:true,title:'תמלול'},icons:{icon:'/icons/icon-192.png',apple:'/icons/apple-180.png'}};
export const viewport={themeColor:'#0f2c50'};
export default function RootLayout({children}){
  return (
    <html lang="he" dir="rtl">
      <head>
        <link href="https://fonts.googleapis.com/css2?family=Frank+Ruhl+Libre:wght@500;700;900&family=Heebo:wght@300;400;500;700&display=swap" rel="stylesheet"/>
      </head>
      <body>{children}</body>
    </html>
  );
}
