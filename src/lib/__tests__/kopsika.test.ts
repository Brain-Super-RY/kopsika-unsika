/**
 * Suite unit test terotomatisasi (Node Test Runner) untuk memverifikasi logika bisnis Kopsika, PDF/CSV generator, dan validator server.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildWibTrendDays,
  calculatePoints,
  calculateProportionalShu,
  formatRupiah,
  generateSalesCsv,
  getCurrentWibYear,
  getDefaultReportDateRange,
  getStockStatus,
  isSafeImageUrl,
  isSafeNextPath,
} from "../kopsika.ts";
import {
  isSafeCheckoutUrl,
  mapXenditPaymentMethods,
  parseXenditWebhookPayload,
  verifyXenditWebhookToken,
} from "../../features/payments/xendit.ts";
import {
  addQueuedPosOrder,
  calculateCashChange,
  markQueuedPosOrderFailed,
  removeQueuedPosOrder,
} from "../../features/pos/offlineQueue.ts";
import { generateOrderReceiptPdf, generateSalesPdf } from "../pdfReport.ts";
import {
  formatPoliteCheckoutError,
  validateMembershipRequestInput,
  validateProfileUpdate,
} from "../server-validation.ts";
import { reconcileCartItems } from "../../features/cart/cartStorage.ts";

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

  it("maps Kopsika channels to Xendit methods and validates Xendit webhooks", () => {
    assert.deepEqual(mapXenditPaymentMethods("QRIS"), ["QRIS"]);
    assert.deepEqual(mapXenditPaymentMethods("GoPay"), ["QRIS"]);
    assert.deepEqual(mapXenditPaymentMethods("ShopeePay"), ["SHOPEEPAY"]);
    assert.equal(verifyXenditWebhookToken("secret-123", "secret-123"), true);
    assert.equal(verifyXenditWebhookToken("wrong-token", "secret-123"), false);
    assert.equal(verifyXenditWebhookToken(null, "secret-123"), false);

    const paid = parseXenditWebhookPayload({
      id: "inv_123",
      external_id: "5f4866ee-703b-4b24-aa56-d495a317ace2",
      status: "PAID",
    });
    assert.equal(paid.ok, true);
    if (paid.ok) {
      assert.equal(paid.status, "paid");
      assert.equal(paid.gatewayRef, "inv_123");
    }

    const expired = parseXenditWebhookPayload({
      id: "inv_124",
      external_id: "5f4866ee-703b-4b24-aa56-d495a317ace2",
      status: "EXPIRED",
    });
    assert.equal(expired.ok, true);
    if (expired.ok) {
      assert.equal(expired.status, "expired");
    }

    const badUuid = parseXenditWebhookPayload({
      external_id: "not-a-uuid",
      status: "PAID",
    });
    assert.equal(badUuid.ok, false);

    assert.equal(
      isSafeCheckoutUrl("https://checkout-staging.xendit.co/web/abc"),
      true
    );
    assert.equal(isSafeCheckoutUrl("javascript:alert(1)"), false);

    const qrPaid = parseXenditWebhookPayload({
      event: "qr.payment",
      data: {
        qr_id: "qr_123abc",
        reference_id: "5f4866ee-703b-4b24-aa56-d495a317ace2",
        status: "COMPLETED",
      },
    });
    assert.equal(qrPaid.ok, true);
    if (qrPaid.ok) {
      assert.equal(qrPaid.status, "paid");
      assert.equal(qrPaid.gatewayRef, "qr_123abc");
    }

    const qrExpired = parseXenditWebhookPayload({
      event: "qr.payment",
      data: {
        id: "qr_999",
        reference_id: "5f4866ee-703b-4b24-aa56-d495a317ace2",
        status: "EXPIRED",
      },
    });
    assert.equal(qrExpired.ok, true);
    if (qrExpired.ok) {
      assert.equal(qrExpired.status, "expired");
    }

    const qrBadRef = parseXenditWebhookPayload({
      event: "qr.payment",
      data: { reference_id: "bad-ref", status: "COMPLETED" },
    });
    assert.equal(qrBadRef.ok, false);
  });

  it("manages POS offline queue idempotently and computes cash change accurately", () => {
    const sampleOrder = {
      id: "OFFLINE-1001",
      idempotency_key: "idem-pos-1",
      created_at: "2026-11-28T11:00:00Z",
      payment_method: "Tunai" as const,
      member_lookup: "ANG-UNSIKA-0412",
      member_name: "Siti Rahmawati",
      total_amount: 25000,
      cash_received: 50000,
      items: [
        {
          product_id: "5f4866ee-703b-4b24-aa56-d495a317ace2",
          name: "Buku Tulis A5 & Pena Gel",
          quantity: 1,
          unit_price: 25000,
        },
      ],
      attempts: 0,
      status: "pending" as const,
      last_error: null,
    };

    const q1 = addQueuedPosOrder([], sampleOrder);
    const qDup = addQueuedPosOrder(q1, sampleOrder);
    assert.equal(qDup.length, 1);

    const qFailed = markQueuedPosOrderFailed(qDup, "idem-pos-1", "Stok habis");
    assert.equal(qFailed[0].status, "failed");
    assert.equal(qFailed[0].attempts, 1);
    assert.equal(qFailed[0].last_error, "Stok habis");

    const qRemoved = removeQueuedPosOrder(qFailed, "idem-pos-1");
    assert.equal(qRemoved.length, 0);

    assert.deepEqual(calculateCashChange(25000, null), {
      sufficient: true,
      change: 0,
    });
    assert.deepEqual(calculateCashChange(25000, 50000), {
      sufficient: true,
      change: 25000,
    });
    assert.deepEqual(calculateCashChange(25000, 20000), {
      sufficient: false,
      change: 5000,
    });
  });

  it("generates valid multi-page %PDF-1.4 sales report binary with escaped ASCII", () => {
    const sampleRows = Array.from({ length: 35 }, (_, i) => ({
      orderCode: `KPS-261128-${100 + i}`,
      createdAt: "28 Nov 2026 18.00 WIB",
      customerName: i === 0 ? "Siti (A) \\ VIP" : `Mahasiswa ${i + 1}`,
      channel: i % 2 === 0 ? "Toko Daring" : "Kasir POS",
      paymentMethod: "QRIS",
      totalAmount: 25000 + i * 1000,
      status: "Dibayar",
    }));

    const bytes = generateSalesPdf(sampleRows, {
      periodLabel: "2026-11-01 s.d. 2026-11-30",
      generatedAt: "28 Nov 2026 18.30 WIB",
      totalOmzet: 1470000,
      totalPos: 700000,
      totalOnline: 770000,
      verifiedCount: 35,
    });

    const text = Buffer.from(bytes).toString("latin1");
    assert.ok(text.startsWith("%PDF-1.4\n"));
    assert.ok(text.trimEnd().endsWith("%%EOF"));
    assert.ok(text.includes("/Count 2"));
    assert.ok(text.includes("Siti \\(A\\) \\\\ VIP"));
    assert.ok(text.includes("Halaman 2 / 2"));
  });

  it("reconciles cart items against fresh products (drops inactive/out-of-stock, refreshes price, clamps qty)", () => {
    const staleCart = [
      {
        productId: "p-active",
        sku: "SKU-1",
        name: "Produk Lama",
        price: 10000,
        imageUrl: null,
        isPreorder: false,
        stock: 10,
        quantity: 8,
      },
      {
        productId: "p-inactive",
        sku: "SKU-2",
        name: "Produk Nonaktif",
        price: 15000,
        imageUrl: null,
        isPreorder: false,
        stock: 5,
        quantity: 2,
      },
      {
        productId: "p-preorder",
        sku: "SKU-3",
        name: "Jaket PO",
        price: 150000,
        imageUrl: null,
        isPreorder: true,
        stock: 0,
        quantity: 2,
      },
    ];

    const liveProducts = [
      {
        id: "p-active",
        sku: "SKU-1",
        name: "Produk Baru",
        price: 12000,
        image_url: "/images/new.jpg",
        is_preorder: false,
        stock: 3,
        is_active: true,
      },
      {
        id: "p-inactive",
        sku: "SKU-2",
        name: "Produk Nonaktif",
        price: 15000,
        image_url: null,
        is_preorder: false,
        stock: 5,
        is_active: false,
      },
      {
        id: "p-preorder",
        sku: "SKU-3",
        name: "Jaket PO",
        price: 165000,
        image_url: "/images/jaket.jpg",
        is_preorder: true,
        stock: 0,
        is_active: true,
      },
    ];

    const reconciled = reconcileCartItems(staleCart, liveProducts);
    assert.equal(reconciled.length, 2);
    assert.equal(reconciled[0].name, "Produk Baru");
    assert.equal(reconciled[0].price, 12000);
    assert.equal(reconciled[0].quantity, 3);
    assert.equal(reconciled[1].price, 165000);
    assert.equal(reconciled[1].quantity, 2);
  });

  it("generates single-page A4 %PDF-1.4 order receipt with itemized summary", () => {
    const bytes = generateOrderReceiptPdf({
      orderCode: "KPS-261128-999",
      createdAt: "28 Nov 2026 19.00 WIB",
      paidAt: "28 Nov 2026 19.05 WIB",
      statusLabel: "Dibayar",
      paymentMethod: "QRIS",
      channelLabel: "Toko Daring",
      customerName: "Rina (FT)",
      memberCode: "ANG-UNSIKA-0501",
      pickupNote: "Ambil jam 13.00",
      subtotal: 50000,
      totalAmount: 50000,
      pointsEarned: 5,
      items: [
        {
          productName: "Buku Tulis A5 & Pena Gel",
          variantLabel: null,
          quantity: 2,
          unitPrice: 25000,
          subtotal: 50000,
        },
      ],
    });

    const text = Buffer.from(bytes).toString("latin1");
    assert.ok(text.startsWith("%PDF-1.4\n"));
    assert.ok(text.trimEnd().endsWith("%%EOF"));
    assert.ok(text.includes("BUKTI PESANAN KOPSIKA UNSIKA"));
    assert.ok(text.includes("KPS-261128-999"));
    assert.ok(text.includes("Rina \\(FT\\)"));
    assert.ok(text.includes("Poin Diperoleh : +5 Poin"));
  });

  it("validates profile update and membership request payloads", () => {
    const badProfile = validateProfileUpdate({
      full_name: "A",
      phone: "0812-abc",
    });
    assert.equal(badProfile.ok, false);

    const badPhone = validateProfileUpdate({
      full_name: "Rina Kampus",
      phone: "0812abc",
    });
    assert.equal(badPhone.ok, false);

    const goodProfile = validateProfileUpdate({
      full_name: "  Rina Kampus  ",
      nim: " 2310631170001 ",
      phone: " +62 812-3456-7890 ",
    });
    assert.deepEqual(goodProfile, {
      ok: true,
      data: {
        full_name: "Rina Kampus",
        nim: "2310631170001",
        phone: "+62 812-3456-7890",
      },
    });

    const badReq = validateMembershipRequestInput({ nim: "12" });
    assert.equal(badReq.ok, false);

    const goodReq = validateMembershipRequestInput({
      nim: "2310631170001",
      phone: "081234567890",
      faculty: "Ilmu Komputer",
      note: "Daftar anggota",
    });
    assert.deepEqual(goodReq, {
      ok: true,
      data: {
        nim: "2310631170001",
        phone: "081234567890",
        faculty: "Ilmu Komputer",
        note: "Daftar anggota",
      },
    });
  });

  it("formats checkout stock & concurrency errors into polite professional Indonesian copy", () => {
    const outOfStock = formatPoliteCheckoutError(
      "Stok Jaket Almamater UNSIKA tidak mencukupi (tersisa 0)."
    );
    assert.ok(outOfStock.startsWith("Mohon maaf, "));
    assert.ok(outOfStock.includes("telah habis"));

    const lowStock = formatPoliteCheckoutError(
      "Stok Buku Tulis A5 tidak mencukupi (tersisa 2)."
    );
    assert.ok(lowStock.startsWith("Mohon maaf, "));
    assert.ok(lowStock.includes("tinggal 2 unit"));

    const inactive = formatPoliteCheckoutError(
      "Produk tidak ditemukan atau tidak aktif."
    );
    assert.ok(inactive.includes("sudah tidak tersedia di katalog"));

    const contention = formatPoliteCheckoutError(
      "deadlock detected while waiting for ShareLock"
    );
    assert.ok(contention.includes("banyak pesanan secara bersamaan"));
  });

  it("computes WIB fiscal year and monthly report date range dynamically", () => {
    const sample = new Date("2026-02-15T18:30:00Z"); // 2026-02-16 01:30 WIB
    assert.equal(getCurrentWibYear(sample), 2026);
    assert.deepEqual(getDefaultReportDateRange(sample), {
      from: "2026-02-01",
      to: "2026-02-28",
    });

    const leapYearBoundary = new Date("2028-02-29T20:00:00Z"); // 2028-03-01 03:00 WIB
    assert.equal(getCurrentWibYear(leapYearBoundary), 2028);
    assert.deepEqual(getDefaultReportDateRange(leapYearBoundary), {
      from: "2028-03-01",
      to: "2028-03-31",
    });
  });

  it("builds 7-day WIB trend keys and labels without UTC midnight drift", () => {
    // 2026-11-29T18:30:00Z is 2026-11-30 01:30 WIB (Monday), still Sunday in UTC
    const wibMidnightOverlap = new Date("2026-11-29T18:30:00Z");
    const days = buildWibTrendDays(wibMidnightOverlap, 7);
    assert.equal(days.length, 7);
    assert.deepEqual(days[0], { key: "2026-11-24", label: "Sel" });
    assert.deepEqual(days[6], { key: "2026-11-30", label: "Sen" });
  });
});
