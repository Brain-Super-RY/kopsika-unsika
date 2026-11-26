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

describe("Kopsika E2E, RBAC, and Stock Concurrency", () => {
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
      if (testProductId) {
        await adminClient.from("products").delete().eq("id", testProductId);
      }
    } finally {
      srv?.kill("SIGKILL");
    }
  });

  it("enforces 4-role RBAC across proxy routes and admin export API", async () => {
    const unauthKasir = await fetch(`${BASE_URL}/kasir`, {
      redirect: "manual",
    });
    assert.ok(
      unauthKasir.status === 307 || unauthKasir.status === 302,
      `Expected redirect on /kasir, got ${unauthKasir.status}`
    );
    assert.ok(unauthKasir.headers.get("location")?.includes("/login"));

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
      assert.equal(res.status, 403, `${label} should receive 403`);
    }

    const adminExport = await fetch(`${BASE_URL}/api/admin/reports/export`, {
      headers: { cookie: adminCookie },
    });
    assert.equal(adminExport.status, 200);
    const csvText = await adminExport.text();
    assert.ok(csvText.includes("ID Transaksi,Tanggal,Pelanggan"));
  });

  it("handles online checkout, callback payment, and pelanggan vs anggota points", async () => {
    const sku = `SKU-TEST-${Date.now()}`;
    const { data: prod, error: prodErr } = await adminClient
      .from("products")
      .insert({
        sku,
        name: "Produk Uji E2E Kopsika",
        slug: `produk-uji-e2e-${Date.now()}`,
        category: "ATK",
        description: "Produk sementara pengujian integrasi",
        price: 25000,
        stock: 5,
        min_stock: 1,
        is_preorder: false,
        is_active: true,
      })
      .select()
      .single();

    assert.equal(prodErr, null);
    assert.ok(prod?.id);
    testProductId = prod.id;

    // 1. Pelanggan order -> 0 points
    const pelOrder = await pelangganClient.rpc("create_online_order", {
      p_items: [{ product_id: testProductId, quantity: 1 }],
      p_payment_method: "QRIS",
      p_pickup_note: "Ambil uji pelanggan",
    });
    assert.equal(pelOrder.error, null);
    createdOrderIds.push(pelOrder.data.order_id);

    const pelPayRes = await fetch(`${BASE_URL}/api/payments/callback`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        cookie: pelangganCookie,
      },
      body: JSON.stringify({
        order_id: pelOrder.data.order_id,
        status: "paid",
      }),
    });
    assert.equal(pelPayRes.status, 200);
    const pelPayJson = await pelPayRes.json();
    assert.equal(pelPayJson.result.status, "dibayar");
    assert.equal(pelPayJson.result.points_earned, 0);

    // 2. Anggota order -> +2 points for Rp25.000
    const angOrder = await anggotaClient.rpc("create_online_order", {
      p_items: [{ product_id: testProductId, quantity: 1 }],
      p_payment_method: "GoPay",
      p_pickup_note: "Ambil uji anggota",
    });
    assert.equal(angOrder.error, null);
    createdOrderIds.push(angOrder.data.order_id);

    const angPayRes = await fetch(`${BASE_URL}/api/payments/callback`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        cookie: anggotaCookie,
      },
      body: JSON.stringify({
        order_id: angOrder.data.order_id,
        status: "paid",
      }),
    });
    assert.equal(angPayRes.status, 200);
    const angPayJson = await angPayRes.json();
    assert.equal(angPayJson.result.status, "dibayar");
    assert.equal(angPayJson.result.points_earned, 2);

    const { data: afterOnline } = await adminClient
      .from("products")
      .select("stock")
      .eq("id", testProductId)
      .single();
    assert.equal(afterOnline?.stock, 3);
  });

  it("syncs POS stock in real time and logs inventory mutation", async () => {
    assert.ok(testProductId);
    const posRes = await kasirClient.rpc("create_pos_order", {
      p_items: [{ product_id: testProductId, quantity: 1 }],
      p_payment_method: "Tunai",
      p_member_lookup: "ANG-UNSIKA-0412",
    });
    assert.equal(posRes.error, null);
    createdOrderIds.push(posRes.data.order_id);
    assert.equal(posRes.data.total_amount, 25000);
    assert.equal(posRes.data.points_earned, 2);

    const { data: afterPos } = await adminClient
      .from("products")
      .select("stock")
      .eq("id", testProductId)
      .single();
    assert.equal(afterPos?.stock, 2);

    const { data: logs } = await kasirClient
      .from("inventory_logs")
      .select("reason, change_qty")
      .eq("product_id", testProductId)
      .eq("reason", "sale_pos");
    assert.ok((logs?.length ?? 0) >= 1);
  });

  it("prevents negative stock on concurrent last-unit checkout and restores on cancel", async () => {
    assert.ok(testProductId);

    const { error: setErr } = await adminClient
      .from("products")
      .update({ stock: 1 })
      .eq("id", testProductId);
    assert.equal(setErr, null);

    // Concurrent race for the single remaining item
    const [resA, resB] = await Promise.all([
      anggotaClient.rpc("create_online_order", {
        p_items: [{ product_id: testProductId, quantity: 1 }],
        p_payment_method: "QRIS",
      }),
      pelangganClient.rpc("create_online_order", {
        p_items: [{ product_id: testProductId, quantity: 1 }],
        p_payment_method: "DANA",
      }),
    ]);

    const successes = [resA, resB].filter((r) => !r.error && r.data?.order_id);
    const failures = [resA, resB].filter((r) => Boolean(r.error));

    assert.equal(successes.length, 1, "Exactly one concurrent order must succeed");
    assert.equal(failures.length, 1, "Exactly one concurrent order must fail");

    const winnerId = successes[0].data.order_id as string;
    createdOrderIds.push(winnerId);

    const { data: zeroStock } = await adminClient
      .from("products")
      .select("stock")
      .eq("id", testProductId)
      .single();
    assert.equal(zeroStock?.stock, 0);

    // Cancel winning order -> stock must restore to 1
    const cancelRes = await kasirClient.rpc("advance_order_status", {
      p_order_id: winnerId,
      p_new_status: "dibatalkan",
    });
    assert.equal(cancelRes.error, null);
    assert.equal(cancelRes.data.status, "dibatalkan");

    const { data: restored } = await adminClient
      .from("products")
      .select("stock")
      .eq("id", testProductId)
      .single();
    assert.equal(restored?.stock, 1);
  });
});
