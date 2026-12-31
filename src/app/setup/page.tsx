"use client";

import { useLedger } from "@/components/LedgerProvider";

const STEPS = [
  "สร้าง Google Sheet ของคุณ และอีกไฟล์ของคุณแม่ ถ้าต้องการแยกบัญชี",
  "คัดลอกรหัสชีตจาก URL ส่วนระหว่าง /d/ กับ /edit",
  "ที่ console.cloud.google.com เปิดใช้ Google Sheets API แล้วสร้างบัญชีบริการ",
  "ในบัญชีบริการ เปิดแท็บ Keys แล้วสร้างคีย์แบบ JSON",
  "แชร์ทุกชีตให้อีเมล client_email ของบัญชีบริการ และให้สิทธิ์ผู้แก้ไข",
  "บน Vercel หรือ Cloudflare ใส่ GOOGLE_SERVICE_ACCOUNT_JSON และ GOOGLE_SHEETS ในตัวแปรสภาพแวดล้อม",
  "รีเฟรชแอป แล้วสลับชื่อด้านบนเพื่อดูแต่ละชีต",
];

export default function SetupPage() {
  const { status, mode } = useLedger();

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-lg font-medium">เชื่อม Google Sheet</h2>
        <p className="mt-3 text-sm leading-7 text-[var(--muted)]">
          แต่ละคนใช้ชีตของตัวเอง บัญชีบริการชุดเดียวเปิดได้ทุกไฟล์ที่แชร์ให้
          เมื่อเชื่อมแล้ว ประวัติจะอ่านจากชีต
        </p>
        <p className="mt-4 text-sm">
          สถานะ: {mode === "sheet" ? "เชื่อมแล้ว" : "ยังใช้ข้อมูลตัวอย่าง"}
        </p>
        {status?.missing?.length ? (
          <p className="mt-2 text-sm text-[var(--muted)]">ยังขาดค่า: {status.missing.join(", ")}</p>
        ) : null}
        {status?.sheetError ? (
          <p className="mt-2 text-sm text-[var(--expense)]">{status.sheetError}</p>
        ) : null}
      </section>

      <ol className="space-y-4">
        {STEPS.map((step, index) => (
          <li key={step} className="grid grid-cols-[1.5rem_1fr] gap-3 border-t border-[var(--line)] pt-4">
            <span className="text-sm text-[var(--muted)]">{index + 1}</span>
            <p className="text-sm leading-6">{step}</p>
          </li>
        ))}
      </ol>

      <section className="border-t border-[var(--line)] pt-4 text-sm leading-7 text-[var(--muted)]">
        <p>
          ตัวอย่าง GOOGLE_SHEETS:{" "}
          {`[{"key":"me","label":"Teerawut","sheetId":"..."},{"key":"mom","label":"คุณแม่","sheetId":"..."}]`}
        </p>
        <p className="mt-3">หัวตาราง: id, date, time, name, type, amount, created_at</p>
        <p className="mt-3">อย่าวางคีย์ในแชตหรือในโค้ด</p>
      </section>
    </div>
  );
}
