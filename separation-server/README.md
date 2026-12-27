# שרת הפרדת קולות (Modal)

מריץ את pyannote speech-separation-ami-1.0 על כרטיס גרפי L4, ומחויב לפי שנייה (הערכה: פחות מ-5 אגורות לקטע של 30 שניות).
האפליקציה שולחת אליו רק את הקטע שסומן, כ-PCM גולמי, והוא לא נשמר.

## הקמה (פעם אחת)
1. חשבון ב-modal.com, ואז `pip install modal` ו-`modal setup`.
2. תנאי המודלים אושרו כבר ב-Hugging Face (speech-separation-ami-1.0 ו-segmentation).
3. סודות:
   - `modal secret create fixai-hf HF_TOKEN=<האסימון של Hugging Face>`
   - `modal secret create fixai-sep-token SEPARATE_TOKEN=<סיסמה ארוכה אקראית שתבחרי>`
4. מתוך התיקייה הזו: `modal deploy modal_app.py`. בסוף מודפסת כתובת (https://...modal.run).
5. ב-Vercel, במשתני הסביבה: `SEPARATE_URL` = הכתובת, `SEPARATE_TOKEN` = אותה סיסמה. ואז פריסה מחדש.

בלי המשתנים האלה הכפתור בנגן ממשיך לעבוד עם המודל הקטן בדפדפן.
