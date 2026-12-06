import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createHmac } from "https://deno.land/std@0.168.0/node/crypto.ts";

const log = (level: "info" | "warn" | "error", msg: string, data?: Record<string, unknown>) =>
  console[level](JSON.stringify({ ts: new Date().toISOString(), level, msg, ...data }));

const veilor = (supabase: ReturnType<typeof createClient>) => supabase.schema("veilor");

serve(async (req) => {
  const REVENUECAT_WEBHOOK_SECRET = Deno.env.get("REVENUECAT_WEBHOOK_SECRET");
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  if (!REVENUECAT_WEBHOOK_SECRET) {
    return new Response(JSON.stringify({ error: "RevenueCat not configured" }), { status: 500 });
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // RevenueCat 서명 검증
  const signature = req.headers.get("x-revenuecat-signature");
  const body = await req.text();

  if (signature) {
    const hmac = createHmac("sha256", REVENUECAT_WEBHOOK_SECRET);
    hmac.update(body);
    const digest = hmac.digest("hex");

    if (signature !== digest) {
      log("warn", "Webhook signature verification failed");
      return new Response(JSON.stringify({ error: "Invalid signature" }), { status: 401 });
    }
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(body);
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), { status: 400 });
  }

  const eventType = payload.type as string | undefined;
  const eventId = payload.id as string | undefined;
  const event = payload.event as Record<string, unknown> | undefined;

  log("info", "Received RevenueCat event", { eventType, eventId });

  // 중복 이벤트 방어
  if (eventId) {
    const { data: existing } = await veilor(supabase)
      .from("revenuecat_webhook_events")
      .select("id")
      .eq("event_id", eventId)
      .maybeSingle();

    if (existing) {
      log("info", "Duplicate event, skipping", { eventId });
      return new Response(JSON.stringify({ received: true, duplicate: true }), { status: 200 });
    }
  }

  const appUserId = event?.app_user_id as string | undefined;
  const originalAppUserId = event?.original_app_user_id as string | undefined;

  if (!appUserId) {
    log("warn", "Missing app_user_id", { eventType });
    return new Response(JSON.stringify({ error: "Missing app_user_id" }), { status: 400 });
  }

  // app_user_id로 user_id 조회
  const { data: profile } = await veilor(supabase)
    .from("user_profiles")
    .select("user_id")
    .eq("rc_app_user_id", appUserId)
    .maybeSingle();

  const userId = profile?.user_id;

  // webhook 이벤트 기록
  if (eventId && appUserId) {
    await veilor(supabase).from("revenuecat_webhook_events").insert({
      event_id: eventId,
      event_type: eventType ?? "unknown",
      app_user_id: appUserId,
      processed_at: new Date().toISOString(),
    });
  }

  try {
    switch (eventType) {
      case "INITIAL_PURCHASE":
      case "RENEWAL":
      case "UNCANCELLATION":
      case "NON_RENEWING_PURCHASE": {
        const productId = event?.product_id as string | undefined;
        const entitlements = event?.entitlements as Record<string, unknown>[] | undefined;
        const store = event?.store as string | undefined;
        const expiresDateMs = event?.expiration_at_ms as number | undefined;
        const periodStartMs = event?.period_start_at_ms as number | undefined;
        const periodEndMs = event?.period_end_at_ms as number | undefined;
        const isSandbox = event?.is_sandbox as boolean | undefined;

        const expiresAt = expiresDateMs ? new Date(expiresDateMs).toISOString() : null;
        const periodStart = periodStartMs ? new Date(periodStartMs).toISOString() : null;
        const periodEnd = periodEndMs ? new Date(periodEndMs).toISOString() : null;

        // entitlement 중 'pro' 찾기
        const proEntitlement = entitlements?.find(
          (e) => (e.entitlement_id as string)?.toLowerCase() === "pro"
        );

        if (userId && productId && proEntitlement) {
          await veilor(supabase).from("revenuecat_subscriptions").upsert(
            {
              user_id: userId,
              rc_app_user_id: appUserId,
              rc_original_app_user_id: originalAppUserId ?? null,
              product_id: productId,
              entitlement_id: "pro",
              store: store ?? "unknown",
              is_active: true,
              expires_at: expiresAt,
              billing_period_start_at: periodStart,
              billing_period_end_at: periodEnd,
              will_renew: true,
              is_sandbox: isSandbox ?? false,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id,store,product_id" }
          );

          log("info", "Subscription activated", { userId, productId, eventType });
        }
        break;
      }

      case "CANCELLATION": {
        const productId = event?.product_id as string | undefined;
        const expiresDateMs = event?.expiration_at_ms as number | undefined;
        const expiresAt = expiresDateMs ? new Date(expiresDateMs).toISOString() : null;

        if (userId && productId) {
          await veilor(supabase)
            .from("revenuecat_subscriptions")
            .update({
              will_renew: false,
              unsubscribe_detected_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            })
            .eq("user_id", userId)
            .eq("product_id", productId);

          log("info", "Subscription cancelled (will expire)", { userId, productId, expiresAt });
        }
        break;
      }

      case "EXPIRATION": {
        const productId = event?.product_id as string | undefined;

        if (userId && productId) {
          await veilor(supabase)
            .from("revenuecat_subscriptions")
            .update({
              is_active: false,
              will_renew: false,
              updated_at: new Date().toISOString(),
            })
            .eq("user_id", userId)
            .eq("product_id", productId);

          log("info", "Subscription expired", { userId, productId });
        }
        break;
      }

      case "BILLING_ISSUE": {
        const productId = event?.product_id as string | undefined;
        const gracePeriodExpiresMs = event?.grace_period_expiration_at_ms as number | undefined;
        const gracePeriodExpires = gracePeriodExpiresMs
          ? new Date(gracePeriodExpiresMs).toISOString()
          : null;

        if (userId && productId) {
          await veilor(supabase)
            .from("revenuecat_subscriptions")
            .update({
              grace_period_expires_at: gracePeriodExpires,
              updated_at: new Date().toISOString(),
            })
            .eq("user_id", userId)
            .eq("product_id", productId);

          log("info", "Billing issue detected", { userId, productId, gracePeriodExpires });
        }
        break;
      }

      case "SUBSCRIBER_ALIAS": {
        // 사용자 ID 병합 (기기 간 동기화)
        const newAppUserId = event?.new_app_user_id as string | undefined;
        if (newAppUserId && userId) {
          await veilor(supabase)
            .from("user_profiles")
            .update({ rc_app_user_id: newAppUserId })
            .eq("user_id", userId);

          log("info", "Subscriber alias updated", { userId, oldId: appUserId, newId: newAppUserId });
        }
        break;
      }

      case "TRANSFER": {
        // 구독 이전 (가족 공유 등)
        const transferredToAppUserId = event?.transferred_to as string | undefined;
        if (transferredToAppUserId && userId) {
          log("info", "Subscription transferred", { fromUserId: userId, toAppUserId: transferredToAppUserId });
        }
        break;
      }

      default:
        log("info", "Unhandled RevenueCat event", { eventType });
    }

    return new Response(JSON.stringify({ received: true }), { status: 200 });
  } catch (error) {
    log("error", "Error handling RevenueCat webhook", { error: String(error) });
    return new Response(JSON.stringify({ error: "Internal server error" }), { status: 500 });
  }
});
