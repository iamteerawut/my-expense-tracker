# บันทึกรายรับรายจ่าย

แอปบันทึกรายรับรายจ่ายภาษาไทย สกุลเงินบาท เขตเวลา Asia/Bangkok

ใช้ได้ทันทีด้วยข้อมูลตัวอย่างในเครื่อง เมื่อเชื่อม Google Sheet แล้ว ชีตจะเป็นแหล่งข้อมูลหลัก

## หลายชีต

ใช้บัญชีบริการชุดเดียว แล้วแชร์ทุกชีตให้อีเมลนั้น

ตั้งค่า `GOOGLE_SHEETS` เป็น JSON เช่น

```json
[
  {"key":"me","label":"Teerawut","sheetId":"SHEET_ID_1"},
  {"key":"mom","label":"คุณแม่","sheetId":"SHEET_ID_2"}
]
```

ถ้ามีชีตเดียว ใช้ `GOOGLE_SHEET_ID` แทนได้

ในแอป เลือกชีตได้ที่แท็บตั้งค่า ชื่อชีตที่กำลังใช้อยู่ด้านบนของทุกหน้า

## เชื่อม Google Sheet

1. สร้าง Google Sheet
2. คัดลอกรหัสชีตจาก URL ส่วนระหว่าง `/d/` กับ `/edit`
3. ที่ [Google Cloud Console](https://console.cloud.google.com/) เปิดใช้ **Google Sheets API**
4. สร้างบัญชีบริการ เปิดแท็บ **Keys** แล้วสร้างคีย์ JSON
5. แชร์ชีตให้อีเมล `client_email` และให้สิทธิ์ **ผู้แก้ไข**
6. ใส่ค่าในตัวแปรสภาพแวดล้อมของโฮสต์ ห้ามวางในแชตหรือในโค้ด
   - `GOOGLE_SERVICE_ACCOUNT_JSON` เนื้อหาทั้งไฟล์ JSON
   - `GOOGLE_SHEETS` หรือ `GOOGLE_SHEET_ID`
7. รีเฟรชแอป

หัวตารางที่แอปใช้: `id`, `date`, `time`, `name`, `type`, `amount`, `created_at`

## ขึ้น Vercel หรือ Cloudflare

Vercel ใช้ `npm run build` ได้โดยตรง

Cloudflare ใช้ OpenNext และเปิด `nodejs_compat`

บนแผนฟรี ให้ปิดการเข้าถึงสาธารณะด้วย Vercel Authentication หรือ Cloudflare Access

## รันในเครื่อง

```bash
npm install
npm run dev
```

ยังไม่ต้องมีคีย์ Google แอปจะใช้ข้อมูลตัวอย่างในเครื่อง
