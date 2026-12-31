"use client";

import { useLedger } from "@/components/LedgerProvider";

const STEPS = [
  "สร้าง Google Sheet ของแต่ละคนที่ต้องการแยกบัญชี",
  "คัดลอกรหัสชีตจาก URL ส่วนระหว่าง /d/ กับ /edit",
  "ที่ console.cloud.google.com เปิดใช้ Google Sheets API แล้วสร้างบัญชีบริการ",
  "ในบัญชีบริการ เปิดแท็บ Keys แล้วสร้างคีย์แบบ JSON",
  "แชร์ทุกชีตให้อีเมล client_email ของบัญชีบริการ และให้สิทธิ์ผู้แก้ไข",
  "บน Vercel หรือ Cloudflare ใส่ GOOGLE_SERVICE_ACCOUNT_JSON และ GOOGLE_SHEETS ในตัวแปรสภาพแวดล้อม",
  "รีเฟรชแอป แล้วเลือกชีตจากรายการด้านบน",
];

export default function SetupPage() {
  const { status, mode, ledgers, ledger, setLedger } = useLedger();

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-lg font-medium">ชีต</h2>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
          แต่ละไฟล์ Google Sheet เป็นบัญชีแยก เลือกไฟล์ที่ต้องการบันทึกได้จากรายการนี้
        </p>
        <ul className="mt-4">
          {ledgers.map((item) => {
            const active = item.key === ledger;
            return (
              <li key={item.key} className="border-t border-[var(--line)]">
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => setLedger(item.key)}
                  className="flex h-12 w-full items-center justify-between text-left text-sm"
                >
                  <span>{item.label}</span>
                  <span className="text-xs text-[var(--muted)]">{active ? "กำลังใช้" : "เลือก"}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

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
        <p className="mt-3">เพิ่มรายการใน JSON ได้เมื่อมีชีตมากกว่าสองไฟล์</p>
        <p className="mt-3">หัวตาราง: id, date, time, name, type, amount, created_at</p>
        <p className="mt-3">อย่าวางคีย์ในแชตหรือในโค้ด</p>
      </section>
    </div>
  );
}
