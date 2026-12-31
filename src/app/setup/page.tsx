"use client";

import { useLedger } from "@/components/LedgerProvider";

const STEPS = [
  "เปิด Google Sheets แล้วสร้างชีตใหม่ ตั้งชื่อ เช่น บันทึกรายรับรายจ่าย ของ Teerawut",
  "คัดลอกรหัสชีตจากแถบที่อยู่ เป็นข้อความยาวระหว่าง /d/ กับ /edit หรือวางลิงก์ทั้งเส้นก็ได้",
  "ไปที่ console.cloud.google.com สร้างโปรเจกต์ใหม่ แล้วเปิดใช้ Google Sheets API",
  "ไปที่ IAM และผู้ดูแลระบบ → บัญชีบริการ สร้างบัญชีบริการ แล้วสร้างคีย์แบบ JSON และดาวน์โหลดไฟล์",
  "เปิดไฟล์ JSON คัดลอกค่า client_email ซึ่งเป็นอีเมลของบัญชีบริการ",
  "กลับไปที่ Google Sheet กดแชร์ ใส่อีเมลนั้น และให้สิทธิ์ผู้แก้ไข",
  "ในหน้านี้ของแอป เปิดการ์ด Secrets แล้วใส่ GOOGLE_SHEET_ID กับ GOOGLE_SERVICE_ACCOUNT_JSON โดยวางเนื้อหาทั้งไฟล์ JSON",
  "รีเฟรชแอป ถ้าป้ายด้านบนขึ้นว่า ชีตเชื่อมแล้ว แสดงว่าพร้อมใช้ รายการใหม่จะถูกบันทึกลงชีตทันที",
];

export default function SetupPage() {
  const { status, mode } = useLedger();

  return (
    <div className="space-y-4">
      <section className="rounded-3xl bg-[var(--card)] p-4">
        <h2 className="text-lg font-semibold">เชื่อม Google Sheet</h2>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
          แอปนี้ใช้บัญชีบริการของ Google เพราะเสถียรกว่าการเปิดชีตสาธารณะ
          ชีตเป็นแหล่งข้อมูลหลัก เมื่อเชื่อมแล้ว ประวัติจะอ่านจากชีตทุกครั้ง
        </p>
        <p className="mt-3 text-sm">
          สถานะตอนนี้:{" "}
          <strong>{mode === "sheet" ? "เชื่อมชีตแล้ว" : "ยังใช้ข้อมูลตัวอย่างในเครื่อง"}</strong>
        </p>
        {status?.missing?.length ? (
          <p className="mt-2 text-sm text-[var(--muted)]">
            ยังขาดค่า: {status.missing.join(", ")}
          </p>
        ) : null}
        {status?.sheetError ? (
          <p className="mt-2 text-sm text-[var(--expense)]">{status.sheetError}</p>
        ) : null}
      </section>

      <ol className="space-y-2">
        {STEPS.map((step, index) => (
          <li key={step} className="flex gap-3 rounded-2xl bg-[var(--card)] px-4 py-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--ink)] text-sm text-[var(--paper)]">
              {index + 1}
            </span>
            <p className="text-sm leading-6">{step}</p>
          </li>
        ))}
      </ol>

      <section className="rounded-3xl bg-[var(--card)] p-4 text-sm leading-6 text-[var(--muted)]">
        <p>หัวตารางที่แอปใช้: id, date, time, name, type, amount, created_at</p>
        <p className="mt-2">
          อย่าวางคีย์หรือรหัสชีตในแชต ให้ใส่ในการ์ด Secrets ของแอปเท่านั้น
          จนกว่าจะเชื่อมชีต แอปยังใช้ข้อมูลตัวอย่างในเครื่องได้
        </p>
      </section>
    </div>
  );
}
