import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calculatePoints,
  calculateProportionalShu,
  formatRupiah,
  generateSalesCsv,
  getStockStatus,
  isSafeImageUrl,
  isSafeNextPath,
} from "../kopsika.ts";

describe("kopsika business logic", () => {
  it("formats Rupiah without spaces and with dot thousands separators", () => {
    assert.equal(formatRupiah(0), "Rp0");
    assert.equal(formatRupiah(25000), "Rp25.000");
    assert.equal(formatRupiah(1450000), "Rp1.450.000");
    assert.equal(formatRupiah(-15000), "-Rp15.000");
  });

  it("calculates 1 point per Rp10.000", () => {
    assert.equal(calculatePoints(0), 0);
    assert.equal(calculatePoints(9999), 0);
    assert.equal(calculatePoints(10000), 1);
    assert.equal(calculatePoints(205000), 20);
  });

  it("distributes SHU proportionally and reconciles remainder to top contributor", () => {
    const res = calculateProportionalShu(
      [
        { userId: "u1", totalTransactions: 200000 },
        { userId: "u2", totalTransactions: 100000 },
      ],
      10000
    );
    const totalDistributed = res.reduce((sum, r) => sum + r.shuAmount, 0);
    assert.equal(totalDistributed, 10000);
    assert.equal(res[0].shuAmount, 6667);
    assert.equal(res[1].shuAmount, 3333);
  });

  it("handles zero total member transactions without division by zero", () => {
    const res = calculateProportionalShu(
      [
        { userId: "u1", totalTransactions: 0 },
        { userId: "u2", totalTransactions: 0 },
      ],
      500000
    );
    assert.deepEqual(
      res.map((r) => r.shuAmount),
      [0, 0]
    );
  });

  it("computes product stock status accurately", () => {
    assert.equal(
      getStockStatus({ stock: 35, min_stock: 15, is_preorder: true }).tone,
      "preorder"
    );
    assert.equal(
      getStockStatus({ stock: 0, min_stock: 10, is_preorder: false }).tone,
      "habis"
    );
    assert.equal(
      getStockStatus({ stock: 4, min_stock: 15, is_preorder: false }).tone,
      "menipis"
    );
    assert.equal(
      getStockStatus({ stock: 26, min_stock: 10, is_preorder: false }).tone,
      "tersedia"
    );
  });

  it("generates UTF-8 BOM CSV, neutralizes formula injection, and keeps numbers plain", () => {
    const csv = generateSalesCsv([
      {
        orderCode: "KPS-261123-084",
        createdAt: "23 Nov 2026",
        customerName: '=cmd|"/C calc"!A0, "Rahmawati"',
        channel: "Toko Daring",
        paymentMethod: "QRIS",
        totalAmount: 205000,
        status: "Siap Diambil",
      },
    ]);
    assert.ok(csv.startsWith("\uFEFFID Transaksi,"));
    assert.ok(csv.includes('"\'=cmd|""/C calc""!A0, ""Rahmawati"""'));
    assert.ok(csv.includes(",205000,"));
  });

  it("blocks external or protocol-relative next redirects", () => {
    assert.equal(isSafeNextPath("/admin"), true);
    assert.equal(isSafeNextPath("/keranjang"), true);
    assert.equal(isSafeNextPath("//evil.example"), false);
    assert.equal(isSafeNextPath("/\\evil.example"), false);
    assert.equal(isSafeNextPath("https://evil.example"), false);
  });

  it("accepts safe relative or https image URLs and rejects unsafe schemes", () => {
    assert.equal(isSafeImageUrl(""), true);
    assert.equal(isSafeImageUrl("/images/buku-tulis.jpg"), true);
    assert.equal(isSafeImageUrl("https://example.com/foto.png"), true);
    assert.equal(isSafeImageUrl("javascript:alert(1)"), false);
    assert.equal(isSafeImageUrl("data:image/svg+xml,<svg/>"), false);
    assert.equal(isSafeImageUrl("/images/../secret"), false);
  });
});
