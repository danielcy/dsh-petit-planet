// src/host/index.js
import { randomUUID } from "node:crypto";

// src/host/constants.js
var PLUGIN_ID = "petit-planet";
var ROUTE_PREFIX = "/petit-planet/api";
var ASSET_PREFIX = "/petit-planet/assets";
var GAME_BIZ = "hyg_cn";
var REGION = "prod_gf_cn";
var TAKUMI = "https://api-takumi.mihoyo.com";
var TAKUMI_RECORD = "https://api-takumi-record.mihoyo.com";
var BBS = "https://bbs-api.miyoushe.com";
var PASSPORT = "https://passport-api.miyoushe.com";
var WEB_APP_ID = "bll8iq97cem8";
var RECORD_DS_SALT = "xV8v4Qu54lUKrEYFZkJhB8cuOh9Asafs";
var CARD_DS_SALT = "7a047e46eadd8693f09513e55bdf6bd8";
var APP_VERSION = "2.118.1";
var HYG_API = `${TAKUMI}/event/game_record_hyg/api/hyg`;
var ROLE_BASIC_URL = `${HYG_API}/role/basicInfo`;
var ARCHIVE_INDEX_URL = `${HYG_API}/index`;
var NPC_BASIC_URL = `${HYG_API}/npc/basic`;
var GAME_ROLES_URL = `${TAKUMI}/binding/api/getUserGameRolesByCookie`;
var RECORD_CARD_URL = `${TAKUMI_RECORD}/game_record/app/card/wapi/getGameRecordCard`;
var RECORD_CARD_FALLBACK_URL = `${TAKUMI_RECORD}/game_record/card/wapi/getGameRecordCard`;
var USER_FULL_INFO_URL = `${BBS}/user/wapi/getUserFullInfo`;
var QR_CREATE_URL = `${PASSPORT}/account/ma-cn-passport/web/createQRLogin`;
var QR_QUERY_URL = `${PASSPORT}/account/ma-cn-passport/web/queryQRLoginStatus`;
var REQUEST_TIMEOUT_MS = 1e4;
var QR_TTL_SECONDS = 180;

// src/host/log.js
var PREFIX = "[petit-planet]";
function emit(level, event, fields) {
  const parts = [`${PREFIX} ${level}`, `event=${event}`];
  for (const [key, value] of Object.entries(fields ?? {})) {
    if (value === void 0) continue;
    const text = typeof value === "object" ? JSON.stringify(value) : String(value);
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
  error: (event, fields) => emit("error", event, fields)
};

// src/host/routes.js
import { readFile as readFile2 } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath as fileURLToPath2 } from "node:url";

// src/host/cookie.js
var ALIASES = {
  ltuid: ["ltuid_v2", "ltuid", "account_id", "account_id_v2"],
  ltoken: ["ltoken_v2", "ltoken"],
  cookieToken: ["cookie_token_v2", "cookie_token"],
  mid: ["mid", "mid_v2"],
  stuid: ["stuid"]
};
function parseCookie(raw) {
  const jar = {};
  for (const piece of String(raw ?? "").split(";")) {
    const index = piece.indexOf("=");
    if (index <= 0) continue;
    const name2 = piece.slice(0, index).trim();
    const value = piece.slice(index + 1).trim();
    if (name2 && value) jar[name2] = value;
  }
  return jar;
}
function pick(jar, names) {
  for (const name2 of names) {
    const value = jar[name2];
    if (value) return value;
  }
  return void 0;
}
function cookieFields(jar) {
  const ltuid = pick(jar, ALIASES.ltuid);
  const ltoken = pick(jar, ALIASES.ltoken);
  return {
    ltuid,
    ltoken,
    cookieToken: pick(jar, ALIASES.cookieToken),
    mid: pick(jar, ALIASES.mid),
    stuid: pick(jar, ALIASES.stuid)
  };
}
function formatCookie(fields) {
  const parts = [];
  if (fields.ltuid) {
    parts.push(`ltuid_v2=${fields.ltuid}`, `ltuid=${fields.ltuid}`, `account_id=${fields.ltuid}`);
  }
  if (fields.ltoken) parts.push(`ltoken_v2=${fields.ltoken}`, `ltoken=${fields.ltoken}`);
  if (fields.cookieToken) parts.push(`cookie_token_v2=${fields.cookieToken}`, `cookie_token=${fields.cookieToken}`);
  if (fields.mid) parts.push(`mid=${fields.mid}`);
  return parts.join("; ");
}

// src/host/errors.js
var MiyousheError = class extends Error {
  /**
   * @param {MiyousheErrorKind} kind
   * @param {string} message
   * @param {{retcode?: number, status?: number, cause?: unknown}} [detail]
   */
  constructor(kind, message, detail = {}) {
    super(message);
    this.name = "MiyousheError";
    this.kind = kind;
    this.retcode = detail.retcode;
    this.status = detail.status;
    this.cause = detail.cause;
  }
  /** The shape sent to the client; never contains the cookie. */
  toJSON() {
    return {
      kind: this.kind,
      message: this.message,
      retcode: this.retcode ?? null,
      status: this.status ?? null
    };
  }
};
function errorFromRetcode(retcode, message) {
  if (retcode === -100 || retcode === 10001) {
    return new MiyousheError("auth", "\u767B\u5F55\u5DF2\u5931\u6548\uFF0C\u8BF7\u91CD\u65B0\u7ED1\u5B9A", { retcode });
  }
  return new MiyousheError("server", message || `\u7C73\u6E38\u793E\u8FD4\u56DE\u9519\u8BEF ${retcode}`, { retcode });
}

// src/host/miyoushe.js
import { createHash } from "node:crypto";

// src/host/http.js
async function requestJson(url, options = {}) {
  const {
    method = "GET",
    headers = {},
    body,
    timeoutMs = REQUEST_TIMEOUT_MS,
    fetchImpl = globalThis.fetch
  } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  try {
    response = await fetchImpl(url, {
      method,
      headers,
      body: body === void 0 ? void 0 : JSON.stringify(body),
      signal: controller.signal,
      redirect: "manual"
    });
  } catch (cause) {
    const timedOut = cause?.name === "AbortError";
    throw new MiyousheError("network", timedOut ? "\u8BF7\u6C42\u7C73\u6E38\u793E\u8D85\u65F6" : "\u65E0\u6CD5\u8FDE\u63A5\u7C73\u6E38\u793E", {
      cause
    });
  } finally {
    clearTimeout(timer);
  }
  const text = await response.text();
  let json;
  try {
    json = text === "" ? null : JSON.parse(text);
  } catch (cause) {
    throw new MiyousheError("server", "\u7C73\u6E38\u793E\u8FD4\u56DE\u4E86\u65E0\u6CD5\u89E3\u6790\u7684\u54CD\u5E94", {
      status: response.status,
      cause
    });
  }
  return { status: response.status, headers: response.headers, json };
}

// src/host/miyoushe.js
var DS_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
function signDs(salt, seconds = Math.floor(Date.now() / 1e3)) {
  let nonce = "";
  for (let i = 0; i < 6; i += 1) {
    nonce += DS_ALPHABET[Math.floor(Math.random() * DS_ALPHABET.length)];
  }
  const check = createHash("md5").update(`salt=${salt}&t=${seconds}&r=${nonce}`).digest("hex");
  return `${seconds},${nonce},${check}`;
}
var COMMON_HEADERS = {
  accept: "application/json",
  "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
};
function asNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : void 0;
}
function createMiyousheClient(options) {
  const { cookie, deviceId = "petit-planet", fetchImpl = globalThis.fetch, log: log2 = log } = options;
  async function get(url, extra = {}) {
    const headers = {
      ...COMMON_HEADERS,
      cookie,
      "x-rpc-app_version": APP_VERSION,
      "x-rpc-client_type": "2",
      "x-rpc-device_id": deviceId,
      ...extra.headers
    };
    if (extra.dsSalt) headers.DS = signDs(extra.dsSalt);
    const { status, json } = await requestJson(url, { headers, fetchImpl });
    if (!json || typeof json !== "object") {
      throw new MiyousheError("server", "\u7C73\u6E38\u793E\u8FD4\u56DE\u4E86\u65E0\u6CD5\u89E3\u6790\u7684\u5185\u5BB9", { status });
    }
    if (json.retcode !== 0) {
      throw errorFromRetcode(json.retcode, json.message);
    }
    return json.data ?? {};
  }
  return {
    /** @returns {Promise<Array<{uid:string,nickname?:string,region:string,regionName?:string,level?:number,isChosen:boolean}>>} */
    async getGameRoles() {
      const url = `${GAME_ROLES_URL}?game_biz=${encodeURIComponent(GAME_BIZ)}`;
      const data = await get(url);
      const list = Array.isArray(data.list) ? data.list : [];
      log2.info("roles.loaded", { count: list.length });
      return list.map((item) => ({
        uid: String(item.game_uid ?? ""),
        nickname: item.nickname,
        region: String(item.region ?? REGION),
        regionName: item.region_name,
        level: asNumber(item.level),
        isChosen: Boolean(item.is_chosen)
      })).filter((role) => role.uid !== "");
    },
    /** @param {string} uid */
    async getRoleProfile(uid) {
      const url = `${ROLE_BASIC_URL}?uid=${encodeURIComponent(uid)}&region=${encodeURIComponent(REGION)}`;
      const data = await get(url, { dsSalt: RECORD_DS_SALT });
      return {
        nickname: data.nickname,
        galaxyName: data.galaxy_name,
        planetName: typeof data.main_land_name === "string" ? data.main_land_name : void 0,
        avatarUrl: typeof data.avatar === "string" && data.avatar !== "" ? data.avatar : void 0,
        isOnline: typeof data.is_online === "boolean" ? data.is_online : void 0,
        treeLevel: asNumber(data.planet_tree_level),
        loginDays: asNumber(data.cumulative_login_days)
      };
    },
    /** @param {string} uid */
    async getArchiveIndex(uid) {
      const url = `${ARCHIVE_INDEX_URL}?uid=${encodeURIComponent(uid)}&region=${encodeURIComponent(REGION)}`;
      const data = await get(url, { dsSalt: RECORD_DS_SALT });
      const npcs = Array.isArray(data.npc_list) ? data.npc_list : [];
      const codex = data.codex ?? {};
      const progress = codex.total_progress ?? {};
      const categories = Array.isArray(codex.list) ? codex.list : [];
      return {
        npcs: npcs.map((item) => ({ id: String(item.npc_id ?? item.id ?? ""), name: item.npc_name ?? item.name })),
        codex: {
          score: asNumber(codex.codex_score),
          cur: asNumber(progress.cur),
          total: asNumber(progress.total),
          percent: asNumber(progress.percent),
          categories: categories.map((item) => ({
            name: String(item.name ?? ""),
            cur: asNumber(item.cur),
            total: asNumber(item.total)
          }))
        }
      };
    },
    /** @param {string} uid */
    async getResidents(uid) {
      const url = `${NPC_BASIC_URL}?uid=${encodeURIComponent(uid)}&region=${encodeURIComponent(REGION)}`;
      const data = await get(url, { dsSalt: RECORD_DS_SALT });
      const list = Array.isArray(data.nap_list) ? data.nap_list : [];
      log2.info("residents.loaded", { count: list.length });
      return list.map((item) => ({
        id: String(item.id ?? ""),
        name: typeof item.name_mi18n === "string" && item.name_mi18n !== "" ? item.name_mi18n : void 0,
        level: asNumber(item.favor_level),
        icon: typeof item.icon === "string" && item.icon !== "" ? item.icon : void 0
      })).filter((item) => item.id !== "" || item.name !== void 0);
    },
    /** @param {string} mysUid @param {string} [roleId] */
    async getRecordCard(mysUid, roleId) {
      const pick2 = (data) => {
        const cards = Array.isArray(data.list) ? data.list : [];
        return cards.find((item) => Number(item.game_id) === 10 && String(item.game_role_id) === String(roleId)) ?? cards.find((item) => Number(item.game_id) === 10) ?? null;
      };
      const request = (url) => get(url, {
        dsSalt: CARD_DS_SALT,
        headers: { referer: "https://www.miyoushe.com/", origin: "https://www.miyoushe.com" }
      });
      let card = pick2(await request(`${RECORD_CARD_URL}?uid=${encodeURIComponent(mysUid)}`).catch(() => ({ list: [] })));
      if (card === null) {
        card = pick2(await request(`${RECORD_CARD_FALLBACK_URL}?uid=${encodeURIComponent(mysUid)}`).catch(() => ({ list: [] })));
      }
      if (card === null) return null;
      const stats = Array.isArray(card.data) ? card.data : [];
      return {
        roleId: card.game_role_id ? String(card.game_role_id) : void 0,
        level: asNumber(card.level),
        isPublic: Boolean(card.is_public),
        stats: stats.map((item) => ({ label: String(item.name ?? ""), value: String(item.value ?? "") }))
      };
    },
    /** @param {string} mysUid */
    async getUserProfile(mysUid) {
      const url = `${USER_FULL_INFO_URL}?uid=${encodeURIComponent(mysUid)}`;
      const data = await get(url, {
        headers: {
          referer: "https://www.miyoushe.com/",
          origin: "https://www.miyoushe.com",
          "x-rpc-client_type": "4"
        }
      });
      const user = data.user_info ?? data;
      return { nickname: user.nickname, avatarUrl: user.avatar_url };
    }
  };
}

// src/host/store.js
var BINDING_KEY = `${PLUGIN_ID}/binding`;
function normalizeBinding(payload) {
  if (!payload || typeof payload !== "object") return null;
  const value = (
    /** @type {any} */
    payload
  );
  if (typeof value.ltoken !== "string" || value.ltoken === "") return null;
  if (!value.account || typeof value.account.uid !== "string") return null;
  return {
    accountId: String(value.accountId ?? ""),
    mid: value.mid ? String(value.mid) : void 0,
    ltoken: value.ltoken,
    cookieToken: value.cookieToken ? String(value.cookieToken) : void 0,
    boundAt: typeof value.boundAt === "string" ? value.boundAt : (/* @__PURE__ */ new Date(0)).toISOString(),
    account: {
      uid: String(value.account.uid),
      nickname: value.account.nickname,
      galaxyName: value.account.galaxyName,
      region: value.account.region,
      regionName: value.account.regionName,
      level: value.account.level,
      avatarUrl: value.account.avatarUrl
    }
  };
}
async function readBinding(ctx) {
  const record = await ctx.credentials.readRecord(BINDING_KEY);
  if (!record || record.kind !== "grant") return null;
  return normalizeBinding(record.payload);
}
async function writeBinding(ctx, binding) {
  await ctx.credentials.modifyRecord(BINDING_KEY, () => ({ kind: "grant", payload: binding }));
}
async function clearBinding(ctx) {
  await ctx.credentials.deleteRecord(BINDING_KEY);
}
function publicAccount(binding) {
  if (!binding) return null;
  return { ...binding.account, boundAt: binding.boundAt };
}

// src/host/binding.js
async function bindWithCookie(input) {
  const { ctx, cookie, deviceId, createClient = createMiyousheClient, log: log2 = log } = input;
  const fields = cookieFields(parseCookie(cookie));
  if (!fields.ltuid || !fields.ltoken) {
    log2.warn("bind.rejected", { reason: "missing-ltuid-or-ltoken" });
    throw new MiyousheError("auth", "Cookie \u7F3A\u5C11 ltuid \u6216 ltoken \u5B57\u6BB5");
  }
  const normalized = formatCookie(fields);
  const client = createClient({ cookie: normalized, deviceId, log: log2 });
  log2.info("bind.verify.start", { account: fields.ltuid.slice(-4) });
  const roles = await client.getGameRoles();
  if (roles.length === 0) {
    throw new MiyousheError("empty", "\u8FD9\u4E2A\u7C73\u6E38\u793E\u8D26\u53F7\u4E0B\u6CA1\u6709\u661F\u5E03\u8C37\u5730\u89D2\u8272");
  }
  const role = roles.find((item) => item.isChosen) ?? roles[0];
  const profile = await client.getRoleProfile(role.uid).catch((error) => {
    log2.warn("bind.profile.unavailable", { kind: error?.kind ?? "unknown", uid: role.uid });
    return null;
  });
  const bbsUser = await client.getUserProfile(fields.ltuid).catch((error) => {
    log2.warn("bind.avatar.unavailable", { kind: error?.kind ?? "unknown" });
    return null;
  });
  const binding = {
    accountId: fields.ltuid,
    mid: fields.mid,
    ltoken: fields.ltoken,
    cookieToken: fields.cookieToken,
    boundAt: (/* @__PURE__ */ new Date()).toISOString(),
    account: {
      uid: role.uid,
      nickname: profile?.nickname ?? bbsUser?.nickname ?? role.nickname,
      galaxyName: profile?.galaxyName,
      region: role.region,
      regionName: role.regionName,
      level: role.level,
      avatarUrl: bbsUser?.avatarUrl
    }
  };
  await writeBinding(ctx, binding);
  log2.info("bind.saved", {
    uid: binding.account.uid,
    nickname: binding.account.nickname,
    region: binding.account.region,
    hasAvatar: Boolean(binding.account.avatarUrl)
  });
  return binding;
}

// src/host/catalog.js
import { readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
var DEFAULT_CANDIDATES = ["../../data/catalog.json", "../data/catalog.json"].map(
  (relative) => fileURLToPath(new URL(relative, import.meta.url))
);
function toPath(filePath) {
  return filePath instanceof URL ? fileURLToPath(filePath) : String(filePath);
}
function createCatalogStore({ filePath, log: log2 = log } = {}) {
  const paths = filePath ? [toPath(filePath)] : DEFAULT_CANDIDATES;
  let cached = null;
  let inflight = null;
  async function read() {
    const startedAt = Date.now();
    let failure;
    for (const path of paths) {
      log2.info("catalog.load.start", { path });
      try {
        const [buffer, info] = await Promise.all([readFile(path), stat(path)]);
        const catalog = JSON.parse(buffer.toString("utf8"));
        const bytes = buffer.byteLength;
        const etag = `"pp-catalog-${catalog.version}-${bytes}"`;
        log2.info("catalog.load.done", {
          bytes,
          items: Array.isArray(catalog.items) ? catalog.items.length : 0,
          ms: Date.now() - startedAt
        });
        return { key: `${info.mtimeMs}:${info.size}`, path, catalog, etag };
      } catch (error) {
        failure = error;
        if (error?.code !== "ENOENT") break;
      }
    }
    log2.error("catalog.load.failed", { reason: failure?.message ?? "unknown" });
    throw new MiyousheError("server", "\u56FE\u9274\u6570\u636E\u8BFB\u53D6\u5931\u8D25", { cause: failure });
  }
  async function isFresh() {
    if (!cached) return false;
    try {
      const info = await stat(cached.path);
      return `${info.mtimeMs}:${info.size}` === cached.key;
    } catch {
      return false;
    }
  }
  return {
    async load() {
      if (await isFresh()) return { catalog: cached.catalog, etag: cached.etag };
      if (!inflight) {
        inflight = read().then((entry) => {
          cached = entry;
          return { catalog: entry.catalog, etag: entry.etag };
        }).finally(() => {
          inflight = null;
        });
      }
      return inflight;
    }
  };
}

// src/host/archive.js
function degrade(section, error) {
  if (error instanceof MiyousheError) {
    return { section, kind: error.kind, message: error.message };
  }
  return { section, kind: "server", message: "\u8FD9\u4E00\u90E8\u5206\u6682\u65F6\u65E0\u6CD5\u8BFB\u53D6" };
}
async function loadArchive(client, input) {
  const { uid, mysUid, now, account: bound = {}, log: log2 = log } = input;
  const startedMs = now.getTime();
  log2.info("archive.load.start", { uid, hasMysUid: Boolean(mysUid) });
  const [profileResult, indexResult, residentsResult, cardResult, bbsResult] = await Promise.allSettled([
    client.getRoleProfile(uid),
    client.getArchiveIndex(uid),
    client.getResidents(uid),
    mysUid ? client.getRecordCard(mysUid, uid) : Promise.resolve(null),
    mysUid ? client.getUserProfile(mysUid) : Promise.resolve(null)
  ]);
  const degraded = [];
  const take = (name2, result) => {
    if (result.status === "fulfilled") return result.value;
    const reason = degrade(name2, result.reason);
    degraded.push({ section: name2, kind: reason.kind, message: reason.message });
    log2.warn("archive.section.failed", { section: name2, kind: reason.kind });
    return null;
  };
  const profile = take("profile", profileResult);
  const index = take("index", indexResult);
  const residents = take("residents", residentsResult);
  const card = take("card", cardResult);
  const bbs = take("bbs", bbsResult);
  const archive = {
    fetchedAt: (/* @__PURE__ */ new Date()).toISOString(),
    account: {
      uid,
      nickname: profile?.nickname ?? bound.nickname,
      galaxyName: profile?.galaxyName ?? bound.galaxyName,
      planetName: profile?.planetName,
      isOnline: profile?.isOnline,
      treeLevel: profile?.treeLevel,
      loginDays: profile?.loginDays,
      level: bound.level,
      regionName: bound.regionName,
      avatarUrl: profile?.avatarUrl ?? bbs?.avatarUrl ?? bound.avatarUrl
    },
    companions: {
      count: residents?.length ?? index?.npcs.length,
      items: (residents ?? index?.npcs ?? []).slice(0, 12)
    },
    codex: index?.codex ?? null,
    card,
    degraded
  };
  log2.info("archive.load.complete", {
    ms: Date.now() - startedMs,
    degraded: degraded.map((item) => item.section).join(",") || "none",
    hasCard: Boolean(card),
    companions: archive.companions.count ?? "unknown"
  });
  return archive;
}

// src/host/passport.js
import { createRequire } from "node:module";
var require2 = createRequire(import.meta.url);
var QRCode = require2("qrcode");
function createPassport(options = {}) {
  const { deviceId = "petit-planet", now = Date.now, fetchImpl = globalThis.fetch, log: log2 } = options;
  const sessions = /* @__PURE__ */ new Map();
  const headers = {
    "x-rpc-app_id": WEB_APP_ID,
    "x-rpc-device_id": deviceId,
    "content-type": "application/json",
    accept: "application/json",
    "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
  };
  return {
    async createQrLogin() {
      const { status, json } = await requestJson(QR_CREATE_URL, {
        method: "POST",
        headers,
        body: {},
        fetchImpl
      });
      if (status < 200 || status >= 300 || !json || json.retcode !== 0 || !json.data?.ticket) {
        throw new MiyousheError("server", json?.message ?? "\u65E0\u6CD5\u521B\u5EFA\u7C73\u6E38\u793E\u767B\u5F55\u4E8C\u7EF4\u7801", {
          retcode: json?.retcode,
          status
        });
      }
      const ticket = String(json.data.ticket);
      const qrUrl = String(json.data.url ?? "");
      const expire = Number(new URL(qrUrl, "https://user.mihoyo.com").searchParams.get("expire"));
      const expiresMs = Number.isFinite(expire) && expire > 0 ? expire * 1e3 : now() + QR_TTL_SECONDS * 1e3;
      sessions.set(ticket, { createdMs: now(), expiresMs, qrUrl });
      const qrDataUrl = await QRCode.toDataURL(qrUrl || ticket, {
        margin: 1,
        width: 360,
        color: { dark: "#12233C", light: "#FBF3E2" }
      });
      log2?.info("qr.created", { ticket: ticket.slice(0, 8), ttlSec: Math.round((expiresMs - now()) / 1e3) });
      return { ticket, qrUrl, qrDataUrl, expiresAt: new Date(expiresMs).toISOString() };
    },
    async pollQrLogin(ticket) {
      const session = sessions.get(ticket);
      if (!ticket || !session) {
        return { state: "expired", message: "\u4E8C\u7EF4\u7801\u5DF2\u5931\u6548\uFF0C\u8BF7\u5237\u65B0" };
      }
      if (now() > session.expiresMs) {
        sessions.delete(ticket);
        log2?.info("qr.expired", { ticket: ticket.slice(0, 8) });
        return { state: "expired", message: "\u4E8C\u7EF4\u7801\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u5237\u65B0" };
      }
      let response;
      try {
        response = await requestJson(QR_QUERY_URL, {
          method: "POST",
          headers,
          body: { ticket, app_id: WEB_APP_ID },
          fetchImpl
        });
      } catch (cause) {
        log2?.warn("qr.poll.failed", { ticket: ticket.slice(0, 8), reason: cause?.message ?? "unknown" });
        return { state: "pending" };
      }
      const { status, headers: responseHeaders, json } = response;
      if (status === 429) return { state: "error", message: "\u8BF7\u6C42\u8FC7\u4E8E\u9891\u7E41\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5" };
      if (!json || json.retcode !== 0 || !json.data) {
        return { state: "pending" };
      }
      const data = json.data;
      const state = String(data.status ?? data.stat ?? data.state ?? "").toLowerCase();
      if (state === "confirmed") {
        const setCookies = typeof responseHeaders.getSetCookie === "function" ? responseHeaders.getSetCookie() : [];
        let cookieHeader = setCookies.map((item) => item.split(";")[0]).join("; ");
        const tokens = Array.isArray(data.tokens) ? data.tokens : [];
        for (const token of tokens) {
          if (token && typeof token.token === "string" && token.token !== "") {
            if (Number(token.token_type) === 2) cookieHeader += `${cookieHeader === "" ? "" : "; "}cookie_token_v2=${token.token}`;
            else cookieHeader += `${cookieHeader === "" ? "" : "; "}ltoken_v2=${token.token}`;
          }
        }
        const mid = data.user_info?.mid;
        if (mid !== void 0 && !/\bmid=/.test(cookieHeader)) cookieHeader += `${cookieHeader === "" ? "" : "; "}mid=${mid}`;
        sessions.delete(ticket);
        if (cookieHeader.includes("ltoken_v2=") || cookieHeader.includes("ltoken=")) {
          log2?.info("qr.confirmed", { ticket: ticket.slice(0, 8), cookieFields: setCookies.length, tokens: tokens.length });
          return { state: "confirmed", cookie: cookieHeader };
        }
        log2?.warn("qr.confirmed.no_cookie", { ticket: ticket.slice(0, 8) });
        return { state: "error", message: "\u5DF2\u786E\u8BA4\uFF0C\u4F46\u6CA1\u6709\u62FF\u5230\u767B\u5F55\u51ED\u8BC1\uFF0C\u8BF7\u91CD\u8BD5\u6216\u6539\u7528 Cookie \u7ED1\u5B9A" };
      }
      if (state === "scanned") return { state: "scanned" };
      return { state: "pending" };
    }
  };
}

// src/host/routes.js
var ASSETS_DIR = join(dirname(fileURLToPath2(import.meta.url)), "..", "..", "assets");
var MIME = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".webp": "image/webp"
};
function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(body);
}
function sendError(res, error) {
  if (error instanceof MiyousheError) {
    sendJson(res, 200, { ok: false, error: error.toJSON() });
    return;
  }
  log.error("route.unexpected", { message: error?.message ?? String(error) });
  sendJson(res, 500, { ok: false, error: { kind: "server", message: "\u63D2\u4EF6\u5185\u90E8\u9519\u8BEF" } });
}
function sendCatalogJson(res, payload, etag) {
  res.statusCode = 200;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("etag", etag);
  res.setHeader("cache-control", "private, max-age=300");
  res.end(JSON.stringify(payload));
}
function etagMatches(req, etag) {
  const header = req.headers?.["if-none-match"];
  if (!header) return false;
  const normalize = (value) => value.trim().replace(/^W\//i, "").replace(/^"(.*)"$/, "$1");
  const target = normalize(etag);
  return String(header).split(",").some((candidate) => candidate.trim() === "*" || normalize(candidate) === target);
}
async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  const text = Buffer.concat(chunks).toString("utf8");
  if (text.trim() === "") return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new MiyousheError("server", "\u8BF7\u6C42\u4F53\u4E0D\u662F\u5408\u6CD5 JSON");
  }
}
function createApiHandler(ctx, runtime) {
  const handlerLog = runtime.log ?? log;
  const passport = runtime.passport ?? createPassport({ deviceId: runtime.deviceId, log });
  const catalogStore = runtime.catalogStore ?? createCatalogStore({ filePath: runtime.catalogFile, log: handlerLog });
  return async function handle(req, res) {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    if (!url.pathname.startsWith(`${ROUTE_PREFIX}/`)) return false;
    const route = url.pathname.slice(ROUTE_PREFIX.length + 1);
    try {
      if (route === "state" && req.method === "GET") {
        const binding = await readBinding(ctx);
        sendJson(res, 200, { ok: true, bound: Boolean(binding), account: publicAccount(binding) });
        return true;
      }
      if (route === "qr/create" && req.method === "POST") {
        const qr = await passport.createQrLogin();
        sendJson(res, 200, { ok: true, ...qr });
        return true;
      }
      if (route === "qr/poll") {
        const ticket = url.searchParams.get("ticket") ?? "";
        const result = await passport.pollQrLogin(ticket);
        if (result.state === "confirmed" && result.cookie) {
          const binding = await bindWithCookie({ ctx, cookie: result.cookie, deviceId: runtime.deviceId });
          sendJson(res, 200, { ok: true, state: "confirmed", account: publicAccount(binding) });
          return true;
        }
        sendJson(res, 200, { ok: true, state: result.state, message: result.message });
        return true;
      }
      if (route === "binding/cookie" && req.method === "POST") {
        const body = await readJsonBody(req);
        const binding = await bindWithCookie({ ctx, cookie: String(body.cookie ?? ""), deviceId: runtime.deviceId });
        sendJson(res, 200, { ok: true, account: publicAccount(binding) });
        return true;
      }
      if (route === "binding/logout" && req.method === "POST") {
        await clearBinding(ctx);
        handlerLog.info("binding.cleared");
        sendJson(res, 200, { ok: true });
        return true;
      }
      if (route === "catalog" && req.method === "GET") {
        const { catalog, etag } = await catalogStore.load();
        if (etagMatches(req, etag)) {
          handlerLog.info("catalog.not_modified", { etag });
          res.statusCode = 304;
          res.setHeader("etag", etag);
          res.setHeader("cache-control", "private, max-age=300");
          res.end();
          return true;
        }
        handlerLog.info("catalog.served", {
          etag,
          items: Array.isArray(catalog?.items) ? catalog.items.length : 0
        });
        sendCatalogJson(res, { ok: true, catalog }, etag);
        return true;
      }
      if (route === "archive" && req.method === "GET") {
        const binding = await readBinding(ctx);
        if (!binding) {
          sendJson(res, 200, { ok: false, error: { kind: "auth", message: "\u5C1A\u672A\u7ED1\u5B9A\u7C73\u6E38\u793E\u8D26\u53F7" } });
          return true;
        }
        const client = createMiyousheClient({
          cookie: formatCookie({
            ltuid: binding.accountId,
            ltoken: binding.ltoken,
            cookieToken: binding.cookieToken,
            mid: binding.mid
          }),
          deviceId: runtime.deviceId,
          log
        });
        const archive = await loadArchive(client, {
          uid: binding.account.uid,
          mysUid: binding.accountId,
          now: /* @__PURE__ */ new Date()
        });
        sendJson(res, 200, { ok: true, archive });
        return true;
      }
      sendJson(res, 404, { ok: false, error: { kind: "server", message: `\u672A\u77E5\u63A5\u53E3 ${route}` } });
      return true;
    } catch (error) {
      sendError(res, error);
      return true;
    }
  };
}
function createAssetHandler(ctx) {
  return async function handle(req, res) {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const name2 = decodeURIComponent(url.pathname.slice(ASSET_PREFIX.length + 1));
    if (!/^[a-zA-Z0-9._-]+$/.test(name2)) {
      res.statusCode = 400;
      res.end("bad asset");
      return;
    }
    try {
      const bytes = await readFile2(join(ASSETS_DIR, name2));
      const dot = name2.lastIndexOf(".");
      res.statusCode = 200;
      res.setHeader("content-type", MIME[name2.slice(dot)] ?? "application/octet-stream");
      res.setHeader("cache-control", "public, max-age=86400");
      res.end(bytes);
    } catch {
      res.statusCode = 404;
      res.end("not found");
    }
  };
}

// src/host/index.js
var name = PLUGIN_ID;
var inject = ["webServer", "credentials"];
function apply(ctx) {
  const deviceId = randomUUID();
  const api = createApiHandler(ctx, { deviceId });
  const assets = createAssetHandler(ctx);
  ctx.effect(
    () => ctx.webServer.register({
      kind: "prefix",
      path: ROUTE_PREFIX,
      handler: async (req, res) => {
        const owned = await api(req, res);
        if (!owned) {
          res.statusCode = 404;
          res.end("not found");
        }
      }
    }),
    "petit-planet: api routes"
  );
  ctx.effect(
    () => ctx.webServer.register({ kind: "prefix", path: ASSET_PREFIX, handler: assets }),
    "petit-planet: static assets"
  );
  log.info("plugin.ready", { route: ROUTE_PREFIX, assets: ASSET_PREFIX });
}
export {
  apply,
  inject,
  name
};
