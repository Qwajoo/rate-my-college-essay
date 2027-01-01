// The site's own /api routes (backend contract):
//   GET  /api/pay/status    — payment readiness for the pages (keysBound/mode/project/products)
//   GET  /api/pay/plan      — public plan limits + the signed-in caller's entitlement
//   GET  /api/pay/checkout  — creates a Waffo checkout session for one tier, 302 to the provider
//   GET  /api/pay/return    — verifies the original checkout server-side and grants the entitlement
//   POST /api/pay/webhook   — signature-verified provider events, idempotent grant
//   POST /api/grade/cloud   — the metered cloud lane (signed-in, per-account allowance)
//   POST /api/_site/contact — the contact form inbox
//   POST /api/_site/events  — the analytics event inbox (browser events only)
// Legacy /api/auth/* answers run only when lib/shipsite-auth.mjs reports the
// sign-in bridge as not bound (no SHIPSITE_SIGN_IN_* secrets on this Worker).

import plans from "./plans.json";
import { recordTrialTask } from "./trial-task.mjs";
import { WaffoPancake, verifyWebhook } from "@waffo/pancake-ts";

const PAID_TIERS = ["pack-5", "pack-20"];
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
  if (!test && env.SHIPSITE_ENVIRONMENT !== "production") return null;
  const merchantId = test ? env.PAYMENT_TEST_MERCHANT_ID : env.PAYMENT_MERCHANT_ID;
  const privateKey = test ? env.PAYMENT_TEST_PRIVATE_KEY : env.PAYMENT_PRIVATE_KEY;
  if (!merchantId || !privateKey) return null;
  const pem = privateKey.replace(/\\n/g, "\n").trim();
  try { return { client: new WaffoPancake({ merchantId, privateKey: pem }), mode: test ? "test" : "live" }; }
  catch { return null; }
}
const tierEnvVar = (tier) => "WAFFO_PRODUCT_" + tier.toUpperCase().replace(/-/g, "_");
function productIdFor(env, tier) {
  const override = env[tierEnvVar(tier)];
  if (env.SHIPSITE_ENVIRONMENT === 'production') return override ?? plans.products?.live?.[tier] ?? null;
  const verified = plans.products?.test?.[tier];
  if (env.SHIPSITE_ENVIRONMENT !== 'preview' || !verified || (override && override !== verified)) return null;
  return verified;
}

/* ---------- sessions ---------- */

async function sessionFromRequest(env, request) {
  const token = cookie(request, "shipsite_session");
  if (!token || !env.DB) return null;
  try {
    const row = await env.DB.prepare("SELECT id, user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash = ?").bind(await sha256hex(token)).first();
    if (!row) return null;
    if (!(Date.parse(row.expires_at) > Date.now())) return null;
    return row;
  } catch { return null; }
}

/* ---------- entitlements ---------- */

// Same shape lib/shipsite-auth.mjs accountTier reads: plans joined to orders,
// provider-verified, not expired.
async function entitlementFor(env, userSub) {
  const { results } = await env.DB.prepare(`SELECT plan_id FROM pay_orders WHERE session_id = ? AND status = 'paid' AND plan_id IN ('pack-5','pack-20') AND currency = 'USD' AND provider_order_id IS NOT NULL`).bind(userSub).all();
  const packCredits = results.reduce((n, r) => n + (r.plan_id === 'pack-20' ? 20 : 5), 0);
  return { tier: results.some(r => r.plan_id === 'pack-20') ? 'pack-20' : packCredits ? 'pack-5' : 'free', packCredits };
}

async function laneUsage(env, key) {
  const row = await env.DB.prepare("SELECT used FROM usage_counters WHERE account_email = ? AND period = 'pack'").bind(key).first();
  return { pack: row?.used ?? 0 };
}

// The one atomic grant, keyed by store, mode and provider order. The pay_orders
// row's status flip pending -> paid is the guard: exactly one caller wins.
async function grantOrder(env, row) {
  if (env.SHIPSITE_ENVIRONMENT === 'preview') {
    if (row.mode !== 'test' || !row.provider_order_id || row.provider_order_id === row.provider_session_id) return false;
    const result = await env.DB.prepare(`UPDATE pay_orders SET status='paid', provider_order_id=?1, granted_at=?2, updated_at=?2
      WHERE id=?3 AND status='pending' AND mode='test' AND store_id=?4 AND order_ref=?5 AND session_id=?6
      AND provider_session_id=?7 AND (provider_order_id IS NULL OR provider_order_id=?1)
      AND NOT EXISTS (SELECT 1 FROM pay_orders WHERE mode='test' AND store_id=?4 AND provider_order_id=?1 AND id<>?3)`)
      .bind(row.provider_order_id, nowIso(), row.id, env.WAFFO_STORE_ID, row.order_ref, row.session_id, row.provider_session_id).run();
    if (!result.meta.changes) return false;
  } else {
  const updated = await env.DB.prepare(
    "UPDATE pay_orders SET status = 'paid', provider_order_id = COALESCE(?1, provider_order_id), granted_at = ?2, updated_at = ?2 WHERE id = ?3 AND status = 'pending'"
  ).bind(row.provider_order_id ?? row.provider_session_id ?? null, nowIso(), row.id).run();
  if (!updated.meta.changes) return false;
  }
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

// No approved tester identities. Catalog completeness alone is never permission.
function testerAllowed(env, session, request) {
  return env.SHIPSITE_ENVIRONMENT === 'preview' && !!session?.user_sub &&
    new URL(request.url).origin === env.AUTHORIZED_PREVIEW_ORIGIN &&
    (env.APPROVED_TESTER_SUBS || '').split(',').includes(session.user_sub);
}

function payStatus(env, authorized = false) {
  const waffo = waffoFor(env);
  const mode = env.SHIPSITE_ENVIRONMENT === 'preview' ? 'test' : waffo?.mode ?? 'setup';
  const catalog = Object.fromEntries(PAID_TIERS.map(t => [t, productIdFor(env,t)]));
  const products = Object.fromEntries(PAID_TIERS.filter((t) => catalog[t]).map((t) => [t, catalog[t]]));
  return { keysBound: !!waffo, ready: !!(authorized && env.CHECKOUT_DISABLED !== "1" && waffo && env.SHIPSITE_PROJECT_ID && env.WAFFO_STORE_ID && PAID_TIERS.every(t => products[t])), tiers: plans.tiers, mode, project: env.SHIPSITE_PROJECT_ID ?? null, products };
}

/* ---------- /api/pay/plan ---------- */

async function payPlan(request, env) {
  const url = new URL(request.url);
  const sessionId = url.searchParams.get("session_id");
  const session = await sessionFromRequest(env, request);
  if (sessionId && session) {
    const row = await env.DB.prepare("SELECT * FROM pay_orders WHERE provider_session_id = ? AND session_id = ?").bind(sessionId, session.user_sub).first();
    if (!row) return json({ status: "pending", plan: null, paid: false });
    const status = row.status === "paid" ? "active" : row.status === "refunded" ? "refunded" : row.status === "expired" ? "canceled" : "pending";
    return json({ status, plan: status === "active" ? row.plan_id : null, paid: row.status === "paid" });
  }
  let paid = false, plan = null, limits = plans.tiers.free.limits, used = {};
  if (session) {
    const ent = await entitlementFor(env, session.user_sub);
    if (ent.tier !== "free") {
      paid = true; plan = ent.tier; limits = plans.tiers[ent.tier].limits;
      const usage = await laneUsage(env, session.user_sub);
      used = { cloud_generations: usage.pack, period: "lifetime", credits: Math.max(0, ent.packCredits - usage.pack) };
    }
  }
  return json({
    paid, plan, limits, used,
    plans: Object.fromEntries(Object.entries(plans.tiers).map(([id, t]) => [id, { price_usd: t.price_usd, billing_period: t.billing_period, limits: t.limits }])),
  });
}

/* ---------- /api/pay/checkout ---------- */

// Persist an opaque commitment to this project and product alongside the
// order's explicit store, mode, buyer and pricing columns before redirect.
async function checkoutReference(env, id, buyer, tier, product) {
  return "rmce" + (await sha256hex(JSON.stringify([id, buyer, env.SHIPSITE_PROJECT_ID,
    env.WAFFO_STORE_ID, "test", tier, product, plans.tiers[tier].billing_period, plans.tiers[tier].price_usd, "USD"]))).slice(0, 40);
}

async function payCheckout(request, env) {
  const url = new URL(request.url);
  const tier = url.searchParams.get("plan") ?? "";
  const funnel = {};
  for (const [q, key, re] of [["sfr", "shipsite_ref", SFR_RE], ["offer", "shipsite_offer", FUNNEL_RE], ["variant", "shipsite_variant", FUNNEL_RE]]) {
    const v = url.searchParams.get(q);
    if (v && re.test(v)) funnel[key] = v;
  }
  const moment = url.searchParams.get("moment");
  if (MOMENTS.has(moment)) funnel.shipsite_moment = moment;
  const session = await sessionFromRequest(env, request);
  const authorized = testerAllowed(env, session, request);
  if (!authorized) return json({error:'checkout_unavailable'}, 403);
  if (!PAID_TIERS.includes(tier)) {
    await insertEvent(env, "checkout_error", url.pathname, { reason: "invalid_plan", ...(isProbe(request) ? { probe: 1 } : {}) }, "", true);
    return wantsHtml(request)
      ? Response.redirect(new URL("/pricing/?checkout=error#plans", url.origin).href, 302)
      : json({ error: "unknown_plan", detail: "Choose pack-5 or pack-20." }, 400);
  }
  const waffo = waffoFor(env);
  const status = payStatus(env, authorized);
  const productId = status.products[tier];
  if (['period','interval','billing_period'].some(k => url.searchParams.getAll(k).some(v => v !== plans.tiers[tier].billing_period))) return json({error:'wrong_interval'}, 400);
  if (!waffo || !productId || !status.ready) {
    return wantsHtml(request)
      ? Response.redirect(new URL("/pricing/?checkout=unavailable#plans", url.origin).href, 302)
      : json({ error: "waffo_not_connected", detail: "Payments are not connected yet." }, 503);
  }
  const id = "ord_" + hex(24);
  const orderRef = await checkoutReference(env, id, session.user_sub, tier, productId);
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
        shipsite_project_id: env.SHIPSITE_PROJECT_ID,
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
  if (!created.sessionId || !created.checkoutUrl) return json({error:'checkout_failed'},502);
  const saved = await env.DB.prepare("UPDATE pay_orders SET provider_session_id = ?, updated_at = ? WHERE id = ? AND provider_session_id IS NULL AND status = 'pending'").bind(created.sessionId, nowIso(), id).run();
  if (saved.meta.changes !== 1) return json({error:'checkout_not_saved'},503);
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
// one-time orders over GraphQL, whatever shape the API
// answers with.
async function providerOrderPaid(waffo, env, sessionId) {
  for (const list of ["onetimeOrders"]) {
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

// Preview: a signed event and a browser return are triggers, not evidence of payment.
async function reconcileTest(env, row, expectedOrder) {
  const waffo = waffoFor(env);
  const tier = plans.tiers[row.plan_id];
  if (waffo?.mode !== 'test' || row.mode !== 'test' || row.status !== 'pending' || !row.provider_session_id ||
      !PAID_TIERS.includes(row.plan_id) || row.store_id !== env.WAFFO_STORE_ID || !row.store_id ||
      row.period !== 'once' || row.currency !== 'USD' || row.amount_usd !== tier.price_usd) return false;
  const product = payStatus(env, true).products[row.plan_id];
  if (!product || row.order_ref !== await checkoutReference(env, row.id, row.session_id, row.plan_id, product)) return false;
  try {
    const result = await waffo.client.graphql.query({query: `query ($ref: String!) {
      payments(filter: { orderMerchantExternalId: { eq: $ref } }) {
        orderId status orderMerchantExternalId
        onetimeOrder { id status storeId testMode checkoutSessionId productId currency
          priceSnapshot { currency subtotal total discountAmount } }
        refunds { id }
      }
    }`, variables: {ref: row.order_ref}});
    const payments = result?.payments;
    if (!Array.isArray(payments) || payments.length !== 1) return false;
    const payment = payments[0], order = payment.onetimeOrder, price = order?.priceSnapshot;
    const cents = Math.round(row.amount_usd * 100);
    if (payment.status !== 'succeeded' || payment.orderMerchantExternalId !== row.order_ref ||
        !Array.isArray(payment.refunds) || payment.refunds.length || !order?.id || order.id !== payment.orderId ||
        (expectedOrder && order.id !== expectedOrder) || order.status !== 'completed' || order.testMode !== true ||
        order.storeId !== row.store_id || order.checkoutSessionId !== row.provider_session_id || order.productId !== product ||
        order.currency !== 'USD' || price?.currency !== 'USD' || price.subtotal !== cents || price.total !== cents || price.discountAmount !== 0) return false;
    return await grantOrder(env, {...row, provider_order_id: order.id});
  } catch { return false; }
}

async function payReturn(request, env) {
  const url = new URL(request.url);
  const order = url.searchParams.get("order") ?? "";
  if (!env.DB) return json({ error: "storage_unavailable" }, 503);
  const session = await sessionFromRequest(env, request);
  const row = order && session ? await env.DB.prepare("SELECT * FROM pay_orders WHERE id = ? AND session_id = ?").bind(order, session.user_sub).first() : null;
  if (!row) return wantsHtml(request)
    ? htmlCard("Order not found", "We could not find that order reference. If you completed a purchase, sign in with the same Google account and the plan is applied automatically.")
    : json({ error: "order_not_found" }, 404);
  if (row.status === "paid") return json({ status: "active", order_id: row.id, plan: row.plan_id });
  if (row.status === "refunded") return json({ status: "refunded", order_id: row.id, plan: row.plan_id });
  if (!row.provider_session_id) return json({ status: "pending_verification", order_id: row.id });
  const waffo = waffoFor(env);
  if (env.SHIPSITE_ENVIRONMENT === 'preview') {
    if (testerAllowed(env, session, request) && await reconcileTest(env, row))
      return json({status:'active', order_id:row.id, plan:row.plan_id});
  } else if (waffo) {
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
  const eventId = String(event.id ?? event.eventId ?? `${event.eventType ?? ""}:${event.data?.sessionId ?? ""}`);
  const fresh = await env.DB.prepare("INSERT OR IGNORE INTO shipsite_webhook_events (id, kind, order_ref, processed_at) VALUES (?,?,?,?)")
    .bind(eventId, String(event.eventType ?? ""), null, nowIso()).run();
  if (!fresh.meta.changes) return json({ received: true });
  const row = event.data?.sessionId
    ? await env.DB.prepare("SELECT * FROM pay_orders WHERE provider_session_id = ? OR provider_order_id = ? ORDER BY created_at DESC LIMIT 1").bind(event.data.sessionId, event.data.orderId ?? event.data.sessionId).first()
    : null;
  if (event.eventType === "checkout.completed" && event.data?.status === "completed" && row) {
    if (row.status === "pending") {
      await insertEvent(env, "checkout_completed", "/api/pay/webhook", {
        plan: row.plan_id, amount_usd: row.amount_usd,
        order_id: await orderDigest(row.provider_session_id ?? row.id), provider: "waffo",
        ...(row.mode === "test" ? { test: true } : {}),
      }, "", true);
      await grantOrder(env, row);
    }
  } else if (event.eventType === "checkout.expired" && row && row.status === "pending") {
    await env.DB.prepare("UPDATE pay_orders SET status = 'expired', updated_at = ? WHERE id = ? AND status = 'pending'").bind(nowIso(), row.id).run();
    await insertEvent(env, "checkout_expired", "/api/pay/webhook", { plan: row.plan_id }, "", true);
  }
  return json({ received: true });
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
  const cost = body.elite === true ? 3 : 1;
  const packRemaining = Math.max(0, ent.packCredits - usage.pack);
  if (packRemaining < cost) {
    await recordTrialTask(env.DB, {
      analyticsAllowed: true, production: env.SHIPSITE_ENVIRONMENT === "production", realVisitor: true,
      probe: isProbe(request), test: false, sample: false,
      projectId: env.SHIPSITE_PROJECT_ID ?? null, jobId: await sha256hex(session.user_sub + ":cap"),
      outcome: "error", completedAt: nowIso(), access: ent.tier, allowance: ent.packCredits,
      hit: true, coveredFrom: null,
    });
    return json({ error: "insufficient_credits", detail: "Not enough credits for this critique." }, 429);
  }
  if (!env.LLM_API_KEY) return json({ error: "llm_not_connected", detail: "The cloud lane is not connected yet." }, 503);
  const jobId = await sha256hex(`${session.user_sub}:${await sha256hex(words.join(" "))}:${body.essay_type}`).then((h) => h.slice(0, 24));
  const spent = await env.DB.prepare(`INSERT INTO usage_counters (account_email, period, used) VALUES (?, 'pack', ?)
    ON CONFLICT(account_email, period) DO UPDATE SET used = used + excluded.used WHERE used + excluded.used <= ?`).bind(session.user_sub, cost, ent.packCredits).run();
  if (!spent.meta.changes) return json({ error: 'insufficient_credits' }, 429);
  const refund = async () => {
    await env.DB.prepare("UPDATE usage_counters SET used = used - ? WHERE account_email = ? AND period = 'pack' AND used >= ?").bind(cost, session.user_sub, cost).run();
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
      access: ent.tier, allowance: ent.packCredits, hit: false, coveredFrom: null,
    });
    return json(out);
  } catch {
    await refund();
    await recordTrialTask(env.DB, {
      analyticsAllowed: true, production: env.SHIPSITE_ENVIRONMENT === "production", realVisitor: true,
      probe: isProbe(request), test: false, sample: false,
      projectId: env.SHIPSITE_PROJECT_ID ?? null, jobId, outcome: "error", completedAt: nowIso(),
      access: ent.tier, allowance: ent.packCredits, hit: false, coveredFrom: null,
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
async function legacyMe(request, env) {
  const session = await sessionFromRequest(env, request);
  if (!session) return json({ signedIn: false }, 401);
  const ent = await entitlementFor(env, session.user_sub);
  return json({
    signedIn: true,
    user: { email: session.user_email, name: session.user_email?.split("@")[0] ?? null, picture: null },
    plan: ent.tier ?? "free",
  });
}

/* ---------- router ---------- */

export async function handleApi(request, env, _ctx) {
  const { pathname } = new URL(request.url);
  const method = request.method;
  const route = `${method} ${pathname}`;
  try {
    switch (true) {
      case pathname === "/api/pay/status" && method === "GET": return json(payStatus(env, testerAllowed(env, await sessionFromRequest(env, request), request)));
      case pathname === "/api/pay/plan" && method === "GET": return await payPlan(request, env);
      case pathname === "/api/pay/checkout" && method === "GET": return await payCheckout(request, env);
      case pathname === "/api/pay/return" && method === "GET": return await payReturn(request, env);
      case pathname === "/api/pay/webhook" && method === "POST": return await payWebhook(request, env);
      case pathname === "/api/grade/cloud" && method === "POST": return await gradeCloud(request, env);
      case pathname === "/api/grade/cloud": return json({ error: "method_not_allowed" }, 405);
      case pathname === "/api/_site/contact" && method === "POST": return await siteContact(request, env);
      case pathname === "/api/_site/events" && method === "POST": return await siteEvents(request, env);
      case pathname === "/api/auth/config" && method === "GET": return json({ methods: ["google"], sign_in_ready: false, unified_broker: false });
      case pathname === "/api/auth/google/start" && method === "GET": return await legacyStart(request, env);
      case pathname === "/api/auth/google/callback" && method === "GET": return await legacyStart(request, env);
      case pathname === "/api/auth/me" && method === "GET": return await legacyMe(request, env);
      case pathname === "/api/auth/logout": return wantsHtml(request)
        ? new Response(null, { status: 303, headers: { Location: "/", "Set-Cookie": "shipsite_session=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax" } })
        : new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "Content-Type": "application/json", "Set-Cookie": "shipsite_session=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax" } });
      default: return json({ error: "not_found" }, 404);
    }
  } catch (err) {
    console.error(`api-error ${route}: ${err?.message ?? err}`);
    return json({ error: "internal_error" }, 500);
  }
}
