import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Autentikasi diperlukan." },
      { status: 401 }
    );
  }

  let body: { order_id?: string; status?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const orderId = body.order_id;
  const targetStatus = body.status;

  if (!orderId || !targetStatus) {
    return NextResponse.json(
      { error: "order_id dan status wajib diisi." },
      { status: 400 }
    );
  }

  if (targetStatus === "paid") {
    const { data, error } = await supabase.rpc("confirm_order_payment", {
      p_order_id: orderId,
    });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true, result: data });
  }

  if (targetStatus === "expired") {
    const { data, error } = await supabase.rpc("expire_unpaid_orders");
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true, expired_count: data });
  }

  return NextResponse.json(
    { error: "Status callback tidak didukung." },
    { status: 400 }
  );
}
