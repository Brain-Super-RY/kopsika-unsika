import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { after, before, describe, it } from "node:test";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import {
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
} from "../src/lib/supabase/config.ts";

const PORT = 3198;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const DEMO_PW = "Kopsika2026!";

function makeSupabaseClient(): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function buildCookieHeader(session: Session): Promise<string> {
  const captured = new Map<string, string>();
  const server = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return Array.from(captured.entries()).map(([name, value]) => ({
          name,
          value,
        }));
      },
      setAll(
        cookiesToSet: Array<{
          name: string;
          value: string;
          options?: CookieOptions;
        }>
      ) {
        for (const c of cookiesToSet) {
          if (c.value === "") captured.delete(c.name);
          else captured.set(c.name, c.value);
        }
      },
    },
  });
  await server.auth.setSession({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
  });
  return Array.from(captured.entries())
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join("; ");
}

async function postJson(path: string, cookie: string, body: unknown) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  return { status: res.status, json };
}

describe("Kopsika Backend API, RBAC, and Buyer-vs-Cashier Concurrency", () => {
  let srv: ChildProcess;

  let pelangganClient: SupabaseClient;
  let anggotaClient: SupabaseClient;
  let kasirClient: SupabaseClient;
  let adminClient: SupabaseClient;

  let pelangganCookie = "";
  let anggotaCookie = "";
  let kasirCookie = "";
  let adminCookie = "";

  let testProductId: string | null = null;
  let secondProductId: string | null = null;
  let uploadedImagePath: string | null = null;
  const createdOrderIds: string[] = [];

  before(async () => {
    srv = spawn(
      process.execPath,
      ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)],
      { stdio: "pipe" }
    );

    let ready = false;
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 400));
      try {
        const res = await fetch(`${BASE_URL}/login`);
        if (res.status === 200) {
          ready = true;
          break;
        }
      } catch {
        // Wait for server boot
      }
    }
    assert.ok(ready, "Next.js server failed to start for integration tests");

    pelangganClient = makeSupabaseClient();
    anggotaClient = makeSupabaseClient();
    kasirClient = makeSupabaseClient();
    adminClient = makeSupabaseClient();

    const [rPel, rAng, rKas, rAdm] = await Promise.all([
      pelangganClient.auth.signInWithPassword({
        email: "rina.pelanggan@unsika.ac.id",
        password: DEMO_PW,
      }),
      anggotaClient.auth.signInWithPassword({
        email: "siti.anggota@unsika.ac.id",
        password: DEMO_PW,
      }),
      kasirClient.auth.signInWithPassword({
        email: "budi.kasir@unsika.ac.id",
        password: DEMO_PW,
      }),
      adminClient.auth.signInWithPassword({
        email: "admin@unsika.ac.id",
        password: DEMO_PW,
      }),
    ]);

    assert.ok(rPel.data.session, `Pelanggan login failed: ${rPel.error?.message}`);
    assert.ok(rAng.data.session, `Anggota login failed: ${rAng.error?.message}`);
    assert.ok(rKas.data.session, `Kasir login failed: ${rKas.error?.message}`);
    assert.ok(rAdm.data.session, `Admin login failed: ${rAdm.error?.message}`);

    await adminClient
      .from("profiles")
      .update({ role: "pelanggan" })
      .eq("id", rPel.data.session.user.id);

    [pelangganCookie, anggotaCookie, kasirCookie, adminCookie] =
      await Promise.all([
        buildCookieHeader(rPel.data.session),
        buildCookieHeader(rAng.data.session),
        buildCookieHeader(rKas.data.session),
        buildCookieHeader(rAdm.data.session),
      ]);
  });

  after(async () => {
    try {
      for (const orderId of createdOrderIds) {
        await kasirClient.rpc("advance_order_status", {
          p_order_id: orderId,
          p_new_status: "dibatalkan",
        });
      }
      for (const pid of [testProductId, secondProductId]) {
        if (pid) {
          await adminClient.from("products").delete().eq("id", pid);
        }
      }
      if (uploadedImagePath) {
        await adminClient.storage
          .from("product-images")
          .remove([uploadedImagePath]);
      }
    } finally {
      srv?.kill("SIGKILL");
    }
  });

  it("enforces server-side 4-role RBAC and strict payload validation", async () => {
    const unauthKasir = await fetch(`${BASE_URL}/kasir`, {
      redirect: "manual",
    });
    assert.ok(unauthKasir.status === 307 || unauthKasir.status === 302);
    assert.ok(unauthKasir.headers.get("location")?.includes("/login"));

    const unauthOrder = await postJson("/api/orders", "", {
      items: [],
      payment_method: "QRIS",
    });
    assert.equal(unauthOrder.status, 401);

    const unauthExport = await fetch(`${BASE_URL}/api/admin/reports/export`);
    assert.equal(unauthExport.status, 401);

    for (const [label, cookie] of [
      ["pelanggan", pelangganCookie],
      ["anggota", anggotaCookie],
      ["kasir", kasirCookie],
    ]) {
      const res = await fetch(`${BASE_URL}/api/admin/reports/export`, {
        headers: { cookie },
      });
      assert.equal(res.status, 403, `${label} should receive 403 on export`);
    }

    for (const [label, cookie] of [
      ["pelanggan", pelangganCookie],
      ["anggota", anggotaCookie],
    ]) {
      const posRes = await postJson("/api/pos/orders", cookie, {
        items: [{ product_id: "00000000-0000-4000-8000-000000000001", quantity: 1 }],
        payment_method: "Tunai",
      });
      assert.equal(posRes.status, 403, `${label} must get 403 on POS endpoint`);
    }

    const kasirStock = await postJson("/api/admin/inventory/stock", kasirCookie, {
      product_id: "00000000-0000-4000-8000-000000000001",
      new_stock: 10,
      new_min_stock: 2,
    });
    assert.equal(kasirStock.status, 403);

    // Server payload validation (not trusting frontend)
    const badQty = await postJson("/api/orders", anggotaCookie, {
      items: [{ product_id: "00000000-0000-4000-8000-000000000001", quantity: 0 }],
      payment_method: "QRIS",
    });
    assert.equal(badQty.status, 400);

    const overQty = await postJson("/api/orders", anggotaCookie, {
      items: [{ product_id: "00000000-0000-4000-8000-000000000001", quantity: 100 }],
      payment_method: "QRIS",
    });
    assert.equal(overQty.status, 400);

    const badMethod = await postJson("/api/orders", anggotaCookie, {
      items: [{ product_id: "00000000-0000-4000-8000-000000000001", quantity: 1 }],
      payment_method: "Tunai",
    });
    assert.equal(badMethod.status, 400);

    const adminExport = await fetch(`${BASE_URL}/api/admin/reports/export`, {
      headers: { cookie: adminCookie },
    });
    assert.equal(adminExport.status, 200);
    const csvText = await adminExport.text();
    assert.ok(csvText.includes("ID Transaksi,Tanggal,Pelanggan"));
  });

  it("handles server checkout, idempotency, callback payment, and pelanggan vs anggota points", async () => {
    const ts = Date.now();
    const { data: prod, error: prodErr } = await adminClient
      .from("products")
      .insert({
        sku: `SKU-TEST-A-${ts}`,
        name: "Produk Uji E2E Kopsika A",
        slug: `produk-uji-e2e-a-${ts}`,
        category: "ATK",
        description: "Produk sementara pengujian integrasi",
        price: 25000,
        stock: 6,
        min_stock: 1,
        is_preorder: false,
        is_active: true,
      })
      .select()
      .single();

    assert.equal(prodErr, null);
    assert.ok(prod?.id);
    testProductId = prod.id;

    // 1. Concurrent double-submit with SAME idempotency_key -> only 1 order & 1 stock deduction
    const pelIdemKey = `e2e-pel-${ts}`;
    const [dupA, dupB] = await Promise.all([
      postJson("/api/orders", pelangganCookie, {
        items: [{ product_id: testProductId, quantity: 1 }],
        payment_method: "QRIS",
        pickup_note: "Ambil uji pelanggan",
        idempotency_key: pelIdemKey,
      }),
      postJson("/api/orders", pelangganCookie, {
        items: [{ product_id: testProductId, quantity: 1 }],
        payment_method: "QRIS",
        pickup_note: "Ambil uji pelanggan",
        idempotency_key: pelIdemKey,
      }),
    ]);

    assert.ok([200, 201].includes(dupA.status));
    assert.ok([200, 201].includes(dupB.status));
    assert.equal(dupA.json.order_id, dupB.json.order_id, "Idempotent requests must return same order_id");
    createdOrderIds.push(dupA.json.order_id);

    const pelPay = await postJson("/api/payments/callback", pelangganCookie, {
      order_id: dupA.json.order_id,
      status: "paid",
    });
    assert.equal(pelPay.status, 200);
    assert.equal(pelPay.json.result.status, "dibayar");
    assert.equal(pelPay.json.result.points_earned, 0);

    // 2. Anggota order -> +2 points for Rp25.000
    const angOrder = await postJson("/api/orders", anggotaCookie, {
      items: [{ product_id: testProductId, quantity: 1 }],
      payment_method: "GoPay",
      pickup_note: "Ambil uji anggota",
      idempotency_key: `e2e-ang-${ts}`,
    });
    assert.equal(angOrder.status, 201);
    createdOrderIds.push(angOrder.json.order_id);

    const angPay = await postJson("/api/payments/callback", anggotaCookie, {
      order_id: angOrder.json.order_id,
      status: "paid",
    });
    assert.equal(angPay.status, 200);
    assert.equal(angPay.json.result.status, "dibayar");
    assert.equal(angPay.json.result.points_earned, 2);

    const { data: afterOnline } = await adminClient
      .from("products")
      .select("stock")
      .eq("id", testProductId)
      .single();
    assert.equal(afterOnline?.stock, 4);
  });

  it("syncs POS stock via backend API, logs inventory, and honors idempotency", async () => {
    assert.ok(testProductId);
    const posIdemKey = `e2e-pos-${Date.now()}`;
    const posRes = await postJson("/api/pos/orders", kasirCookie, {
      items: [{ product_id: testProductId, quantity: 1 }],
      payment_method: "Tunai",
      member_lookup: "ANG-UNSIKA-0412",
      idempotency_key: posIdemKey,
    });
    assert.equal(posRes.status, 201);
    createdOrderIds.push(posRes.json.order_id);
    assert.equal(posRes.json.total_amount, 25000);
    assert.equal(posRes.json.points_earned, 2);

    const posRetry = await postJson("/api/pos/orders", kasirCookie, {
      items: [{ product_id: testProductId, quantity: 1 }],
      payment_method: "Tunai",
      member_lookup: "ANG-UNSIKA-0412",
      idempotency_key: posIdemKey,
    });
    assert.equal(posRetry.status, 200);
    assert.equal(posRetry.json.order_id, posRes.json.order_id);

    const { data: afterPos } = await adminClient
      .from("products")
      .select("stock")
      .eq("id", testProductId)
      .single();
    assert.equal(afterPos?.stock, 3);

    const { data: logs } = await kasirClient
      .from("inventory_logs")
      .select("reason, change_qty")
      .eq("product_id", testProductId)
      .eq("reason", "sale_pos");
    assert.ok((logs?.length ?? 0) >= 1);
  });

  it("prevents negative stock in Buyer vs Cashier last-unit race and restores on cancel", async () => {
    assert.ok(testProductId);

    const { error: setErr } = await adminClient
      .from("products")
      .update({ stock: 1 })
      .eq("id", testProductId);
    assert.equal(setErr, null);

    // Concurrent race between online buyer and POS cashier for the last single unit
    const [buyerRes, cashierRes] = await Promise.all([
      postJson("/api/orders", anggotaCookie, {
        items: [{ product_id: testProductId, quantity: 1 }],
        payment_method: "QRIS",
        idempotency_key: `race-buyer-${Date.now()}`,
      }),
      postJson("/api/pos/orders", kasirCookie, {
        items: [{ product_id: testProductId, quantity: 1 }],
        payment_method: "Tunai",
        idempotency_key: `race-kasir-${Date.now()}`,
      }),
    ]);

    const successes = [buyerRes, cashierRes].filter(
      (r) => (r.status === 200 || r.status === 201) && r.json?.order_id
    );
    const conflicts = [buyerRes, cashierRes].filter((r) => r.status === 409);

    assert.equal(successes.length, 1, "Exactly one side (buyer or cashier) must succeed");
    assert.equal(conflicts.length, 1, "Exactly one side must receive 409 conflict");
    assert.ok(
      String(conflicts[0].json?.error ?? "").startsWith("Mohon maaf, "),
      `Expected polite conflict copy, got: ${conflicts[0].json?.error}`
    );

    const winnerId = successes[0].json.order_id as string;
    createdOrderIds.push(winnerId);

    const { data: zeroStock } = await adminClient
      .from("products")
      .select("stock")
      .eq("id", testProductId)
      .single();
    assert.equal(zeroStock?.stock, 0);

    // Cancel winning order via backend PATCH API -> stock must restore to 1
    const cancelHttp = await fetch(`${BASE_URL}/api/pos/orders/${winnerId}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        cookie: kasirCookie,
      },
      body: JSON.stringify({ status: "dibatalkan" }),
    });
    assert.equal(cancelHttp.status, 200);
    const cancelJson = await cancelHttp.json();
    assert.equal(cancelJson.result.status, "dibatalkan");

    const { data: restored } = await adminClient
      .from("products")
      .select("stock")
      .eq("id", testProductId)
      .single();
    assert.equal(restored?.stock, 1);
  });

  it("prevents AB-BA deadlocks across multi-product buyer vs cashier checkout", async () => {
    assert.ok(testProductId);
    const ts = Date.now();
    const { data: prodB, error: errB } = await adminClient
      .from("products")
      .insert({
        sku: `SKU-TEST-B-${ts}`,
        name: "Produk Uji E2E Kopsika B",
        slug: `produk-uji-e2e-b-${ts}`,
        category: "ATK",
        description: "Produk kedua uji deadlock AB-BA",
        price: 15000,
        stock: 5,
        min_stock: 1,
        is_preorder: false,
        is_active: true,
      })
      .select()
      .single();
    assert.equal(errB, null);
    secondProductId = prodB.id;

    await adminClient.from("products").update({ stock: 5 }).eq("id", testProductId);

    const [buyerRes, cashierRes] = await Promise.all([
      postJson("/api/orders", anggotaCookie, {
        items: [
          { product_id: testProductId, quantity: 1 },
          { product_id: secondProductId, quantity: 1 },
        ],
        payment_method: "QRIS",
        idempotency_key: `abba-buyer-${ts}`,
      }),
      postJson("/api/pos/orders", kasirCookie, {
        items: [
          { product_id: secondProductId, quantity: 1 },
          { product_id: testProductId, quantity: 1 },
        ],
        payment_method: "Tunai",
        idempotency_key: `abba-kasir-${ts}`,
      }),
    ]);

    assert.equal(buyerRes.status, 201, `Buyer AB-BA failed: ${buyerRes.json?.error}`);
    assert.equal(cashierRes.status, 201, `Cashier AB-BA failed: ${cashierRes.json?.error}`);
    createdOrderIds.push(buyerRes.json.order_id, cashierRes.json.order_id);

    const [{ data: a }, { data: b }] = await Promise.all([
      adminClient.from("products").select("stock").eq("id", testProductId).single(),
      adminClient.from("products").select("stock").eq("id", secondProductId).single(),
    ]);
    assert.equal(a?.stock, 3);
    assert.equal(b?.stock, 3);
  });

  it("blocks admin stale-stock overwrite via server optimistic lock (409)", async () => {
    assert.ok(testProductId);

    const staleRes = await postJson("/api/admin/inventory/stock", adminCookie, {
      product_id: testProductId,
      new_stock: 50,
      new_min_stock: 2,
      expected_stock: 999,
      note: "Stale update attempt",
    });
    assert.equal(staleRes.status, 409);

    const { data: current } = await adminClient
      .from("products")
      .select("stock")
      .eq("id", testProductId)
      .single();
    assert.equal(current?.stock, 3);

    const freshRes = await postJson("/api/admin/inventory/stock", adminCookie, {
      product_id: testProductId,
      new_stock: 12,
      new_min_stock: 2,
      expected_stock: 3,
      note: "Fresh admin adjustment",
    });
    assert.equal(freshRes.status, 200);
    assert.equal(freshRes.json.result.stock, 12);
    assert.equal(freshRes.json.result.delta, 9);
  });

  it("enforces security headers, least-privilege anon RPC revoke, filter validation, and safe export filename", async () => {
    const loginRes = await fetch(`${BASE_URL}/login`);
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.headers.get("x-content-type-options"), "nosniff");
    assert.equal(loginRes.headers.get("x-frame-options"), "DENY");

    const anonClient = makeSupabaseClient();
    const { error: anonRpcErr } = await anonClient.rpc("expire_unpaid_orders");
    assert.ok(anonRpcErr, "anon role must be denied EXECUTE on SECURITY DEFINER RPCs");

    const injRes = await fetch(
      `${BASE_URL}/api/pos/members?q=${encodeURIComponent("x,role.eq.admin")}`,
      { headers: { cookie: kasirCookie } }
    );
    assert.equal(injRes.status, 400);

    const pelMemberRes = await fetch(
      `${BASE_URL}/api/pos/members?q=ANG-UNSIKA-0412`,
      { headers: { cookie: pelangganCookie } }
    );
    assert.equal(pelMemberRes.status, 403);

    const kasirMemberRes = await fetch(
      `${BASE_URL}/api/pos/members?q=ANG-UNSIKA-0412`,
      { headers: { cookie: kasirCookie } }
    );
    assert.equal(kasirMemberRes.status, 200);
    const memberJson = await kasirMemberRes.json();
    assert.equal(memberJson.member.member_code, "ANG-UNSIKA-0412");

    const exportHeaderRes = await fetch(
      `${BASE_URL}/api/admin/reports/export?from=${encodeURIComponent('bad";filename="pwn')}`,
      { headers: { cookie: adminCookie } }
    );
    assert.equal(exportHeaderRes.status, 200);
    assert.ok(
      exportHeaderRes.headers
        .get("content-disposition")
        ?.includes('filename="laporan-penjualan-kopsika-all-now.csv"')
    );

    const pdfAdminRes = await fetch(
      `${BASE_URL}/api/admin/reports/export?format=pdf`,
      { headers: { cookie: adminCookie } }
    );
    assert.equal(pdfAdminRes.status, 200);
    assert.equal(pdfAdminRes.headers.get("content-type"), "application/pdf");
    const pdfBuf = Buffer.from(await pdfAdminRes.arrayBuffer());
    assert.ok(pdfBuf.toString("latin1", 0, 8).startsWith("%PDF-1.4"));

    const pdfKasirRes = await fetch(
      `${BASE_URL}/api/admin/reports/export?format=pdf`,
      { headers: { cookie: kasirCookie } }
    );
    assert.equal(pdfKasirRes.status, 403);
  });

  it("validates admin-only product image upload using magic bytes", async () => {
    const fakeForm = new FormData();
    fakeForm.append(
      "file",
      new Blob(["<svg onload=alert(1)>"], { type: "image/png" }),
      "evil.png"
    );

    const kasirUpload = await fetch(`${BASE_URL}/api/admin/products/upload`, {
      method: "POST",
      headers: { cookie: kasirCookie },
      body: fakeForm,
    });
    assert.equal(kasirUpload.status, 403);

    const adminSpoof = await fetch(`${BASE_URL}/api/admin/products/upload`, {
      method: "POST",
      headers: { cookie: adminCookie },
      body: fakeForm,
    });
    assert.equal(adminSpoof.status, 400);

    // Minimal valid 1x1 transparent PNG
    const png1x1 = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64"
    );
    const validForm = new FormData();
    validForm.append(
      "file",
      new Blob([png1x1], { type: "image/png" }),
      "test-product.png"
    );

    const adminValid = await fetch(`${BASE_URL}/api/admin/products/upload`, {
      method: "POST",
      headers: { cookie: adminCookie },
      body: validForm,
    });
    assert.equal(adminValid.status, 201);
    const uploadJson = await adminValid.json();
    assert.ok(uploadJson.url.includes("/storage/v1/object/public/product-images/"));
    assert.ok(uploadJson.path.startsWith("products/"));
    uploadedImagePath = uploadJson.path as string;
  });

  it("rejects forged Xendit webhook tokens and blocks direct RPC webhook execution", async () => {
    const forgedWebhook = await fetch(`${BASE_URL}/api/payments/callback`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-callback-token": "forged-token-should-fail",
      },
      body: JSON.stringify({
        id: "inv_forged",
        external_id: "5f4866ee-703b-4b24-aa56-d495a317ace2",
        status: "PAID",
      }),
    });
    assert.ok([401, 503].includes(forgedWebhook.status));

    const anonClient = makeSupabaseClient();
    const { error: anonWebhookErr } = await anonClient.rpc(
      "webhook_handle_order_payment",
      {
        p_order_id: "5f4866ee-703b-4b24-aa56-d495a317ace2",
        p_status: "paid",
      }
    );
    assert.ok(anonWebhookErr, "anon must not execute webhook_handle_order_payment");

    const { error: authWebhookErr } = await anggotaClient.rpc(
      "webhook_handle_order_payment",
      {
        p_order_id: "5f4866ee-703b-4b24-aa56-d495a317ace2",
        p_status: "paid",
      }
    );
    assert.ok(
      authWebhookErr,
      "authenticated users must not execute webhook_handle_order_payment"
    );
  });

  it("supports buyer order cancellation with stock restore, receipt PDF, profile update, and membership approval", async () => {
    assert.ok(secondProductId, "secondProductId should exist from previous test");

    const { data: beforeProd } = await adminClient
      .from("products")
      .select("stock")
      .eq("id", secondProductId)
      .single();
    const initialStock = beforeProd?.stock ?? 0;
    assert.ok(initialStock >= 1, "secondProductId must have stock >= 1");

    const orderRes = await postJson("/api/orders", pelangganCookie, {
      items: [{ product_id: secondProductId, quantity: 1 }],
      payment_method: "QRIS",
      pickup_note: "Uji batal pembeli & bukti PDF",
    });
    assert.equal(orderRes.status, 201);
    const orderId = orderRes.json.order_id as string;
    createdOrderIds.push(orderId);

    const forbiddenReceipt = await fetch(
      `${BASE_URL}/api/orders/${orderId}/receipt`,
      { headers: { cookie: anggotaCookie } }
    );
    assert.ok([403, 404].includes(forbiddenReceipt.status));

    const ownerReceipt = await fetch(
      `${BASE_URL}/api/orders/${orderId}/receipt`,
      { headers: { cookie: pelangganCookie } }
    );
    assert.equal(ownerReceipt.status, 200);
    assert.equal(ownerReceipt.headers.get("content-type"), "application/pdf");
    const receiptBuf = Buffer.from(await ownerReceipt.arrayBuffer());
    assert.ok(receiptBuf.toString("latin1", 0, 8).startsWith("%PDF-1.4"));

    const crossCancel = await postJson(
      `/api/orders/${orderId}/cancel`,
      anggotaCookie,
      {}
    );
    assert.equal(crossCancel.status, 403);

    const ownCancel = await postJson(
      `/api/orders/${orderId}/cancel`,
      pelangganCookie,
      {}
    );
    assert.equal(ownCancel.status, 200);
    assert.equal(ownCancel.json.result.status, "dibatalkan");

    const { data: afterProd } = await adminClient
      .from("products")
      .select("stock")
      .eq("id", secondProductId)
      .single();
    assert.equal(afterProd?.stock, initialStock);

    const {
      data: { user: pelUser },
    } = await pelangganClient.auth.getUser();
    assert.ok(pelUser);
    const { data: origProfile } = await pelangganClient
      .from("profiles")
      .select("full_name, nim, phone")
      .eq("id", pelUser.id)
      .single();
    assert.ok(origProfile);

    const patchProfile = await fetch(`${BASE_URL}/api/account/profile`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        cookie: pelangganCookie,
      },
      body: JSON.stringify({
        full_name: origProfile.full_name,
        nim: origProfile.nim,
        phone: "081234567890",
      }),
    });
    assert.equal(patchProfile.status, 200);
    const patchJson = await patchProfile.json();
    assert.equal(patchJson.profile.phone, "081234567890");

    let { data: existingPending } = await pelangganClient
      .from("membership_requests")
      .select("id, note")
      .eq("user_id", pelUser.id)
      .eq("status", "pending")
      .maybeSingle();

    if (existingPending?.note === "Uji integrasi keanggotaan") {
      await fetch(`${BASE_URL}/api/admin/membership-requests/${existingPending.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: adminCookie,
        },
        body: JSON.stringify({
          decision: "rejected",
          admin_note: "Cleanup sisa uji integrasi",
        }),
      });
      existingPending = null;
    }

    if (existingPending) {
      const dupReqRes = await postJson(
        "/api/membership-requests",
        pelangganCookie,
        { nim: "2310631170999" }
      );
      assert.equal(dupReqRes.status, 409);

      const nonAdminReview = await fetch(
        `${BASE_URL}/api/admin/membership-requests/${existingPending.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            cookie: pelangganCookie,
          },
          body: JSON.stringify({ decision: "approved" }),
        }
      );
      assert.equal(nonAdminReview.status, 403);
    } else {
      const memReqRes = await postJson(
        "/api/membership-requests",
        pelangganCookie,
        {
          nim: "2310631170999",
          phone: "081200001111",
          faculty: "Fakultas Ilmu Komputer",
          note: "Uji integrasi keanggotaan",
        }
      );
      assert.equal(memReqRes.status, 201);
      const requestId = memReqRes.json.result.request_id as string;

      const dupReqRes = await postJson(
        "/api/membership-requests",
        pelangganCookie,
        {
          nim: "2310631170999",
        }
      );
      assert.equal(dupReqRes.status, 409);

      const nonAdminReview = await fetch(
        `${BASE_URL}/api/admin/membership-requests/${requestId}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            cookie: pelangganCookie,
          },
          body: JSON.stringify({ decision: "approved" }),
        }
      );
      assert.equal(nonAdminReview.status, 403);

      const adminReject = await fetch(
        `${BASE_URL}/api/admin/membership-requests/${requestId}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            cookie: adminCookie,
          },
          body: JSON.stringify({
            decision: "rejected",
            admin_note: "Selesai uji integrasi",
          }),
        }
      );
      assert.equal(adminReject.status, 200);
      const rejectJson = await adminReject.json();
      assert.equal(rejectJson.result.status, "rejected");

      const replayReview = await fetch(
        `${BASE_URL}/api/admin/membership-requests/${requestId}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            cookie: adminCookie,
          },
          body: JSON.stringify({ decision: "approved" }),
        }
      );
      assert.equal(replayReview.status, 409);
    }

    await fetch(`${BASE_URL}/api/account/profile`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        cookie: pelangganCookie,
      },
      body: JSON.stringify({
        full_name: origProfile.full_name,
        nim: origProfile.nim,
        phone: origProfile.phone ?? null,
      }),
    });
  });
});
