// Newsletter capture for bryancollins.com -> Resend. Replaces every Kit form on the site.
// PRD: ~/.claude/handoff/kit-to-resend-2026-10-28/PRD-kit-to-resend-migration.md (Phase 3).
// Attribution PRD: ~/.claude/handoff/signup-attribution-2026-11-09/bryancollins-PRD-1-signup-attribution.md (R268).
//
// A plain HTML form POST (works without JS) to /.netlify/functions/subscribe with
// `email`, `lane`, an optional `elapsed` (ms since page load, set by
// /resources/subscribe.js), attribution fields (`form`, `signup_utm_*`,
// `signup_referrer`, `ph_id`) and the `website` honeypot. Answers 303 to the lane's
// thank-you page.
//
// Abuse guards, ported from bawt-astro src/pages/api/subscribe.ts. A bot here lands
// contacts in a capped Resend plan shared by every site, so they are mandatory:
//   1. Same-origin: the Origin (or Referer) host must be a bryancollins.com host.
//      Requests with neither header (curl/scripts) are rejected.
//   2. Honeypot: `website` filled -> pretend success, write nothing.
//   3. Minimum-time: `elapsed` present and under 2.5 s -> pretend success.
//   4. Per-IP counter in Netlify Blobs, 5 per hour. Fails OPEN on any Blobs error.
//
// The lane is the ONLY caller-controlled routing input, and it is looked up in
// LANES below. Subject, asset link and redirect are server-side, never from the form.
//
// "New to the list" means the contact did not exist OR was not yet in the
// Bryan Collins Newsletter segment (the ~5,430 BAWT readers already exist in Resend).
// Only then do we fire `bc.subscribed` (the BC 1 · Welcome automation) and the
// PostHog `Email Signup` event. Resend starts a new automation run per event with
// no per-contact dedupe, so a repeat signup must never re-fire it (BAWT, 2026-08-15).
// An existing contact is never flipped to unsubscribed:false: that flag is
// account-wide and would resubscribe someone who left Become a Writer Today.
import { getStore } from "@netlify/blobs";

const apiKey = () => process.env.RESEND_API_KEY || process.env.RESEND_API;
// Segment names are code keys in this account; the id is pinned, env can override.
const SEGMENT = process.env.RESEND_SEGMENT_ID || "389c476f-521e-444d-9932-770c5a443645";
const FROM = process.env.FROM_EMAIL || "Bryan Collins <bryan@bryancollins.com>";
const SUBSCRIBED_EVENT = "bc.subscribed";
// Public project token (it ships in every site's snippet). EU project 229393.
const POSTHOG_KEY = process.env.POSTHOG_API_KEY || "phc_pBxJ3BtqHYzDS52caeqcRBzEmSd697fSc6BwCfnrLTXR";
const SITE = "bryancollins";
const HOST = "bryancollins.com";

const AI_PROMPTS = {
  title: "101 AI Prompts",
  url: "https://docs.google.com/document/d/1kTTgA-6WCUMOB21zpqgyLREyq2bRurmG1RsOcj6iYX4/edit?usp=sharing",
};
const NOTE = { title: "The Plain-Text Note System", url: "https://bryancollins.com/downloads/note-system-starter-6p3n9k2.pdf" };
const CLAUDE = { title: "The Claude Code Starter Pack", url: "https://bryancollins.com/downloads/claude-code-starter-8h5r4t1.pdf" };
const IDE_PACK = { title: "The AI Coding IDE Starter Pack", url: "https://bryancollins.com/downloads/ai-ide-starter-pack.md" };

// lane -> where to send the reader, and what (if anything) to email them.
// asset null = no delivery email; the BC 1 · Welcome automation is their first email.
// linkedin-hooks, mba, poc and chatgpt delivered whatever Kit's incentive was set to,
// which the API cannot read. They land on /thank-you, which links the AI prompts doc
// exactly as it did under Kit, until their own asset links are added here.
// Every lane currently points `thanks` to `/thank-you`; kept per-lane so a lane can override later.
const LANES = {
  "ai-prompts":     { thanks: "/thank-you", asset: AI_PROMPTS },
  medium:           { thanks: "/thank-you", asset: AI_PROMPTS },
  linkedin:         { thanks: "/thank-you", asset: AI_PROMPTS },
  apollo:           { thanks: "/thank-you", asset: AI_PROMPTS },
  note:             { thanks: "/thank-you", asset: NOTE },
  claude:           { thanks: "/thank-you", asset: CLAUDE },
  "ai-ide-picker":  { thanks: "/thank-you", asset: IDE_PACK },
  "linkedin-hooks": { thanks: "/thank-you", asset: null },
  mba:              { thanks: "/thank-you", asset: null },
  poc:              { thanks: "/thank-you", asset: null },
  chatgpt:          { thanks: "/thank-you", asset: null },
  hub:              { thanks: "/thank-you", asset: null },
  newsletter:       { thanks: "/thank-you", asset: null },
};

// -- Attribution label validation ---------------------------------------------
const FORM_SLUG_RE = /^[a-z0-9][a-z0-9._-]{0,39}$/;
const UTM_VALUE_RE = /^[A-Za-z0-9._~+:-]{1,60}$/;
const HOSTNAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const PH_ID_RE = /^[a-z0-9-]{8,40}$/;

function cleanUtm(v) {
  if (typeof v !== "string" || !UTM_VALUE_RE.test(v)) return undefined;
  return v.toLowerCase();
}

function cleanReferrerHost(v) {
  if (typeof v !== "string" || v.length === 0 || v.length > 80) return undefined;
  if (!HOSTNAME_RE.test(v)) return undefined;
  return v.toLowerCase();
}

function cleanSignupPage(refererHeader) {
  if (!refererHeader) return undefined;
  try {
    const pathname = new URL(refererHeader).pathname;
    if (!pathname) return undefined;
    return pathname.slice(0, 120);
  } catch {
    return undefined;
  }
}

function extractLabels(form, lane, req) {
  const rawSlug = typeof form.form === "string" ? form.form.trim().toLowerCase() : "";
  const slug = FORM_SLUG_RE.test(rawSlug) ? rawSlug : lane;
  const formId = `${SITE}@${slug}`;
  const signup_page = cleanSignupPage(req.headers.get("referer"));
  const signup_utm_source = cleanUtm(form.signup_utm_source ?? form.utm_source);
  const signup_utm_medium = cleanUtm(form.signup_utm_medium ?? form.utm_medium);
  const signup_utm_campaign = cleanUtm(form.signup_utm_campaign ?? form.utm_campaign);
  const signup_referrer = cleanReferrerHost(form.signup_referrer);
  const rawPhId = typeof form.ph_id === "string" ? form.ph_id : "";
  const ph_id = PH_ID_RE.test(rawPhId) ? rawPhId : undefined;
  return {
    form_id: formId,
    source_surface: formId,
    signup_page,
    signup_utm_source,
    signup_utm_medium,
    signup_utm_campaign,
    signup_referrer,
    ph_id,
  };
}

// -- Same-origin gate ---------------------------------------------------------
const ALLOWED_HOSTS = new Set([
  "bryancollins.com", "www.bryancollins.com", "newsletter.bryancollins.com",
  "join.bryancollins.com", "bryancollins.netlify.app", "localhost", "127.0.0.1",
]);
function allowedHost(h) {
  // Deploy previews / branch deploys: <context>--bryancollins.netlify.app (site 1571a0c8)
  return ALLOWED_HOSTS.has(h) || h.endsWith("--bryancollins.netlify.app");
}
// Throwaway-address domains seen signing up by bot (Resend audit, 2026-11-17 / 2026-11-30).
// Matched on the exact domain or any subdomain of it.
const BLOCKED_DOMAINS = new Set(["mailchuwee.com", "eagereverest.com", "columeds.us"]);
function blockedDomain(email) {
  const domain = email.slice(email.lastIndexOf("@") + 1).toLowerCase();
  for (const d of BLOCKED_DOMAINS) if (domain === d || domain.endsWith("." + d)) return true;
  return false;
}
const BOT_UA_RE = /^(curl|wget|python-requests|python-urllib|go-http-client|axios|node-fetch|undici|libwww-perl|scrapy|httpclient|okhttp|java\/)/i;
function isBotUserAgent(req) {
  const ua = req.headers.get("user-agent");
  if (ua === null) return false;
  const trimmed = ua.trim();
  return trimmed === "" || BOT_UA_RE.test(trimmed);
}
function isForbiddenFetchSite(req) {
  const v = req.headers.get("sec-fetch-site");
  if (!v) return false;
  return v.trim().toLowerCase() !== "same-origin";
}
function originAllowed(req) {
  const origin = req.headers.get("origin");
  const referer = req.headers.get("referer");
  if (referer) {
    try {
      const u = new URL(referer);
      // No HTML form lives on /.netlify/functions/*; a self-referer is a bot/scanner probe.
      if (u.pathname.startsWith("/.netlify/functions/")) return false;
      if (!origin) return allowedHost(u.hostname);
    } catch { return false; }
  }
  if (origin) {
    try { return allowedHost(new URL(origin).hostname); } catch { return false; }
  }
  return false;
}

// -- Cloudflare Turnstile (active whenever TURNSTILE_SECRET is set) -----------
const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TURNSTILE_ACTION = "signup";
const DEFAULT_TURNSTILE_HOSTNAMES = "bryancollins.com,www.bryancollins.com,newsletter.bryancollins.com";
const TURNSTILE_CONFIG_ERROR_CODES = new Set(["invalid-input-secret", "missing-input-secret"]);

export function parseHostnames(raw) {
  return String(raw || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
}

export function turnstileHostAllowed(tokenHostname, allowed, requestHost) {
  const host = String(tokenHostname || "").toLowerCase();
  if (!host) return false;
  if (allowed.includes(host)) return true;
  // Accept *.netlify.app only when the request itself arrived on a Netlify deploy preview host.
  const reqIsPreview = String(requestHost || "").toLowerCase().endsWith(".netlify.app");
  return reqIsPreview && host.endsWith(".netlify.app");
}

export function evaluateTurnstile({
  secret,
  token,
  siteverify,
  allowedHostnames,
  requestHost,
  expectedAction = TURNSTILE_ACTION,
}) {
  if (!secret) return null;
  if (typeof token !== "string" || token.length === 0 || token.length > 2048) {
    return { status: 403, reason: "turnstile_missing", message: "Verification failed. Please reload the page and try again." };
  }
  const codes = Array.isArray(siteverify?.["error-codes"]) ? siteverify["error-codes"] : [];
  if (codes.some((c) => TURNSTILE_CONFIG_ERROR_CODES.has(c))) {
    return { status: 503, reason: "turnstile_config_error", message: "Verification unavailable. Please try again later." };
  }
  if (!siteverify || siteverify.success !== true) {
    return { status: 403, reason: "turnstile_failed", message: "Verification failed. Please reload the page and try again." };
  }
  if (siteverify.action !== expectedAction) {
    return { status: 403, reason: "turnstile_bad_action", message: "Verification failed. Please reload the page and try again." };
  }
  if (!turnstileHostAllowed(siteverify.hostname, allowedHostnames, requestHost)) {
    return { status: 403, reason: "turnstile_bad_hostname", message: "Verification failed. Please reload the page and try again." };
  }
  return null;
}

function getClientIp(req, context) {
  return context?.ip || req.headers.get("x-nf-client-connection-ip")
    || (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
}

async function verifyTurnstile(req, form, context) {
  const secret = (process.env.TURNSTILE_SECRET || "").trim();
  if (!secret) return null;
  const token = typeof form["cf-turnstile-response"] === "string" ? form["cf-turnstile-response"].trim() : "";
  const allowedHostnames = parseHostnames(process.env.TURNSTILE_HOSTNAMES || DEFAULT_TURNSTILE_HOSTNAMES);
  const requestHost = (req.headers.get("host") || "").split(":")[0].trim() || new URL(req.url).hostname;
  if (!token || token.length > 2048) {
    return evaluateTurnstile({ secret, token, siteverify: null, allowedHostnames, requestHost });
  }
  let siteverify = null;
  try {
    const payload = new URLSearchParams({ secret, response: token });
    const ip = getClientIp(req, context);
    if (ip) payload.set("remoteip", ip);
    const r = await fetch(TURNSTILE_VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      signal: AbortSignal.timeout(10_000),
      body: payload.toString(),
    });
    siteverify = await r.json().catch(() => null);
    if (!r.ok) console.warn("subscribe: siteverify non-2xx", r.status, JSON.stringify(siteverify?.["error-codes"] ?? null));
  } catch (e) {
    console.warn("subscribe: siteverify threw", e?.message);
  }
  return evaluateTurnstile({ secret, token, siteverify, allowedHostnames, requestHost });
}

// -- Per-IP throttle via Netlify Blobs (fail-open) ----------------------------
const RATE_LIMIT = 3;
const RATE_WINDOW_MS = 60 * 60 * 1000;
async function rateLimited(req, context) {
  const ip = getClientIp(req, context);
  if (!ip) return false;
  try {
    const store = getStore({ name: "subscribe-throttle", consistency: "strong" });
    const key = ip.replace(/[^a-zA-Z0-9:.]/g, "_");
    const now = Date.now();
    const cur = await store.get(key, { type: "json" });
    if (cur && now - cur.windowStart < RATE_WINDOW_MS) {
      if (cur.count >= RATE_LIMIT) return true;
      await store.setJSON(key, { count: cur.count + 1, windowStart: cur.windowStart });
    } else {
      await store.setJSON(key, { count: 1, windowStart: now });
    }
    return false;
  } catch (e) {
    console.warn("subscribe throttle unavailable (fail-open):", e?.message);
    return false;
  }
}

// -- Resend -------------------------------------------------------------------
const RESEND = "https://api.resend.com";
const auth = () => ({ Authorization: `Bearer ${apiKey()}`, "Content-Type": "application/json" });

// The contact record, null when it does not exist, undefined when the lookup failed.
async function getContact(email) {
  try {
    const r = await fetch(`${RESEND}/contacts/${encodeURIComponent(email)}`, { headers: auth() });
    if (r.status === 200) return await r.json();
    if (r.status === 404) return null;
    return undefined;
  } catch { return undefined; }
}

async function inSegment(contactId) {
  const r = await fetch(`${RESEND}/contacts/${contactId}/segments`, { headers: auth() });
  if (!r.ok) throw new Error(`segment lookup ${r.status}`);
  const body = await r.json();
  return (body.data || []).some(s => s.id === SEGMENT);
}

const isEmptyProp = (v) => v === undefined || v === null || v === "" || v === "unknown";

async function patchEmptyLabels(existing, labels) {
  const existingProps = (existing && typeof existing.properties === "object" && existing.properties) || {};
  // Fill-empty PATCH: never includes `lane`; only sets empty or "unknown" attribution keys.
  const patchProps = {
    ...(isEmptyProp(existingProps.source_surface) && labels.source_surface ? { source_surface: labels.source_surface } : {}),
    ...(isEmptyProp(existingProps.signup_page) && labels.signup_page ? { signup_page: labels.signup_page } : {}),
    ...(isEmptyProp(existingProps.signup_utm_source) && labels.signup_utm_source ? { signup_utm_source: labels.signup_utm_source } : {}),
    ...(isEmptyProp(existingProps.signup_utm_medium) && labels.signup_utm_medium ? { signup_utm_medium: labels.signup_utm_medium } : {}),
    ...(isEmptyProp(existingProps.signup_utm_campaign) && labels.signup_utm_campaign ? { signup_utm_campaign: labels.signup_utm_campaign } : {}),
    ...(isEmptyProp(existingProps.signup_referrer) && labels.signup_referrer ? { signup_referrer: labels.signup_referrer } : {}),
  };
  let patchOk = true;
  if (Object.keys(patchProps).length > 0) {
    try {
      const pr = await fetch(`${RESEND}/contacts/${existing.id}`, {
        method: "PATCH", headers: auth(), body: JSON.stringify({ properties: patchProps }),
      });
      if (pr.status === 400 || pr.status === 422) {
        console.warn(`signup attribution dropped: ${pr.status}`);
        patchOk = false;
      } else if (!pr.ok) {
        console.warn("signup attribution patch failed (non-fatal):", pr.status);
        patchOk = false;
      }
    } catch (e) {
      console.warn("signup attribution patch failed (non-fatal):", e?.message);
      patchOk = false;
    }
  }
  const finalSurface = !isEmptyProp(existingProps.source_surface)
    ? existingProps.source_surface
    : (patchOk ? patchProps.source_surface : "");
  const finalPage = !isEmptyProp(existingProps.signup_page)
    ? existingProps.signup_page
    : (patchOk ? patchProps.signup_page : "");
  return Boolean(finalSurface && finalPage);
}

// Returns { ok, isNew, labelled }. ok:false only when the contact write itself failed.
async function upsertContact(email, lane, labels = {}) {
  const existing = await getContact(email);
  if (existing === undefined) return { ok: false, status: "lookup", isNew: false, labelled: false };

  if (existing === null) {
    const postProps = {
      lane,
      ...(labels.source_surface ? { source_surface: labels.source_surface } : {}),
      ...(labels.signup_page ? { signup_page: labels.signup_page } : {}),
      ...(labels.signup_utm_source ? { signup_utm_source: labels.signup_utm_source } : {}),
      ...(labels.signup_utm_medium ? { signup_utm_medium: labels.signup_utm_medium } : {}),
      ...(labels.signup_utm_campaign ? { signup_utm_campaign: labels.signup_utm_campaign } : {}),
      ...(labels.signup_referrer ? { signup_referrer: labels.signup_referrer } : {}),
    };
    let r = await fetch(`${RESEND}/contacts`, {
      method: "POST", headers: auth(),
      body: JSON.stringify({ email, unsubscribed: false, segments: [{ id: SEGMENT }], properties: postProps }),
    });
    let dropped = false;
    if (r.status === 400 || r.status === 422) {
      // Retry without source_surface / signup_page / signup_utm_* / signup_referrer so a rejected property cannot block signup.
      console.warn(`signup attribution dropped: ${r.status}`);
      dropped = true;
      r = await fetch(`${RESEND}/contacts`, {
        method: "POST", headers: auth(),
        body: JSON.stringify({ email, unsubscribed: false, segments: [{ id: SEGMENT }], properties: { lane } }),
      });
    }
    if (!r.ok) return { ok: false, status: r.status, isNew: false, labelled: false };
    const labelled = !dropped && Boolean(postProps.source_surface && postProps.signup_page);
    return { ok: true, isNew: true, labelled };
  }

  if (await inSegment(existing.id)) {
    const labelled = await patchEmptyLabels(existing, labels);
    return { ok: true, isNew: false, labelled };
  }
  const r = await fetch(`${RESEND}/contacts/${existing.id}/segments/${SEGMENT}`, { method: "POST", headers: auth() });
  if (!r.ok) return { ok: false, status: r.status, isNew: false, labelled: false };
  // Record the lane on an existing contact too, so the newsletter can segment by it.
  // Non-fatal: the segment membership is the KPI.
  await fetch(`${RESEND}/contacts/${existing.id}`, {
    method: "PATCH", headers: auth(), body: JSON.stringify({ properties: { lane } }),
  }).catch(e => console.warn("lane property update failed (non-fatal):", e?.message));
  const labelled = await patchEmptyLabels(existing, labels);
  // Someone who left every list (unsubscribed account-wide) cannot receive a broadcast,
  // so they are not a new reader: no welcome, and no Email Signup in the kill-gate metric.
  return { ok: true, isNew: !existing.unsubscribed, labelled };
}

function deliveryHtml(asset) {
  return `<!doctype html><html lang="en"><body style="margin:0;padding:24px 16px;background:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
  <div style="max-width:580px;margin:0 auto;font-size:16px;line-height:1.68;color:#111827;">
    <p style="margin:0 0 16px;">Hi there,</p>
    <p style="margin:0 0 16px;">Here is the download you asked for: <a href="${asset.url}" style="color:#2563eb;font-weight:600;text-decoration:underline;">${asset.title}</a>.</p>
    <p style="margin:0 0 16px;">You are also on my newsletter. I write about what I am building with AI coding agents, what broke, and what I would do differently.</p>
    <p style="margin:0 0 24px;">Best,<br /><strong>Bryan Collins</strong></p>
    <div style="padding-top:16px;border-top:1px solid #e5e7eb;font-size:12px;color:#9ca3af;line-height:1.55;">
      Consistent Publishing Ltd &middot; CRO 742884 &middot; Landscape House, Baldonnell Business Park, Dublin D22 P3K7, Ireland
    </div>
  </div>
</body></html>`;
}

function sendDelivery(email, asset) {
  return fetch(`${RESEND}/emails`, {
    method: "POST", headers: auth(),
    body: JSON.stringify({
      from: FROM, to: [email], subject: `Your download: ${asset.title}`,
      html: deliveryHtml(asset),
      text: `Hi there,\n\nHere is the download you asked for, ${asset.title}:\n${asset.url}\n\nYou are also on my newsletter. I write about what I am building with AI coding agents, what broke, and what I would do differently.\n\nBest,\nBryan Collins`,
    }),
  }).then(r => { if (!r.ok) console.warn("delivery email failed (non-fatal):", r.status); })
    .catch(e => console.warn("delivery email failed (non-fatal):", e?.message));
}

function fireSubscribed(email, lane, path) {
  return fetch(`${RESEND}/events/send`, {
    method: "POST", headers: auth(),
    body: JSON.stringify({ event: SUBSCRIBED_EVENT, email, payload: { lane, path } }),
  }).catch(e => console.warn("bc.subscribed event failed (non-fatal):", e?.message));
}

async function resolveDistinctId(email, labels) {
  if (labels?.ph_id && PH_ID_RE.test(labels.ph_id)) return labels.ph_id;
  const seed = (email || "anonymous").toLowerCase();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(seed));
  const id = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
  return `bc_${id}`;
}

function buildPostHogProps(labels, extra = {}) {
  return {
    $host: HOST,
    site: SITE,
    form_id: labels.form_id,
    ...(labels.signup_page ? { signup_page: labels.signup_page } : {}),
    ...(labels.signup_utm_source ? { utm_source: labels.signup_utm_source } : {}),
    ...(labels.signup_utm_medium ? { utm_medium: labels.signup_utm_medium } : {}),
    ...(labels.signup_utm_campaign ? { utm_campaign: labels.signup_utm_campaign } : {}),
    ...(labels.signup_referrer ? { signup_referrer: labels.signup_referrer } : {}),
    ...extra,
    $process_person_profile: false,
  };
}

async function capturePostHog(event, email, labels, extra = {}) {
  try {
    const distinct_id = await resolveDistinctId(email, labels);
    await fetch("https://eu.i.posthog.com/i/v0/e/", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: POSTHOG_KEY,
        event,
        distinct_id,
        properties: buildPostHogProps(labels, extra),
      }),
    });
  } catch (e) { console.warn("PostHog capture failed (non-fatal):", e?.message); }
}

// Server-side capture: distinct_id is ph_id when valid, else a hash (never the address).
function captureSignup(email, lane, path, labels) {
  return capturePostHog("Email Signup", email, labels, {
    $pathname: path,
    lane,
    source_surface: labels.source_surface,
  });
}

function captureIdePickerSignup(email, labels) {
  return capturePostHog("AI IDE Picker Signup", email, labels, {
    $pathname: "/ai-ide-picker",
    lane: "ai-ide-picker",
    source_surface: labels.source_surface,
  });
}

function captureConfirmed(email, lane, labels, isNew, labelled) {
  return capturePostHog("Signup Confirmed", email, labels, {
    lane,
    source_surface: labels.source_surface,
    is_new: Boolean(isNew),
    labelled: Boolean(labelled),
  });
}

function captureFailed(email, labels, reason) {
  return capturePostHog("Signup Failed", email, labels, { reason });
}

// -- Handler ------------------------------------------------------------------
const redirect = (to) => new Response(null, { status: 303, headers: { Location: to } });
const thanks = (lane, formId) => `${LANES[lane].thanks}?lane=${encodeURIComponent(lane)}&form=${encodeURIComponent(formId)}`;
const fail = (status, msg) => new Response(
  `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Subscribe</title><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 16px;line-height:1.6"><p role="alert">${msg}</p><p><a href="javascript:history.back()">Go back</a></p></body>`,
  { status, headers: { "content-type": "text/html; charset=utf-8" } });

export default async (req, context) => {
  if (req.method === "GET") {
    const sitekey = (process.env.TURNSTILE_SITEKEY || "").trim();
    return new Response(JSON.stringify({ sitekey }), {
      status: 200,
      headers: {
        "content-type": "application/json",
        "cache-control": "public, max-age=300",
      },
    });
  }
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  let form;
  try {
    const type = req.headers.get("content-type") || "";
    // Nothing on the site posts JSON; kept as a harmless fallback alongside form-urlencoded.
    form = type.includes("application/json")
      ? await req.json()
      : Object.fromEntries(new URLSearchParams(await req.text()));
  } catch { return fail(400, "That did not go through. Please try again."); }

  // form.email_address is a Kit-form leftover; no current form on the site sends it.
  const email = String(form.email || form.email_address || "").trim();
  const lane = Object.hasOwn(LANES, form.lane) ? form.lane : "hub";
  const labels = extractLabels(form, lane, req);

  if (!originAllowed(req)) {
    await captureFailed(email, labels, "forbidden_origin");
    return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers: { "content-type": "application/json" } });
  }
  if (isBotUserAgent(req)) {
    await captureFailed(email, labels, "bot_ua");
    return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers: { "content-type": "application/json" } });
  }
  if (isForbiddenFetchSite(req)) {
    await captureFailed(email, labels, "forbidden_fetch_site");
    return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers: { "content-type": "application/json" } });
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) {
    await captureFailed(email, labels, "invalid_email");
    return fail(400, "That email address does not look right. Please check it and try again.");
  }

  // Bots get a normal-looking success and nothing is written.
  if (typeof form.website === "string" && form.website.trim() !== "") {
    await captureFailed(email, labels, "bot_honeypot");
    return redirect(thanks(lane, labels.form_id));
  }
  if (blockedDomain(email)) {
    await captureFailed(email, labels, "blocked_domain");
    return redirect(thanks(lane, labels.form_id));
  }
  const elapsed = form.elapsed === undefined || form.elapsed === "" ? null : Number(form.elapsed);
  if (elapsed !== null && Number.isFinite(elapsed) && elapsed >= 0 && elapsed < 2500) {
    await captureFailed(email, labels, "too_fast");
    return redirect(thanks(lane, labels.form_id));
  }

  const tsFail = await verifyTurnstile(req, form, context);
  if (tsFail) {
    await captureFailed(email, labels, tsFail.reason);
    return fail(tsFail.status, tsFail.message);
  }

  if (await rateLimited(req, context)) {
    await captureFailed(email, labels, "rate_limited");
    return fail(429, "Too many signups from this connection. Please try again in an hour.");
  }

  if (!apiKey()) {
    console.log("subscribe dry-run (no RESEND_API_KEY):", lane);
    await captureFailed(email, labels, "dry_run_no_key");
    return redirect(thanks(lane, labels.form_id));
  }

  const path = labels.signup_page || "/";

  let result;
  try { result = await upsertContact(email, lane, labels); } catch (e) { result = { ok: false, status: e?.message }; }
  if (!result.ok) {
    console.error("subscribe: Resend contact write failed", result.status);
    await captureFailed(email, labels, result.status === "lookup" ? "resend_lookup_failed" : "resend_write_failed");
    return fail(502, "Something went wrong on our side. Please try again in a minute.");
  }

  const jobs = [captureConfirmed(email, lane, labels, result.isNew, result.labelled)];
  if (LANES[lane].asset) jobs.push(sendDelivery(email, LANES[lane].asset));
  if (result.isNew) {
    jobs.push(fireSubscribed(email, lane, path), captureSignup(email, lane, path, labels));
    if (lane === "ai-ide-picker") jobs.push(captureIdePickerSignup(email, labels));
  }
  await Promise.all(jobs);

  return redirect(thanks(lane, labels.form_id));
};
