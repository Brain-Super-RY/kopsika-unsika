"use client";

/**
 * Halaman Pembayaran (`/pembayaran/[id]`) yang menampilkan QRIS Xendit Sandbox
 * atau tautan invoice, hitung mundur kedaluwarsa, pemantauan status realtime,
 * serta tombol simulasi konfirmasi untuk pengujian akademik.
 */
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ORDER_STATUS_META, type OrderStatus } from "@/lib/constants";
import { formatRupiah } from "@/lib/utils";
import { MobileShell } from "@/components/layout/MobileShell";
import { downloadQrPng, QrCodeSvg } from "@/components/ui/QrCodeSvg";
import { StatusBadge } from "@/components/ui/StatusBadge";

export interface PaymentOrder {
  id: string;
  order_code: string;
  status: OrderStatus;
  payment_method: string;
  total_amount: number;
  points_earned: number;
  expires_at: string | null;
  created_at: string;
}

export interface PaymentGatewayInfo {
  provider: string;
  gateway_ref: string | null;
  invoice_url: string | null;
  qr_string?: string | null;
  status: string;
}

function isSafeHttpsUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

export function PaymentClient({
  initialOrder,
  initialPayment = null,
}: {
  initialOrder: PaymentOrder;
  initialPayment?: PaymentGatewayInfo | null;
}) {
  const router = useRouter();
  const [order, setOrder] = useState<PaymentOrder>(initialOrder);
  const [secondsLeft, setSecondsLeft] = useState<number>(() => {
    const target = initialOrder.expires_at
      ? new Date(initialOrder.expires_at).getTime()
      : new Date(initialOrder.created_at).getTime() + 15 * 60 * 1000;
    return Math.max(0, Math.floor((target - Date.now()) / 1000));
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (order.status !== "menunggu_pembayaran") return;
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [order.status]);

  useEffect(() => {
    if (order.status !== "menunggu_pembayaran" || secondsLeft > 0) return;
    let active = true;
    (async () => {
      try {
        await fetch("/api/payments/callback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ order_id: order.id, status: "expired" }),
        });
        const supabase = createClient();
        const { data } = await supabase
          .from("orders")
          .select(
            "id, order_code, status, payment_method, total_amount, points_earned, expires_at, created_at"
          )
          .eq("id", order.id)
          .maybeSingle();
        if (active && data) {
          setOrder(data as PaymentOrder);
          if (data.status === "dibatalkan") {
            setErr(
              "Batas waktu pembayaran habis. Pesanan dibatalkan dan stok dikembalikan."
            );
          }
        }
      } catch {
        // Ignore auto-expiry network check errors
      }
    })();
    return () => {
      active = false;
    };
  }, [order.id, order.status, secondsLeft]);

  useEffect(() => {
    const supabase = createClient();
    let redirected = false;
    const applyOrderUpdate = (nextRow: Partial<PaymentOrder>) => {
      if (!nextRow?.status) return;
      setOrder((prev) => ({
        ...prev,
        status: nextRow.status ?? prev.status,
        points_earned:
          typeof nextRow.points_earned === "number"
            ? nextRow.points_earned
            : prev.points_earned,
      }));
      if (nextRow.status === "dibayar" && !redirected) {
        redirected = true;
        setMsg(
          `Pembayaran terverifikasi! Anda mendapatkan +${
            nextRow.points_earned ?? 0
          } Poin.`
        );
        setTimeout(() => {
          router.push("/pesanan");
          router.refresh();
        }, 900);
      } else if (nextRow.status === "dibatalkan") {
        setErr(
          "Batas waktu pembayaran habis. Pesanan dibatalkan dan stok dikembalikan."
        );
      }
    };

    const channel = supabase
      .channel(`kopsika-order-payment-${order.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "orders",
          filter: `id=eq.${order.id}`,
        },
        (payload) => {
          applyOrderUpdate(payload.new as Partial<PaymentOrder>);
        }
      )
      .subscribe();

    const syncLatestStatus = async () => {
      if (order.status !== "menunggu_pembayaran") return;
      const { data } = await supabase
        .from("orders")
        .select("status, points_earned")
        .eq("id", order.id)
        .maybeSingle();
      if (data && data.status !== "menunggu_pembayaran") {
        applyOrderUpdate(data as Partial<PaymentOrder>);
      }
    };

    const pollInterval =
      order.status === "menunggu_pembayaran"
        ? setInterval(() => {
            void syncLatestStatus();
          }, 4000)
        : null;

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        void syncLatestStatus();
      }
    };
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      if (pollInterval) clearInterval(pollInterval);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      void supabase.removeChannel(channel);
    };
  }, [order.id, order.status, router]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");
  const hasNativeXenditQris =
    initialPayment?.provider === "xendit_qris" &&
    Boolean(initialPayment.qr_string);
  const qrPayload =
    hasNativeXenditQris && initialPayment?.qr_string
      ? initialPayment.qr_string
      : `00020101021226610014ID.CO.KOPSIKA.UNSIKA0118ID102008941283952045999530336054${order.total_amount}5802ID62160512${order.order_code}`;

  async function handleRefreshStatus() {
    setErr(null);
    setMsg(null);
    setBusy(true);
    try {
      const supabase = createClient();
      await supabase.rpc("expire_unpaid_orders");
      const { data, error } = await supabase
        .from("orders")
        .select(
          "id, order_code, status, payment_method, total_amount, points_earned, expires_at, created_at"
        )
        .eq("id", order.id)
        .single();
      if (error || !data) {
        setErr(error?.message || "Gagal memeriksa status.");
        return;
      }
      const next = data as PaymentOrder;
      setOrder(next);
      if (next.status !== "menunggu_pembayaran") {
        setMsg(`Status terkini: ${ORDER_STATUS_META[next.status].label}`);
      } else {
        setMsg("Pembayaran masih menunggu konfirmasi.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSimulatePaid() {
    setErr(null);
    setMsg(null);
    setBusy(true);
    try {
      const res = await fetch("/api/payments/callback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order_id: order.id, status: "paid" }),
      });
      const json = await res.json();
      if (!res.ok || json.error) {
        setErr(json.error || "Gagal mengonfirmasi pembayaran.");
        return;
      }
      const result = json.result;
      setOrder((prev) => ({
        ...prev,
        status: "dibayar",
        points_earned: result?.points_earned ?? prev.points_earned,
      }));
      setMsg(
        `Pembayaran terverifikasi! Anda mendapatkan +${
          result?.points_earned ?? 0
        } Poin.`
      );
      setTimeout(() => {
        router.push("/pesanan");
        router.refresh();
      }, 900);
    } finally {
      setBusy(false);
    }
  }

  const meta = ORDER_STATUS_META[order.status];
  const isWaiting = order.status === "menunggu_pembayaran";
  const hasXenditCheckout =
    !hasNativeXenditQris &&
    initialPayment?.provider === "xendit" &&
    isSafeHttpsUrl(initialPayment.invoice_url);

  return (
    <MobileShell hideBottomNav>
      <header className="sticky top-0 z-20 bg-light-surface border-b border-light-outline-variant px-gutter-lg py-gutter-md flex items-center gap-gutter-md">
        <Link
          href="/pesanan"
          aria-label="Kembali ke Pesanan"
          className="w-10 h-10 rounded-full bg-light-surface-container-lowest border border-light-outline-variant flex items-center justify-center text-light-on-surface"
        >
          <span className="material-symbols-outlined text-[20px]">arrow_back</span>
        </Link>
        <div>
          <h1 className="font-headline text-headline-sm text-light-on-surface">
            Pembayaran {order.payment_method}
          </h1>
          <span className="font-mono text-mono-md text-light-on-surface-variant">
            #{order.order_code}
          </span>
        </div>
      </header>

      <main className="px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg">
        <section className="rounded-md bg-warning-container border border-light-outline-variant px-gutter-lg py-gutter-md flex items-center justify-between">
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-[22px] text-warning">
              {isWaiting ? "timer" : "verified"}
            </span>
            <div>
              <span className="font-label text-label-md text-on-warning-container block">
                {isWaiting ? "Batas Waktu" : "Status Pembayaran"}
              </span>
              <span className="font-body text-body-sm text-on-warning-container">
                {isWaiting ? "Selesaikan sebelum kedaluwarsa" : meta.label}
              </span>
            </div>
          </div>
          <span className="font-mono text-title-lg text-on-warning-container tabular-nums font-semibold">
            {isWaiting
              ? `${mins}:${secs}`
              : order.status === "dibatalkan"
              ? "BATAL"
              : "LUNAS"}
          </span>
        </section>

        {err ? (
          <div
            role="alert"
            className="rounded-lg bg-light-error-container text-light-on-error-container px-gutter-md py-gutter-sm font-body text-body-sm"
          >
            {err}
          </div>
        ) : null}

        {msg ? (
          <div className="rounded-lg bg-success-container text-on-success-container px-gutter-md py-gutter-sm font-body text-body-sm">
            {msg}
          </div>
        ) : null}

        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl flex flex-col items-center text-center gap-gutter-md">
          <div className="flex flex-wrap items-center justify-center gap-gutter-xs">
            <StatusBadge label={meta.label} tone={meta.tone} />
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant border border-light-outline-variant font-label text-label-sm">
              <span className="material-symbols-outlined text-[14px]">
                {hasNativeXenditQris || hasXenditCheckout
                  ? "verified_user"
                  : "science"}
              </span>
              <span>
                {hasNativeXenditQris
                  ? "Xendit QRIS"
                  : hasXenditCheckout
                  ? "Xendit Sandbox"
                  : "Simulasi Kampus"}
              </span>
            </span>
          </div>

          <div>
            <p className="font-mono text-mono-md text-light-on-surface-variant">
              NMID: ID1020089412839 • KOPSIKA UNSIKA
            </p>
            <p className="font-headline text-display-lg-mobile text-light-primary tabular-nums mt-1">
              {formatRupiah(order.total_amount)}
            </p>
          </div>

          {isWaiting && hasXenditCheckout && initialPayment?.invoice_url ? (
            <div className="w-full flex flex-col gap-gutter-xs">
              <a
                href={initialPayment.invoice_url}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-gutter-md px-gutter-lg rounded-lg bg-light-primary text-light-on-primary hover:bg-light-on-primary-container font-label text-label-lg transition-colors duration-120 flex items-center justify-center gap-gutter-xs"
              >
                <span className="material-symbols-outlined text-[18px]">
                  open_in_new
                </span>
                <span>Bayar di Xendit Checkout</span>
              </a>
              <p className="font-body text-body-xs text-light-on-surface-variant">
                Setelah membayar di halaman Xendit, status pesanan di sini akan
                diperbarui otomatis secara real-time.
              </p>
            </div>
          ) : null}

          <div className="p-gutter-md rounded-md bg-light-surface-container-lowest border border-light-outline-variant">
            <QrCodeSvg value={qrPayload} size={208} />
          </div>

          <p className="font-body text-body-sm text-light-on-surface-variant max-w-xs">
            {hasNativeXenditQris
              ? "QRIS dinamis resmi dari Xendit — pindai langsung di halaman ini tanpa berpindah situs."
              : "Pindai kode QR di atas menggunakan aplikasi GoPay, OVO, DANA, ShopeePay, atau mobile banking Anda."}
          </p>

          <div className="w-full grid grid-cols-2 gap-gutter-sm pt-gutter-sm">
            <button
              type="button"
              disabled={busy}
              onClick={handleRefreshStatus}
              className="py-gutter-sm px-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container font-label text-label-lg transition-colors duration-120"
            >
              Cek Status
            </button>
            <button
              type="button"
              onClick={() =>
                downloadQrPng(qrPayload, `QRIS-${order.order_code}.png`)
              }
              className="py-gutter-sm px-gutter-md rounded-lg bg-light-primary-container text-light-on-primary-container hover:bg-gold-brand font-label text-label-lg transition-colors duration-120"
            >
              Simpan Gambar QR
            </button>
          </div>
        </section>

        {isWaiting ? (
          <section className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {hasNativeXenditQris
                ? "Mode Sandbox Xendit: Klik tombol di bawah untuk mensimulasikan pembayaran QRIS langsung ke Xendit dari halaman ini."
                : "Mode Simulasi Kampus: Klik tombol di bawah untuk memicu callback pembayaran secara instan atau tunggu konfirmasi dari kasir gerai."}
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={handleSimulatePaid}
              className="w-full py-gutter-md px-gutter-lg rounded-lg bg-light-primary text-light-on-primary hover:bg-light-on-primary-container disabled:opacity-60 font-label text-label-lg transition-colors duration-120 flex items-center justify-center gap-gutter-xs"
            >
              <span className="material-symbols-outlined text-[18px]">
                check_circle
              </span>
              <span>
                {busy
                  ? "Memverifikasi..."
                  : hasNativeXenditQris
                  ? "Simulasi Bayar QRIS (Xendit Sandbox)"
                  : "Simulasi Konfirmasi Bayar"}
              </span>
            </button>
          </section>
        ) : (
          <Link
            href="/pesanan"
            className="w-full py-gutter-md px-gutter-lg rounded-lg bg-light-primary text-light-on-primary text-center font-label text-label-lg"
          >
            Lihat Status Pesanan
          </Link>
        )}
      </main>
    </MobileShell>
  );
}
