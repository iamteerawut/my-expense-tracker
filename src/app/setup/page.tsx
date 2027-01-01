"use client";

import Link from "next/link";
import { useState } from "react";
import { Dialog } from "@/components/Dialog";
import { useLedger } from "@/components/LedgerProvider";

export default function SetupPage() {
  const {
    status,
    canRecord,
    ledgers,
    ledger,
    setLedger,
    refresh,
    renameSheet,
    unlinkSheet,
    setSheetTab,
  } = useLedger();
  const canSwitch = ledgers.length > 1;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [pendingUnlink, setPendingUnlink] = useState<string | null>(null);
  const [tabsFor, setTabsFor] = useState<string | null>(null);
  const [tabs, setTabs] = useState<string[]>([]);

  async function checkConnection() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await refresh();
      setMessage("ตรวจการเชื่อมต่อแล้ว");
    } catch (err) {
      setError(err instanceof Error ? err.message : "ตรวจการเชื่อมต่อไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  async function saveRename() {
    if (!renaming) return;
    setBusy(true);
    setError(null);
    try {
      await renameSheet(renaming, renameValue);
      setRenaming(null);
      setMessage("เปลี่ยนชื่อแล้ว");
    } catch (err) {
      setError(err instanceof Error ? err.message : "เปลี่ยนชื่อไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  async function confirmUnlink() {
    if (!pendingUnlink) return;
    setBusy(true);
    setError(null);
    try {
      await unlinkSheet(pendingUnlink);
      setPendingUnlink(null);
      setMessage("เอาชีตออกจากแอปแล้ว ไฟล์ใน Google ยังอยู่");
    } catch (err) {
      setError(err instanceof Error ? err.message : "เอาชีตออกไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  async function openTabs(key: string) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/ledgers/tabs?ledger=${encodeURIComponent(key)}`, {
        cache: "no-store",
      });
      if (!response.ok) {
        const data = (await response.json()) as { error?: string };
        throw new Error(data.error || "เปิดรายชื่อแผ่นงานไม่ได้");
      }
      const data = (await response.json()) as { tabs: string[] };
      setTabs(data.tabs ?? []);
      setTabsFor(key);
    } catch (err) {
      setError(err instanceof Error ? err.message : "เปิดรายชื่อแผ่นงานไม่ได้");
    } finally {
      setBusy(false);
    }
  }

  async function saveTab(tab: string) {
    if (!tabsFor) return;
    setBusy(true);
    setError(null);
    try {
      await setSheetTab(tabsFor, tab);
      setTabsFor(null);
      setMessage("เปลี่ยนแผ่นงานแล้ว");
    } catch (err) {
      setError(err instanceof Error ? err.message : "เปลี่ยนแผ่นงานไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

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
                <li key={item.key} className="border-t border-[var(--line)] py-3">
                  <div className="flex items-center justify-between gap-3">
                    {canSwitch ? (
                      <button
                        type="button"
                        aria-pressed={active}
                        onClick={() => setLedger(item.key)}
                        className="min-w-0 flex-1 text-left text-sm"
                      >
                        <span className="block truncate">{item.label}</span>
                        <span className="text-xs text-[var(--muted)]">
                          {active ? "กำลังใช้" : "เลือก"}
                          {item.tab ? ` · ${item.tab}` : ""}
                        </span>
                      </button>
                    ) : (
                      <p className="min-w-0 flex-1 text-sm">
                        <span className="block truncate">{item.label}</span>
                        <span className="text-xs text-[var(--muted)]">
                          กำลังใช้{item.tab ? ` · ${item.tab}` : ""}
                        </span>
                      </p>
                    )}
                  </div>
                  <div className="mt-2 flex gap-4 text-sm">
                    <button
                      type="button"
                      onClick={() => {
                        setRenaming(item.key);
                        setRenameValue(item.label);
                      }}
                      className="text-[var(--muted)]"
                    >
                      เปลี่ยนชื่อ
                    </button>
                    <button
                      type="button"
                      onClick={() => void openTabs(item.key)}
                      className="text-[var(--muted)]"
                    >
                      แผ่นงาน
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingUnlink(item.key)}
                      className="text-[var(--expense)]"
                    >
                      เอาออก
                    </button>
                  </div>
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
        <button
          type="button"
          onClick={() => void checkConnection()}
          disabled={busy}
          className="mt-3 text-sm text-[var(--ink)] underline decoration-[var(--line)] underline-offset-4"
        >
          {busy ? "กำลังตรวจ..." : "ตรวจการเชื่อมต่ออีกครั้ง"}
        </button>
        {message ? <p className="mt-2 text-[var(--income)]">{message}</p> : null}
        {error ? <p className="mt-2 text-[var(--expense)]">{error}</p> : null}
      </section>

      {renaming ? (
        <Dialog labelledBy="rename-sheet-title" onClose={() => setRenaming(null)}>
          <h2 id="rename-sheet-title" className="text-lg font-medium">
            เปลี่ยนชื่อชีต
          </h2>
          <input
            value={renameValue}
            onChange={(event) => setRenameValue(event.target.value)}
            className="mt-4 h-11 w-full border-b border-[var(--line)] bg-transparent outline-none"
          />
          <div className="mt-6 flex justify-end gap-5 text-sm">
            <button type="button" onClick={() => setRenaming(null)} className="text-[var(--muted)]">
              ยกเลิก
            </button>
            <button type="button" onClick={() => void saveRename()} disabled={busy}>
              บันทึก
            </button>
          </div>
        </Dialog>
      ) : null}

      {pendingUnlink ? (
        <Dialog labelledBy="unlink-sheet-title" onClose={() => setPendingUnlink(null)}>
          <h2 id="unlink-sheet-title" className="text-lg font-medium">
            เอาชีตนี้ออกจากแอป?
          </h2>
          <p className="mt-2 text-sm text-[var(--muted)]">ไฟล์ใน Google จะยังอยู่</p>
          <div className="mt-6 flex justify-end gap-5 text-sm">
            <button
              type="button"
              onClick={() => setPendingUnlink(null)}
              className="text-[var(--muted)]"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              onClick={() => void confirmUnlink()}
              disabled={busy}
              className="text-[var(--expense)]"
            >
              เอาออก
            </button>
          </div>
        </Dialog>
      ) : null}

      {tabsFor ? (
        <Dialog labelledBy="sheet-tab-title" onClose={() => setTabsFor(null)}>
          <h2 id="sheet-tab-title" className="text-lg font-medium">
            เลือกแผ่นงาน
          </h2>
          <ul className="mt-4">
            {tabs.map((tab) => (
              <li key={tab} className="border-t border-[var(--line)]">
                <button
                  type="button"
                  onClick={() => void saveTab(tab)}
                  className="flex h-11 w-full items-center justify-between text-left text-sm"
                >
                  <span>{tab}</span>
                  <span className="text-xs text-[var(--muted)]">
                    {ledgers.find((item) => item.key === tabsFor)?.tab === tab ? "กำลังใช้" : "เลือก"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Dialog>
      ) : null}
    </div>
  );
}
