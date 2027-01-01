// The site's own /api routes (backend contract):
//   GET  /api/pay/status    — payment readiness for the pages (keysBound/mode/project/products)
//   GET  /api/pay/plan      — public plan limits + the signed-in caller's entitlement
//   GET  /api/pay/checkout  — creates a Waffo checkout session for one tier, 302 to the provider
//   GET  /api/pay/return    — verifies the original checkout server-side and grants the entitlement
//   POST /api/pay/webhook   — signature-verified provider events, idempotent grant
//   GET  /api/pay/portal    — the buyer's Waffo billing portal
//   POST /api/grade/cloud   — the metered cloud lane (signed-in, per-account allowance)
//   POST /api/_site/contact — the contact form inbox
//   POST /api/_site/events  — the analytics event inbox (browser events only)
// Legacy /api/auth/* answers run only when lib/shipsite-auth.mjs reports the
// sign-in bridge as not bound (no SHIPSITE_SIGN_IN_* secrets on this Worker).

import plans from "./plans.json";
import { recordTrialTask } from "./trial-task.mjs";
import { WaffoPancake, verifyWebhook } from "@waffo/pancake-ts";

const PAID_TIERS = ["pro", "pro-annual", "pack"];
const GRADE_TYPES = ["common-app", "uc-piq", "supplemental", "transfer"];
const MOMENTS = new Set(["wait", "limit", "result", "export", "return", "page"]);
const FUNNEL_RE = /^[a-z0-9][a-z0-9_.-]{0,39}$/i;
const SFR_RE = /^[0-9a-f]{16}$/;
const NAME_RE = /^[a-z][a-z0-9_]{1,39}$/;
// Events only the Worker writes. A browser POST claiming one is refused.
const SERVER_EVENTS = new Set([
  "checkout_started", "checkout_completed", "checkout_error", "checkout_expired",
  "payment_failed", "purchase", "refund", "paid_task", "trial_task",
]);

/* ---------- small helpers ---------- */

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers } });

const hex = (n) => [...crypto.getRandomValues(new Uint8Array(Math.ceil(n / 2)))].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, n);
const sha256hex = async (s) => { const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join(""); };
const orderDigest = async (id) => Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id))).toString("base64url");
const nowIso = () => new Date().toISOString();
const cookie = (request, name) => (request.headers.get("Cookie") ?? "").split(/;\s*/).find((c) => c.startsWith(name + "="))?.slice(name.length + 1) ?? "";

// A browser follows links; a script fetches JSON.
function wantsHtml(request) {
  const mode = request.headers.get("Sec-Fetch-Mode") ?? "";
  const accept = request.headers.get("Accept") ?? "";
  return mode === "navigate" || /\btext\/html\b/.test(accept);
}
const visitorHash = async (request) => sha256hex(`${request.headers.get("cf-connecting-ip") ?? "0.0.0.0"}|${request.headers.get("user-agent") ?? ""}`);
const isProbe = (request) => request.headers.has("x-shipsite-probe") || request.headers.has("x-shipsite-qa-visit");

function htmlCard(title, message) {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} — Rate My College Essay</title><style>body{font-family:Georgia,serif;background:#2338C9;color:#102A43;margin:0;display:grid;place-items:center;min-height:100vh}main{background:#fff;border-radius:14px;padding:40px 44px;max-width:30rem;margin:24px}h1{font-family:Georgia,serif;font-size:1.5rem;margin:0 0 .6rem}p{line-height:1.6;margin:0 0 1.2rem}a{color:#2338C9}</style></head><body><main><h1>${title}</h1><p>${message}</p><p><a href="/">Back to Rate My College Essay</a></p></main></body></html>`, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

async function insertEvent(env, name, path, props, sid, server = false) {
  try {
    await env.DB.prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?,?,?,?,?,?)")
      .bind((server ? "evs_" : "evt_") + hex(16), name, path, JSON.stringify(props ?? {}), nowIso(), sid ?? "").run();
  } catch { /* analytics never blocks the route */ }
}

/* ---------- Waffo client for this environment ---------- */

function waffoFor(env) {
  const test = env.SHIPSITE_ENVIRONMENT === "preview";
  const merchantId = test ? env.PAYMENT_TEST_MERCHANT_ID : env.PAYMENT_MERCHANT_ID;
  const privateKey = test ? env.PAYMENT_TEST_PRIVATE_KEY : env.PAYMENT_PRIVATE_KEY;
  if (!merchantId || !privateKey) return null;
  const pem = privateKey.replace(/\\n/g, "\n").trim();
  try { return { client: new WaffoPancake({ merchantId, privateKey: pem }), mode: test ? "test" : "live" }; }
  catch (e) { console.error("waffoFor ctor failed:", e?.message ?? e); return null; }
}
const tierEnvVar = (tier) => "WAFFO_PRODUCT_" + tier.toUpperCase().replace(/-/g, "_");
const productIdFor = (env, tier) =>
  env[tierEnvVar(tier)] ?? plans.products?.[env.SHIPSITE_ENVIRONMENT === "preview" ? "test" : "live"]?.[tier] ?? null;

/* ---------- sessions ---------- */

async function sessionFromRequest(env, request) {
  const token = cookie(request, "shipsite_session");
  if (!token || !env.DB) return null;
  try {
    const row = await env.DB.prepare("SELECT id, user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash = ?").bind(await sha256hex(token)).first();
    if (!row) return null;
    if (new Date(row.expires_at).getTime() <= Date.now()) return null;
    return row;
  } catch { return null; }
}

/* ---------- entitlements ---------- */

// Same shape lib/shipsite-auth.mjs accountTier reads: plans joined to orders,
// provider-verified, not expired.
async function entitlementFor(env, userSub) {
  if (!env.DB) return { tier: "free", subscription: null, monthlyAllowance: 0, packCredits: 0 };
  try {
    const { results } = await env.DB.prepare(
      `SELECT p.tier AS tier FROM plans p JOIN orders o ON o.id = p.order_id
       WHERE p.user_id = ? AND typeof(p.expires_at) = 'integer' AND p.expires_at > ?
         AND p.source = 'stripe_verified' AND o.status = 'paid'
         AND o.stripe_session_id IS NOT NULL AND TRIM(o.stripe_session_id) != ''
         AND o.amount_paid_usd > 0 AND o.currency = 'USD'`
    ).bind("usr_" + userSub, Date.now()).all();
    const rows = results ?? [];
    const subs = rows.filter((r) => r.tier === "pro" || r.tier === "pro-annual");
    const packs = rows.filter((r) => r.tier === "pack").length;
    return {
      tier: subs.length ? subs[0].tier : packs ? "pack" : "free",
      subscription: subs.length ? subs[0].tier : null,
      monthlyAllowance: subs.length ? 660 : 0,
      packCredits: packs * 160,
    };
  } catch { return { tier: "free", subscription: null, monthlyAllowance: 0, packCredits: 0 }; }
}

async function laneUsage(env, key) {
  const month = new Date().toISOString().slice(0, 7);
  const pro = (await env.DB.prepare("SELECT used FROM usage_counters WHERE account_email = ? AND period = ?").bind(key, month).first())?.used ?? 0;
  const pack = (await env.DB.prepare("SELECT used FROM usage_counters WHERE account_email = ? AND period = ?").bind(key, "pack").first())?.used ?? 0;
  return { month, pro, pack };
}

// The one atomic grant, keyed by store, mode and provider order. The pay_orders
// row's status flip pending -> paid is the guard: exactly one caller wins.
async function grantOrder(env, row) {
  const updated = await env.DB.prepare(
    "UPDATE pay_orders SET status = 'paid', provider_order_id = COALESCE(?1, provider_order_id), granted_at = ?2, updated_at = ?2 WHERE id = ?3 AND status = 'pending'"
  ).bind(row.provider_order_id ?? row.provider_session_id ?? null, nowIso(), row.id).run();
  if (!updated.meta.changes) return false;
  const userId = "usr_" + (row.session_id ?? "unknown");
  const orderId = "kit_" + row.id;
  const now = Date.now();
  const expires = row.plan_id === "pro" ? now + 31 * 864e5 : row.plan_id === "pro-annual" ? now + 366 * 864e5 : 4102444800000; // pack: no expiry
  await env.DB.prepare(
    "INSERT OR IGNORE INTO orders (id, user_id, tier_id, tier, status, stripe_session_id, amount_paid_usd, currency, created_at) VALUES (?,?,?,?,?,?,?,?,?)"
  ).bind(orderId, userId, row.plan_id, row.plan_id, "paid", row.provider_session_id ?? "waffo", row.amount_usd, row.currency ?? "USD", nowIso()).run();
  await env.DB.prepare(
    "INSERT OR IGNORE INTO plans (user_id, tier, order_id, tier_id, expires_at, source) VALUES (?,?,?,?,?,'stripe_verified')"
  ).bind(userId, row.plan_id, orderId, row.plan_id, expires).run();
  await insertEvent(env, "purchase", "/api/pay/webhook", {
    plan: row.plan_id, amount_usd: row.amount_usd,
    order_id: await orderDigest(row.provider_session_id ?? row.id), provider: "waffo",
    ...(row.mode === "test" ? { test: true } : {}),
  }, "", true);
  return true;
}

/* ---------- rate limiting ---------- */

async function rateLimited(env, key, windowSec, max) {
  const since = new Date(Date.now() - windowSec * 1000).toISOString();
  const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM shipsite_contact_messages WHERE visitor_hash = ? AND created_at > ?").bind(key, since).first();
  return n >= max;
}
const buckets = new Map();
function bucketLimited(key, cap = 60) {
  const minute = Math.floor(Date.now() / 60000);
  const b = buckets.get(key);
  if (!b || b.minute !== minute) { buckets.set(key, { minute, n: 1 }); return false; }
  b.n += 1;
  return b.n > cap;
}

/* ---------- /api/pay/status ---------- */

function payStatus(env) {
  const waffo = waffoFor(env);
  const mode = waffo ? waffo.mode : "setup";
  const catalog = plans.products?.[mode] ?? {};
  const products = Object.fromEntries(PAID_TIERS.filter((t) => catalog[t]).map((t) => [t, catalog[t]]));
  return { keysBound: !!waffo, mode, project: env.SHIPSITE_PROJECT_ID ?? null, products };
}

/* ---------- /api/pay/plan ---------- */

async function payPlan(request, env) {
  const url = new URL(request.url);
  const sessionId = url.searchParams.get("session_id");
  if (sessionId && env.DB) {
    const row = await env.DB.prepare("SELECT plan_id, status FROM pay_orders WHERE provider_session_id = ? OR provider_order_id = ? ORDER BY created_at DESC LIMIT 1").bind(sessionId, sessionId).first();
    if (!row) return json({ status: "pending", plan: null, paid: false });
    const status = row.status === "paid" ? "active" : row.status === "refunded" ? "refunded" : row.status === "expired" ? "canceled" : "pending";
    return json({ status, plan: status === "active" ? row.plan_id : null, paid: row.status === "paid" });
  }
  const session = await sessionFromRequest(env, request);
  let paid = false, plan = null, limits = plans.tiers.free.limits, used = {};
  if (session) {
    const ent = await entitlementFor(env, session.user_sub);
    if (ent.tier !== "free") {
      paid = true; plan = ent.tier; limits = plans.tiers[ent.tier].limits;
      const usage = await laneUsage(env, session.user_sub);
      used = ent.subscription
        ? { cloud_generations: usage.pro, period: usage.month, credits: Math.max(0, usage.pro + ent.packCredits - usage.pro - usage.pack) }
        : { cloud_generations: usage.pack, period: "lifetime", credits: Math.max(0, ent.packCredits - usage.pack) };
    }
  }
  return json({
    paid, plan, limits, used,
    plans: Object.fromEntries(Object.entries(plans.tiers).map(([id, t]) => [id, { price_usd: t.price_usd, billing_period: t.billing_period, limits: t.limits }])),
  });
}

/* ---------- /api/pay/checkout ---------- */

async function payCheckout(request, env) {
  const url = new URL(request.url);
  const tier = url.searchParams.get("plan") ?? "";
  const funnel = {};
  for (const [q, key, re] of [["sfr", "shipsite_ref", SFR_RE], ["offer", "shipsite_offer", FUNNEL_RE], ["variant", "shipsite_variant", FUNNEL_RE], ["moment", "shipsite_moment", MOMENTS]]) {
    const v = url.searchParams.get(q);
    if (v && re.test(v)) funnel[key] = v;
  }
  const session = await sessionFromRequest(env, request);
  if (!session) {
    return wantsHtml(request)
      ? Response.redirect(new URL(`/api/auth/google/start?returnTo=${encodeURIComponent(request.url)}`, url.origin).href, 302)
      : json({ error: "sign_in_required", detail: "Sign in to buy a plan or credit pack." }, 401);
  }
  if (!PAID_TIERS.includes(tier)) {
    await insertEvent(env, "checkout_error", url.pathname, { reason: "invalid_plan", ...(isProbe(request) ? { probe: 1 } : {}) }, "", true);
    return wantsHtml(request)
      ? Response.redirect(new URL("/pricing/?checkout=error#plans", url.origin).href, 302)
      : json({ error: "unknown_plan", detail: "plan must be one of pro, pro-annual, pack." }, 400);
  }
  const waffo = waffoFor(env);
  const productId = waffo && productIdFor(env, tier);
  if (!waffo || !productId) {
    return wantsHtml(request)
      ? Response.redirect(new URL("/pricing/?checkout=unavailable#plans", url.origin).href, 302)
      : json({ error: "waffo_not_connected", detail: "Payments are not connected yet." }, 503);
  }
  const id = "ord_" + hex(24);
  const orderRef = "rmce" + hex(20);
  const tierDef = plans.tiers[tier];
  await env.DB.prepare(
    "INSERT INTO pay_orders (id, account_email, plan_id, status, created_at, mode, session_id, order_ref, amount_usd, currency, period, store_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)"
  ).bind(id, session.user_email, tier, "pending", nowIso(), waffo.mode, session.user_sub, orderRef, tierDef.price_usd, "USD", tierDef.billing_period, env.WAFFO_STORE_ID ?? null).run();
  let created;
  try {
    created = await waffo.client.checkout.authenticated.create({
      productId,
      currency: "USD",
      buyerEmail: session.user_email ?? undefined,
      buyerIdentity: session.user_sub,
      successUrl: `${url.origin}/api/pay/return?order=${id}`,
      expiresInSeconds: 3600,
      orderMerchantExternalId: orderRef,
      metadata: {
        shipsite_project_id: env.SHIPSITE_PROJECT_ID ?? "",
        shipsite_tier_id: tier,
        shipsite_plan: tier,
        order_ref: orderRef,
        ...funnel,
      },
    });
  } catch (err) {
    const reason = /timeout|abort|network/i.test(String(err?.message ?? err)) ? "timeout_or_network" : "other";
    await insertEvent(env, "checkout_error", url.pathname, { reason, ...(isProbe(request) ? { probe: 1 } : {}) }, "", true);
    return wantsHtml(request)
      ? Response.redirect(new URL("/pricing/?checkout=error#plans", url.origin).href, 302)
      : json({ error: "checkout_failed" }, 502);
  }
  await env.DB.prepare("UPDATE pay_orders SET provider_session_id = ?, provider_order_id = ?, updated_at = ? WHERE id = ?").bind(created.sessionId, created.sessionId, nowIso(), id).run();
  await insertEvent(env, "checkout_started", url.pathname, {
    plan_id: tier, offer_id: funnel.shipsite_offer ?? null, variant: funnel.shipsite_variant ?? null,
    moment: funnel.shipsite_moment ?? null, ref: funnel.shipsite_ref ?? null,
    order_id: await orderDigest(created.sessionId), provider: "waffo",
    ...(waffo.mode === "test" ? { test: true } : {}),
    ...(isProbe(request) ? { probe: 1 } : {}),
    ...(env.SHSITE_EVENT_VERSION ? { site_version_id: String(env.SHSITE_EVENT_VERSION).slice(0, 64) } : {}),
  }, "", true);
  return new Response(null, { status: 302, headers: { Location: created.checkoutUrl, "Cache-Control": "no-store" } });
}

/* ---------- /api/pay/return ---------- */

// Finds the provider order for one checkout session by querying the store's
// one-time and subscription orders over GraphQL, whatever shape the API
// answers with.
async function providerOrderPaid(waffo, env, sessionId) {
  for (const list of ["onetimeOrders", "subscriptionOrders"]) {
    for (const shape of [`{ ${list}(storeId: "${env.WAFFO_STORE_ID}", limit: 50) { id status checkoutSessionId } }`,
                         `query($s: ID!) { ${list}(storeId: $s, limit: 50) { nodes { id status checkoutSessionId } } }`]) {
      try {
        const res = await waffo.client.graphql.query(shape.match(/^query/) ? { query: shape, variables: { s: env.WAFFO_STORE_ID } } : { query: shape });
        const found = [];
        (function walk(v) {
          if (Array.isArray(v)) return v.forEach(walk);
          if (v && typeof v === "object") {
            if (("checkoutSessionId" in v) || ("sessionId" in v)) found.push(v);
            for (const x of Object.values(v)) walk(x);
          }
        })(res);
        const node = found.find((n) => (n.checkoutSessionId ?? n.sessionId) === sessionId);
        if (node && /paid|completed|succeeded|active/i.test(String(node.status ?? ""))) return true;
        if (node) return false;
      } catch { /* try the next shape */ }
    }
  }
  return null; // could not read — leave the grant to the signed webhook
}

async function payReturn(request, env) {
  const url = new URL(request.url);
  const order = url.searchParams.get("order") ?? "";
  if (!env.DB) return json({ error: "storage_unavailable" }, 503);
  const row = order ? await env.DB.prepare("SELECT * FROM pay_orders WHERE id = ?").bind(order).first() : null;
  if (!row) return wantsHtml(request)
    ? htmlCard("Order not found", "We could not find that order reference. If you completed a purchase, sign in with the same Google account and the plan is applied automatically.")
    : json({ error: "order_not_found" }, 404);
  if (row.status === "paid") return json({ status: "active", order_id: row.id, plan: row.plan_id });
  if (row.status === "refunded") return json({ status: "refunded", order_id: row.id, plan: row.plan_id });
  if (!row.provider_session_id) return json({ status: "pending_verification", order_id: row.id });
  const waffo = waffoFor(env);
  if (waffo) {
    const paid = await providerOrderPaid(waffo, env, row.provider_session_id);
    if (paid) {
      await grantOrder(env, row);
      return json({ status: "active", order_id: row.id, plan: row.plan_id });
    }
  }
  return json({ status: "pending_verification", order_id: row.id });
}

/* ---------- /api/pay/webhook ---------- */

async function payWebhook(request, env) {
  const raw = await request.text();
  const sig = request.headers.get("x-waffo-signature") ?? request.headers.get("X-Waffo-Signature") ?? "";
  let event;
  try { event = verifyWebhook(raw, sig); }
  catch { return json({ error: "bad_signature" }, 400); } // before any write, keys or not
  if (!env.DB) return json({ received: true });
  await fulfillStripeEvent(normalizedProviderEvent(event), env);
  return json({ received: true });
}

/* ---------- shared fulfillment (webhook + platform relay) ---------- */

// The site's live provider is Waffo; its signed webhook events carry the same
// business effect as Stripe's. Normalize one into the Stripe shape so a single
// fulfillStripeEvent grants, expires and refunds for both the site's own
// webhook and the platform's verified relay receiver.
function normalizedProviderEvent(event) {
  const type = String(event?.eventType ?? event?.type ?? "");
  const data = event?.data ?? {};
  const sessionId = String(data.sessionId ?? data.object?.id ?? "");
  const stripeType =
    type === "checkout.completed" ? "checkout.session.completed"
    : type === "checkout.expired" ? "checkout.session.expired"
    : (type === "refund.created" || type === "order.refunded") ? "charge.refunded"
    : type;
  const paid = type === "checkout.completed" && /completed|paid|succeeded/i.test(String(data.status ?? ""));
  return {
    id: String(event.id ?? event.eventId ?? `${type}:${sessionId}`),
    type: stripeType,
    data: { object: { id: sessionId, payment_status: paid ? "paid" : "unpaid", metadata: {} } },
  };
}

// Revokes one order's entitlement: the pay_orders and orders rows flip to
// 'refunded' and the plans row is deleted, so entitlementFor (which joins
// orders ON o.status = 'paid') stops granting. Idempotent: repeat refunds and
// repeated events land on already-revoked rows.
async function revokeOrder(env, row, refundId) {
  await env.DB.prepare("UPDATE pay_orders SET status = 'refunded', updated_at = ? WHERE id = ? AND status != 'refunded'").bind(nowIso(), row.id).run();
  const orderId = "kit_" + row.id;
  await env.DB.prepare("UPDATE orders SET status = 'refunded' WHERE id = ? AND status != 'refunded'").bind(orderId).run();
  await env.DB.prepare("DELETE FROM plans WHERE order_id = ?").bind(orderId).run();
  await insertEvent(env, "refund", "/api/pay/webhook", {
    plan: row.plan_id, amount_usd: row.amount_usd, refund_id: refundId ?? null,
    order_id: await orderDigest(row.provider_session_id ?? row.id), provider: "waffo",
    ...(row.mode === "test" ? { test: true } : {}),
  }, "", true);
}

// Shared fulfillment for VERIFIED provider events. The site's own webhook
// verifies the provider signature before calling this; the platform relay
// receiver (lib/shipsite-relay.mjs) verifies OWNER_RELAY_SECRET before calling
// it. No signature or secret check happens in here. Returns true after the DB
// writes commit (or when the event is acknowledged without a side effect),
// false when a payment event could not be applied; throws on a real failure so
// the caller can retry it.
export async function fulfillStripeEvent(event, env) {
  if (!env.DB || !event) return false;
  const type = String(event.type ?? "");
  const obj = event.data?.object ?? {};
  const sessionId = String(obj.id ?? obj.session_id ?? "");
  const metadata = obj.metadata ?? {};
  const eventId = String(event.id ?? `${type}:${sessionId}`);
  // Dedupe, one: the same provider event id arriving twice (a webhook retry or
  // the relay replaying what the webhook already processed) runs once.
  const fresh = await env.DB.prepare("INSERT OR IGNORE INTO shipsite_webhook_events (id, kind, order_ref, processed_at) VALUES (?,?,?,?)")
    .bind(eventId, type, String(metadata.order_id ?? ""), nowIso()).run();
  if (!fresh.meta.changes) return true;
  // Dedupe, two: the business effect. grantOrder's atomic pending -> paid flip
  // and the revoke guards above mean only the first caller wins.
  // A project tag that is not this site's is acknowledged without side effects.
  const project = String(metadata.shipsite_project_id ?? "");
  if (project && env.SHIPSITE_PROJECT_ID && project !== env.SHIPSITE_PROJECT_ID) return true;
  let row = null;
  if (sessionId) {
    row = await env.DB.prepare("SELECT * FROM pay_orders WHERE provider_session_id = ? OR provider_order_id = ? ORDER BY created_at DESC LIMIT 1").bind(sessionId, sessionId).first();
  }
  if (!row && metadata.order_id) {
    row = await env.DB.prepare("SELECT * FROM pay_orders WHERE id = ? OR order_ref = ? ORDER BY created_at DESC LIMIT 1").bind(String(metadata.order_id), String(metadata.order_id)).first();
  }
  // A refund event carries the payment intent; payCheckout stores the checkout
  // session id in both provider columns, so match either.
  if (!row && obj.payment_intent) {
    row = await env.DB.prepare("SELECT * FROM pay_orders WHERE provider_order_id = ? OR provider_session_id = ? ORDER BY created_at DESC LIMIT 1").bind(String(obj.payment_intent), String(obj.payment_intent)).first();
  }
  if (type === "checkout.session.completed" || type === "checkout.session.async_payment_succeeded") {
    if (obj.payment_status && obj.payment_status !== "paid") return true; // unpaid session stays pending
    if (!row) return true;
    const granted = await grantOrder(env, row);
    if (granted) {
      await insertEvent(env, "checkout_completed", "/api/pay/webhook", {
        plan: row.plan_id, amount_usd: row.amount_usd,
        order_id: await orderDigest(row.provider_session_id ?? row.id), provider: "waffo",
        ...(row.mode === "test" ? { test: true } : {}),
      }, "", true);
    }
    return true;
  }
  if (type === "charge.refunded") {
    if (!row) return true;
    await revokeOrder(env, row, String(obj.id ?? ""));
    return true;
  }
  if (type === "checkout.session.expired") {
    if (!row || row.status !== "pending") return true;
    await env.DB.prepare("UPDATE pay_orders SET status = 'expired', updated_at = ? WHERE id = ? AND status = 'pending'").bind(nowIso(), row.id).run();
    await insertEvent(env, "checkout_expired", "/api/pay/webhook", { plan: row.plan_id }, "", true);
    return true;
  }
  return true; // unrelated notification: acknowledged, no side effect
}

/* ---------- /api/pay/portal ---------- */

async function payPortal(request, env) {
  const url = new URL(request.url);
  const session = await sessionFromRequest(env, request);
  if (!session) {
    return wantsHtml(request)
      ? Response.redirect(new URL(`/api/auth/google/start?returnTo=${encodeURIComponent(url.pathname)}`, url.origin).href, 302)
      : json({ error: "not_signed_in" }, 401);
  }
  const waffo = waffoFor(env);
  if (!waffo) return wantsHtml(request)
    ? htmlCard("Billing portal", "The billing portal is not connected yet. Email hello@ratemycollegeessay.com and we will handle your plan directly.")
    : json({ error: "waffo_not_connected" }, 503);
  try {
    const link = await waffo.client.auth.createCustomerPortalLink({ storeId: env.WAFFO_STORE_ID, buyerIdentity: session.user_sub });
    if (!link?.portalUrl) throw new Error("no_portal_url");
    return wantsHtml(request)
      ? new Response(null, { status: 302, headers: { Location: link.portalUrl, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } })
      : json({ portal_url: link.portalUrl, expires_at: link.expiresAt ?? null });
  } catch {
    return wantsHtml(request)
      ? htmlCard("Billing portal", "The billing portal could not be opened just now. Email hello@ratemycollegeessay.com and we will handle your plan directly.")
      : json({ error: "portal_failed" }, 502);
  }
}

/* ---------- /api/grade/cloud ---------- */

async function gradeCloud(request, env) {
  const session = await sessionFromRequest(env, request);
  if (!session) return json({ error: "sign_in_required", detail: "Buy a plan or credit pack to use the cloud lane." }, 401);
  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_request", detail: "Send JSON." }, 400); }
  const words = String(body?.essay ?? "").trim().split(/\s+/).filter(Boolean);
  if (!GRADE_TYPES.includes(body?.essay_type)) return json({ error: "invalid_request", detail: `essay_type must be one of ${GRADE_TYPES.join(", ")}.` }, 400);
  if (words.length < 50 || words.length > 1000) return json({ error: "invalid_request", detail: "essay must be 50-1000 words." }, 400);
  const ent = await entitlementFor(env, session.user_sub);
  const usage = await laneUsage(env, session.user_sub);
  const proRemaining = Math.max(0, ent.monthlyAllowance - usage.pro);
  const packRemaining = Math.max(0, ent.packCredits - usage.pack);
  if (proRemaining + packRemaining <= 0) {
    await recordTrialTask(env.DB, {
      analyticsAllowed: true, production: env.SHIPSITE_ENVIRONMENT === "production", realVisitor: true,
      probe: isProbe(request), test: false, sample: false,
      projectId: env.SHIPSITE_PROJECT_ID ?? null, jobId: await sha256hex(session.user_sub + ":cap"),
      outcome: "error", completedAt: nowIso(), access: ent.tier, allowance: ent.monthlyAllowance || ent.packCredits,
      hit: true, coveredFrom: null,
    });
    return json({ error: "monthly_cap_exceeded", detail: ent.subscription ? "Your 660 cloud generations for this month are used up." : "Your credit pack is used up." }, 429);
  }
  if (!env.LLM_API_KEY) return json({ error: "llm_not_connected", detail: "The cloud lane is not connected yet." }, 503);
  const jobId = await sha256hex(`${session.user_sub}:${await sha256hex(words.join(" "))}:${body.essay_type}`).then((h) => h.slice(0, 24));
  const lane = proRemaining > 0 ? { period: usage.month } : { period: "pack" };
  const spent = await env.DB.prepare("UPDATE usage_counters SET used = used + 1 WHERE account_email = ? AND period = ?").bind(session.user_sub, lane.period).run();
  if (!spent.meta.changes) await env.DB.prepare("INSERT INTO usage_counters (account_email, period, used) VALUES (?,?,1)").bind(session.user_sub, lane.period).run();
  const refund = async () => {
    await env.DB.prepare("UPDATE usage_counters SET used = used - 1 WHERE account_email = ? AND period = ? AND used > 0").bind(session.user_sub, lane.period).run();
  };
  try {
    const base = (env.LLM_BASE_URL ?? "https://generativelanguage.googleapis.com/v1beta/openai").replace(/\/$/, "");
    const model = env.LLM_MODEL ?? "gemini-flash-latest";
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.LLM_API_KEY}` },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: "You grade college application essays like an admissions reader. Answer ONLY minified JSON: {\"total\":<0-100 integer>,\"band\":\"<0-100 range like 70-79>\",\"sentence_notes\":[{\"quote\":\"<short quote>\",\"note\":\"<one actionable sentence>\"}],\"cliche_flags\":[\"<cliche or weak opener found>\"],\"revision_suggestions\":[\"<one concrete rewrite direction>\"]}. total must weigh hook, story, reflection, prompt fit and structure; be strict but fair; never invent quotes that are not in the essay." },
          { role: "user", content: `Essay type: ${body.essay_type}. Word count: ${words.length}. Essay:\n${String(body.essay).trim()}` },
        ],
      }),
    });
    if (!res.ok) throw new Error(`llm_status_${res.status}`);
    const data = await res.json();
    const text = String(data?.choices?.[0]?.message?.content ?? "").replace(/^```(?:json)?|```$/g, "").trim();
    const grade = JSON.parse(text);
    const out = {
      total: Math.max(0, Math.min(100, Math.round(Number(grade.total) || 0))),
      band: String(grade.band ?? ""),
      sentence_notes: Array.isArray(grade.sentence_notes) ? grade.sentence_notes.slice(0, 12) : [],
      cliche_flags: Array.isArray(grade.cliche_flags) ? grade.cliche_flags.slice(0, 8) : [],
      revision_suggestions: Array.isArray(grade.revision_suggestions) ? grade.revision_suggestions.slice(0, 8) : [],
    };
    await recordTrialTask(env.DB, {
      analyticsAllowed: true, production: env.SHIPSITE_ENVIRONMENT === "production", realVisitor: true,
      probe: isProbe(request), test: false, sample: false,
      projectId: env.SHIPSITE_PROJECT_ID ?? null, jobId, outcome: "ok", completedAt: nowIso(),
      access: ent.tier, allowance: ent.monthlyAllowance + ent.packCredits, hit: false, coveredFrom: null,
    });
    return json(out);
  } catch {
    await refund();
    await recordTrialTask(env.DB, {
      analyticsAllowed: true, production: env.SHIPSITE_ENVIRONMENT === "production", realVisitor: true,
      probe: isProbe(request), test: false, sample: false,
      projectId: env.SHIPSITE_PROJECT_ID ?? null, jobId, outcome: "error", completedAt: nowIso(),
      access: ent.tier, allowance: ent.monthlyAllowance + ent.packCredits, hit: false, coveredFrom: null,
    });
    return json({ error: "generation_failed", detail: "The grading model did not answer. Your credit was not spent." }, 502);
  }
}

/* ---------- /api/_site/contact ---------- */

async function siteContact(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_request" }, 400); }
  const message = String(body?.message ?? "").trim();
  const email = String(body?.email ?? "").trim();
  if (!message || message.length > 5000) return json({ error: "invalid_message", detail: "Write a message of 1-5000 characters." }, 400);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "invalid_email", detail: "That email address does not look right." }, 400);
  const vh = await visitorHash(request);
  if (await rateLimited(env, vh, 3600, 5)) return json({ error: "rate_limited", detail: "Too many messages this hour — email hello@ratemycollegeessay.com instead." }, 429);
  const referer = request.headers.get("Referer");
  const path = String(body?.path ?? (referer ? new URL(referer).pathname : "/")).slice(0, 200);
  await env.DB.prepare("INSERT INTO shipsite_contact_messages (id, path, payload, created_at, visitor_hash) VALUES (?,?,?,?,?)")
    .bind("msg_" + hex(16), path, JSON.stringify({ email, message }), nowIso(), vh).run();
  return json({ ok: true });
}

/* ---------- /api/_site/events ---------- */

async function siteEvents(request, env) {
  if (bucketLimited(await visitorHash(request))) return json({ error: "rate_limited" }, 429);
  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_request" }, 400); }
  const name = String(body?.name ?? "");
  if (!NAME_RE.test(name)) return json({ error: "invalid_name" }, 400);
  if (SERVER_EVENTS.has(name)) return json({ error: "invalid_name" }, 400);
  const props = (body?.props && typeof body.props === "object" && !Array.isArray(body.props)) ? { ...body.props } : {};
  if (isProbe(request)) props.probe = 1;
  if (props.site_version_id != null) props.site_version_id = String(props.site_version_id).slice(0, 64);
  const path = String(body?.path ?? "/").slice(0, 200);
  await insertEvent(env, name, path, props, "", false); // aggregate mode: sid never retained
  return json({ ok: true });
}

/* ---------- legacy /api/auth/* (bridge not bound) ---------- */

async function legacyStart(request, env) {
  return wantsHtml(request)
    ? Response.redirect(new URL("/pricing/?signin=soon", new URL(request.url).origin).href, 302)
    : json({ error: "google_auth_not_configured" }, 409);
}
async function legacyLogout(request, env) {
  const token = cookie(request, "shipsite_session");
  if (env.DB && token) {
    try {
      await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?").bind(await sha256hex(token)).run();
    } catch { /* the cookie is cleared either way */ }
  }
  const headers = new Headers({ "Cache-Control": "no-store" });
  headers.append("Set-Cookie", "shipsite_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax");
  headers.append("Set-Cookie", "shipsite_session_hint=; Path=/; Max-Age=0; SameSite=Lax");
  if (wantsHtml(request)) {
    headers.set("Location", new URL("/", request.url).href);
    return new Response(null, { status: 303, headers });
  }
  headers.set("Content-Type", "application/json; charset=utf-8");
  return new Response(JSON.stringify({ signedIn: false }), { status: 200, headers });
}

async function legacyMe(request, env) {
  const session = await sessionFromRequest(env, request);
  if (!session) return json({ signedIn: false }, 401);
  const ent = await entitlementFor(env, session.user_sub);
  return json({
    signedIn: true,
    user: { email: session.user_email, name: session.user_email?.split("@")[0] ?? null, picture: null },
    plan: ent.tier ?? "free",
    subscription: !!ent.subscription,
  });
}

/* ---------- router ---------- */

export async function handleApi(request, env, _ctx) {
  const { pathname } = new URL(request.url);
  const method = request.method;
  const route = `${method} ${pathname}`;
  try {
    switch (true) {
      case pathname === "/api/pay/status" && method === "GET": return json(payStatus(env));
      case pathname === "/api/pay/plan" && method === "GET": return await payPlan(request, env);
      case pathname === "/api/pay/checkout" && method === "GET": return await payCheckout(request, env);
      case pathname === "/api/pay/return" && method === "GET": return await payReturn(request, env);
      case pathname === "/api/pay/webhook" && method === "POST": return await payWebhook(request, env);
      case pathname === "/api/pay/portal" && method === "GET": return await payPortal(request, env);
      case pathname === "/api/grade/cloud" && method === "POST": return await gradeCloud(request, env);
      case pathname === "/api/grade/cloud": return json({ error: "method_not_allowed" }, 405);
      case pathname === "/api/_site/contact" && method === "POST": return await siteContact(request, env);
      case pathname === "/api/_site/events" && method === "POST": return await siteEvents(request, env);
      case pathname === "/api/auth/config" && method === "GET": return json({ methods: ["google"], sign_in_ready: false, unified_broker: false });
      case pathname === "/api/auth/google/start" && method === "GET": return await legacyStart(request, env);
      case pathname === "/api/auth/google/callback" && method === "GET": return await legacyStart(request, env);
      case pathname === "/api/auth/me" && method === "GET": return await legacyMe(request, env);
      case pathname === "/api/auth/logout": return await legacyLogout(request, env);
      default: return json({ error: "not_found" }, 404);
    }
  } catch (err) {
    console.error(`api-error ${route}: ${err?.message ?? err}`);
    return json({ error: "internal_error" }, 500);
  }
}
