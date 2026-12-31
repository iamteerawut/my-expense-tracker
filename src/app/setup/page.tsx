"use client";

import Link from "next/link";
import { useLedger } from "@/components/LedgerProvider";

export default function SetupPage() {
  const { status, canRecord, ledgers, ledger, setLedger } = useLedger();
  const canSwitch = ledgers.length > 1;

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-lg font-medium">{canSwitch ? "เลือกชีต" : "ชีตที่ใช้"}</h2>
        {ledgers.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--muted)]">ยังไม่มีชีต กดเพิ่มชีตด้านล่างเพื่อเริ่มบันทึกลงไฟล์</p>
        ) : (
          <ul className="mt-4">
            {ledgers.map((item) => {
              const active = item.key === ledger;
              return (
                <li key={item.key} className="border-t border-[var(--line)]">
                  {canSwitch ? (
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => setLedger(item.key)}
                      className="flex h-12 w-full items-center justify-between text-left text-sm"
                    >
                      <span>{item.label}</span>
                      <span className="text-xs text-[var(--muted)]">{active ? "กำลังใช้" : "เลือก"}</span>
                    </button>
                  ) : (
                    <p className="flex h-12 items-center justify-between text-sm">
                      <span>{item.label}</span>
                      <span className="text-xs text-[var(--muted)]">กำลังใช้</span>
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <Link
        href="/setup/add"
        className="flex h-12 w-full items-center justify-center bg-[var(--ink)] text-sm font-medium text-[var(--bg)]"
      >
        เพิ่มชีต
      </Link>

      <section className="border-t border-[var(--line)] pt-4 text-sm leading-7 text-[var(--muted)]">
        <p>สถานะ: {canRecord ? "บันทึกลงชีตแล้ว" : "ยังบันทึกไม่ได้ จนกว่าจะเพิ่มชีต"}</p>
        {status?.missing?.length ? <p className="mt-2">ยังขาดค่า: {status.missing.join(", ")}</p> : null}
        {status?.sheetError ? <p className="mt-2 text-[var(--expense)]">{status.sheetError}</p> : null}
      </section>
    </div>
  );
}
