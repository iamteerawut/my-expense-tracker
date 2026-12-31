import { bangkokNowIso, bangkokToday } from "./bangkok";
import type { Entry } from "./types";

function shiftDate(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days, 12));
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utc.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function createdAt(date: string, time: string, fallback: string, now: string): string {
  const stamped = `${date}T${time || fallback}:00+07:00`;
  return stamped <= now ? stamped : `${date}T00:00:00+07:00`;
}

export function sampleEntries(today = bangkokToday(), ledger = "me"): Entry[] {
  if (ledger === "mom") return momSampleEntries(today);
  if (ledger === "me") return mySampleEntries(today);
  return [];
}

function mySampleEntries(today: string): Entry[] {
  const salaryDate = `${today.slice(0, 8)}01`;
  const coffeeDate = shiftDate(today, -1);
  const freelanceDate = shiftDate(today, -3);
  const now = bangkokNowIso();
  return [
    {
      id: "sample-salary",
      date: salaryDate,
      time: "09:00",
      name: "เงินเดือน",
      type: "income",
      amount: 45000,
      created_at: createdAt(salaryDate, "09:00", "09:00", now),
    },
    {
      id: "sample-food",
      date: today,
      time: "12:20",
      name: "ข้าวกลางวัน",
      type: "expense",
      amount: 65,
      created_at: createdAt(today, "12:20", "12:20", now),
    },
    {
      id: "sample-bts",
      date: today,
      time: "08:10",
      name: "ค่าเดินทาง BTS",
      type: "expense",
      amount: 47,
      created_at: createdAt(today, "08:10", "08:10", now),
    },
    {
      id: "sample-coffee",
      date: coffeeDate,
      time: "07:45",
      name: "กาแฟ",
      type: "expense",
      amount: 55,
      created_at: createdAt(coffeeDate, "07:45", "07:45", now),
    },
    {
      id: "sample-freelance",
      date: freelanceDate,
      time: "",
      name: "งานฟรีแลนซ์",
      type: "income",
      amount: 3500,
      created_at: createdAt(freelanceDate, "", "15:00", now),
    },
    {
      id: "sample-rent",
      date: salaryDate,
      time: "",
      name: "ค่าเช่าห้อง",
      type: "expense",
      amount: 8500,
      created_at: createdAt(salaryDate, "", "08:00", now),
    },
  ];
}

function momSampleEntries(today: string): Entry[] {
  const pensionDate = `${today.slice(0, 8)}01`;
  const marketDate = shiftDate(today, -1);
  const now = bangkokNowIso();
  return [
    {
      id: "sample-mom-pension",
      date: pensionDate,
      time: "10:00",
      name: "เงินบำนาญ",
      type: "income",
      amount: 18000,
      created_at: createdAt(pensionDate, "10:00", "10:00", now),
    },
    {
      id: "sample-mom-market",
      date: today,
      time: "07:30",
      name: "ตลาดเช้า",
      type: "expense",
      amount: 220,
      created_at: createdAt(today, "07:30", "07:30", now),
    },
    {
      id: "sample-mom-medicine",
      date: marketDate,
      time: "",
      name: "ค่ายา",
      type: "expense",
      amount: 340,
      created_at: createdAt(marketDate, "", "16:00", now),
    },
  ];
}
