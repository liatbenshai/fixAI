-- מתקן תמלול לומד: טבלאות במסד הנתונים
-- להדביק את כל הקובץ ב-Supabase > SQL Editor וללחוץ Run. אפשר להריץ שוב בלי נזק.

-- הזיכרון: כל טעות שנלמדה, וגם המילון הקבוע הישן (source = 'manual')
create table if not exists public.rules (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  wrong       text not null,
  "right"     text not null,
  source      text not null default 'edit',   -- manual | edit | pair | foreign
  mode        text not null default 'learn',  -- learn | always | flag | off
  word        boolean not null default false, -- למילון הקבוע: מילה שלמה בלבד
  fixed       integer not null default 0,     -- כמה פעמים תיקנת את זה
  kept        integer not null default 0,     -- כמה פעמים זה הופיע והשארת
  examples    jsonb not null default '[]'::jsonb,
  contexts    jsonb not null default '{}'::jsonb, -- הקשרים: {"a:פה אחד": {fixed, kept, mode}}
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, wrong, "right")
);

-- היסטוריית עבודות: מה נכנס, מה המערכת הפיקה ומה יצא בסוף
create table if not exists public.jobs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text,
  kind        text not null default 'edit',   -- edit | pair
  raw         text,
  baseline    text,
  final       text,
  summary     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

-- הגדרות: אפשרויות, מילים רגישות, כותרות, לוגו, ספי ביטחון
create table if not exists public.settings (
  user_id     uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

alter table public.rules    enable row level security;
alter table public.jobs     enable row level security;
alter table public.settings enable row level security;

drop policy if exists "own rules" on public.rules;
create policy "own rules" on public.rules for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "own jobs" on public.jobs;
create policy "own jobs" on public.jobs for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "own settings" on public.settings;
create policy "own settings" on public.settings for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create index if not exists rules_user_idx on public.rules(user_id);
create index if not exists jobs_user_idx on public.jobs(user_id, created_at desc);

-- עדכון למסד שכבר קיים (הוספת הקשרים). בטוח להריץ גם אם כבר קיים.
alter table public.rules add column if not exists contexts jsonb not null default '{}'::jsonb;

-- עבודות: כל תמליל שנקלט, עם ההקלטה, הדוברים והנוסח הנוכחי.
-- מסך העבודה ומסך הסקירה קוראים וכותבים לאותה רשומה. אפשר להריץ שוב בלי נזק.
create table if not exists public.works (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name          text,
  status        text not null default 'open',   -- open | done
  raw           text,                           -- הפלט הגולמי מתוכנת התמלול
  baseline      text,                           -- מה שהכללים הקבועים הפיקו, לפני הלמידה
  html          text,                           -- הנוסח הנוכחי, כולל סימונים וחותמות זמן
  learned_from  text,                           -- הנוסח שממנו כבר נלמד, כדי לא לספור פעמיים
  speakers      jsonb not null default '[]'::jsonb, -- [{name, gender, code, color}]
  meta          jsonb not null default '{}'::jsonb, -- פרטי ההקלטה, דוברים מהלקוח, מיפוי, דו"ח
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
alter table public.works enable row level security;
drop policy if exists "own works" on public.works;
create policy "own works" on public.works for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create index if not exists works_user_idx on public.works(user_id, updated_at desc);

-- החלפה אוטומטית בזמן הקלדה (כמו AutoCorrect בוורד). אפשר להריץ שוב בלי נזק.
create table if not exists public.autocorrect (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  src         text not null,   -- מה מקלידים, למשל ע'ד
  dst         text not null,   -- במה מוחלף, למשל עורך דין
  created_at  timestamptz not null default now(),
  unique (user_id, src)
);
alter table public.autocorrect enable row level security;
drop policy if exists "own autocorrect" on public.autocorrect;
create policy "own autocorrect" on public.autocorrect for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- דפי ייצוא (דף לוגו, בית משפט וכו'): כמה תבניות Word לבחירה. אפשר להריץ שוב בלי נזק.
create table if not exists public.templates (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null,   -- למשל "דף לוגו" או "בית משפט"
  file_name   text,
  b64         text not null,   -- קובץ ה-Word עצמו
  created_at  timestamptz not null default now()
);
alter table public.templates enable row level security;
drop policy if exists "own templates" on public.templates;
create policy "own templates" on public.templates for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
