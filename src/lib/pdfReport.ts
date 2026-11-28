import type { SalesCsvRow } from "./constants.ts";
import { formatRupiah } from "./utils.ts";

export interface SalesPdfMetadata {
  periodLabel: string;
  generatedAt: string;
  totalOmzet: number;
  totalPos: number;
  totalOnline: number;
  verifiedCount: number;
}

function toPdfAscii(value: string, maxLen?: number): string {
  const cleaned = String(value ?? "")
    .replace(/\u2022/g, "-")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const sliced =
    maxLen && cleaned.length > maxLen
      ? cleaned.slice(0, Math.max(1, maxLen - 3)) + "..."
      : cleaned;
  return sliced
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function drawText(
  lines: string[],
  font: "F1" | "F2",
  size: number,
  x: number,
  y: number,
  text: string,
  maxLen?: number
) {
  lines.push(
    `BT /${font} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${toPdfAscii(
      text,
      maxLen
    )}) Tj ET`
  );
}

/**
 * Generates a dependency-free A4 %PDF-1.4 sales report binary suitable for serverless exports.
 */
export function generateSalesPdf(
  rows: SalesCsvRow[],
  meta: SalesPdfMetadata
): Uint8Array {
  const rowsPerPage = 26;
  const chunks: SalesCsvRow[][] = [];
  for (let i = 0; i < Math.max(1, rows.length); i += rowsPerPage) {
    chunks.push(rows.slice(i, i + rowsPerPage));
  }
  const pageCount = chunks.length;

  const pageStreams: string[] = chunks.map((pageRows, pageIndex) => {
    const ops: string[] = [];
    let y = 795;

    // Header
    drawText(ops, "F2", 14, 36, y, "LAPORAN PENJUALAN KOPSIKA UNSIKA");
    y -= 16;
    drawText(
      ops,
      "F1",
      9,
      36,
      y,
      "Koperasi Mahasiswa Universitas Singaperbangsa Karawang"
    );
    y -= 13;
    drawText(
      ops,
      "F1",
      9,
      36,
      y,
      `Periode: ${meta.periodLabel} | Dicetak: ${meta.generatedAt}`
    );

    if (pageIndex === 0) {
      y -= 20;
      ops.push(`0.85 w 36 ${y + 10} m 559 ${y + 10} l S`);
      drawText(
        ops,
        "F2",
        9.5,
        36,
        y,
        `Total Omzet Terverifikasi: ${formatRupiah(meta.totalOmzet)} (${meta.verifiedCount} transaksi)`
      );
      y -= 14;
      drawText(
        ops,
        "F1",
        9,
        36,
        y,
        `Kasir POS: ${formatRupiah(meta.totalPos)}   |   Toko Daring: ${formatRupiah(meta.totalOnline)}`
      );
      y -= 14;
    } else {
      y -= 16;
    }

    // Table header rule
    ops.push(`0.6 w 36 ${y + 6} m 559 ${y + 6} l S`);
    y -= 6;
    drawText(ops, "F2", 8.5, 36, y, "ID Transaksi");
    drawText(ops, "F2", 8.5, 118, y, "Tanggal");
    drawText(ops, "F2", 8.5, 208, y, "Pelanggan");
    drawText(ops, "F2", 8.5, 304, y, "Kanal");
    drawText(ops, "F2", 8.5, 372, y, "Metode");
    drawText(ops, "F2", 8.5, 428, y, "Total");
    drawText(ops, "F2", 8.5, 496, y, "Status");
    y -= 6;
    ops.push(`0.6 w 36 ${y} m 559 ${y} l S`);
    y -= 14;

    if (pageRows.length === 0) {
      drawText(
        ops,
        "F1",
        9,
        36,
        y,
        "Tidak ada transaksi pada rentang tanggal ini."
      );
    } else {
      for (const r of pageRows) {
        drawText(ops, "F1", 8, 36, y, r.orderCode, 16);
        drawText(ops, "F1", 8, 118, y, r.createdAt, 18);
        drawText(ops, "F1", 8, 208, y, r.customerName, 19);
        drawText(ops, "F1", 8, 304, y, r.channel, 13);
        drawText(ops, "F1", 8, 372, y, r.paymentMethod, 10);
        drawText(ops, "F1", 8, 428, y, formatRupiah(r.totalAmount), 13);
        drawText(ops, "F1", 8, 496, y, r.status, 14);
        y -= 17;
      }
    }

    drawText(
      ops,
      "F1",
      8,
      36,
      34,
      `Kopsika Platform UNSIKA - Halaman ${pageIndex + 1} / ${pageCount}`
    );

    return ops.join("\n");
  });

  const objects: string[] = [];
  const pageObjectIds: number[] = [];

  for (let i = 0; i < pageCount; i++) {
    pageObjectIds.push(6 + i * 2);
  }

  objects[1] = "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n";
  objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjectIds
    .map((id) => `${id} 0 R`)
    .join(" ")}] /Count ${pageCount} >>\nendobj\n`;
  objects[3] =
    "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n";
  objects[4] =
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n";

  for (let i = 0; i < pageCount; i++) {
    const contentId = 5 + i * 2;
    const pageId = 6 + i * 2;
    const streamBody = pageStreams[i];
    const streamLen = Buffer.byteLength(streamBody, "latin1");
    objects[contentId] =
      `${contentId} 0 obj\n<< /Length ${streamLen} >>\nstream\n${streamBody}\nendstream\nendobj\n`;
    objects[pageId] =
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`;
  }

  const parts: string[] = ["%PDF-1.4\n"];
  const offsets: number[] = [0];
  let byteCursor = Buffer.byteLength(parts[0], "latin1");

  for (let id = 1; id < objects.length; id++) {
    offsets[id] = byteCursor;
    parts.push(objects[id]);
    byteCursor += Buffer.byteLength(objects[id], "latin1");
  }

  const xrefOffset = byteCursor;
  const xrefLines = [`xref\n0 ${objects.length}\n`, "0000000000 65535 f \n"];
  for (let id = 1; id < objects.length; id++) {
    xrefLines.push(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  }

  const trailer = `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  const fullPdf = parts.join("") + xrefLines.join("") + trailer;
  return new Uint8Array(Buffer.from(fullPdf, "latin1"));
}
