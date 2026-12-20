// plugins/dsh-petit-workshop/src/host/index.js
import { homedir } from "node:os";
import { join as join2, sep as sep2 } from "node:path";
import { fileURLToPath } from "node:url";

// plugins/dsh-petit-workshop/src/host/bridge.js
import { randomBytes } from "node:crypto";

// plugins/dsh-petit-workshop/src/host/constants.js
var PLUGIN_ID = "dsh-petit-workshop";
var PLUGIN_VERSION = "0.1.0";
var ROUTE_PREFIX = "/petit-workshop";
var PAGE_PROTOCOL = 1;
var LEASE_TTL_MS = 3e4;
var CONNECT_TIMEOUT_MS = 3e4;
var CALL_TIMEOUT_MS = 3e4;
var CLIENT_POLL_MAX_WAIT_MS = 25e3;
var PAGE_POLL_MAX_WAIT_MS = 1e4;
var MAX_MAP_BYTES = 32 * 1024 * 1024;
var MAX_JSON_BODY_BYTES = 1024 * 1024;
var MAX_TOKEN_RECORDS = 512;
var PAGE_CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval' blob:",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "frame-ancestors 'self'",
  "object-src 'none'",
  "base-uri 'self'"
].join("; ");
var GUIDE_SECTIONS = ["script", "rules", "traits", "catalog", "skills", "tools", "capabilities"];
var RUN_SCRIPT_TOOL = "planet_workshop_run_script";
var GUIDE_TOOL = "planet_workshop_guide";
var MESSAGES = {
  occupied: "\u5DE5\u574A\u6B63\u5728\u53E6\u4E00\u4E2A\u4F1A\u8BDD\u4E2D\u4F7F\u7528\uFF0C\u8BF7\u5148\u5173\u95ED\u53E6\u4E00\u4E2A\u5DE5\u574A\u9875\u9762\u540E\u518D\u8BD5\u3002",
  notReady: "\u5DE5\u574A\u9875\u9762\u672A\u6253\u5F00\u6216\u672A\u5C31\u7EEA\uFF0C\u8BF7\u91CD\u8BD5\u3002",
  busy: "\u5DE5\u574A\u6B63\u5728\u6267\u884C\u4E0A\u4E00\u6761\u64CD\u4F5C\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5",
  pageClosed: "\u5DE5\u574A\u9875\u9762\u5DF2\u5173\u95ED\uFF0C\u8BF7\u91CD\u65B0\u6253\u5F00\u540E\u91CD\u8BD5",
  versionMismatch: "\u5DE5\u574A\u9875\u9762\u7248\u672C\u4E0E\u63D2\u4EF6\u4E0D\u5339\u914D\uFF0C\u8BF7\u5237\u65B0\u9875\u9762\u6216\u5347\u7EA7\u5DE5\u574A\u63D2\u4EF6\u3002",
  scriptTimeout: "\u5DE5\u574A\u811A\u672C\u6267\u884C\u8D85\u65F6\uFF0820 \u79D2\uFF09\uFF0C\u8BF7\u91CD\u8BD5\u3002",
  callTimeout: "\u5DE5\u574A\u9875\u9762\u54CD\u5E94\u8D85\u65F6\uFF0C\u8BF7\u91CD\u8BD5\u3002",
  scriptFailedPrefix: "\u811A\u672C\u6267\u884C\u5931\u8D25\uFF1A",
  guideFailedPrefix: "\u5DE5\u574A\u6307\u5357\u8BFB\u53D6\u5931\u8D25\uFF1A",
  missingAssets: "\u5DE5\u574A\u9875\u9762\u8D44\u6E90\u672A\u5B89\u88C5",
  invalidCode: "\u8BF7\u63D0\u4F9B\u8981\u6267\u884C\u7684\u811A\u672C\u4EE3\u7801\uFF08code \u4E3A\u975E\u7A7A\u5B57\u7B26\u4E32\uFF09\u3002",
  invalidSection: `section \u5FC5\u987B\u662F\u4EE5\u4E0B\u4E4B\u4E00\uFF1A${GUIDE_SECTIONS.join("\u3001")}\u3002`,
  invalidSession: "\u65E0\u6CD5\u786E\u5B9A\u5F53\u524D\u4F1A\u8BDD\uFF0C\u65E0\u6CD5\u6253\u5F00\u5DE5\u574A\u9875\u9762\u3002",
  internal: "\u5DE5\u574A\u64CD\u4F5C\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002"
};

// plugins/dsh-petit-workshop/src/host/log.js
var PREFIX = "[petit-workshop]";
var VERBOSE_FLAGS = /* @__PURE__ */ new Set(["1", "on", "true", "yes", "verbose", "debug"]);
var SILENT_FLAGS = /* @__PURE__ */ new Set(["0", "off", "false", "no", "none", "silent"]);
function normalize(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}
function resolveLogMode({ env = {} } = {}) {
  const flag = normalize(env.PETIT_WORKSHOP_LOG ?? env.DSH_PETIT_WORKSHOP_LOG);
  if (SILENT_FLAGS.has(flag)) return "silent";
  if (VERBOSE_FLAGS.has(flag)) return "verbose";
  const nodeEnv = normalize(env.NODE_ENV);
  if (nodeEnv === "production") return "silent";
  if (nodeEnv === "development") return "verbose";
  return "silent";
}
var activeMode = null;
function logMode() {
  if (activeMode === null) activeMode = resolveLogMode({ env: process.env });
  return activeMode;
}
function isLogEnabled() {
  return logMode() === "verbose";
}
var SENSITIVE_KEYS = /* @__PURE__ */ new Set([
  "token",
  "tokens",
  "secret",
  "password",
  "passwd",
  "authorization",
  "cookie",
  "credential",
  "credentials",
  "code",
  "script",
  "sourceCode",
  "url",
  "document",
  "map"
]);
function sanitizeText(text) {
  return text.replace(
    /\b(token|secret|password|authorization|cookie)=([^\s&]+)/gi,
    (_match, key) => `${key}=[redacted]`
  );
}
function sanitizeValue(key, value) {
  if (SENSITIVE_KEYS.has(key)) return "[redacted]";
  if (value === void 0) return value;
  let text = typeof value === "object" ? JSON.stringify(value) : String(value);
  if (key === "path" || key === "pathname") text = text.split(/[?#]/, 1)[0];
  return sanitizeText(text);
}
function emit(level, event, fields) {
  if (!isLogEnabled()) return;
  const parts = [PREFIX, `event=${event}`];
  for (const [key, value] of Object.entries(fields ?? {})) {
    if (value === void 0) continue;
    const text = sanitizeValue(key, value);
    parts.push(`${key}=${text.replace(/\s+/g, " ")}`);
  }
  const line = parts.join(" ");
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}
var log = {
  /** @param {string} event @param {Record<string, unknown>} [fields] */
  info: (event, fields) => emit("info", event, fields),
  /** @param {string} event @param {Record<string, unknown>} [fields] */
  warn: (event, fields) => emit("warn", event, fields),
  /** @param {string} event @param {Record<string, unknown>} [fields] */
  error: (event, fields) => emit("error", event, fields),
  /** @returns {'verbose' | 'silent'} */
  mode: () => logMode()
};

// plugins/dsh-petit-workshop/src/host/bridge.js
var BridgeError = class extends Error {
  /** @param {string} code @param {string} message */
  constructor(code, message) {
    super(message);
    this.name = "BridgeError";
    this.code = code;
  }
};
function clampWait(value, max) {
  const parsed = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed)) return max;
  return Math.min(max, Math.max(0, Math.trunc(parsed)));
}
function createWorkshopBridge({
  mapStore,
  pageVersion = PLUGIN_VERSION,
  log: log2 = log,
  leaseTtlMs = LEASE_TTL_MS,
  connectTimeoutMs = CONNECT_TIMEOUT_MS,
  callTimeoutMs = CALL_TIMEOUT_MS,
  clientPollMaxWaitMs = CLIENT_POLL_MAX_WAIT_MS,
  pagePollMaxWaitMs = PAGE_POLL_MAX_WAIT_MS,
  now = () => Date.now(),
  makeToken = () => randomBytes(24).toString("base64url")
} = {}) {
  let closed = false;
  let callSequence = 0;
  const tokenRecords = /* @__PURE__ */ new Map();
  const currentTokens = /* @__PURE__ */ new Map();
  let lease = null;
  const inFlight = /* @__PURE__ */ new Map();
  const pageWaiters = /* @__PURE__ */ new Map();
  const clientWaiters = /* @__PURE__ */ new Map();
  const connectWaiters = /* @__PURE__ */ new Map();
  const pendingClient = /* @__PURE__ */ new Map();
  const pageUrl = (sessionId, token) => `${ROUTE_PREFIX}/?session=${encodeURIComponent(sessionId)}&token=${encodeURIComponent(token)}`;
  function addWaiter(map, sessionId, waiter) {
    let set = map.get(sessionId);
    if (!set) {
      set = /* @__PURE__ */ new Set();
      map.set(sessionId, set);
    }
    set.add(waiter);
    return waiter;
  }
  function removeWaiter(map, sessionId, waiter) {
    const set = map.get(sessionId);
    if (!set) return;
    set.delete(waiter);
    if (set.size === 0) map.delete(sessionId);
  }
  function clearWaiterTimer(waiter) {
    if (waiter?.timer) {
      clearTimeout(waiter.timer);
      waiter.timer = null;
    }
  }
  function detachWaiterAbort(waiter) {
    if (waiter?.signal && waiter.onAbort) {
      waiter.signal.removeEventListener("abort", waiter.onAbort);
    }
    if (waiter) waiter.onAbort = null;
  }
  function resolveWaiter(map, sessionId, waiter, value) {
    if (waiter.done) return false;
    waiter.done = true;
    removeWaiter(map, sessionId, waiter);
    clearWaiterTimer(waiter);
    detachWaiterAbort(waiter);
    waiter.resolve(value);
    return true;
  }
  function clientState(sessionId) {
    return {
      pageConnected: !!lease && lease.sessionId === sessionId,
      busy: inFlight.has(sessionId),
      occupiedByOther: !!lease && lease.sessionId !== sessionId
    };
  }
  function takePendingClientRequest(sessionId) {
    const pending = pendingClient.get(sessionId);
    if (!pending) return null;
    if (pending.open) {
      const request = { type: "open", sessionId, url: pending.open.url, token: pending.open.token };
      delete pending.open;
      if (!pending.focus) pendingClient.delete(sessionId);
      return request;
    }
    if (pending.focus) {
      const request = { type: "focus", sessionId };
      if (typeof pending.focus.url === "string") request.url = pending.focus.url;
      if (typeof pending.focus.token === "string") request.token = pending.focus.token;
      delete pending.focus;
      pendingClient.delete(sessionId);
      return request;
    }
    pendingClient.delete(sessionId);
    return null;
  }
  function wakeClientWaiters(sessionId) {
    const set = clientWaiters.get(sessionId);
    if (!set) return;
    for (const waiter of [...set]) {
      if (waiter.done) {
        removeWaiter(clientWaiters, sessionId, waiter);
        detachWaiterAbort(waiter);
        continue;
      }
      const request = takePendingClientRequest(sessionId);
      resolveWaiter(clientWaiters, sessionId, waiter, { request, state: clientState(sessionId) });
    }
  }
  function wakeAllClientWaiters() {
    for (const sessionId of [...clientWaiters.keys()]) wakeClientWaiters(sessionId);
  }
  function enqueueClientRequest(sessionId, type, payload) {
    const pending = pendingClient.get(sessionId) ?? {};
    if (type === "open") pending.open = payload;
    else if (!pending.focus) pending.focus = payload;
    pendingClient.set(sessionId, pending);
    wakeClientWaiters(sessionId);
  }
  function clearPendingOpen(sessionId, token) {
    const pending = pendingClient.get(sessionId);
    if (!pending?.open) return;
    if (token !== void 0 && pending.open.token !== token) return;
    delete pending.open;
    if (!pending.focus) pendingClient.delete(sessionId);
  }
  function scheduleLeaseTimer() {
    if (!lease) return;
    if (lease.timer) clearTimeout(lease.timer);
    const token = lease.token;
    lease.timer = setTimeout(() => {
      if (lease && lease.token === token) releaseLease("lease_timeout");
    }, leaseTtlMs);
  }
  function touchLease() {
    if (!lease) return;
    lease.expiresAt = now() + leaseTtlMs;
    scheduleLeaseTimer();
  }
  function releaseLease(reason) {
    if (!lease) return false;
    const { sessionId, token, timer } = lease;
    if (timer) clearTimeout(timer);
    lease = null;
    const record = tokenRecords.get(token);
    if (record) {
      record.state = reason === "client" || reason === "session_end" ? "invalid" : reason === "lease_timeout" ? "stale" : "replaced";
    }
    const waiters = pageWaiters.get(sessionId);
    if (waiters) {
      pageWaiters.delete(sessionId);
      for (const waiter of [...waiters]) {
        resolveWaiter(pageWaiters, sessionId, waiter, { status: 401, body: { error: "lease_lost" } });
      }
    }
    let pendingCallFailed = false;
    const call = inFlight.get(sessionId);
    if (call && !call.settled) {
      pendingCallFailed = true;
      call.settled = true;
      if (call.timer) clearTimeout(call.timer);
      inFlight.delete(sessionId);
      log2.warn("bridge.ensure.failed", { sessionId, stage: "call", errorCode: "page_closed" });
      call.reject(new BridgeError("page_closed", MESSAGES.pageClosed));
    }
    const disconnectLog = reason === "client" ? log2.info : log2.warn;
    disconnectLog("bridge.page.disconnect", { sessionId, reason, pendingCallFailed });
    log2.info("bridge.lease.released", { sessionId, reason });
    wakeAllClientWaiters();
    return pendingCallFailed;
  }
  function failConnectWaiters(sessionId, { code, message, stage, errorCode }) {
    const set = connectWaiters.get(sessionId);
    if (!set) return;
    connectWaiters.delete(sessionId);
    for (const waiter of [...set]) {
      waiter.done = true;
      clearWaiterTimer(waiter);
      detachWaiterAbort(waiter);
      log2.warn("bridge.ensure.failed", { sessionId, stage, errorCode });
      waiter.reject(new BridgeError(code, message));
    }
  }
  function resolveConnectWaiters(sessionId) {
    const set = connectWaiters.get(sessionId);
    if (!set) return;
    connectWaiters.delete(sessionId);
    for (const waiter of [...set]) {
      waiter.done = true;
      clearWaiterTimer(waiter);
      detachWaiterAbort(waiter);
      waiter.resolve();
    }
  }
  function issueToken(sessionId) {
    const old = currentTokens.get(sessionId);
    if (old) {
      const record = tokenRecords.get(old);
      if (record) record.state = "invalid";
      currentTokens.delete(sessionId);
    }
    const token = makeToken();
    tokenRecords.set(token, { sessionId, state: "issued" });
    currentTokens.set(sessionId, token);
    pruneTokens();
    return token;
  }
  function pruneTokens() {
    if (tokenRecords.size <= MAX_TOKEN_RECORDS) return;
    const protectedToken = lease?.token;
    for (const [token, record] of tokenRecords) {
      if (tokenRecords.size <= MAX_TOKEN_RECORDS) break;
      if (token === protectedToken || record.state === "active") continue;
      tokenRecords.delete(token);
      if (currentTokens.get(record.sessionId) === token) currentTokens.delete(record.sessionId);
    }
  }
  function issueEntry(sessionId) {
    const token = issueToken(sessionId);
    return { url: pageUrl(sessionId, token) };
  }
  function endSession(sessionId) {
    if (closed || typeof sessionId !== "string" || sessionId === "") return;
    for (const [token, record] of tokenRecords) {
      if (record.sessionId === sessionId) record.state = "invalid";
    }
    currentTokens.delete(sessionId);
    pendingClient.delete(sessionId);
    const hadConnectWaiters = connectWaiters.has(sessionId);
    failConnectWaiters(sessionId, {
      code: "page_closed",
      message: MESSAGES.pageClosed,
      stage: "connect",
      errorCode: "session_end"
    });
    if (lease && lease.sessionId === sessionId) {
      releaseLease("session_end");
    } else if (!hadConnectWaiters) {
      const call = inFlight.get(sessionId);
      if (call && !call.settled) {
        call.settled = true;
        if (call.timer) clearTimeout(call.timer);
        inFlight.delete(sessionId);
        log2.warn("bridge.ensure.failed", { sessionId, stage: "call", errorCode: "page_closed" });
        call.reject(new BridgeError("page_closed", MESSAGES.pageClosed));
      }
    }
    wakeClientWaiters(sessionId);
  }
  function pageAuth(session, token) {
    if (typeof session !== "string" || session === "" || typeof token !== "string" || token === "") {
      return { ok: false, status: 401, error: "bad_token" };
    }
    const record = tokenRecords.get(token);
    if (!record || record.sessionId !== session || record.state === "issued" || record.state === "invalid") {
      return { ok: false, status: 401, error: "bad_token" };
    }
    if (record.state === "replaced" || record.state === "stale") {
      return { ok: false, status: 401, error: "lease_lost" };
    }
    if (!lease || lease.sessionId !== session || lease.token !== token) {
      return { ok: false, status: 401, error: "lease_lost" };
    }
    touchLease();
    return { ok: true };
  }
  function publicCall(call) {
    return call.kind === "run_script" ? { id: call.id, kind: "run_script", code: call.code } : { id: call.id, kind: "guide", section: call.section };
  }
  function deliverCall(call) {
    call.delivered = true;
    touchLease();
    const fields = { sessionId: call.sessionId, callId: call.id, kind: call.kind };
    if (call.kind === "run_script") fields.codeLength = call.codeLength;
    else fields.section = call.section;
    log2.info("bridge.call.delivered", fields);
    return { status: 200, body: { call: publicCall(call) } };
  }
  function deliverPendingCall(call) {
    if (!call || call.settled || call.delivered) return;
    const set = pageWaiters.get(call.sessionId);
    if (!set) return;
    for (const waiter of [...set]) {
      if (waiter.done) {
        removeWaiter(pageWaiters, call.sessionId, waiter);
        detachWaiterAbort(waiter);
        continue;
      }
      const response = deliverCall(call);
      resolveWaiter(pageWaiters, call.sessionId, waiter, response);
      return;
    }
  }
  function rejectConnect(sessionId, reason, extra = {}) {
    log2.info("bridge.page.connect", {
      sessionId: sessionId ?? "",
      pageVersion: extra.pageVersion,
      protocol: extra.protocol,
      accepted: false
    });
    log2.warn("bridge.page.connect.rejected", { sessionId: sessionId ?? "", reason });
    if (reason === "version_mismatch") {
      failConnectWaiters(sessionId, {
        code: "version_mismatch",
        message: MESSAGES.versionMismatch,
        stage: "connect",
        errorCode: "version_mismatch"
      });
      const token = currentTokens.get(sessionId);
      if (token) clearPendingOpen(sessionId, token);
    } else if (reason === "busy") {
      failConnectWaiters(sessionId, {
        code: "occupied",
        message: MESSAGES.occupied,
        stage: "occupied",
        errorCode: "occupied"
      });
    }
  }
  function pageConnect(body) {
    const { session, token, pageVersion: incomingVersion, protocol } = body ?? {};
    const sessionId = typeof session === "string" ? session : "";
    const record = typeof token === "string" ? tokenRecords.get(token) : void 0;
    const tokenOk = sessionId !== "" && typeof token === "string" && !!record && record.sessionId === sessionId && record.state === "issued" && currentTokens.get(sessionId) === token;
    if (!tokenOk) {
      rejectConnect(sessionId, "bad_token", { pageVersion: incomingVersion, protocol });
      return { status: 401, body: { error: "bad_token" } };
    }
    if (lease && lease.sessionId !== sessionId) {
      rejectConnect(sessionId, "busy", { pageVersion: incomingVersion, protocol });
      return { status: 409, body: { error: "busy", holderSession: lease.sessionId } };
    }
    if (incomingVersion !== pageVersion) {
      rejectConnect(sessionId, "version_mismatch", { pageVersion: incomingVersion, protocol });
      return {
        status: 409,
        body: { error: "version_mismatch", expected: pageVersion, actual: incomingVersion }
      };
    }
    if (protocol !== PAGE_PROTOCOL) {
      rejectConnect(sessionId, "version_mismatch", { pageVersion: incomingVersion, protocol });
      return {
        status: 409,
        body: { error: "version_mismatch", expected: PAGE_PROTOCOL, actual: protocol }
      };
    }
    if (lease && lease.sessionId === sessionId) {
      releaseLease("replaced");
    }
    record.state = "active";
    currentTokens.delete(sessionId);
    lease = { sessionId, token, expiresAt: now() + leaseTtlMs, timer: null };
    scheduleLeaseTimer();
    log2.info("bridge.page.connect", {
      sessionId,
      pageVersion: incomingVersion,
      protocol,
      accepted: true
    });
    log2.info("bridge.lease.acquired", { sessionId, reason: "connect" });
    for (const waitingSession of [...connectWaiters.keys()]) {
      if (waitingSession !== sessionId) {
        failConnectWaiters(waitingSession, {
          code: "occupied",
          message: MESSAGES.occupied,
          stage: "occupied",
          errorCode: "occupied"
        });
      }
    }
    resolveConnectWaiters(sessionId);
    wakeAllClientWaiters();
    return {
      status: 200,
      body: {
        ok: true,
        hostVersion: pageVersion,
        protocol: PAGE_PROTOCOL,
        lease: { session: sessionId, expiresAt: lease.expiresAt }
      }
    };
  }
  async function pagePoll(session, token, waitMs, signal) {
    const auth = pageAuth(session, token);
    if (!auth.ok) return { status: 401, body: { error: auth.error } };
    if (signal?.aborted) return { aborted: true, status: 200, body: { call: null } };
    const call = inFlight.get(session);
    if (call && !call.delivered && !call.settled) return deliverCall(call);
    const wait = clampWait(waitMs, pagePollMaxWaitMs);
    if (wait <= 0) return { status: 200, body: { call: null } };
    return new Promise((resolve2) => {
      const waiter = {
        sessionId: session,
        token,
        resolve: resolve2,
        timer: null,
        done: false,
        aborted: false,
        signal,
        onAbort: null
      };
      waiter.onAbort = () => {
        waiter.aborted = true;
        resolveWaiter(pageWaiters, session, waiter, {
          aborted: true,
          status: 200,
          body: { call: null }
        });
      };
      addWaiter(pageWaiters, session, waiter);
      if (signal) {
        if (signal.aborted) {
          waiter.onAbort();
          return;
        }
        signal.addEventListener("abort", waiter.onAbort, { once: true });
      }
      waiter.timer = setTimeout(() => {
        resolveWaiter(pageWaiters, session, waiter, { status: 200, body: { call: null } });
      }, wait);
    });
  }
  function pageResult(body) {
    const { session, token, callId, ok, result, error } = body ?? {};
    const auth = pageAuth(session, token);
    if (!auth.ok) return { status: 401, body: { error: auth.error } };
    const call = inFlight.get(session);
    if (!call || call.id !== callId || call.settled) {
      return { status: 404, body: { error: "unknown_call" } };
    }
    settleCallResult(call, ok === true, result, error);
    return { status: 200, body: { ok: true } };
  }
  function settleCallResult(call, ok, result, error) {
    if (call.settled) return;
    call.settled = true;
    if (call.timer) clearTimeout(call.timer);
    if (inFlight.get(call.sessionId) === call) inFlight.delete(call.sessionId);
    const resultText = typeof result === "string" ? result : result === void 0 || result === null ? "" : String(result);
    const errorText = error === void 0 || error === null ? "" : String(error);
    const completedLog = ok ? log2.info : log2.warn;
    completedLog("bridge.call.completed", {
      sessionId: call.sessionId,
      callId: call.id,
      ok,
      durationMs: Math.max(0, now() - call.startedAt),
      resultLength: ok ? resultText.length : 0
    });
    wakeAllClientWaiters();
    if (ok) {
      call.resolve(resultText);
      return;
    }
    if (call.kind === "run_script") {
      if (errorText === "script_timeout") {
        call.reject(new BridgeError("script_timeout", MESSAGES.scriptTimeout));
      } else {
        call.reject(new BridgeError("script_failed", `${MESSAGES.scriptFailedPrefix}${errorText || "\u672A\u77E5\u9519\u8BEF"}`));
      }
    } else {
      call.reject(new BridgeError("guide_failed", `${MESSAGES.guideFailedPrefix}${errorText || "\u672A\u77E5\u9519\u8BEF"}`));
    }
  }
  function pageDisconnect(body) {
    const { session, token } = body ?? {};
    const auth = pageAuth(session, token);
    if (!auth.ok) return { status: 401, body: { error: auth.error } };
    releaseLease("client");
    return { status: 200, body: { ok: true } };
  }
  function clientPoll(sessionId, waitMs, signal) {
    if (closed) return Promise.resolve({ request: null, state: clientState(sessionId) });
    if (signal?.aborted) {
      return Promise.resolve({ request: null, state: clientState(sessionId), aborted: true });
    }
    const request = takePendingClientRequest(sessionId);
    if (request) return Promise.resolve({ request, state: clientState(sessionId) });
    const wait = clampWait(waitMs, clientPollMaxWaitMs);
    if (wait <= 0) return Promise.resolve({ request: null, state: clientState(sessionId) });
    return new Promise((resolve2) => {
      const waiter = {
        sessionId,
        resolve: resolve2,
        timer: null,
        done: false,
        aborted: false,
        signal,
        onAbort: null
      };
      waiter.onAbort = () => {
        waiter.aborted = true;
        resolveWaiter(clientWaiters, sessionId, waiter, {
          request: null,
          state: clientState(sessionId),
          aborted: true
        });
      };
      addWaiter(clientWaiters, sessionId, waiter);
      if (signal) {
        if (signal.aborted) {
          waiter.onAbort();
          return;
        }
        signal.addEventListener("abort", waiter.onAbort, { once: true });
      }
      waiter.timer = setTimeout(() => {
        resolveWaiter(clientWaiters, sessionId, waiter, {
          request: null,
          state: clientState(sessionId)
        });
      }, wait);
    });
  }
  async function ensureOpen(sessionId) {
    if (lease && lease.sessionId !== sessionId) {
      log2.warn("bridge.ensure.failed", { sessionId, stage: "occupied", errorCode: "occupied" });
      throw new BridgeError("occupied", MESSAGES.occupied);
    }
    if (lease && lease.sessionId === sessionId) {
      enqueueClientRequest(sessionId, "focus", {});
      log2.info("bridge.ensure.focus.sent", { sessionId, pageConnected: true });
      log2.info("bridge.ensure.connected", { sessionId, waitMs: 0 });
      return;
    }
    const token = issueToken(sessionId);
    log2.info("bridge.ensure.open.requested", { sessionId, timeoutMs: connectTimeoutMs });
    enqueueClientRequest(sessionId, "open", { url: pageUrl(sessionId, token), token });
    const startedAt = now();
    await new Promise((resolve2, reject) => {
      const waiter = { sessionId, resolve: resolve2, reject, timer: null };
      addWaiter(connectWaiters, sessionId, waiter);
      waiter.timer = setTimeout(() => {
        removeWaiter(connectWaiters, sessionId, waiter);
        const record = tokenRecords.get(token);
        if (record && record.state === "issued") record.state = "invalid";
        if (currentTokens.get(sessionId) === token) currentTokens.delete(sessionId);
        clearPendingOpen(sessionId, token);
        log2.warn("bridge.ensure.failed", { sessionId, stage: "connect", errorCode: "connect_timeout" });
        reject(new BridgeError("connect_timeout", MESSAGES.notReady));
      }, connectTimeoutMs);
    });
    log2.info("bridge.ensure.connected", { sessionId, waitMs: Math.max(0, now() - startedAt) });
  }
  function startCallTimer(call) {
    call.timer = setTimeout(() => {
      if (call.settled) return;
      call.settled = true;
      if (inFlight.get(call.sessionId) === call) inFlight.delete(call.sessionId);
      log2.warn("bridge.call.timed_out", {
        sessionId: call.sessionId,
        callId: call.id,
        timeoutMs: callTimeoutMs
      });
      log2.warn("bridge.ensure.failed", {
        sessionId: call.sessionId,
        stage: "call",
        errorCode: "call_timeout"
      });
      wakeAllClientWaiters();
      call.reject(new BridgeError("call_timeout", MESSAGES.callTimeout));
    }, callTimeoutMs);
  }
  async function runCall(sessionId, kind, payload) {
    const callId = `call-${++callSequence}`;
    const codeLength = kind === "run_script" ? String(payload.code).length : void 0;
    const startFields = { sessionId, tool: kind, callId };
    if (kind === "run_script") startFields.codeLength = codeLength;
    else startFields.section = payload.section;
    log2.info("bridge.tool.call.start", startFields);
    const existing = inFlight.get(sessionId);
    if (existing) {
      log2.warn("bridge.call.rejected_busy", { sessionId, inFlightCallId: existing.id });
      log2.warn("bridge.ensure.failed", { sessionId, stage: "busy", errorCode: "busy" });
      throw new BridgeError("busy", MESSAGES.busy);
    }
    let resolveCall;
    let rejectCall;
    const promise = new Promise((resolve2, reject) => {
      resolveCall = resolve2;
      rejectCall = reject;
    });
    const call = {
      id: callId,
      sessionId,
      kind,
      code: payload.code,
      section: payload.section,
      codeLength,
      delivered: false,
      settled: false,
      resolve: resolveCall,
      reject: rejectCall,
      timer: null,
      startedAt: now()
    };
    inFlight.set(sessionId, call);
    try {
      await ensureOpen(sessionId);
    } catch (error) {
      call.settled = true;
      if (inFlight.get(sessionId) === call) inFlight.delete(sessionId);
      wakeAllClientWaiters();
      throw error;
    }
    if (!lease || lease.sessionId !== sessionId) {
      call.settled = true;
      if (inFlight.get(sessionId) === call) inFlight.delete(sessionId);
      log2.warn("bridge.ensure.failed", { sessionId, stage: "call", errorCode: "page_closed" });
      wakeAllClientWaiters();
      throw new BridgeError("page_closed", MESSAGES.pageClosed);
    }
    startCallTimer(call);
    deliverPendingCall(call);
    return await promise;
  }
  function runScript(sessionId, code) {
    return runCall(sessionId, "run_script", { code });
  }
  function guide(sessionId, section) {
    return runCall(sessionId, "guide", { section });
  }
  function close() {
    if (closed) return;
    closed = true;
    if (lease?.timer) clearTimeout(lease.timer);
    lease = null;
    for (const call of inFlight.values()) {
      if (call.timer) clearTimeout(call.timer);
      if (!call.settled) {
        call.settled = true;
        call.reject(new BridgeError("page_closed", MESSAGES.pageClosed));
      }
    }
    inFlight.clear();
    for (const map of [pageWaiters, clientWaiters, connectWaiters]) {
      for (const set of map.values()) {
        for (const waiter of set) {
          waiter.done = true;
          clearWaiterTimer(waiter);
          detachWaiterAbort(waiter);
          if (map === pageWaiters) waiter.resolve({ status: 401, body: { error: "lease_lost" } });
          else if (map === clientWaiters) waiter.resolve({ request: null, state: clientState(waiter.sessionId) });
          else waiter.reject(new BridgeError("page_closed", MESSAGES.pageClosed));
        }
      }
      map.clear();
    }
  }
  return {
    mapStore,
    pageVersion,
    issueEntry,
    pageAuth,
    pageConnect,
    pagePoll,
    pageResult,
    pageDisconnect,
    clientPoll,
    ensureOpen,
    runScript,
    guide,
    endSession,
    isConnected: (sessionId) => !!lease && lease.sessionId === sessionId,
    getLease: () => lease ? { session: lease.sessionId, expiresAt: lease.expiresAt } : null,
    tokenCount: () => tokenRecords.size,
    close
  };
}

// plugins/dsh-petit-workshop/src/host/map-store.js
import { constants as fsConstants } from "node:fs";
import { open, copyFile, mkdir, readFile, rename, rm } from "node:fs/promises";
import { join } from "node:path";
var SAVE_FILE = "map.save.json";
var PREV_FILE = "map.prev.json";
var CORRUPT_PREFIX = "map.save.corrupt-";
var tempCounter = 0;
var WorkshopMapError = class extends Error {
  /**
   * @param {'corrupt' | 'read_failed' | 'conflict' | 'too_large' | 'invalid' | 'write_failed' | 'no_backup'} code
   * @param {string} message
   * @param {{ currentRevision?: number }} [extra]
   */
  constructor(code, message, extra = {}) {
    super(message);
    this.name = "WorkshopMapError";
    this.code = code;
    if (extra.currentRevision !== void 0) this.currentRevision = extra.currentRevision;
  }
};
function isPlainObject(value) {
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}
function createWorkshopMapStore({ dir, maxBytes = MAX_MAP_BYTES, log: log2 = log }) {
  const savePath = join(dir, SAVE_FILE);
  const prevPath = join(dir, PREV_FILE);
  let chain = Promise.resolve();
  async function readEnvelope(path) {
    let raw;
    try {
      raw = await readFile(path);
    } catch (error) {
      if (error?.code === "ENOENT") return null;
      throw new WorkshopMapError("read_failed", "\u5730\u56FE\u6587\u4EF6\u8BFB\u53D6\u5931\u8D25");
    }
    let parsed;
    try {
      parsed = JSON.parse(raw.toString("utf8"));
    } catch {
      throw new WorkshopMapError("corrupt", "\u5730\u56FE\u6587\u4EF6\u4E0D\u662F\u6709\u6548\u7684 JSON");
    }
    if (!isPlainObject(parsed) || !Number.isInteger(parsed.revision) || parsed.revision < 0 || !isPlainObject(parsed.document)) {
      throw new WorkshopMapError("corrupt", "\u5730\u56FE\u6587\u4EF6\u7ED3\u6784\u65E0\u6548");
    }
    return { document: parsed.document, revision: parsed.revision, bytes: raw.length, raw };
  }
  async function readMap() {
    const current = await readEnvelope(savePath);
    if (current === null) return { document: null, revision: 0, bytes: 0, missing: true };
    return current;
  }
  function logLoad(fields) {
    if (fields.outcome === "corrupt") log2.warn("map.load", fields);
    else if (fields.outcome === "read_failed") log2.error("map.load", fields);
    else log2.info("map.load", fields);
  }
  async function load() {
    try {
      const current = await readMap();
      if (current.missing) {
        logLoad({ outcome: "empty", revision: 0, bytes: 0 });
        return { document: null, revision: 0 };
      }
      logLoad({ outcome: "ok", revision: current.revision, bytes: current.bytes });
      return { document: current.document, revision: current.revision };
    } catch (error) {
      const outcome = error instanceof WorkshopMapError && error.code === "corrupt" ? "corrupt" : "read_failed";
      logLoad({ outcome, revision: 0, bytes: 0 });
      throw error;
    }
  }
  function reject(reason, expectedRevision, currentRevision) {
    const write = reason === "write_failed" ? log2.error : log2.warn;
    const safeExpected = expectedRevision === null || expectedRevision === void 0 || typeof expectedRevision === "number" || typeof expectedRevision === "string" || typeof expectedRevision === "boolean" ? expectedRevision : typeof expectedRevision;
    write("map.save.rejected", { reason, expectedRevision: safeExpected, currentRevision });
    if (reason === "conflict") {
      return new WorkshopMapError("conflict", "\u5730\u56FE\u7248\u672C\u51B2\u7A81", { currentRevision: currentRevision ?? 0 });
    }
    if (reason === "too_large") return new WorkshopMapError("too_large", "\u5730\u56FE\u6587\u6863\u8D85\u8FC7\u5927\u5C0F\u4E0A\u9650");
    if (reason === "invalid") return new WorkshopMapError("invalid", "\u5730\u56FE\u6587\u6863\u5FC5\u987B\u662F JSON \u5BF9\u8C61");
    if (reason === "invalid_revision") return new WorkshopMapError("invalid", "\u5730\u56FE\u4FEE\u8BA2\u53F7\u65E0\u6548");
    if (reason === "no_backup") return new WorkshopMapError("no_backup", "\u6CA1\u6709\u53EF\u6062\u590D\u7684\u4E0A\u4E00\u7248\u5730\u56FE\u5907\u4EFD");
    return new WorkshopMapError("write_failed", "\u5730\u56FE\u4FDD\u5B58\u5931\u8D25");
  }
  async function save({ expectedRevision, document }) {
    if (!Number.isInteger(expectedRevision) || expectedRevision < 0) {
      throw reject("invalid_revision", expectedRevision, null);
    }
    if (!isPlainObject(document)) {
      throw reject("invalid", expectedRevision, null);
    }
    let serialized;
    try {
      serialized = JSON.stringify(document);
    } catch {
      throw reject("invalid", expectedRevision, null);
    }
    if (typeof serialized !== "string") {
      throw reject("invalid", expectedRevision, null);
    }
    const documentBytes = Buffer.byteLength(serialized, "utf8");
    if (documentBytes > maxBytes) {
      throw reject("too_large", expectedRevision, null);
    }
    const run = async () => {
      let current;
      try {
        current = await readMap();
      } catch {
        throw reject("write_failed", expectedRevision, null);
      }
      const currentRevision = current.missing ? 0 : current.revision;
      if (expectedRevision !== currentRevision) {
        throw reject("conflict", expectedRevision, currentRevision);
      }
      const revision = currentRevision + 1;
      const payload = JSON.stringify({ revision, document });
      const bytes = Buffer.byteLength(payload, "utf8");
      const tempPath = join(dir, `.map.save.${process.pid}.${Date.now()}.${tempCounter++}.tmp`);
      let backupWritten = false;
      try {
        await mkdir(dir, { recursive: true });
        const handle = await open(tempPath, "wx", 384);
        try {
          await handle.writeFile(payload, "utf8");
          await handle.sync();
        } finally {
          await handle.close();
        }
        if (!current.missing) {
          await copyFile(savePath, prevPath);
          backupWritten = true;
        }
        await rename(tempPath, savePath);
      } catch {
        await rm(tempPath, { force: true }).catch(() => {
        });
        throw reject("write_failed", expectedRevision, currentRevision);
      }
      log2.info("map.save.accepted", {
        revision,
        prevRevision: currentRevision,
        bytes,
        backupWritten
      });
      return { revision, prevRevision: currentRevision, bytes, backupWritten };
    };
    const result = chain.then(run);
    chain = result.then(
      () => void 0,
      () => void 0
    );
    return result;
  }
  async function backupAvailable() {
    try {
      return await readEnvelope(prevPath) !== null;
    } catch {
      return false;
    }
  }
  async function restoreBackup() {
    const run = async () => {
      let backup;
      try {
        backup = await readEnvelope(prevPath);
      } catch (error) {
        if (error instanceof WorkshopMapError && error.code === "read_failed") {
          throw error;
        }
        backup = null;
      }
      if (backup === null) {
        log2.warn("map.restore.rejected", { reason: "no_backup" });
        throw new WorkshopMapError("no_backup", "\u6CA1\u6709\u53EF\u6062\u590D\u7684\u4E0A\u4E00\u7248\u5730\u56FE\u5907\u4EFD");
      }
      let currentRaw = null;
      try {
        await readFile(savePath);
        currentRaw = true;
      } catch (error) {
        if (error?.code !== "ENOENT") {
          log2.error("map.restore.rejected", { reason: "read_failed" });
          throw new WorkshopMapError("read_failed", "\u5730\u56FE\u6587\u4EF6\u8BFB\u53D6\u5931\u8D25");
        }
      }
      let preserved = null;
      let tempPath = null;
      try {
        await mkdir(dir, { recursive: true });
        if (currentRaw !== null) {
          const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-");
          const name2 = `${CORRUPT_PREFIX}${stamp}-${process.pid}-${tempCounter++}.json`;
          await copyFile(savePath, join(dir, name2), fsConstants.COPYFILE_EXCL);
          preserved = name2;
        }
        const revision = backup.revision;
        const payload = JSON.stringify({ revision, document: backup.document });
        tempPath = join(dir, `.map.restore.${process.pid}.${Date.now()}.${tempCounter++}.tmp`);
        const handle = await open(tempPath, "wx", 384);
        try {
          await handle.writeFile(payload, "utf8");
          await handle.sync();
        } finally {
          await handle.close();
        }
        await rename(tempPath, savePath);
        log2.info("map.restore.accepted", { revision, preserved });
        return { revision, preserved };
      } catch (error) {
        if (tempPath !== null) await rm(tempPath, { force: true }).catch(() => {
        });
        if (error instanceof WorkshopMapError) throw error;
        log2.error("map.restore.rejected", { reason: "write_failed" });
        throw new WorkshopMapError("write_failed", "\u5730\u56FE\u6062\u590D\u5931\u8D25");
      }
    };
    const result = chain.then(run);
    chain = result.then(
      () => void 0,
      () => void 0
    );
    return result;
  }
  return { load, save, restoreBackup, backupAvailable, dir, savePath, prevPath, maxBytes };
}

// plugins/dsh-petit-workshop/src/host/static-assets.js
import { readFile as readFile2, realpath } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
var MIME_TYPES = {
  html: "text/html; charset=utf-8",
  htm: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json; charset=utf-8",
  map: "application/json; charset=utf-8",
  wasm: "application/wasm",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
  otf: "font/otf",
  bin: "application/octet-stream",
  glb: "model/gltf-binary",
  gltf: "model/gltf+json",
  txt: "text/plain; charset=utf-8",
  xml: "application/xml",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  mp4: "video/mp4",
  webm: "video/webm"
};
var NOT_FOUND_TEXT = "\u672A\u627E\u5230\u9875\u9762\u8D44\u6E90";
function mimeTypeFor(relPath) {
  const name2 = relPath.split("/").pop() ?? "";
  const dot = name2.lastIndexOf(".");
  if (dot < 0) return "application/octet-stream";
  return MIME_TYPES[name2.slice(dot + 1).toLowerCase()] ?? "application/octet-stream";
}
function isHashed(relPath) {
  const name2 = relPath.split("/").pop() ?? "";
  return /[-.][A-Za-z0-9_-]{8,}\.[A-Za-z0-9]+$/.test(name2);
}
function baseSecurityHeaders(extra = {}) {
  return {
    "Content-Security-Policy": PAGE_CSP,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-cache",
    ...extra
  };
}
function createStaticAssets({ assetsDir, log: log2 = log }) {
  const base = resolve(assetsDir);
  function resolveRelative(pathname) {
    let rest = pathname.startsWith(ROUTE_PREFIX) ? pathname.slice(ROUTE_PREFIX.length) : pathname;
    if (pathname === ROUTE_PREFIX) rest = "/";
    if (rest === "" || rest === "/") return "index.html";
    if (!rest.startsWith("/")) return null;
    let decoded;
    try {
      decoded = decodeURIComponent(rest.slice(1));
    } catch {
      return null;
    }
    if (decoded === "" || decoded.includes("\0")) return null;
    if (decoded.split(/[\\/]/).some((part) => part === "..")) return null;
    return decoded;
  }
  function send(req, res, status, body, headers) {
    res.statusCode = status;
    const buffer = body === null ? null : Buffer.isBuffer(body) ? body : Buffer.from(body, "utf8");
    for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
    if (buffer !== null) res.setHeader("Content-Length", String(buffer.length));
    if (req.method === "HEAD" || buffer === null) res.end();
    else res.end(buffer);
    return buffer ? buffer.length : 0;
  }
  async function serve(req, res, pathname) {
    const fail = (status, text, source = "missing") => {
      const bytes2 = send(req, res, status, text, {
        ...baseSecurityHeaders(),
        "Content-Type": "text/plain; charset=utf-8"
      });
      log2.warn("routes.static.serve", { path: pathname, status, bytes: bytes2, source });
    };
    const relPath = resolveRelative(pathname);
    if (relPath === null) {
      fail(404, NOT_FOUND_TEXT);
      return;
    }
    const target = resolve(base, relPath);
    const rel = relative(base, target);
    if (rel === "" || rel.startsWith("..") || isAbsolute(rel)) {
      fail(404, NOT_FOUND_TEXT);
      return;
    }
    let baseReal;
    try {
      baseReal = await realpath(base);
    } catch {
      fail(503, MESSAGES.missingAssets);
      return;
    }
    let bytes;
    try {
      const targetReal = await realpath(target);
      if (targetReal !== baseReal && !targetReal.startsWith(baseReal + sep)) {
        fail(404, NOT_FOUND_TEXT);
        return;
      }
      bytes = await readFile2(targetReal);
    } catch {
      const status = relPath === "index.html" ? 503 : 404;
      fail(status, status === 503 ? MESSAGES.missingAssets : NOT_FOUND_TEXT);
      return;
    }
    const isIndex = relPath === "index.html";
    const headers = baseSecurityHeaders({
      "Content-Type": mimeTypeFor(relPath),
      "Cache-Control": isIndex ? "no-cache" : isHashed(relPath) ? "public, max-age=31536000, immutable" : "no-cache"
    });
    const written = send(req, res, 200, bytes, headers);
    log2.info("routes.static.serve", {
      path: pathname,
      status: 200,
      bytes: written,
      source: isIndex ? "index" : "asset"
    });
  }
  return { assetsDir: base, serve };
}

// plugins/dsh-petit-workshop/src/host/routes.js
var MAX_MAP_BODY_BYTES = MAX_MAP_BYTES + MAX_JSON_BODY_BYTES;
function sendJson(res, status, body) {
  const payload = Buffer.from(JSON.stringify(body), "utf8");
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Content-Length", String(payload.length));
  res.end(payload);
}
function readJson(req, limit, invalidStatus = 400) {
  return new Promise((resolve2) => {
    let size = 0;
    let done = false;
    const chunks = [];
    function finish(result) {
      if (done) return;
      done = true;
      req.off("data", onData);
      req.off("end", onEnd);
      req.off("error", onError);
      req.off("aborted", onAborted);
      req.off("close", onClose);
      resolve2(result);
    }
    function onData(chunk) {
      if (done) return;
      size += chunk.length;
      if (size > limit) {
        finish({ ok: false, status: 413, error: "too_large" });
        req.resume();
        return;
      }
      chunks.push(chunk);
    }
    function onEnd() {
      if (done) return;
      const text = Buffer.concat(chunks).toString("utf8");
      if (text.trim() === "") {
        finish({ ok: true, value: {} });
        return;
      }
      try {
        const value = JSON.parse(text);
        if (value === null || typeof value !== "object" || Array.isArray(value)) {
          finish({ ok: false, status: invalidStatus, error: "invalid" });
          return;
        }
        finish({ ok: true, value });
      } catch {
        finish({ ok: false, status: invalidStatus, error: "invalid" });
      }
    }
    function onError() {
      finish({ ok: false, status: 400, error: "invalid" });
    }
    function onAborted() {
      finish({ ok: false, status: 400, error: "invalid", aborted: true });
    }
    function onClose() {
      if (!req.complete) onAborted();
    }
    req.on("data", onData);
    req.on("end", onEnd);
    req.on("error", onError);
    req.on("aborted", onAborted);
    req.on("close", onClose);
  });
}
function pollWithAbort(req, res, run) {
  const controller = new AbortController();
  const abort = () => {
    if (!controller.signal.aborted) controller.abort();
  };
  const onClose = () => {
    if (!res.writableEnded) abort();
  };
  req.on("aborted", abort);
  res.on("close", onClose);
  const cleanup = () => {
    req.off("aborted", abort);
    res.off("close", onClose);
  };
  return Promise.resolve().then(() => run(controller.signal)).then(
    (result) => {
      cleanup();
      if (result?.aborted || controller.signal.aborted || res.destroyed || res.writableEnded) {
        return;
      }
      if (result && typeof result.status === "number" && "body" in result) {
        sendJson(res, result.status, result.body);
      } else {
        sendJson(res, 200, result);
      }
    },
    (error) => {
      cleanup();
      throw error;
    }
  );
}
function sessionOf(value) {
  return typeof value === "string" ? value.trim() : "";
}
function sendBridgeResult(res, result) {
  sendJson(res, result.status, result.body);
}
function createWorkshopRoutes({ bridge, mapStore, assetsDir, log: log2 = log }) {
  const staticAssets = createStaticAssets({ assetsDir, log: log2 });
  return async function handler(req, res) {
    let safePath = "";
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      const pathname = url.pathname;
      safePath = pathname;
      if (!pathname.startsWith(ROUTE_PREFIX)) {
        sendJson(res, 404, { error: "not_found" });
        return;
      }
      const sub = pathname.slice(ROUTE_PREFIX.length);
      const method = (req.method ?? "GET").toUpperCase();
      if (sub === "" || sub === "/" || !sub.startsWith("/api/")) {
        if (method !== "GET" && method !== "HEAD") {
          sendJson(res, 405, { error: "method_not_allowed" });
          return;
        }
        await staticAssets.serve(req, res, pathname);
        return;
      }
      if (sub === "/api/client/entry") {
        if (method !== "GET") return sendJson(res, 405, { error: "method_not_allowed" });
        const session = sessionOf(url.searchParams.get("session"));
        if (!session) return sendJson(res, 400, { error: "missing_session" });
        const { url: pageUrl } = bridge.issueEntry(session);
        return sendJson(res, 200, { url: pageUrl });
      }
      if (sub === "/api/client/poll") {
        if (method !== "GET") return sendJson(res, 405, { error: "method_not_allowed" });
        const session = sessionOf(url.searchParams.get("session"));
        if (!session) return sendJson(res, 400, { error: "missing_session" });
        return await pollWithAbort(
          req,
          res,
          (signal) => bridge.clientPoll(session, url.searchParams.get("wait") ?? void 0, signal)
        );
      }
      if (sub === "/api/page/connect") {
        if (method !== "POST") return sendJson(res, 405, { error: "method_not_allowed" });
        const parsed = await readJson(req, MAX_JSON_BODY_BYTES);
        if (!parsed.ok) {
          if (parsed.aborted) return;
          return sendJson(res, parsed.status, { error: parsed.error });
        }
        return sendBridgeResult(res, bridge.pageConnect(parsed.value));
      }
      if (sub === "/api/page/poll") {
        if (method !== "GET") return sendJson(res, 405, { error: "method_not_allowed" });
        return await pollWithAbort(
          req,
          res,
          (signal) => bridge.pagePoll(
            url.searchParams.get("session") ?? "",
            url.searchParams.get("token") ?? "",
            url.searchParams.get("wait") ?? void 0,
            signal
          )
        );
      }
      if (sub === "/api/page/result") {
        if (method !== "POST") return sendJson(res, 405, { error: "method_not_allowed" });
        const parsed = await readJson(req, MAX_MAP_BODY_BYTES);
        if (!parsed.ok) {
          if (parsed.aborted) return;
          return sendJson(res, parsed.status, { error: parsed.error });
        }
        return sendBridgeResult(res, bridge.pageResult(parsed.value));
      }
      if (sub === "/api/page/disconnect") {
        if (method !== "POST") return sendJson(res, 405, { error: "method_not_allowed" });
        const parsed = await readJson(req, MAX_JSON_BODY_BYTES);
        if (!parsed.ok) {
          if (parsed.aborted) return;
          return sendJson(res, parsed.status, { error: parsed.error });
        }
        return sendBridgeResult(res, bridge.pageDisconnect(parsed.value));
      }
      if (sub === "/api/page/map/restore") {
        if (method !== "POST") return sendJson(res, 405, { error: "method_not_allowed" });
        const parsed = await readJson(req, MAX_JSON_BODY_BYTES);
        if (!parsed.ok) {
          if (parsed.aborted) return;
          return sendJson(res, parsed.status, { error: parsed.error });
        }
        const auth = bridge.pageAuth(sessionOf(parsed.value.session), parsed.value.token);
        if (!auth.ok) return sendJson(res, 401, { error: auth.error });
        try {
          const restored = await mapStore.restoreBackup();
          return sendJson(res, 200, { ok: true, revision: restored.revision });
        } catch (error) {
          if (error instanceof WorkshopMapError) {
            if (error.code === "no_backup") return sendJson(res, 404, { error: "no_backup" });
            if (error.code === "read_failed") return sendJson(res, 500, { error: "read_failed" });
          }
          return sendJson(res, 500, { error: "restore_failed" });
        }
      }
      if (sub === "/api/page/map") {
        if (method !== "GET" && method !== "POST") {
          return sendJson(res, 405, { error: "method_not_allowed" });
        }
        if (method === "GET") {
          const auth2 = bridge.pageAuth(
            url.searchParams.get("session") ?? "",
            url.searchParams.get("token") ?? ""
          );
          if (!auth2.ok) return sendJson(res, 401, { error: auth2.error });
          try {
            const { document, revision } = await mapStore.load();
            return sendJson(res, 200, { revision, document });
          } catch (error) {
            if (error instanceof WorkshopMapError && error.code === "corrupt") {
              const backupAvailable = await mapStore.backupAvailable();
              return sendJson(res, 422, { error: "corrupt", backupAvailable });
            }
            return sendJson(res, 500, { error: "read_failed" });
          }
        }
        const parsed = await readJson(req, MAX_MAP_BODY_BYTES, 422);
        if (!parsed.ok) {
          if (parsed.aborted) return;
          if (parsed.status === 413) {
            log2.warn("map.save.rejected", {
              reason: "too_large",
              expectedRevision: null,
              currentRevision: null
            });
          }
          return sendJson(res, parsed.status, { error: parsed.error });
        }
        const body = parsed.value;
        const auth = bridge.pageAuth(sessionOf(body.session), body.token);
        if (!auth.ok) return sendJson(res, 401, { error: auth.error });
        try {
          const saved = await mapStore.save({
            expectedRevision: body.expectedRevision,
            document: body.document
          });
          return sendJson(res, 200, { ok: true, revision: saved.revision });
        } catch (error) {
          if (error instanceof WorkshopMapError) {
            if (error.code === "conflict") {
              return sendJson(res, 409, { error: "conflict", currentRevision: error.currentRevision });
            }
            if (error.code === "too_large") return sendJson(res, 413, { error: "too_large" });
            if (error.code === "invalid") return sendJson(res, 422, { error: "invalid" });
          }
          return sendJson(res, 500, { error: "write_failed" });
        }
      }
      return sendJson(res, 404, { error: "not_found" });
    } catch (error) {
      log2.error("routes.error", {
        path: safePath,
        message: error instanceof Error ? error.message : String(error)
      });
      if (!res.headersSent && !res.destroyed && !res.writableEnded) sendJson(res, 500, { error: "internal" });
      else if (!res.writableEnded) res.end();
    }
  };
}

// plugins/dsh-petit-workshop/src/host/tools.js
var COMMON_NOTES = "\u5148\u8BFB planet_workshop_guide \u7684 script/rules\uFF1B\u5DE5\u574A\u9875\u9762\u7531 DSH \u81EA\u52A8\u6253\u5F00\uFF1B\u9875\u9762\u5FC5\u987B\u4FDD\u6301\u6253\u5F00\uFF1B\u811A\u672C\u5931\u8D25\u4F1A\u81EA\u52A8\u56DE\u6EDA\uFF1B\u4E0D\u8981\u8C03\u7528\u547D\u4EE4/\u5E94\u7528\u52A8\u4F5C\uFF1B\u4E0D\u8981\u7ED1\u5B9A\u8D26\u53F7\u3002";
function sessionOf2(exec) {
  const id = exec?.agent?.id;
  return typeof id === "string" && id.trim() !== "" ? id : "";
}
function textOutput(value) {
  return String(value ?? "");
}
function errorResult(error) {
  if (error instanceof BridgeError) return error.message;
  return MESSAGES.internal;
}
function errorCodeOf(error) {
  if (error instanceof BridgeError) return error.code;
  return "internal";
}
function createWorkshopTools({ bridge, log: log2 = log }) {
  const runScript = {
    name: RUN_SCRIPT_TOOL,
    description: `\u5728\u300A\u661F\u5E03\u8C37\u5730\u300B\u5DE5\u574A\u9875\u9762\u7684\u5730\u56FE\u7F16\u8F91\u5668\u4E2D\u6267\u884C\u4E00\u6BB5\u64CD\u4F5C\u811A\u672C\uFF08\u5199\u5165/\u4FEE\u6539\u5730\u56FE\u7B49\uFF09\u3002${COMMON_NOTES} \u5DE5\u5177\u4F1A\u6253\u5F00\u6216\u805A\u7126\u5DE5\u574A\u9875\u9762\u5E76\u7B49\u5F85\u811A\u672C\u8FD4\u56DE\u6587\u672C\u7ED3\u679C\u3002`,
    parameters: {
      type: "object",
      properties: {
        code: {
          type: "string",
          description: "\u8981\u6267\u884C\u7684\u5DE5\u574A\u811A\u672C\u4EE3\u7801\uFF1B\u5931\u8D25\u4F1A\u81EA\u52A8\u56DE\u6EDA\uFF0C\u4E0D\u8981\u5305\u542B\u547D\u4EE4\u6216\u5E94\u7528\u52A8\u4F5C\u3002\u5148\u9605\u8BFB planet_workshop_guide \u7684 script/rules \u4E86\u89E3\u8BED\u6CD5\u4E0E\u89C4\u5219\u3002"
        }
      },
      required: ["code"],
      additionalProperties: false
    },
    output: {
      schema: { type: "string" },
      render: (_args, value) => [{ type: "text", text: textOutput(value) }]
    },
    async execute(args, exec) {
      const startedAt = Date.now();
      const sessionId = sessionOf2(exec);
      const code = args?.code;
      const codeLength = typeof code === "string" ? code.length : 0;
      if (!sessionId) {
        log2.warn("tool.workshop.run_script", {
          sessionId: "",
          codeLength,
          outcome: "invalid",
          durationMs: 0,
          errorCode: "no_session"
        });
        return MESSAGES.invalidSession;
      }
      if (typeof code !== "string" || code.trim() === "") {
        log2.warn("tool.workshop.run_script", {
          sessionId,
          codeLength,
          outcome: "invalid",
          durationMs: Date.now() - startedAt,
          errorCode: "invalid_code"
        });
        return MESSAGES.invalidCode;
      }
      try {
        const result = await bridge.runScript(sessionId, code);
        log2.info("tool.workshop.run_script", {
          sessionId,
          codeLength,
          outcome: "ok",
          durationMs: Date.now() - startedAt,
          errorCode: ""
        });
        return textOutput(result);
      } catch (error) {
        const errorCode = errorCodeOf(error);
        log2.warn("tool.workshop.run_script", {
          sessionId,
          codeLength,
          outcome: "error",
          durationMs: Date.now() - startedAt,
          errorCode
        });
        return errorResult(error);
      }
    }
  };
  const guide = {
    name: GUIDE_TOOL,
    description: `\u8BFB\u53D6\u300A\u661F\u5E03\u8C37\u5730\u300B\u5DE5\u574A\u6307\u5357\u7684\u6307\u5B9A\u7AE0\u8282\uFF08script\u3001rules\u3001traits\u3001catalog\u3001skills\u3001tools\u3001capabilities\uFF09\u3002${COMMON_NOTES} \u8FD4\u56DE\u6307\u5357\u6587\u672C\u3002`,
    parameters: {
      type: "object",
      properties: {
        section: {
          type: "string",
          enum: GUIDE_SECTIONS,
          description: "\u8981\u8BFB\u53D6\u7684\u6307\u5357\u7AE0\u8282\uFF1B\u5F00\u59CB\u5199\u811A\u672C\u524D\u5148\u8BFB script \u548C rules\u3002"
        }
      },
      required: ["section"],
      additionalProperties: false
    },
    output: {
      schema: { type: "string" },
      render: (_args, value) => [{ type: "text", text: textOutput(value) }]
    },
    async execute(args, exec) {
      const sessionId = sessionOf2(exec);
      const section = typeof args?.section === "string" ? args.section : "";
      if (!sessionId) {
        log2.warn("tool.workshop.guide", {
          sessionId: "",
          section,
          outcome: "invalid",
          chars: 0
        });
        return MESSAGES.invalidSession;
      }
      if (!GUIDE_SECTIONS.includes(section)) {
        log2.warn("tool.workshop.guide", {
          sessionId,
          section,
          outcome: "invalid",
          chars: 0
        });
        return MESSAGES.invalidSection;
      }
      try {
        const text = await bridge.guide(sessionId, section);
        const result = textOutput(text);
        log2.info("tool.workshop.guide", {
          sessionId,
          section,
          outcome: "ok",
          chars: result.length
        });
        return result;
      } catch (error) {
        log2.warn("tool.workshop.guide", {
          sessionId,
          section,
          outcome: "error",
          chars: 0
        });
        return errorResult(error);
      }
    }
  };
  return [runScript, guide];
}
function registerWorkshopTools(ctx, { bridge, log: log2 = log }) {
  const tools = createWorkshopTools({ bridge, log: log2 });
  const names = tools.map((tool) => tool.name);
  const disposers = tools.map((tool) => ctx.tools.register(tool));
  log2.info("tools.register", { count: tools.length, names: names.join(",") });
  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    for (let index = disposers.length - 1; index >= 0; index -= 1) {
      try {
        const dispose = disposers[index];
        if (typeof dispose === "function") dispose();
      } catch (error) {
        log2.warn("tools.dispose.failed", {
          name: names[index] ?? "",
          message: error instanceof Error ? error.message : String(error)
        });
      }
    }
    log2.info("tools.dispose", { names: names.join(",") });
  };
}

// plugins/dsh-petit-workshop/src/host/index.js
var name = PLUGIN_ID;
var inject = ["webServer", "tools"];
function registerSessionDisposed(ctx, bridge) {
  return ctx.on("session/disposed", (session) => {
    const sessionId = typeof session?.id === "string" ? session.id : "";
    if (sessionId !== "") bridge.endSession(sessionId);
  });
}
function resolveStoreDir(env = process.env) {
  const configured = typeof env.DSH_HOME === "string" ? env.DSH_HOME.trim() : "";
  const home = configured !== "" ? configured : join2(homedir(), ".dsh");
  return join2(home, "petit_workshop");
}
function resolveAssetsDir() {
  const here = fileURLToPath(new URL(".", import.meta.url));
  const packageRoot = here.endsWith(`${sep2}lib${sep2}`) ? join2(here, "..") : join2(here, "..", "..");
  return join2(packageRoot, "assets", "page");
}
function apply(ctx) {
  const mapStore = createWorkshopMapStore({ dir: resolveStoreDir() });
  const bridge = createWorkshopBridge({ mapStore, pageVersion: PLUGIN_VERSION });
  const routes = createWorkshopRoutes({ bridge, mapStore, assetsDir: resolveAssetsDir() });
  ctx.effect(() => () => bridge.close(), "petit-workshop: bridge");
  ctx.effect(
    () => ctx.webServer.register({ kind: "prefix", path: ROUTE_PREFIX, handler: routes }),
    "petit-workshop: routes"
  );
  ctx.effect(() => registerWorkshopTools(ctx, { bridge }), "petit-workshop: tools");
  ctx.effect(
    () => registerSessionDisposed(ctx, bridge),
    "petit-workshop: session disposed"
  );
}
export {
  apply,
  inject,
  name,
  registerSessionDisposed,
  resolveStoreDir
};
