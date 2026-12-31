import ExcelJS from "exceljs";
import type { Entry } from "./types";
import { totals } from "./money";

export async function buildWorkbook(entries: Entry[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "บันทึกรายรับรายจ่าย";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("ประวัติ", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  sheet.columns = [
    { header: "วันที่", key: "date", width: 14 },
    { header: "เวลา", key: "time", width: 10 },
    { header: "ชื่อรายการ", key: "name", width: 32 },
    { header: "ประเภท", key: "type", width: 12 },
    { header: "จำนวนเงิน", key: "amount", width: 16 },
    { header: "รหัส", key: "id", width: 38 },
    { header: "บันทึกเมื่อ", key: "created_at", width: 26 },
  ];

  const header = sheet.getRow(1);
  header.font = { bold: true };
  header.alignment = { vertical: "middle" };

  for (const entry of entries) {
    sheet.addRow({
      date: entry.date,
      time: entry.time,
      name: entry.name,
      type: entry.type === "income" ? "รายรับ" : "รายจ่าย",
      amount: entry.amount,
      id: entry.id,
      created_at: entry.created_at,
    });
  }

  sheet.getColumn("amount").numFmt = '#,##0.00" ฿"';

  const summary = totals(entries);
  sheet.addRow([]);
  sheet.addRow({ name: "รวมรายรับ", amount: summary.income });
  sheet.addRow({ name: "รวมรายจ่าย", amount: summary.expense });
  sheet.addRow({ name: "คงเหลือ", amount: summary.balance });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
