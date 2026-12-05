// POST /tree-recycling/square-webhook
// Square calls this when a payment changes. Once a website payment is
// COMPLETED, the request is added to the sheet's pickup or drop-off tab. Responding with an
// error makes Square retry, so failures return 500.
//
// Square sends several notifications per payment, sometimes at the same time,
// so each order is recorded while holding a lock on it (see orderLock).
import type { PagesFunction } from "@cloudflare/workers-types";
import { json, type TreeRecyclingEnv } from "../../src/lib/treeRecycling/functionEnv";
import { withOrderLock } from "../../src/lib/treeRecycling/orderLock";
import { sheetTabName, type Service } from "../../src/lib/treeRecycling/settings";
import { appendRequestRow, type SheetRow } from "../../src/lib/treeRecycling/sheets";
import {
  getOrder,
  getPayment,
  isProduction,
  LINE_KIND_KEY,
  ORDER_SOURCE,
  ORDER_SOURCE_KEY,
} from "../../src/lib/treeRecycling/square";
import { isValidSquareSignature } from "../../src/lib/treeRecycling/webhookSignature";

function notificationUrl(requestUrl: string): string {
  const url = new URL(requestUrl);
  return `${url.origin}${url.pathname}`;
}

interface PaymentEvent {
  type?: string;
  data?: { object?: { payment?: { id?: string } } };
}

export const onRequestPost: PagesFunction<TreeRecyclingEnv> = async ({ request, env }) => {
  if (!env.SQUARE_WEBHOOK_SIGNATURE_KEY || !env.TREE_RECYCLING_DB) {
    console.error("SQUARE_WEBHOOK_SIGNATURE_KEY and the TREE_RECYCLING_DB binding must be set");
    return json({ error: "Webhook is not configured" }, 500);
  }

  const body = await request.text();
  const valid = await isValidSquareSignature(
    env.SQUARE_WEBHOOK_SIGNATURE_KEY,
    // Square signs the exact address it was told to call, which is the
    // address this request arrived on.
    notificationUrl(request.url),
    body,
    request.headers.get("x-square-hmacsha256-signature"),
  );
  if (!valid) {
    return json({ error: "Invalid signature" }, 401);
  }

  const event = JSON.parse(body) as PaymentEvent;
  const paymentId = event.data?.object?.payment?.id;
  if (!event.type?.startsWith("payment.") || !paymentId) {
    return json({ ignored: "not a payment event" });
  }

  try {
    // Look the payment up rather than trusting the notification's copy, which
    // may be older than the payment's current state.
    const payment = await getPayment(env, paymentId);
    if (payment.status !== "COMPLETED" || !payment.order_id) {
      return json({ ignored: `payment status ${payment.status}` });
    }
    const order = await getOrder(env, payment.order_id);
    const m = order.metadata ?? {};
    if (m[ORDER_SOURCE_KEY] !== ORDER_SOURCE) {
      return json({ ignored: "not a tree recycling order" });
    }

    const lines = order.line_items ?? [];
    const count = (kind: string) =>
      lines
        .filter((line) => line.metadata?.[LINE_KIND_KEY] === kind)
        .reduce((total, line) => total + Number(line.quantity), 0);
    const supportCents = lines
      .filter((line) => line.metadata?.[LINE_KIND_KEY] === "support")
      .reduce((total, line) => total + line.total_money.amount, 0);
    // Orders from before drop-offs existed have no service; they were pickups.
    const service: Service = m.service === "dropoff" ? "dropoff" : "pickup";
    // Real payments go on the season's tabs and Sandbox payments on its test
    // tabs. Columns a drop-off tab doesn't have are left out.
    const tab = sheetTabName(isProduction(env), service);
    const row: SheetRow = {
      "Square Order ID": order.id,
      "Paid At": payment.updated_at,
      Name: m.name ?? "",
      Email: m.email ?? "",
      Phone: m.phone ?? "",
      Address: m.address ?? "",
      ZIP: m.zip ?? "",
      Trees: count("tree"),
      Wreaths: count("wreath"),
      "Additional Support": (supportCents / 100).toFixed(2),
      "Total Paid": (payment.amount_money.amount / 100).toFixed(2),
      "Customer Instructions": m.instructions ?? "",
      "Collection Date": m.collectionDate ?? "",
      "Square Payment ID": payment.id,
      "Payment Status": payment.status,
      "Heard About Us": m.referral ?? "",
      Notes: "",
    };
    const lock = await withOrderLock(env.TREE_RECYCLING_DB, order.id, () =>
      appendRequestRow(env, tab, service, row),
    );
    if (!lock.locked) {
      // Another notification for this order is recording it right now. If
      // that fails, Square retries that notification.
      return json({ recorded: "being recorded by another notification", tab, orderId: order.id });
    }
    return json({
      recorded: lock.result ? "added" : "already recorded",
      tab,
      orderId: order.id,
    });
  } catch (error) {
    console.error("Recording payment failed", error);
    return json({ error: "Recording failed" }, 500);
  }
};
