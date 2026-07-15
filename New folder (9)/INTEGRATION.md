# Pixel Arcade — คู่มือติดตั้ง

## 1) ตั้งค่า Supabase (ทำครั้งเดียว)
1. สมัคร/ล็อกอิน https://supabase.com → สร้างโปรเจกต์ใหม่ (ฟรี)
2. เปิด **SQL Editor** → New query → วางไฟล์ `supabase-schema.sql` ทั้งหมด → กด Run
3. ไปที่ **Project Settings → API** → คัดลอก
   - `Project URL`
   - `anon public` key
4. เปิดไฟล์ `config.js` แก้ 2 บรรทัดนี้ให้เป็นค่าจริงของคุณ:
   ```js
   SUPABASE_URL: "https://xxxxxxxx.supabase.co",
   SUPABASE_ANON_KEY: "eyJxxxxxxxxxxxxxxxxxxxxx"
   ```
5. ไปที่ **Authentication → Users → Add user** สร้างบัญชีอีเมล/รหัสผ่านสำหรับตัวคุณเอง
   (บัญชีนี้คือกุญแจเข้า `admin.html` — ไม่เกี่ยวกับผู้เล่นทั่วไปที่แค่ตั้งชื่อเล่น)

## 2) วางไฟล์ hub ขึ้น Netlify
ลากทั้งโฟลเดอร์นี้ (หรือไฟล์ zip) ขึ้น Netlify เป็นไซต์ใหม่ 1 ไซต์:
```
index.html        ← หน้ารวม + บอร์ดคะแนน + ตั้งชื่อ
admin.html        ← หลังบ้านสำหรับคุณ (ล็อกอินด้วยอีเมลที่สร้างไว้)
config.js         ← ใส่ค่า Supabase ที่ได้จากข้อ 1
arcade-client.js  ← โค้ดกลาง ไม่ต้องแก้
manifest.json, sw.js, icon-*.png  ← ทำให้ติดตั้งเป็นแอปได้
```
เสร็จแล้วเปิดลิงก์ที่ได้บนมือถือ → "ติดตั้งแอป" ได้เหมือนเกมเดี่ยวก่อนหน้า

## 3) เชื่อมคะแนนจากแต่ละเกมเข้าบอร์ดกลาง
ตอนนี้ **Sky Striker เชื่อมให้แล้ว** (ดูไฟล์ที่แนบมาด้วย) — ส่งคะแนนเข้าบอร์ดกลางอัตโนมัติตอนจบเกม
พร้อมรับพารามิเตอร์ `?name=...` จากหน้า hub มาใช้เป็นชื่อผู้เล่นให้อัตโนมัติ

**Elemental Stack กับ Rockshooter** ผมไม่มีซอร์สโค้ดของ 2 เกมนี้ (คุณสร้างเองหรือมาจากที่อื่น)
ต้องเปิดไฟล์ `index.html` ของแต่ละเกมแล้วเพิ่มเองตามนี้:

**ก) เพิ่มก่อนปิด `</head>` หรือก่อน `</body>`:**
```html
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
<script src="config.js"></script>
<script src="arcade-client.js"></script>
```
(ต้องอัปโหลด `config.js` และ `arcade-client.js` ไปไว้ในไซต์ของเกมนั้นๆ ด้วย — copy จากโฟลเดอร์ hub ไปวางคู่กับ `index.html` ของเกม)

**ข) อ่านชื่อผู้เล่นจาก URL ตอนเกมเริ่ม:**
```js
const params = new URLSearchParams(location.search);
const urlName = params.get('name');
const playerName = urlName || Arcade.getSavedName() || 'ผู้เล่น';
const isOnlineMode = params.get('mode') === 'online';
```

**ค) ตอนเกมจบ (ตรงฟังก์ชัน game over ของเกมนั้น) ส่งคะแนนเข้าบอร์ด:**
```js
Arcade.submitScore('elemental_stack', playerName, finalScore, isOnlineMode ? 'online' : 'offline');
// เกม rockshooter ให้เปลี่ยน 'elemental_stack' เป็น 'rockshooter'
```
(ชื่อเกม 3 ค่านี้ต้องตรงกับที่กำหนดไว้ใน schema: `elemental_stack`, `sky_striker`, `rockshooter`)

## 4) โหมดแข่งออนไลน์เรียลไทม์ (เวอร์ชันเริ่มต้น)
ตอนนี้ทำเป็น **"เห็นคะแนนคู่แข่งขึ้นสดระหว่างเล่น"** ยังไม่ใช่การซิงค์เกมเพลย์แบบเฟรมต่อเฟรม
(ของแบบนั้นแต่ละเกมกลไกไม่เหมือนกัน ต้องออกแบบแยกเกม ใช้เวลามากกว่านี้)

วิธีใช้ในโค้ดเกม:
```js
let race = null;
if(isOnlineMode){
  const roomCode = params.get('room') || 'main'; // ห้องเดียวรวมทุกคนไปก่อน หรือจะทำระบบเลือกห้องเพิ่มทีหลังได้
  race = Arcade.joinRace('sky_striker', roomCode, playerName, (update)=>{
    // update.players = [{name, score}, ...] ที่ยังออนไลน์ในห้องนี้ตอนนี้
    // เอาไปเรนเดอร์เป็นลิสต์คะแนนสดมุมจอเกมได้เลย
  });
}

// เรียกทุกครั้งที่คะแนนเปลี่ยนระหว่างเล่น
if(race) race.broadcastScore(currentScore);

// ตอนออกจากเกม/จบเกม
if(race) race.leave();
```

## สิ่งที่ควรรู้ (ข้อจำกัดของระบบนี้)
- **ไม่มีระบบสมัครสมาชิก** ตามที่ขอ — ชื่อผู้เล่นเป็นแค่ "จอง" ชั่วคราวในตาราง `active_names`
  ถ้าปิดแท็บ/ปิดแอป ระบบจะปล่อยชื่อคืนให้คนอื่นใช้ได้ (หรือถ้าเน็ตหลุดกะทันหันจะปล่อยอัตโนมัติหลัง 3 นาทีที่ไม่มี heartbeat)
- ระบบลบ/แก้ข้อมูลของผู้เล่นทั่วไปเปิดไว้แบบไม่ล็อกอิน (เพื่อไม่ต้องมีระบบสมาชิก) — ถ้ามีคนกวนระบบ
  (ยิงคะแนนมั่ว/ยึดชื่อ) ใช้ `admin.html` ลบข้อมูลที่มีปัญหาได้ทันที
- โหมดออนไลน์เวอร์ชันนี้ยังไม่มีระบบห้อง/แมตช์เมกกิ้งที่ซับซ้อน (ทุกคนที่กด "แข่งออนไลน์" ในเกมเดียวกัน
  จะเจอกันในห้อง "main" เดียวกันหมด) — ถ้าต้องการแยกห้องจริงจัง แจ้งมาได้ ต่อยอดเพิ่มได้
