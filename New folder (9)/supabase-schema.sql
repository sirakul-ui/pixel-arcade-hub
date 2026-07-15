-- ============================================================
-- Pixel Arcade — Supabase schema
-- วิธีใช้: เปิดโปรเจกต์ Supabase ของคุณ -> SQL Editor -> New query
-- วางไฟล์นี้ทั้งหมด -> กด Run (ทำครั้งเดียวตอนตั้งระบบ)
-- ============================================================

-- 1) ตารางคะแนน (leaderboard) ------------------------------------------------
create table public.leaderboard (
  id bigint generated always as identity primary key,
  game text not null check (game in ('elemental_stack','sky_striker','rockshooter')),
  mode text not null default 'offline' check (mode in ('offline','online')),
  player_name text not null,
  score integer not null check (score >= 0),
  created_at timestamptz not null default now()
);

create index leaderboard_game_score_idx on public.leaderboard (game, score desc);

alter table public.leaderboard enable row level security;

-- ใครก็อ่านบอร์ดคะแนนได้ (ต้องแสดงบนหน้าเว็บสาธารณะ)
create policy "public read leaderboard"
  on public.leaderboard for select
  using (true);

-- ใครก็ส่งคะแนนของตัวเองเข้ามาได้ (ไม่ต้องล็อกอิน)
create policy "public insert score"
  on public.leaderboard for insert
  with check (true);

-- ลบ/แก้ไขได้เฉพาะแอดมินที่ล็อกอินผ่าน Supabase Auth เท่านั้น
create policy "admin delete score"
  on public.leaderboard for delete
  using (auth.role() = 'authenticated');

create policy "admin update score"
  on public.leaderboard for update
  using (auth.role() = 'authenticated');


-- 2) ตารางชื่อผู้เล่นที่กำลังออนไลน์ (ชื่อห้ามซ้ำระหว่างที่ยังออนไลน์) --------
create table public.active_names (
  name text primary key,
  game text,
  last_seen timestamptz not null default now()
);

alter table public.active_names enable row level security;

create policy "public read active names"
  on public.active_names for select
  using (true);

create policy "public claim name"
  on public.active_names for insert
  with check (true);

create policy "public refresh own heartbeat"
  on public.active_names for update
  using (true);

create policy "public release name"
  on public.active_names for delete
  using (true);
  -- หมายเหตุ: ระบบนี้ตั้งใจให้ "เบา" ไม่ต้องสมัครสมาชิก จึงเปิดให้ลบ/แก้ไขจากฝั่ง client ได้
  -- เกมฝั่ง client จะตรวจสอบเงื่อนไข (ชื่อไม่ซ้ำ / เจ้าของชื่อ) เองก่อนเรียกใช้
  -- ถ้ามีคนกวนระบบ ใช้หน้า admin.html ลบชื่อ/คะแนนที่มีปัญหาได้ทันที


-- 3) เปิด Realtime สำหรับตารางที่ต้องอัปเดตสด --------------------------------
alter publication supabase_realtime add table public.leaderboard;
alter publication supabase_realtime add table public.active_names;

-- ============================================================
-- เสร็จแล้ว! ขั้นตอนถัดไป (นอก SQL Editor):
-- 1) ไปที่ Project Settings -> API เอา "Project URL" และ "anon public key"
--    มาใส่ในไฟล์ config.js
-- 2) ไปที่ Authentication -> Users -> Add user
--    สร้างบัญชีอีเมล/รหัสผ่านสำหรับ "คุณ" (แอดมิน) เพื่อใช้ล็อกอินหน้า admin.html
--    (นี่คือบัญชีเดียวที่มีสิทธิ์ลบ/แก้ข้อมูล ไม่เกี่ยวกับผู้เล่นทั่วไป)
-- ============================================================
