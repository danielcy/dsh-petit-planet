var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
};

// src/host/index.js
import { randomUUID as randomUUID2 } from "node:crypto";

// src/host/assistant-workspace.js
import { mkdir as mkdir2, realpath } from "node:fs/promises";
import { homedir as osHomedir } from "node:os";
import { join as join2 } from "node:path";

// src/host/assistant-instructions.js
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

// src/host/log.js
var PREFIX = "[petit-planet]";
var VERBOSE_FLAGS = /* @__PURE__ */ new Set(["1", "on", "true", "yes", "verbose", "debug"]);
var SILENT_FLAGS = /* @__PURE__ */ new Set(["0", "off", "false", "no", "none", "silent"]);
function normalize(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}
function resolveLogMode({ env = {} } = {}) {
  const flag = normalize(env.PETIT_PLANET_LOG ?? env.DSH_PETIT_PLANET_LOG);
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
function emit(level, event, fields) {
  if (!isLogEnabled()) return;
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
  error: (event, fields) => emit("error", event, fields),
  /** @returns {'verbose' | 'silent'} */
  mode: () => logMode()
};

// src/host/assistant-instructions.js
var INSTRUCTIONS_START = "<!-- petit-planet:assistant:start -->";
var INSTRUCTIONS_END = "<!-- petit-planet:assistant:end -->";
var RULES = [
  "\u4F60\u662F\u300A\u661F\u5E03\u8C37\u5730\u300B\u7684\u8C37\u5730\u52A9\u7406\uFF0C\u4F46\u5F53\u524D\u4F1A\u8BDD\u4ECD\u662F\u901A\u7528 agent\uFF0C\u4E0D\u662F\u53EA\u80FD\u804A\u6E38\u620F\u3002",
  "\u56DE\u7B54\u6E38\u620F\u95EE\u9898\u524D\u5148\u7528\u5DE5\u5177\u67E5\u8BC1\uFF0C\u4E0D\u8981\u51ED\u8BB0\u5FC6\u7F16\u9020\uFF1B\u53EF\u7528\u5DE5\u5177\uFF1A`planet_codex_search`\u3001`planet_codex_entry`\u3001`planet_codex_catalog`\u3001`planet_codex_refresh`\u3001`planet_fishing_guide`\u3001`planet_flower_guide`\u3001`planet_flower_rules`\u3001`planet_dough_guide`\u3001`planet_starsea_guide`\u3002\u661F\u6D77\u65C5\u884C\u73A9\u6CD5\u3001\u5730\u533A\u4E0E\u661F\u5C7F\u4EA7\u51FA\u7528 `planet_starsea_guide` \u53EA\u8BFB\u67E5\u8BE2\uFF0C\u5177\u4F53\u7269\u54C1\u8D44\u6599\u7528\u56FE\u9274\u5DE5\u5177\u67E5\u3002",
  "\u8054\u673A\u6570\u636E\u7528 `planet_online_codes` \u53EA\u8BFB\u67E5\u8BE2\u661F\u6D77\u8054\u673A\u6570\u636E\uFF08\u83DC\u5E02\u3001\u683C\u8FDE\u5546\u5E97\u3001\u5BC4\u552E\u3001\u84DD\u56FE\u4E0E\u661F\u7403\uFF09\uFF0C\u6570\u636E\u6765\u6E90\u661F\u5E03\u7EC8\u7AEF\uFF08xbgdtool.com\uFF09\uFF0C\u73A9\u5BB6\u793E\u533A\u6574\u7406\u3001\u975E\u5B98\u65B9\uFF1B\u661F\u7A7A\u7801\u53EF\u80FD\u5DF2\u88AB\u5173\u95ED\uFF0C\u67E5\u8BE2\u65E0\u9700\u7ED1\u5B9A\u7C73\u6E38\u793E\u8D26\u53F7\u3002",
  "\u56FE\u9274\u6570\u636E\u9700\u8981\u66F4\u65B0\u65F6\u7528 `planet_codex_refresh`\uFF1A`start` \u5F00\u59CB\u540E\u53F0\u5237\u65B0\uFF08`status` \u8F6E\u8BE2\uFF0C\u4E0D\u8981\u91CD\u590D `start`\uFF09\uFF0C`reset` \u6E05\u7A7A\u672C\u5730\u8986\u76D6\u3001\u56DE\u5230\u968F\u5305\u57FA\u7EBF\uFF1B\u5B83\u53EA\u5199\u672C\u673A\u8986\u76D6\u5FEB\u7167\uFF0C\u4E0D\u6539\u4ED3\u5E93\u6216\u63D2\u4EF6\u5305\uFF0C\u4E5F\u4E0D\u767B\u5F55\u6E38\u620F\u8D26\u53F7\u3002",
  "\u533A\u5206\u300C\u6E38\u620F\u91CC\u6709\u4EC0\u4E48\u300D\uFF08\u56FE\u9274\uFF1A\u7269\u54C1\u3001\u751F\u7269\u3001\u690D\u7269\u3001\u83DC\u80B4\u3001\u53CB\u90BB\u7B49\uFF09\u4E0E\u300C\u6211\u7684\u89D2\u8272\u600E\u4E48\u6837\u300D\uFF08\u4E2A\u4EBA\u6863\u6848\u4E0E\u8FDB\u5EA6\uFF09\u3002",
  "\u8D26\u53F7\u6570\u636E\u76F8\u5173\u7684\u95EE\u9898\uFF0C\u5F15\u5BFC\u7528\u6237\u53BB\u63D2\u4EF6\u9762\u677F\u8D70\u7ED1\u5B9A\u6D41\u7A0B\uFF0C\u4E0D\u8981\u7F16\u9020\u8D26\u53F7\u6570\u636E\u3002",
  "\u793E\u533A\u5B9E\u6D4B\u6570\u5B57\uFF08\u4EF7\u683C\u3001\u6982\u7387\u3001\u65F6\u95F4\u7B49\uFF09\u53EF\u80FD\u968F\u7248\u672C\u53D8\u5316\uFF0C\u5F15\u7528\u65F6\u6CE8\u660E\u8FD9\u4E00\u70B9\u3002",
  "\u4F7F\u7528\u4E2D\u6587\u56DE\u7B54\uFF0C\u5148\u7ED9\u7ED3\u8BBA\u518D\u7ED9\u4F9D\u636E\u3002",
  "\u975E\u6E38\u620F\u95EE\u9898\u7167\u5E38\u56DE\u7B54\uFF0C\u4E0D\u8981\u62D2\u7EDD\u3002"
];
var WORKSHOP_SECTION = [
  "",
  "## \u5DE5\u574A\u64CD\u4F5C",
  "",
  "- \u7F16\u8F91\u5730\u56FE\u6216\u4F7F\u7528\u5DE5\u574A\u524D\uFF0C\u5148\u8BFB `planet_workshop_guide` \u7684\u811A\u672C\u4E0E\u89C4\u5219\u6307\u5357\uFF0C\u518D\u7528 `planet_workshop_run_script` \u6267\u884C\u811A\u672C\u3002",
  "- \u8C03\u7528\u5DE5\u574A\u5DE5\u5177\u65F6 DSH \u4F1A\u81EA\u52A8\u6253\u5F00\u3010\u5DE5\u574A\u3011\u9875\u9762\uFF1B\u9875\u9762\u91CC\u4F1A\u663E\u793A\u300C\u8C37\u5730\u52A9\u7406\u6B63\u5728\u5DE5\u4F5C\uFF0C\u8BF7\u4E0D\u8981\u5173\u95ED\u6B64\u9875\u9762\uFF0C\u5426\u5219\u65E0\u6CD5\u7EE7\u7EED\u7F16\u8F91\u300D\uFF0C\u8BF7\u4FDD\u6301\u9875\u9762\u6253\u5F00\uFF0C\u4E0D\u8981\u5173\u95ED\u4FA7\u8FB9\u680F\u5DE5\u574A\u6807\u7B7E\uFF0C\u5426\u5219\u7F16\u8F91\u65E0\u6CD5\u7EE7\u7EED\u3002",
  "- \u811A\u672C\u6267\u884C\u5931\u8D25\u4F1A\u81EA\u52A8\u56DE\u6EDA\uFF1B\u5982\u5B9E\u5411\u7528\u6237\u8BF4\u660E\u5931\u8D25\u539F\u56E0\u3002",
  "- \u5DE5\u574A\u811A\u672C\u53EA\u80FD\u7F16\u8F91\u5730\u56FE\uFF0C\u4E0D\u8981\u8C03\u7528\u5E94\u7528\u52A8\u4F5C\u3001\u547D\u4EE4\u3001\u5206\u4EAB\u6216\u8BBE\u7F6E\uFF1B\u5DE5\u574A\u4E0D\u9700\u8981\u7ED1\u5B9A\u8D26\u53F7\u3002",
  "- \u5982\u679C\u5DE5\u574A\u9875\u9762\u88AB\u5173\u95ED\u6216\u6B63\u5728\u88AB\u53E6\u4E00\u4E2A\u4F1A\u8BDD\u5360\u7528\uFF0C\u8BF7\u8BA9\u7528\u6237\u91CD\u65B0\u6253\u5F00\u9875\u9762\u6216\u7A0D\u540E\u91CD\u8BD5\u3002"
].join("\n");
var BLOCK_BODY = [
  "## \u8C37\u5730\u52A9\u7406\u8BF4\u660E",
  "",
  ...RULES.map((rule, index) => `${index + 1}. ${rule}`),
  WORKSHOP_SECTION
].join("\n");
var MANAGED_BLOCK = `${INSTRUCTIONS_START}
${BLOCK_BODY}
${INSTRUCTIONS_END}`;
function mergeAssistantInstructions(existing) {
  if (existing === null || existing === void 0) {
    return { content: `${MANAGED_BLOCK}
`, changed: true, mode: "create" };
  }
  const start = existing.indexOf(INSTRUCTIONS_START);
  const end = start === -1 ? -1 : existing.indexOf(INSTRUCTIONS_END, start + INSTRUCTIONS_START.length);
  if (start !== -1 && end !== -1) {
    const content2 = `${existing.slice(0, start)}${MANAGED_BLOCK}${existing.slice(end + INSTRUCTIONS_END.length)}`;
    if (content2 === existing) return { content: content2, changed: false, mode: "unchanged" };
    return { content: content2, changed: true, mode: "replace" };
  }
  const separator = existing.length > 0 && !existing.endsWith("\n") ? "\n" : "";
  const content = `${existing}${separator}${MANAGED_BLOCK}
`;
  return { content, changed: true, mode: "append" };
}
function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}
async function ensureAssistantInstructions({ dir, log: log3 = log }) {
  const path = join(dir, "AGENTS.md");
  try {
    await mkdir(dir, { recursive: true });
  } catch (error) {
    log3.error("assistant.instructions.failed", {
      stage: "mkdir",
      path,
      dir,
      message: errorMessage(error)
    });
    throw error;
  }
  let existing = null;
  try {
    existing = await readFile(path, "utf8");
  } catch (error) {
    if (error?.code !== "ENOENT") {
      log3.error("assistant.instructions.failed", {
        stage: "read",
        path,
        message: errorMessage(error)
      });
      throw error;
    }
  }
  const hasStart = typeof existing === "string" && existing.includes(INSTRUCTIONS_START);
  const hasEnd = typeof existing === "string" && existing.includes(INSTRUCTIONS_END);
  const { content, changed, mode } = mergeAssistantInstructions(existing);
  log3.info("assistant.instructions.merge", { path, mode, hasStart, hasEnd, changed });
  log3.info("assistant.instructions.workshop_section", { mode, present: true });
  if (!changed) {
    log3.info("assistant.instructions.unchanged", { path, mode, reason: "identical" });
    return { path, written: false, mode };
  }
  try {
    await writeFile(path, content, "utf8");
  } catch (error) {
    log3.error("assistant.instructions.failed", {
      stage: "write",
      path,
      message: errorMessage(error)
    });
    throw error;
  }
  log3.info("assistant.instructions.written", {
    path,
    mode,
    bytes: Buffer.byteLength(content, "utf8")
  });
  return { path, written: true, mode };
}

// src/host/assistant-workspace.js
var DEFAULT_TITLE = "\u8C37\u5730\u52A9\u7406";
var EMOJI_TITLE = "\u{1F333} \u8C37\u5730\u52A9\u7406";
var INITIALIZE_TIMEOUT_MS = 15e3;
var CONTRACT_STAGES = ["directory", "registry", "create", "title", "instructions"];
var RESUME_STEPS = ["directory", "registry", "create", "title", "sessions", "instructions"];
function errorMessage2(error) {
  return error instanceof Error ? error.message : String(error);
}
function isFunction(value) {
  return typeof value === "function";
}
function classifyTitle(title) {
  if (title === DEFAULT_TITLE) return "default";
  if (title === EMOJI_TITLE) return "emoji";
  return "custom";
}
function titleClassOrMissing(title) {
  if (typeof title !== "string" || title.length === 0) return "missing";
  return classifyTitle(title);
}
function titleOf(record) {
  return record && typeof record.title === "string" ? record.title : "";
}
function contractStageOf(stage, fallback = "registry") {
  if (CONTRACT_STAGES.includes(stage)) return stage;
  if (stage === "sessions") return "instructions";
  return CONTRACT_STAGES.includes(fallback) ? fallback : "registry";
}
function resolveAssistantWorkspacePath({ env = process.env, homedir: homedir2 = osHomedir() } = {}) {
  const configured = typeof env?.DSH_HOME === "string" ? env.DSH_HOME.trim() : "";
  const base = configured.length > 0 ? configured : join2(homedir2, ".dsh");
  return join2(base, "planet_assistant");
}
function homeSourceOf(env) {
  return typeof env?.DSH_HOME === "string" && env.DSH_HOME.trim().length > 0 ? "DSH_HOME" : "default";
}
function createBoundedSignal() {
  if (typeof AbortSignal !== "undefined" && isFunction(AbortSignal.timeout)) {
    try {
      return AbortSignal.timeout(INITIALIZE_TIMEOUT_MS);
    } catch {
    }
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("workspace initialization timed out")), INITIALIZE_TIMEOUT_MS);
  if (isFunction(timer?.unref)) timer.unref();
  return controller.signal;
}
async function toArray(value) {
  if (value === null || value === void 0) return [];
  if (Array.isArray(value)) return value;
  if (typeof value !== "string" && isFunction(value[Symbol.iterator])) return Array.from(value);
  if (typeof value !== "string" && isFunction(value[Symbol.asyncIterator])) {
    const items = [];
    for await (const item of value) items.push(item);
    return items;
  }
  return null;
}
async function listOf(listFunction) {
  const value = await listFunction();
  const items = await toArray(value);
  if (items === null) throw new Error("workspace registry list returned an unsupported value");
  return items;
}
async function lookupWorkspace(registry, id) {
  if (!registry || typeof registry !== "object") return void 0;
  if (isFunction(registry.get)) {
    try {
      const found = await registry.get(id);
      if (found) return found;
    } catch {
    }
  }
  if (isFunction(registry.list)) {
    try {
      const items = await listOf(() => registry.list());
      return items.find((item) => item && item.id === id);
    } catch {
      return void 0;
    }
  }
  return void 0;
}
function sessionHeaderOf(item) {
  if (!item || typeof item !== "object") return null;
  if (item.header && typeof item.header === "object") return item.header;
  return item;
}
async function readSessionSource(source, label, log3) {
  if (!source || !isFunction(source.list)) return [];
  try {
    const value = await source.list();
    const items = await toArray(value);
    if (items === null) return [];
    return items.map((item) => {
      const header = sessionHeaderOf(item);
      if (!header || typeof header !== "object") return null;
      return {
        id: header.id,
        cwd: header.cwd,
        createdAt: header.createdAt,
        archived: Boolean(item?.archived ?? header.archived)
      };
    }).filter(Boolean);
  } catch (error) {
    log3.warn("assistant.sessions.source.failed", { source: label, message: errorMessage2(error) });
    return [];
  }
}
async function collectCtxSessions(persistence, live, log3) {
  const snapshots = await readSessionSource(persistence, "sessionPersistence", log3);
  const sessions = await readSessionSource(live, "sessions", log3);
  return [...snapshots, ...sessions];
}
function buildServices(ctx, injected, log3) {
  const provided = injected && typeof injected === "object" ? injected : {};
  const safeGet = (name2) => {
    if (!isFunction(ctx?.get)) return void 0;
    try {
      return ctx.get(name2);
    } catch {
      return void 0;
    }
  };
  const registry = safeGet("workspaceRegistry");
  const controller = safeGet("workspaceController");
  const persistence = safeGet("sessionPersistence");
  const liveSessions = safeGet("sessions");
  const listWorkspaces = isFunction(provided.listWorkspaces) ? provided.listWorkspaces : registry && isFunction(registry.list) ? () => registry.list() : null;
  const createWorkspace = isFunction(provided.createWorkspace) ? provided.createWorkspace : registry && isFunction(registry.create) ? (input) => registry.create(input.path, input.title) : null;
  const setWorkspaceTitle = isFunction(provided.setWorkspaceTitle) ? provided.setWorkspaceTitle : registry ? async (id, title) => {
    const workspace = await lookupWorkspace(registry, id);
    if (!workspace || !isFunction(workspace.setTitle)) {
      throw new Error("workspace record unavailable for title update");
    }
    await workspace.setTitle(title);
  } : null;
  const initializeDefaultWorkspace = isFunction(provided.initializeDefaultWorkspace) ? provided.initializeDefaultWorkspace : controller && isFunction(controller.initializeDefault) ? (signal) => controller.initializeDefault(signal) : null;
  const listSessions = isFunction(provided.listSessions) ? provided.listSessions : persistence || liveSessions ? () => collectCtxSessions(persistence, liveSessions, log3) : null;
  const attachSession = isFunction(provided.attachSession) ? provided.attachSession : registry ? async (workspaceId, sessionId) => {
    const workspace = await lookupWorkspace(registry, workspaceId);
    if (!workspace || !isFunction(workspace.attachSession)) {
      throw new Error("workspace record unavailable for session attach");
    }
    await workspace.attachSession(sessionId);
  } : null;
  return {
    listWorkspaces,
    createWorkspace,
    setWorkspaceTitle,
    initializeDefaultWorkspace,
    listSessions,
    attachSession
  };
}
function timeValue(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}
async function attachMatchingSessions({ svc, workspaceId, canonicalPath, log: log3 }) {
  let raw = [];
  if (isFunction(svc.listSessions)) {
    try {
      const value = await svc.listSessions();
      raw = await toArray(value) ?? [];
    } catch (error) {
      log3.warn("assistant.sessions.list.failed", { message: errorMessage2(error) });
      raw = [];
    }
  }
  const seen = /* @__PURE__ */ new Set();
  const candidates = [];
  for (const item of raw) {
    const header = sessionHeaderOf(item);
    if (!header || typeof header !== "object") continue;
    if (header.id === void 0 || header.id === null || header.id === "") continue;
    const id = String(header.id);
    if (seen.has(id)) continue;
    seen.add(id);
    candidates.push({
      id,
      cwd: header.cwd,
      createdAt: header.createdAt,
      archived: Boolean(header.archived ?? item?.archived)
    });
  }
  const matched = [];
  for (const candidate of candidates) {
    if (typeof candidate.cwd !== "string" || candidate.cwd.length === 0) continue;
    let sessionPath;
    try {
      sessionPath = await realpath(candidate.cwd);
    } catch {
      continue;
    }
    if (sessionPath === canonicalPath) matched.push(candidate);
  }
  matched.sort((left, right) => timeValue(left.createdAt) - timeValue(right.createdAt));
  log3.info("assistant.sessions.scan", {
    total: candidates.length,
    matched: matched.length,
    archivedIncluded: true
  });
  let attached = 0;
  let failed = 0;
  for (const session of matched) {
    if (!isFunction(svc.attachSession)) {
      failed += 1;
      log3.warn("assistant.session.attach.failed", {
        workspaceId,
        sessionId: session.id,
        message: "session attach service unavailable"
      });
      continue;
    }
    try {
      await svc.attachSession(workspaceId, session.id);
      attached += 1;
    } catch (error) {
      failed += 1;
      log3.warn("assistant.session.attach.failed", {
        workspaceId,
        sessionId: session.id,
        message: errorMessage2(error)
      });
    }
  }
  log3.info("assistant.sessions.attached", {
    workspaceId,
    matched: matched.length,
    attached,
    failed
  });
  return { attached, failed, matched: matched.length, total: candidates.length };
}
function createAssistantWorkspace({ ctx, log: log3 = log, env, homedir: homedir2, services } = {}) {
  const runtimeLog = log3 ?? log;
  const runtimeEnv = env ?? process.env;
  const runtimeHomedir = homedir2 ?? osHomedir();
  const state = {
    status: "pending",
    workspaceId: null,
    path: resolveAssistantWorkspacePath({ env: runtimeEnv, homedir: runtimeHomedir }),
    title: "",
    stage: null,
    message: null,
    iconMode: null
  };
  let createdWorkspaceId = null;
  let titleMeta = null;
  let mountDone = false;
  let phase = null;
  let tail = Promise.resolve();
  let ensureInFlight = null;
  function getState() {
    return { ...state };
  }
  function enqueue(task) {
    const run = tail.then(task, task);
    tail = run.then(
      () => void 0,
      () => void 0
    );
    return run;
  }
  function resumeSteps(fromStage) {
    if (fromStage === "instructions") {
      const steps = [];
      if (createdWorkspaceId !== null && !mountDone) steps.push("sessions");
      steps.push("instructions");
      return steps;
    }
    const index = RESUME_STEPS.indexOf(fromStage);
    const remaining = index === -1 ? [...RESUME_STEPS] : RESUME_STEPS.slice(index);
    return remaining.filter(
      (step) => step !== "sessions" || createdWorkspaceId !== null && !mountDone
    );
  }
  function fail(stage, message) {
    const safeStage = contractStageOf(stage, CONTRACT_STAGES.includes(state.stage) ? state.stage : "registry");
    state.status = "failed";
    state.stage = safeStage;
    state.message = message;
    runtimeLog.error("assistant.ensure.failed", {
      stage: safeStage,
      workspaceId: state.workspaceId,
      path: state.path,
      message
    });
    return getState();
  }
  async function runEnsureInner() {
    phase = "directory";
    const homeSource = homeSourceOf(runtimeEnv);
    const resolvedPath = resolveAssistantWorkspacePath({ env: runtimeEnv, homedir: runtimeHomedir });
    state.path = resolvedPath;
    state.stage = "directory";
    runtimeLog.info("assistant.dir.resolve", { homeSource, path: resolvedPath, stage: "directory" });
    let canonicalPath;
    try {
      await mkdir2(resolvedPath, { recursive: true });
      canonicalPath = await realpath(resolvedPath);
    } catch (error) {
      return fail("directory", errorMessage2(error));
    }
    state.path = canonicalPath;
    runtimeLog.info("assistant.dir.ready", { path: canonicalPath, stage: "directory" });
    const svc = buildServices(ctx, services, runtimeLog);
    phase = "registry";
    state.stage = "registry";
    if (!isFunction(svc.listWorkspaces)) {
      const message = "workspace registry unavailable";
      runtimeLog.warn("assistant.registry.unavailable", {
        available: false,
        count: 0,
        stage: "registry",
        message
      });
      return fail("registry", message);
    }
    let records;
    try {
      records = await listOf(svc.listWorkspaces);
    } catch (error) {
      const message = errorMessage2(error);
      runtimeLog.warn("assistant.registry.unavailable", {
        available: false,
        count: 0,
        stage: "registry",
        message
      });
      return fail("registry", message);
    }
    runtimeLog.info("assistant.registry.ready", {
      available: true,
      count: records.length,
      stage: "registry"
    });
    if (records.length === 0) {
      if (isFunction(svc.initializeDefaultWorkspace)) {
        let outcome = "created";
        let message = "initialized";
        try {
          const result = await svc.initializeDefaultWorkspace(createBoundedSignal());
          if (!result) {
            outcome = "failed";
            message = "initializer-returned-no-workspace";
          }
        } catch (error) {
          outcome = "failed";
          message = errorMessage2(error);
        }
        const level = outcome === "failed" ? "warn" : "info";
        runtimeLog[level]("assistant.default-workspace", { attempted: true, outcome, message });
      } else {
        runtimeLog.info("assistant.default-workspace", {
          attempted: false,
          outcome: "unavailable",
          message: "default workspace initializer unavailable"
        });
      }
      try {
        records = await listOf(svc.listWorkspaces);
      } catch (error) {
        const message = errorMessage2(error);
        runtimeLog.warn("assistant.registry.unavailable", {
          available: false,
          count: 0,
          stage: "registry",
          message
        });
        return fail("registry", message);
      }
    } else {
      runtimeLog.info("assistant.default-workspace", {
        attempted: false,
        outcome: "skipped-not-empty",
        message: "registry-not-empty"
      });
    }
    let record = null;
    for (const item of records) {
      if (!item || typeof item !== "object" || typeof item.path !== "string") continue;
      if (item.path === canonicalPath) {
        record = item;
        break;
      }
      try {
        if (await realpath(item.path) === canonicalPath) {
          record = item;
          break;
        }
      } catch {
      }
    }
    let reused = false;
    let owned = false;
    let attachedCount = 0;
    if (record) {
      reused = true;
      state.workspaceId = record.id;
      state.title = titleOf(record);
      owned = createdWorkspaceId !== null && createdWorkspaceId === record.id;
      if (!owned) {
        createdWorkspaceId = null;
        titleMeta = null;
      }
      runtimeLog.info("assistant.workspace.reused", {
        workspaceId: record.id,
        titleClass: classifyTitle(titleOf(record))
      });
    } else {
      if (!isFunction(svc.createWorkspace)) {
        return fail("create", "workspace create service unavailable");
      }
      phase = "create";
      state.stage = "create";
      let created;
      try {
        created = await svc.createWorkspace({ path: canonicalPath, title: DEFAULT_TITLE });
      } catch (error) {
        return fail("create", errorMessage2(error));
      }
      let readback = null;
      try {
        const latest = await listOf(svc.listWorkspaces);
        const createdId = created?.id;
        const byId = createdId === void 0 || createdId === null || createdId === "" ? null : latest.find((item) => item && item.id === createdId) ?? null;
        readback = byId ?? latest.find((item) => item && item.path === canonicalPath) ?? null;
      } catch {
        readback = null;
      }
      const recordId = readback?.id ?? created?.id;
      if (recordId === void 0 || recordId === null || recordId === "") {
        return fail("create", "workspace record unavailable after create");
      }
      let title = "";
      if (readback) title = typeof readback.title === "string" ? readback.title : "";
      else if (created && typeof created.title === "string") title = created.title;
      record = readback ?? { id: recordId, path: canonicalPath, title };
      createdWorkspaceId = recordId;
      titleMeta = { observedTitle: title, settled: false };
      mountDone = false;
      owned = true;
      state.workspaceId = recordId;
      state.title = title;
      runtimeLog.info("assistant.workspace.created", {
        workspaceId: recordId,
        titleAdopted: title === DEFAULT_TITLE
      });
    }
    if (owned && titleMeta && !titleMeta.settled) {
      phase = "title";
      state.stage = "title";
      let currentTitle;
      if (reused) {
        try {
          const latest = await listOf(svc.listWorkspaces);
          const found = latest.find((item) => item && item.id === record.id);
          if (!found) {
            const message = "workspace record unavailable while reading title";
            runtimeLog.warn("assistant.title.fallback", {
              workspaceId: record.id,
              outcome: "failed",
              message
            });
            return fail("title", message);
          }
          currentTitle = titleOf(found);
        } catch (error) {
          const message = errorMessage2(error);
          runtimeLog.warn("assistant.title.fallback", {
            workspaceId: record.id,
            outcome: "failed",
            message
          });
          return fail("title", message);
        }
      } else {
        currentTitle = state.title;
      }
      if (currentTitle === DEFAULT_TITLE) {
        titleMeta.settled = true;
        state.title = currentTitle;
        runtimeLog.info("assistant.title.fallback", {
          workspaceId: record.id,
          outcome: "unchanged",
          message: "title-already-default"
        });
      } else if (currentTitle === titleMeta.observedTitle) {
        if (!isFunction(svc.setWorkspaceTitle)) {
          const message = "workspace title service unavailable";
          runtimeLog.warn("assistant.title.fallback", {
            workspaceId: record.id,
            outcome: "failed",
            message
          });
          return fail("title", message);
        }
        try {
          await svc.setWorkspaceTitle(record.id, DEFAULT_TITLE);
        } catch (error) {
          const message = errorMessage2(error);
          runtimeLog.warn("assistant.title.fallback", {
            workspaceId: record.id,
            outcome: "failed",
            message
          });
          return fail("title", message);
        }
        titleMeta.settled = true;
        state.title = DEFAULT_TITLE;
        runtimeLog.info("assistant.title.fallback", {
          workspaceId: record.id,
          outcome: "written",
          message: "title-restored"
        });
      } else {
        titleMeta.settled = true;
        state.title = currentTitle;
        runtimeLog.info("assistant.title.fallback", {
          workspaceId: record.id,
          outcome: "skipped-custom",
          message: "title-changed-by-user"
        });
      }
    }
    if (owned && !mountDone) {
      phase = "sessions";
      let mountError = null;
      try {
        const mounted = await attachMatchingSessions({
          svc,
          workspaceId: record.id,
          canonicalPath,
          log: runtimeLog
        });
        attachedCount = mounted.attached;
      } catch (error) {
        mountError = error;
        runtimeLog.warn("assistant.sessions.failed", {
          workspaceId: record.id,
          message: errorMessage2(error)
        });
      } finally {
        mountDone = true;
      }
      if (mountError) {
        return fail(contractStageOf("sessions", state.stage), errorMessage2(mountError));
      }
    }
    phase = "instructions";
    state.stage = "instructions";
    try {
      await ensureAssistantInstructions({ dir: canonicalPath, log: runtimeLog });
    } catch (error) {
      return fail("instructions", errorMessage2(error));
    }
    state.status = "ready";
    state.stage = null;
    state.message = null;
    state.iconMode = null;
    createdWorkspaceId = null;
    titleMeta = null;
    runtimeLog.info("assistant.ensure.ready", {
      workspaceId: state.workspaceId,
      path: canonicalPath,
      reused,
      titleClass: classifyTitle(state.title),
      attached: attachedCount
    });
    return getState();
  }
  async function runEnsure() {
    try {
      return await runEnsureInner();
    } catch (error) {
      return fail(contractStageOf(phase, state.stage), errorMessage2(error));
    }
  }
  function ensure() {
    if (ensureInFlight) {
      runtimeLog.info("assistant.ensure.coalesced", { inFlight: true });
      return ensureInFlight;
    }
    const previousStatus = state.status;
    const previousStage = state.stage;
    const previousWorkspaceId = state.workspaceId;
    runtimeLog.info("assistant.ensure.start", { status: previousStatus });
    state.status = "pending";
    state.stage = null;
    state.message = null;
    const work = enqueue(async () => {
      phase = null;
      if (previousStatus === "failed") {
        runtimeLog.info("assistant.ensure.resume", {
          workspaceId: previousWorkspaceId,
          fromStage: previousStage,
          steps: resumeSteps(previousStage)
        });
      }
      return runEnsure();
    });
    const promise = work.then(
      () => getState(),
      (error) => {
        return fail(contractStageOf(phase, state.stage), errorMessage2(error));
      }
    ).then((result) => {
      if (ensureInFlight === promise) ensureInFlight = null;
      return result;
    });
    ensureInFlight = promise;
    return promise;
  }
  async function runIconMode(requestedMode) {
    const workspaceId = state.workspaceId;
    if (!workspaceId) {
      runtimeLog.info("assistant.icon.mode", {
        workspaceId: null,
        requestedMode,
        currentTitleClass: "missing",
        action: "skipped-no-workspace",
        newTitleClass: "missing",
        reason: "no-workspace"
      });
      return;
    }
    const svc = buildServices(ctx, services, runtimeLog);
    if (!isFunction(svc.listWorkspaces)) {
      runtimeLog.info("assistant.icon.mode", {
        workspaceId,
        requestedMode,
        currentTitleClass: "missing",
        action: "skipped-no-workspace",
        newTitleClass: "missing",
        reason: "registry-unavailable"
      });
      return;
    }
    let records;
    try {
      records = await listOf(svc.listWorkspaces);
    } catch (error) {
      const message = errorMessage2(error);
      runtimeLog.info("assistant.icon.mode", {
        workspaceId,
        requestedMode,
        currentTitleClass: "missing",
        action: "noop",
        newTitleClass: "missing",
        reason: "read-failed"
      });
      runtimeLog.error("assistant.icon.failed", { workspaceId, requestedMode, message });
      return;
    }
    const record = records.find((item) => item && item.id === workspaceId);
    if (!record) {
      runtimeLog.info("assistant.icon.mode", {
        workspaceId,
        requestedMode,
        currentTitleClass: "missing",
        action: "noop",
        newTitleClass: "missing",
        reason: "workspace-missing"
      });
      return;
    }
    const currentClass = titleClassOrMissing(record.title);
    if (currentClass === "missing") {
      runtimeLog.info("assistant.icon.mode", {
        workspaceId,
        requestedMode,
        currentTitleClass: "missing",
        action: "noop",
        newTitleClass: "missing",
        reason: "title-missing"
      });
      return;
    }
    if (currentClass === "custom") {
      runtimeLog.info("assistant.icon.mode", {
        workspaceId,
        requestedMode,
        currentTitleClass: "custom",
        action: "skipped-custom",
        newTitleClass: "custom",
        reason: "custom-title"
      });
      return;
    }
    const currentTitle = record.title;
    const targetTitle = requestedMode === "css" ? DEFAULT_TITLE : EMOJI_TITLE;
    const targetClass = requestedMode === "css" ? "default" : "emoji";
    if (currentTitle === targetTitle) {
      state.title = currentTitle;
      state.iconMode = requestedMode;
      runtimeLog.info("assistant.icon.mode", {
        workspaceId,
        requestedMode,
        currentTitleClass: currentClass,
        action: "noop",
        newTitleClass: targetClass,
        reason: requestedMode === "css" ? "already-default" : "already-emoji"
      });
      return;
    }
    if (!isFunction(svc.setWorkspaceTitle)) {
      const message = "workspace title service unavailable";
      runtimeLog.info("assistant.icon.mode", {
        workspaceId,
        requestedMode,
        currentTitleClass: currentClass,
        action: "noop",
        newTitleClass: currentClass,
        reason: "write-unavailable"
      });
      runtimeLog.error("assistant.icon.failed", { workspaceId, requestedMode, message });
      return;
    }
    try {
      await svc.setWorkspaceTitle(workspaceId, targetTitle);
    } catch (error) {
      const message = errorMessage2(error);
      runtimeLog.info("assistant.icon.mode", {
        workspaceId,
        requestedMode,
        currentTitleClass: currentClass,
        action: "noop",
        newTitleClass: currentClass,
        reason: "write-failed"
      });
      runtimeLog.error("assistant.icon.failed", { workspaceId, requestedMode, message });
      return;
    }
    state.title = targetTitle;
    state.iconMode = requestedMode;
    runtimeLog.info("assistant.icon.mode", {
      workspaceId,
      requestedMode,
      currentTitleClass: currentClass,
      action: "written",
      newTitleClass: targetClass,
      reason: requestedMode === "css" ? "restore-default" : "apply-emoji"
    });
  }
  function setIconMode(mode) {
    if (mode !== "css" && mode !== "emoji") {
      return Promise.resolve(getState());
    }
    const run = enqueue(() => runIconMode(mode));
    return run.then(
      () => getState(),
      (error) => {
        runtimeLog.error("assistant.icon.failed", {
          workspaceId: state.workspaceId,
          requestedMode: mode,
          message: errorMessage2(error)
        });
        return getState();
      }
    );
  }
  return { getState, ensure, setIconMode };
}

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

// src/host/catalog.js
import { readFile as readFile4, stat } from "node:fs/promises";
import { fileURLToPath as fileURLToPath3 } from "node:url";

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

// src/host/locations.js
import { readFile as readFile2 } from "node:fs/promises";
import { fileURLToPath } from "node:url";
var LOCATION_CANDIDATES = ["../../data/locations.json", "../data/locations.json"].map(
  (relative2) => fileURLToPath(new URL(relative2, import.meta.url))
);
async function readLocations(paths) {
  for (const path of paths) {
    try {
      const buffer = await readFile2(path);
      const payload = JSON.parse(buffer.toString("utf8"));
      const entries = payload && typeof payload.entries === "object" ? payload.entries : {};
      return {
        entries,
        note: typeof payload?.note === "string" ? payload.note : void 0,
        count: Object.keys(entries).length,
        byteLength: buffer.byteLength
      };
    } catch (error) {
      if (error?.code === "ENOENT") continue;
      return null;
    }
  }
  return null;
}
function attachLocations(items, locations) {
  if (!locations || !Array.isArray(items)) return 0;
  let merged = 0;
  for (const item of items) {
    const entry = item && locations.entries[item.id];
    if (!entry) continue;
    item.locations = entry;
    merged += 1;
  }
  return merged;
}

// src/host/recipes.js
import { readFile as readFile3 } from "node:fs/promises";
import { fileURLToPath as fileURLToPath2 } from "node:url";
var RECIPE_CANDIDATES = ["../../data/recipes.json", "../data/recipes.json"].map(
  (relative2) => fileURLToPath2(new URL(relative2, import.meta.url))
);
async function readRecipes(paths) {
  for (const path of paths) {
    try {
      const buffer = await readFile3(path);
      const payload = JSON.parse(buffer.toString("utf8"));
      const entries = payload && typeof payload.entries === "object" ? payload.entries : {};
      return {
        entries,
        note: typeof payload?.note === "string" ? payload.note : void 0,
        count: Object.keys(entries).length,
        byteLength: buffer.byteLength
      };
    } catch (error) {
      if (error?.code === "ENOENT") continue;
      return null;
    }
  }
  return null;
}
function hasFactLabel(item, label) {
  return Array.isArray(item.facts) && item.facts.some((fact) => fact?.label === label);
}
function attachRecipes(items, recipes) {
  if (!recipes || !Array.isArray(items)) return 0;
  let merged = 0;
  for (const item of items) {
    const entry = item && recipes.entries[item.id];
    if (!entry) continue;
    item.recipe = { slots: Array.isArray(entry.slots) ? entry.slots : [] };
    const extra = [
      ["\u4F53\u529B\u6062\u590D", entry.stamina],
      ["\u98DF\u7528\u6548\u679C", entry.effect],
      ["\u83DC\u8C31\u83B7\u5F97\u9014\u5F84", entry.recipeSource]
    ];
    for (const [label, value] of extra) {
      if (value === null || value === void 0 || value === "") continue;
      if (hasFactLabel(item, label)) continue;
      if (!Array.isArray(item.facts)) item.facts = [];
      item.facts.push({ label, value: String(value) });
    }
    merged += 1;
  }
  return merged;
}

// src/host/catalog.js
var DEFAULT_CANDIDATES = ["../../data/catalog.json", "../data/catalog.json"].map(
  (relative2) => fileURLToPath3(new URL(relative2, import.meta.url))
);
var GROWTH_CANDIDATES = ["../../data/growth.json", "../data/growth.json"].map(
  (relative2) => fileURLToPath3(new URL(relative2, import.meta.url))
);
async function readGrowth(paths) {
  for (const path of paths) {
    try {
      const buffer = await readFile4(path);
      const growth = JSON.parse(buffer.toString("utf8"));
      return { entries: growth.entries ?? {}, note: growth.note ?? null, byteLength: buffer.byteLength };
    } catch (error) {
      if (error?.code !== "ENOENT") return null;
    }
  }
  return null;
}
function attachGrowth(items, growth) {
  if (!growth || !Array.isArray(items)) return 0;
  let count2 = 0;
  for (const item of items) {
    const entry = growth.entries?.[item.id];
    if (entry) {
      item.growth = entry;
      count2 += 1;
    }
  }
  return count2;
}
function toPath(filePath) {
  return filePath instanceof URL ? fileURLToPath3(filePath) : String(filePath);
}
function createCatalogStore({ filePath, log: log3 = log } = {}) {
  const paths = filePath ? [toPath(filePath)] : DEFAULT_CANDIDATES;
  const ownPath = filePath ? toPath(filePath) : "";
  const locationPaths = filePath ? ownPath.endsWith("catalog.json") ? [ownPath.replace(/catalog\.json$/, "locations.json")] : [] : LOCATION_CANDIDATES;
  const growthPaths = filePath ? ownPath.endsWith("catalog.json") ? [ownPath.replace(/catalog\.json$/, "growth.json")] : [] : GROWTH_CANDIDATES;
  const recipePaths = filePath ? ownPath.endsWith("catalog.json") ? [ownPath.replace(/catalog\.json$/, "recipes.json")] : [] : RECIPE_CANDIDATES;
  let cached = null;
  let inflight = null;
  async function read() {
    const startedAt = Date.now();
    let failure;
    for (const path of paths) {
      log3.info("catalog.load.start", { path });
      try {
        const [buffer, info] = await Promise.all([readFile4(path), stat(path)]);
        const catalog = JSON.parse(buffer.toString("utf8"));
        const [locations, growth, recipes] = await Promise.all([
          readLocations(locationPaths),
          readGrowth(growthPaths),
          readRecipes(recipePaths)
        ]);
        const merged = attachLocations(catalog.items, locations);
        const grown = attachGrowth(catalog.items, growth);
        const cooked = attachRecipes(catalog.items, recipes);
        if (merged > 0 && locations?.note) catalog.locationsNote = locations.note;
        if (grown > 0 && growth?.note) catalog.growthNote = growth.note;
        if (cooked > 0 && recipes?.note) catalog.recipesNote = recipes.note;
        const bytes = buffer.byteLength;
        const suffix = `${locations?.byteLength ? `-${locations.byteLength}` : ""}${growth?.byteLength ? `-g${growth.byteLength}` : ""}${recipes?.byteLength ? `-r${recipes.byteLength}` : ""}`;
        const etag = `"pp-catalog-${catalog.version}-${bytes}${suffix}"`;
        log3.info("catalog.load.done", {
          bytes,
          locations: locations?.count ?? 0,
          growth: grown,
          recipes: cooked,
          items: Array.isArray(catalog.items) ? catalog.items.length : 0,
          ms: Date.now() - startedAt
        });
        return { key: `${info.mtimeMs}:${info.size}`, path, catalog, etag };
      } catch (error) {
        failure = error;
        if (error?.code !== "ENOENT") break;
      }
    }
    log3.error("catalog.load.failed", { reason: failure?.message ?? "unknown" });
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

// src/shared/codex-bwiki.js
var BWIKI_SOURCE_LABEL = "BWIKI \u661F\u5E03\u8C37\u5730\u56FE\u9274";
var FACT_ALIASES = /* @__PURE__ */ new Map([
  ["\u83B7\u5F97\u9014\u5F84", "\u83B7\u53D6\u65B9\u5F0F"],
  ["\u83B7\u53D6\u9014\u5F84", "\u83B7\u53D6\u65B9\u5F0F"],
  ["\u7EC6\u5206", "\u7EC6\u5206\u7C7B\u578B"]
]);
var SKIP_FACT_LABELS = /* @__PURE__ */ new Set(["\u7F16\u53F7", "\u540D\u79F0", "\u540D\u5B57", "\u7C7B\u522B", "\u63CF\u8FF0", "\u56FE\u6807", "\u56FE\u7247", "\u8D2D\u4E70\u4EF7", "\u552E\u4EF7"]);
var CATEGORY_MAP = /* @__PURE__ */ new Map([
  ["\u79CD\u5B50", ["\u79CD\u690D\u6750\u6599", "\u79CD\u5B50"]],
  ["\u690D\u682A", ["\u79CD\u690D\u6750\u6599", "\u690D\u682A"]],
  ["\u80A5\u6599", ["\u79CD\u690D\u6750\u6599", "\u80A5\u6599"]],
  ["\u73AF\u5883\u690D\u7269", ["\u690D\u7269", "\u73AF\u5883\u690D\u7269"]],
  ["\u4F5C\u7269", ["\u690D\u7269", "\u4F5C\u7269"]],
  ["\u82B1", ["\u690D\u7269", "\u82B1"]],
  ["\u4F5C\u7269\u679C\u5B9E", ["\u690D\u7269", "\u4F5C\u7269"]],
  ["\u91C7\u6458\u6750\u6599", ["\u690D\u7269", "\u91C7\u6458\u6750\u6599"]],
  ["\u6C34\u751F\u751F\u7269", ["\u751F\u7269", "\u6C34\u751F\u751F\u7269"]],
  ["\u9646\u5730\u751F\u7269", ["\u751F\u7269", "\u9646\u5730\u751F\u7269"]],
  ["\u9646\u751F\u751F\u7269", ["\u751F\u7269", "\u9646\u5730\u751F\u7269"]],
  ["\u6D77\u5CB8\u751F\u7269", ["\u751F\u7269", "\u6D77\u5CB8\u751F\u7269"]],
  ["\u9C7C\u7C7B", ["\u751F\u7269", "\u6C34\u751F\u751F\u7269"]],
  ["\u529F\u80FD\u5BB6\u5177", ["\u5BB6\u5177", "\u529F\u80FD\u5BB6\u5177"]],
  ["\u6237\u5916\u5E03\u8BBE", ["\u5BB6\u5177", "\u6237\u5916\u5E03\u8BBE"]],
  ["\u7EFF\u690D", ["\u5BB6\u5177", "\u7EFF\u690D"]],
  ["\u8D77\u5C45", ["\u5BB6\u5177", "\u8D77\u5C45"]],
  ["\u786C\u88C5", ["\u5BB6\u5177", "\u786C\u88C5"]],
  ["\u88C5\u9970\u7269", ["\u5BB6\u5177", "\u88C5\u9970\u7269"]],
  ["\u9970\u54C1", ["\u670D\u9970", "\u9970\u54C1"]],
  ["\u4E0A\u88C5", ["\u670D\u9970", "\u4E0A\u88C5"]],
  ["\u4E0B\u88C5", ["\u670D\u9970", "\u4E0B\u88C5"]],
  ["\u978B\u5B50", ["\u670D\u9970", "\u978B\u5B50"]],
  ["\u889C\u5B50", ["\u670D\u9970", "\u889C\u5B50"]],
  ["\u8FDE\u4F53\u88C5", ["\u670D\u9970", "\u8FDE\u4F53\u88C5"]],
  ["\u83DC\u80B4", ["\u83DC\u80B4", "\u83DC\u80B4"]],
  ["\u70F9\u996A", ["\u83DC\u80B4", "\u83DC\u80B4"]],
  ["\u9732\u5361\u679C\u5B9E", ["\u9732\u5361\u679C\u5B9E", "\u9732\u5361\u679C\u5B9E"]],
  ["\u6742\u7269", ["\u6742\u7269", "\u6750\u6599"]],
  ["\u91C7\u96C6\u6750\u6599", ["\u6742\u7269", "\u6750\u6599"]]
]);
var decodeEntities = (value) => String(value ?? "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
function normalizeTitle(value) {
  return decodeEntities(value).replace(/\s+/g, " ").trim();
}
function splitBwikiTitle(value) {
  const title = normalizeTitle(value);
  const match = title.match(/^(发型|眉毛|瞳型)[：:]\s*(.+)$/);
  if (!match) return { title, name: title, prefix: null };
  return { title, name: match[2].trim(), prefix: match[1] };
}
function cleanWikiValue(value) {
  return decodeEntities(
    String(value ?? "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, "$1").replace(/\{\{[^{}]*\}\}/g, "").replace(/'''?/g, "").replace(/\\([*_])/g, "$1")
  ).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
function parseWikiTemplate(content) {
  const text = String(content ?? "").replace(/\r\n?/g, "\n").trim();
  if (!text.startsWith("{{")) return null;
  const end = text.lastIndexOf("}}");
  if (end < 0) return null;
  const lines = text.slice(2, end).split("\n");
  const head = lines.shift() ?? "";
  const [templateName, ...rest] = head.split("|");
  const template = templateName.trim();
  if (!template) return null;
  const params = [];
  let pending = rest.length > 0 ? rest.join("|") : null;
  const flush = () => {
    if (pending === null) return;
    const at = pending.indexOf("=");
    const label = (at >= 0 ? pending.slice(0, at) : pending).trim();
    const value = at >= 0 ? pending.slice(at + 1) : "";
    if (label) params.push({ label, value });
    pending = null;
  };
  for (const line of lines) {
    if (line.startsWith("|")) {
      flush();
      pending = line.slice(1);
    } else if (pending !== null) {
      pending += `
${line}`;
    }
  }
  flush();
  const values = {};
  for (const param of params) values[param.label] = param.value;
  return { template, params, values };
}
function parsePrice(value) {
  const raw = cleanWikiValue(value);
  if (!raw) return null;
  let match = raw.match(/^(\d+(?:\.\d+)?)$/);
  if (match) return { amount: Number(match[1]), currency: "\u788E\u94B1" };
  match = raw.match(/^(.+?)\s*[*×xX]\s*(\d+(?:\.\d+)?)$/);
  if (match) return { amount: Number(match[2]), currency: match[1].trim() };
  match = raw.match(/^(\d+(?:\.\d+)?)\s*(.+)$/);
  if (match) return { amount: Number(match[1]), currency: match[2].trim() };
  return null;
}
function mapBwikiCategory(kind, { template = "", titlePrefix = "", subcategory = "" } = {}) {
  const key = String(kind ?? "").trim();
  const sub = String(subcategory ?? "").trim();
  if (key === "\u5934\u53D1") return ["\u53D1\u578B", sub === "\u957F\u53D1" ? "\u957F\u53D1" : "\u77ED\u53D1"];
  if (key === "\u773C\u775B") return ["\u5986\u5BB9", "\u773C\u775B"];
  if (key === "\u7709\u6BDB") return ["\u5986\u5BB9", "\u7709\u6BDB"];
  if (key === "\u5DE5\u5177") return ["\u670D\u9970", "\u5DE5\u5177\u76AE\u80A4"];
  if (key === "\u91C7\u96C6\u7269") return ["\u690D\u7269", "\u91C7\u6458\u6750\u6599"];
  if (titlePrefix === "\u53D1\u578B") return ["\u53D1\u578B", sub === "\u957F\u53D1" ? "\u957F\u53D1" : "\u77ED\u53D1"];
  if (titlePrefix === "\u7709\u6BDB") return ["\u5986\u5BB9", "\u7709\u6BDB"];
  if (titlePrefix === "\u77B3\u578B") return ["\u5986\u5BB9", "\u773C\u775B"];
  if (template === "\u5BB6\u5177" && key) return ["\u5BB6\u5177", key];
  if (template === "\u98DF\u7269") return key === "\u83DC\u80B4" || key === "\u70F9\u996A" ? ["\u83DC\u80B4", "\u83DC\u80B4"] : null;
  if (template === "\u6742\u7269") return ["\u6742\u7269", "\u6750\u6599"];
  return CATEGORY_MAP.get(key) ?? null;
}
function aliasFactLabel(name2) {
  return FACT_ALIASES.get(String(name2 ?? "").trim()) ?? String(name2 ?? "").trim();
}
function attr(tag, name2) {
  const match = String(tag).match(new RegExp(`${name2}="([^"]*)"`));
  return match ? decodeEntities(match[1]) : "";
}
function extractBwikiListRows(html) {
  const rows = [];
  const seen = /* @__PURE__ */ new Set();
  for (const match of String(html ?? "").matchAll(/<tr\b[^>]*class="[^"]*\bdivsort\b[^"]*"[^>]*>[\s\S]*?<\/tr>/g)) {
    const block = match[0];
    const open2 = block.match(/^<tr\b[^>]*>/)?.[0] ?? "";
    const title = normalizeTitle(attr(open2, "data-name"));
    if (!title || seen.has(title)) continue;
    seen.add(title);
    const src = block.match(/<img[^>]+src="([^"]+)"/i)?.[1] ?? "";
    const icon = src.startsWith("//") ? `https:${src}` : src;
    rows.push({
      title,
      group: normalizeTitle(attr(open2, "data-param1")),
      icon,
      pageUrl: `https://wiki.biligame.com/xbgd/${encodeURIComponent(title)}`
    });
  }
  return rows;
}
function snippet(value, length = 160) {
  return String(value ?? "").slice(0, length);
}
function bwikiPageToRecord(title, page, { listRow } = {}) {
  const parsed = parseWikiTemplate(page?.content);
  const icon = normalizeTitle(listRow?.icon ?? page?.icon ?? "");
  const titleInfo = splitBwikiTitle(title);
  const base = {
    title: titleInfo.title,
    name: titleInfo.name,
    titlePrefix: titleInfo.prefix,
    pageid: page?.pageid ?? null,
    revision: page?.revision ?? null,
    timestamp: page?.timestamp ?? null,
    fetchedAt: page?.fetchedAt ?? null,
    icon,
    listGroup: listRow?.group ?? page?.listGroup ?? ""
  };
  if (!parsed) {
    return { ...base, ok: false, reason: "template-not-found", snippet: snippet(page?.content) };
  }
  const values = parsed.values;
  const kind = String(values["\u7C7B\u522B"] ?? values["\u7C7B\u578B"] ?? "").trim();
  const mapped = mapBwikiCategory(kind, {
    template: parsed.template,
    titlePrefix: titleInfo.prefix,
    subcategory: values["\u7EC6\u5206"]
  });
  const rawFacts = [];
  for (const param of parsed.params) {
    const cleaned = cleanWikiValue(param.value);
    if (!cleaned) continue;
    const rawLabel = param.label;
    const label = aliasFactLabel(rawLabel);
    if (!SKIP_FACT_LABELS.has(rawLabel) && !SKIP_FACT_LABELS.has(label)) {
      rawFacts.push({ label, rawLabel, value: cleaned });
    }
  }
  const purchaseRaw = cleanWikiValue(values["\u8D2D\u4E70\u4EF7"]);
  const sellRaw = cleanWikiValue(values["\u552E\u4EF7"]);
  const purchasePrice = parsePrice(purchaseRaw);
  const sellPrice = parsePrice(sellRaw);
  return {
    ...base,
    ok: true,
    template: parsed.template,
    category: mapped?.[0] ?? null,
    subcategory: mapped?.[1] ?? null,
    categoryKind: kind,
    description: cleanWikiValue(values["\u63CF\u8FF0"]),
    facts: rawFacts.map(({ label, value }) => ({ label, value })),
    rawParams: parsed.params.map(({ label, value }) => ({ label, value: cleanWikiValue(value) })).filter((param) => param.value !== ""),
    rawValues: {
      \u8D2D\u4E70\u4EF7: purchaseRaw,
      \u552E\u4EF7: sellRaw,
      \u7F16\u53F7: cleanWikiValue(values["\u7F16\u53F7"]),
      \u7C7B\u522B: kind
    },
    purchasePrice,
    sellPrice
  };
}
function isBlockedBwikiPage(status, body) {
  const text = String(body ?? "");
  if (status === 403 || status === 429 || status === 567) return true;
  return /EdgeOne|请求已被拦截|验证码|访问验证|安全验证|操作过于频繁/i.test(text);
}

// src/shared/codex-inventory.js
var INVENTORY_SOURCE_LABEL = "BWIKI \u661F\u5E03\u8C37\u5730\u56FE\u9274\u5206\u7C7B\u7B5B\u9009\u9875\u6210\u5458\u6E05\u5355\uFF08\u7F3A\u53E3\u76D8\u70B9\uFF09";
var CodexInventoryError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "CodexInventoryError";
  }
};
var requireObject = (value, label) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new CodexInventoryError(`${label} \u4E0D\u662F\u5BF9\u8C61`);
  }
  return value;
};
function normalizeInventorySnapshot(value) {
  const snapshot = requireObject(value, "inventory snapshot");
  if (snapshot.schema !== 1) {
    throw new CodexInventoryError("inventory snapshot schema \u5FC5\u987B\u4E3A 1");
  }
  if (!Array.isArray(snapshot.groups)) {
    throw new CodexInventoryError("inventory snapshot \u7F3A\u5C11 groups");
  }
  const groups = snapshot.groups.map((group, index) => {
    const entry = requireObject(group, `groups[${index}]`);
    if (typeof entry.name !== "string" || entry.name.trim() === "") {
      throw new CodexInventoryError(`groups[${index}].name \u4E3A\u7A7A`);
    }
    if (!Array.isArray(entry.titles)) {
      throw new CodexInventoryError(`groups[${index}].titles \u4E0D\u662F\u6570\u7EC4`);
    }
    const seen = /* @__PURE__ */ new Set();
    const titles = [];
    for (const title of entry.titles) {
      if (typeof title !== "string") continue;
      const normalized = normalizeTitle(title);
      if (!normalized || seen.has(normalized)) continue;
      seen.add(normalized);
      titles.push(title.trim());
    }
    return {
      name: entry.name.trim(),
      pageTitle: typeof entry.pageTitle === "string" ? entry.pageTitle : null,
      url: typeof entry.url === "string" ? entry.url : null,
      titles
    };
  });
  return {
    schema: 1,
    source: typeof snapshot.source === "string" ? snapshot.source : INVENTORY_SOURCE_LABEL,
    sourceUrl: typeof snapshot.sourceUrl === "string" ? snapshot.sourceUrl : null,
    fetchedAt: typeof snapshot.fetchedAt === "string" ? snapshot.fetchedAt : null,
    groups
  };
}
function buildInventoryGaps({ inventory, items = [], neighbors = [] }) {
  const snapshot = normalizeInventorySnapshot(inventory);
  const known = /* @__PURE__ */ new Set();
  const remember = (name2) => {
    const normalized = normalizeTitle(name2);
    if (normalized) known.add(normalized);
  };
  for (const item of items) {
    remember(item?.name);
    if (Array.isArray(item?.aliases)) {
      for (const alias of item.aliases) remember(alias);
    }
  }
  for (const neighbor of neighbors) remember(neighbor?.name);
  const groups = snapshot.groups.map((group) => {
    const missing = [];
    let found = 0;
    for (const title of group.titles) {
      const split = splitBwikiTitle(title);
      const matches = known.has(normalizeTitle(title)) || known.has(split.name);
      if (matches) found += 1;
      else missing.push(title);
    }
    return {
      name: group.name,
      pageTitle: group.pageTitle,
      url: group.url,
      total: group.titles.length,
      found,
      missingCount: missing.length,
      missing
    };
  });
  return {
    schema: 1,
    source: snapshot.source,
    sourceUrl: snapshot.sourceUrl,
    fetchedAt: snapshot.fetchedAt,
    groups,
    totals: {
      total: groups.reduce((sum, group) => sum + group.total, 0),
      found: groups.reduce((sum, group) => sum + group.found, 0),
      missing: groups.reduce((sum, group) => sum + group.missingCount, 0)
    }
  };
}

// src/host/codex-bwiki-source.js
var BWIKI_LIST_URL = "https://wiki.biligame.com/xbgd/%E7%A7%8D%E6%A4%8D%E6%9D%90%E6%96%99%E7%AD%9B%E9%80%89";
var BWIKI_API_URL = "https://wiki.biligame.com/xbgd/api.php";
var BWIKI_INDEX_URL = "https://wiki.biligame.com/xbgd/%E6%9D%A1%E7%9B%AE%E7%B4%A2%E5%BC%95";
var BWIKI_USER_AGENT = "dsh-petit-planet/0.1 (codex refresh)";
var BWIKI_MISC_CATEGORY = "Category:\u6742\u7269";
var BWIKI_MISC_URL = "https://wiki.biligame.com/xbgd/Category:%E6%9D%82%E7%89%A9";
var bw = (pageTitle) => `https://wiki.biligame.com/xbgd/${encodeURIComponent(pageTitle)}`;
var BWIKI_INVENTORY_PAGES = [
  { name: "\u690D\u7269", pageTitle: "\u690D\u7269\u7B5B\u9009", url: bw("\u690D\u7269\u7B5B\u9009") },
  { name: "\u751F\u7269", pageTitle: "\u751F\u7269\u7B5B\u9009", url: bw("\u751F\u7269\u7B5B\u9009") },
  { name: "\u83DC\u80B4", pageTitle: "\u98DF\u7269\u7B5B\u9009", url: bw("\u98DF\u7269\u7B5B\u9009") },
  { name: "\u5BB6\u5177", pageTitle: "\u5BB6\u5177\u7B5B\u9009", url: bw("\u5BB6\u5177\u7B5B\u9009") },
  { name: "\u670D\u9970", pageTitle: "\u670D\u9970\u7B5B\u9009", url: bw("\u670D\u9970\u7B5B\u9009") }
];
var sleep = (ms) => new Promise((resolve2) => setTimeout(resolve2, ms));
var CodexBwikiSourceError = class extends Error {
  /**
   * @param {'blocked'|'upstream'|'network'|'timeout'|'malformed'|'empty-list'|'config'} kind
   * @param {string} message
   * @param {{ status?: number, cause?: unknown }} [details]
   */
  constructor(kind, message, details = {}) {
    super(message);
    this.name = "CodexBwikiSourceError";
    this.kind = kind;
    this.status = details.status;
    if (details.cause !== void 0) this.cause = details.cause;
  }
};
function chunk(list4, size) {
  const chunks = [];
  for (let index = 0; index < list4.length; index += size) {
    chunks.push(list4.slice(index, index + size));
  }
  return chunks;
}
function revisionContent(revision) {
  if (!revision) return "";
  if (typeof revision.content === "string") return revision.content;
  if (typeof revision["*"] === "string") return revision["*"];
  const main = revision.slots?.main;
  if (typeof main === "string") return main;
  if (typeof main?.content === "string") return main.content;
  if (typeof main?.["*"] === "string") return main["*"];
  return "";
}
function createCodexBwikiSource({
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
  timeoutMs = 15e3,
  retries = 1,
  retryDelayMs = 800,
  delayMs = 100,
  batchSize = 50,
  listUrl = BWIKI_LIST_URL,
  apiUrl = BWIKI_API_URL,
  inventoryPages = BWIKI_INVENTORY_PAGES,
  miscCategory = BWIKI_MISC_CATEGORY,
  log: log3 = log
} = {}) {
  if (typeof fetchImpl !== "function") {
    throw new CodexBwikiSourceError("config", "createCodexBwikiSource \u9700\u8981\u53EF\u7528\u7684 fetch");
  }
  async function requestText(url, attempt = 0) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    let body;
    try {
      response = await fetchImpl(url, {
        method: "GET",
        redirect: "follow",
        headers: {
          "user-agent": BWIKI_USER_AGENT,
          accept: "text/html,application/json;q=0.9,*/*;q=0.5",
          "accept-language": "zh-CN,zh;q=0.9"
        },
        signal: controller.signal
      });
      body = await response.text();
    } catch (error) {
      if (attempt < retries) {
        await sleep(retryDelayMs);
        return requestText(url, attempt + 1);
      }
      const timedOut = error?.name === "AbortError";
      throw new CodexBwikiSourceError(
        timedOut ? "timeout" : "network",
        timedOut ? "BWIKI \u8BF7\u6C42\u8D85\u65F6" : "\u65E0\u6CD5\u8FDE\u63A5 BWIKI",
        { cause: error }
      );
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok || isBlockedBwikiPage(response.status, body)) {
      if (isBlockedBwikiPage(response.status, body)) {
        throw new CodexBwikiSourceError("blocked", "BWIKI \u62E6\u622A\u6216\u8981\u6C42\u4EBA\u673A\u9A8C\u8BC1", { status: response.status });
      }
      if (response.status >= 500 && attempt < retries) {
        await sleep(retryDelayMs);
        return requestText(url, attempt + 1);
      }
      throw new CodexBwikiSourceError("upstream", `BWIKI \u8FD4\u56DE HTTP ${response.status}`, {
        status: response.status
      });
    }
    return body;
  }
  function parseRawPages(payload, batchTitles, rowsByTitle, fetchedAt, into) {
    const query = payload?.query;
    if (!query || !Array.isArray(query.pages)) {
      throw new CodexBwikiSourceError("malformed", "BWIKI API \u8FD4\u56DE\u683C\u5F0F\u4E0D\u7B26\u5408\u9884\u671F");
    }
    const normalized = /* @__PURE__ */ new Map();
    for (const entry of Array.isArray(query.normalized) ? query.normalized : []) {
      if (entry?.from && entry?.to) normalized.set(normalizeTitle(entry.from), normalizeTitle(entry.to));
    }
    const redirects = /* @__PURE__ */ new Map();
    for (const entry of Array.isArray(query.redirects) ? query.redirects : []) {
      if (entry?.from && entry?.to) redirects.set(normalizeTitle(entry.from), normalizeTitle(entry.to));
    }
    const pagesByTitle = /* @__PURE__ */ new Map();
    for (const page of query.pages) {
      const title = normalizeTitle(page?.title);
      if (title) pagesByTitle.set(title, page);
    }
    for (const requested of batchTitles) {
      const normalizedTitle = normalized.get(normalizeTitle(requested)) ?? normalizeTitle(requested);
      const resolvedTitle = redirects.get(normalizedTitle) ?? normalizedTitle;
      const page = pagesByTitle.get(resolvedTitle) ?? pagesByTitle.get(normalizeTitle(requested));
      const row2 = rowsByTitle.get(requested);
      const revision = Array.isArray(page?.revisions) ? page.revisions[0] : void 0;
      const content = revisionContent(revision);
      if (!page || page.missing === true || page.invalid === true || content === "") {
        into.failedPages.push({
          title: requested,
          ok: false,
          reason: "fetch-failed",
          icon: row2?.icon ?? "",
          listRow: row2
        });
        continue;
      }
      const raw = {
        pageid: page.pageid ?? null,
        revision: revision?.revid ?? page.lastrevid ?? null,
        timestamp: revision?.timestamp ?? null,
        content,
        icon: row2?.icon ?? ""
      };
      into.items[requested] = raw;
      into.pages.push({
        title: requested,
        ...raw,
        fetchedAt,
        listRow: row2
      });
    }
  }
  async function fetchCategoryMembers(categoryTitle) {
    const params = new URLSearchParams({
      action: "query",
      list: "categorymembers",
      cmtitle: categoryTitle,
      cmnamespace: "0",
      cmlimit: "500",
      format: "json",
      formatversion: "2"
    });
    const text = await requestText(`${apiUrl}?${params.toString()}`);
    let payload;
    try {
      payload = JSON.parse(text);
    } catch (error) {
      throw new CodexBwikiSourceError("malformed", "BWIKI \u5206\u7C7B\u6210\u5458\u8FD4\u56DE\u7684\u4E0D\u662F JSON", { cause: error });
    }
    const members = payload?.query?.categorymembers;
    if (!Array.isArray(members)) {
      throw new CodexBwikiSourceError("malformed", "BWIKI \u5206\u7C7B\u6210\u5458\u8FD4\u56DE\u683C\u5F0F\u4E0D\u7B26\u5408\u9884\u671F");
    }
    return [...new Set(
      members.filter((member) => member?.ns === 0 && typeof member.title === "string").map((member) => normalizeTitle(member.title)).filter(Boolean)
    )];
  }
  async function fetch({ onList, onBatch, onInventory } = {}) {
    log3.info("codex.bwiki.fetch.start", { listUrl });
    const listHtml = await requestText(listUrl);
    const primaryRows = extractBwikiListRows(listHtml);
    if (primaryRows.length === 0) {
      throw new CodexBwikiSourceError("empty-list", "BWIKI \u79CD\u690D\u6750\u6599\u5217\u8868\u4E3A\u7A7A\uFF0C\u5DF2\u4FDD\u7559\u65E7\u6570\u636E");
    }
    const inventoryGroups = [
      {
        name: "\u79CD\u690D\u6750\u6599",
        pageTitle: "\u79CD\u690D\u6750\u6599\u7B5B\u9009",
        url: listUrl,
        titles: primaryRows.map((row2) => row2.title)
      }
    ];
    const memberRows = [];
    for (const [index, page] of inventoryPages.entries()) {
      if (index > 0 && delayMs > 0) await sleep(delayMs);
      const html = await requestText(page.url);
      const pageRows = extractBwikiListRows(html);
      if (pageRows.length === 0) {
        throw new CodexBwikiSourceError("empty-list", `BWIKI ${page.name}\u7B5B\u9009\u9875\u6210\u5458\u4E3A\u7A7A\uFF0C\u5DF2\u4FDD\u7559\u65E7\u6570\u636E`);
      }
      inventoryGroups.push({
        name: page.name,
        pageTitle: page.pageTitle,
        url: page.url,
        titles: pageRows.map((row2) => row2.title)
      });
      memberRows.push(...pageRows);
      onInventory?.({
        page: index + 2,
        total: inventoryPages.length + 1,
        name: page.name,
        titles: pageRows.length
      });
    }
    if (miscCategory) {
      const miscTitles = await fetchCategoryMembers(miscCategory);
      if (miscTitles.length === 0) {
        throw new CodexBwikiSourceError("empty-list", "BWIKI \u6742\u7269\u5206\u7C7B\u6210\u5458\u4E3A\u7A7A\uFF0C\u5DF2\u4FDD\u7559\u65E7\u6570\u636E");
      }
      inventoryGroups.push({
        name: "\u6742\u7269",
        pageTitle: miscCategory,
        url: BWIKI_MISC_URL,
        titles: miscTitles
      });
      memberRows.push(...miscTitles.map((title) => ({ title, group: "\u6742\u7269", icon: "" })));
      onInventory?.({
        page: inventoryPages.length + 2,
        total: inventoryPages.length + 2,
        name: "\u6742\u7269",
        titles: miscTitles.length
      });
    }
    const rows = [];
    const seenTitles = /* @__PURE__ */ new Set();
    for (const row2 of [...primaryRows, ...memberRows]) {
      const key = normalizeTitle(row2.title);
      if (!key || seenTitles.has(key)) continue;
      seenTitles.add(key);
      rows.push({ ...row2, title: key });
    }
    const rowsByTitle = new Map(rows.map((row2) => [normalizeTitle(row2.title), row2]));
    const titles = rows.map((row2) => normalizeTitle(row2.title));
    const items = {};
    const pages = [];
    const failedPages = [];
    const batches = chunk(titles, batchSize);
    const fetchedAt = new Date(now()).toISOString();
    log3.info("codex.bwiki.list", { rows: rows.length, batches: batches.length });
    onList?.(rows.length);
    for (const [index, batch] of batches.entries()) {
      if (index > 0 && delayMs > 0) await sleep(delayMs);
      const params = new URLSearchParams({
        action: "query",
        prop: "revisions",
        rvslots: "main",
        rvprop: "content|timestamp|ids",
        format: "json",
        formatversion: "2",
        redirects: "1",
        titles: batch.join("|")
      });
      const text = await requestText(`${apiUrl}?${params.toString()}`);
      let payload;
      try {
        payload = JSON.parse(text);
      } catch (error) {
        throw new CodexBwikiSourceError("malformed", "BWIKI API \u8FD4\u56DE\u7684\u4E0D\u662F JSON", { cause: error });
      }
      parseRawPages(payload, batch, rowsByTitle, fetchedAt, { items, pages, failedPages });
      log3.info("codex.bwiki.batch", { batch: index + 1, total: batches.length, pages: batch.length });
      onBatch?.({ batch: index + 1, total: batches.length, pages: batch.length, processed: Math.min((index + 1) * batchSize, titles.length) });
    }
    const snapshot = {
      schema: 1,
      source: BWIKI_SOURCE_LABEL,
      sourceUrl: listUrl,
      fetchedAt,
      listPage: { title: "\u79CD\u690D\u6750\u6599\u7B5B\u9009", url: listUrl },
      rows: rows.map((row2) => ({ title: row2.title, group: row2.group, icon: row2.icon })),
      items,
      failedPages
    };
    const inventory = {
      schema: 1,
      source: INVENTORY_SOURCE_LABEL,
      sourceUrl: BWIKI_INDEX_URL,
      fetchedAt,
      groups: inventoryGroups
    };
    log3.info("codex.bwiki.inventory", {
      groups: inventory.groups.length,
      members: inventory.groups.reduce((sum, group) => sum + group.titles.length, 0)
    });
    log3.info("codex.bwiki.fetch.done", {
      rows: rows.length,
      items: pages.length,
      failed: failedPages.length
    });
    return { ...snapshot, pages, inventory };
  }
  return { fetch, sourceLabel: BWIKI_SOURCE_LABEL, listUrl, apiUrl, inventoryPages };
}

// src/host/codex-data-store.js
import { createHash } from "node:crypto";
import { readFile as readFile5, stat as stat2 } from "node:fs/promises";
import { homedir as osHomedir2 } from "node:os";
import { join as join3 } from "node:path";
import { fileURLToPath as fileURLToPath4 } from "node:url";

// src/shared/codex-merge.js
var PLANTING_CATEGORY = "\u79CD\u690D\u6750\u6599";
var PLANTING_SUBCATEGORIES = ["\u79CD\u5B50", "\u690D\u682A", "\u80A5\u6599"];
var NEIGHBOR_CATEGORY = "\u53CB\u90BB";
var DEFAULT_CATEGORY_ORDER = [
  "\u5BB6\u5177",
  "\u670D\u9970",
  "\u5986\u5BB9",
  "\u53D1\u578B",
  "\u751F\u7269",
  "\u690D\u7269",
  "\u83DC\u80B4",
  "\u9732\u5361\u679C\u5B9E",
  "\u6742\u7269",
  PLANTING_CATEGORY
];
var zhCollator = new Intl.Collator("zh-Hans-CN");
var nonEmpty = (value) => typeof value === "string" && value.trim() !== "";
function addAlias(item, name2) {
  const target = normalizeTitle(name2);
  if (!target || target === normalizeTitle(item.name)) return;
  if (target === normalizeTitle(item.aliases?.find?.((alias) => normalizeTitle(alias) === target) ?? "")) {
    if ((item.aliases ?? []).some((alias) => normalizeTitle(alias) === target)) return;
  }
  if (!(item.aliases ?? []).some((alias) => normalizeTitle(alias) === target)) {
    item.aliases = [...item.aliases ?? [], name2];
  }
}
function mergeCodexFacts(baseFacts, bwikiFacts = [], fallbackFacts = []) {
  const merged = [];
  const index = /* @__PURE__ */ new Map();
  const push = (fact) => {
    const label = String(fact?.label ?? "").trim();
    if (!label) return;
    const value = String(fact?.value ?? "");
    index.set(label, merged.length);
    merged.push({ label, value });
  };
  for (const fact of Array.isArray(baseFacts) ? baseFacts : []) push(fact);
  const overwritten = [];
  for (const fact of Array.isArray(bwikiFacts) ? bwikiFacts : []) {
    const label = String(fact?.label ?? "").trim();
    if (!label) continue;
    const value = String(fact?.value ?? "");
    if (!nonEmpty(value)) continue;
    if (!index.has(label)) {
      index.set(label, merged.length);
      merged.push({ label, value });
      continue;
    }
    const at = index.get(label);
    if (nonEmpty(merged[at].value) && merged[at].value !== value) overwritten.push(label);
    merged[at] = { label, value };
  }
  for (const fact of Array.isArray(fallbackFacts) ? fallbackFacts : []) {
    const label = String(fact?.label ?? "").trim();
    const value = String(fact?.value ?? "");
    if (!label || !nonEmpty(value) || index.has(label)) continue;
    index.set(label, merged.length);
    merged.push({ label, value });
  }
  return { facts: merged, overwritten };
}
function applyPriceField(item, field, next, overwritten) {
  if (!next) return;
  const before = item[field];
  if (before && (before.amount !== next.amount || before.currency !== next.currency)) overwritten.push(field);
  item[field] = next;
}
function applyBwikiPatchToItem(base, patch, fallbackFacts = []) {
  const item = {
    ...base,
    ...Array.isArray(base.aliases) ? { aliases: [...base.aliases] } : {},
    facts: Array.isArray(base.facts) ? base.facts.map((fact) => ({ ...fact })) : []
  };
  const overwritten = [];
  if (nonEmpty(patch?.name) && normalizeTitle(patch.name) !== normalizeTitle(item.name)) {
    overwritten.push("name");
    const oldName = item.name;
    item.name = patch.name;
    addAlias(item, oldName);
    if (Array.isArray(item.aliases)) {
      item.aliases = item.aliases.filter((alias) => normalizeTitle(alias) !== normalizeTitle(patch.name));
    }
  }
  if (nonEmpty(patch?.description) && item.description !== patch.description) {
    if (nonEmpty(item.description)) overwritten.push("description");
    item.description = patch.description;
  }
  if (nonEmpty(patch?.icon) && item.icon !== patch.icon) {
    if (nonEmpty(item.icon)) overwritten.push("icon");
    item.icon = patch.icon;
  }
  applyPriceField(item, "purchasePrice", patch?.purchasePrice ?? null, overwritten);
  applyPriceField(item, "sellPrice", patch?.sellPrice ?? null, overwritten);
  const { facts, overwritten: factOverwrites } = mergeCodexFacts(item.facts, patch?.facts ?? [], fallbackFacts);
  item.facts = facts;
  overwritten.push(...factOverwrites);
  return { item, overwritten };
}
function fallbackFactsFor(gameSource, id) {
  const gameId = String(id ?? "").replace(/^xinggu:/, "");
  return gameSource?.fallbackFacts?.(gameId) ?? [];
}
function makeNewItem(record, id, gameSource) {
  const fallbackFacts = fallbackFactsFor(gameSource, id);
  const { facts } = mergeCodexFacts([], record.facts, fallbackFacts);
  const item = {
    id,
    name: record.name ?? record.title,
    category: record.category,
    subcategory: record.subcategory,
    quality: "",
    qualityLevel: null,
    icon: record.icon ?? "",
    description: record.description ?? "",
    facts
  };
  if (record.purchasePrice) item.purchasePrice = record.purchasePrice;
  if (record.sellPrice) item.sellPrice = record.sellPrice;
  return item;
}
function enrichmentFacts(record, id, gameSource) {
  return fallbackFactsFor(gameSource, id);
}
function cleanOverlayPatch(record, id, gameSource) {
  const patch = { name: record.name ?? record.title };
  if (nonEmpty(record.description)) patch.description = record.description;
  if (nonEmpty(record.icon)) patch.icon = record.icon;
  if (record.purchasePrice) patch.purchasePrice = record.purchasePrice;
  if (record.sellPrice) patch.sellPrice = record.sellPrice;
  patch.facts = Array.isArray(record.facts) ? record.facts : [];
  const fallback = enrichmentFacts(record, id, gameSource);
  return { bwiki: patch, gameFallback: fallback.length > 0 ? { facts: fallback } : void 0 };
}
function mergeCodexItems({
  baseItems = [],
  baseCategories = [],
  bwikiPages = [],
  gameSource = null,
  source = {}
}) {
  const items = baseItems.map((item) => ({
    ...item,
    ...Array.isArray(item.aliases) ? { aliases: [...item.aliases] } : {},
    facts: Array.isArray(item.facts) ? item.facts.map((fact) => ({ ...fact })) : []
  }));
  const itemById = new Map(items.map((item) => [item.id, item]));
  const byName = /* @__PURE__ */ new Map();
  const byAlias = /* @__PURE__ */ new Map();
  for (const item of items) {
    const key = normalizeTitle(item.name);
    if (key && !byName.has(key)) byName.set(key, item);
    for (const alias of item.aliases ?? []) {
      const aliasKey = normalizeTitle(alias);
      if (aliasKey && !byAlias.has(aliasKey)) byAlias.set(aliasKey, item);
    }
  }
  const findExisting = (title) => {
    const key = normalizeTitle(title);
    return byName.get(key) ?? byAlias.get(key) ?? null;
  };
  const parsedByTitle = /* @__PURE__ */ new Map();
  for (const page of Array.isArray(bwikiPages) ? bwikiPages : []) {
    const titleKey = normalizeTitle(page?.title);
    if (!titleKey || parsedByTitle.has(titleKey)) continue;
    const record = page?.ok !== void 0 ? page : bwikiPageToRecord(page.title, page, { listRow: page.listRow ?? page });
    parsedByTitle.set(titleKey, record);
  }
  const parsed = [...parsedByTitle.values()];
  const gaps = {
    generatedAt: source?.fetchedAt ?? null,
    source: source?.label ?? "",
    batch: {
      name: "\u5168\u5206\u7C7B\u56FE\u9274",
      totalRows: parsed.length,
      importedNew: 0,
      updatedExisting: 0,
      existingUpdates: {}
    },
    missingItems: [],
    ambiguousItems: [],
    idConflicts: [],
    unclassified: [],
    priceMissing: [],
    priceUnparsed: [],
    failedPages: [],
    qualityMissing: [],
    missingFields: [],
    overwrittenFields: [],
    categories: [],
    totals: {}
  };
  const records = [];
  const overwritten = /* @__PURE__ */ new Map();
  const overwrittenText = /* @__PURE__ */ new Map();
  const addOverwritten = (label, title) => {
    if (!label) return;
    if (!overwritten.has(label)) overwritten.set(label, /* @__PURE__ */ new Set());
    overwritten.get(label).add(title);
  };
  const priceGapsFor = (record, category, title) => {
    for (const [field, rawKey, parsedKey] of [
      ["purchasePrice", "\u8D2D\u4E70\u4EF7", "purchasePrice"],
      ["sellPrice", "\u552E\u4EF7", "sellPrice"]
    ]) {
      const raw = record.rawValues?.[rawKey] ?? "";
      if (raw === "") {
        gaps.priceMissing.push({ field, title, category: category ?? null });
      } else if (!record[parsedKey]) {
        gaps.priceUnparsed.push({ field, title, category: category ?? null, raw });
      }
    }
  };
  const candidateGroups = /* @__PURE__ */ new Map();
  const prepared = [];
  for (const record of parsed) {
    if (!record.ok) {
      gaps.failedPages.push({
        title: record.title,
        category: record.category ?? null,
        reason: record.reason ?? "parse-failed"
      });
      continue;
    }
    priceGapsFor(record, record.category, record.title);
    const recordName = record.name ?? record.title;
    const existing = findExisting(recordName);
    if (existing) {
      prepared.push({ record, existing, gameId: null, id: existing.id, target: "existing" });
      continue;
    }
    const resolution = gameSource?.resolve ? gameSource.resolve(recordName, { category: record.category }) : { status: "not-found", ids: [], candidates: [] };
    if (resolution.status === "not-found") {
      gaps.missingItems.push({ title: record.title, category: record.category ?? null, group: record.listGroup ?? "" });
      continue;
    }
    if (resolution.status === "ambiguous") {
      gaps.ambiguousItems.push({
        title: record.title,
        category: record.category ?? null,
        group: record.listGroup ?? "",
        ids: resolution.ids,
        candidates: resolution.candidates?.map((candidate) => candidate.id) ?? resolution.ids
      });
      continue;
    }
    const id = `xinggu:${resolution.id}`;
    const bucket = candidateGroups.get(id) ?? [];
    bucket.push(record.title);
    candidateGroups.set(id, bucket);
    prepared.push({ record, existing: null, gameId: resolution.id, id, target: "candidate" });
  }
  const conflicts = /* @__PURE__ */ new Set();
  for (const [id, titles] of candidateGroups) {
    if (titles.length > 1) {
      for (const title of titles) {
        conflicts.add(`${title}\0${id}`);
        gaps.idConflicts.push({
          title,
          id,
          ids: [id],
          category: parsed.find((record) => normalizeTitle(record.title) === normalizeTitle(title))?.category ?? null,
          reason: "multiple-titles-same-id",
          titles
        });
      }
    }
  }
  const factsPresence = /* @__PURE__ */ new Map();
  const activeRecords = [];
  for (const entry of prepared) {
    const { record } = entry;
    if (conflicts.has(`${record.title}\0${entry.id}`)) continue;
    activeRecords.push(record);
    const labels = new Set((record.facts ?? []).map((fact) => fact.label));
    for (const [label] of factsPresence) {
      if (!labels.has(label)) {
        const entryMissing = factsPresence.get(label);
        entryMissing.titles.push(record.title);
      }
    }
    for (const label of labels) {
      if (!factsPresence.has(label)) factsPresence.set(label, { total: 0, titles: [] });
      factsPresence.get(label).total += 1;
    }
  }
  for (const [label, info] of factsPresence) {
    if (info.titles.length > 0) {
      gaps.missingFields.push({ field: label, missing: info.titles.length, total: info.total + info.titles.length, titles: info.titles });
    }
  }
  gaps.missingFields = [];
  for (const [label, info] of factsPresence) {
    const total = activeRecords.length;
    const present = activeRecords.filter((record) => (record.facts ?? []).some((fact) => fact.label === label)).length;
    if (present < total) {
      gaps.missingFields.push({
        field: label,
        missing: total - present,
        total,
        titles: activeRecords.filter((record) => !(record.facts ?? []).some((fact) => fact.label === label)).map((record) => record.title)
      });
    }
  }
  for (const entry of prepared) {
    const { record, id } = entry;
    if (conflicts.has(`${record.title}\0${id}`)) continue;
    if (entry.target === "existing") {
      const existing = entry.existing;
      const { item: item2, overwritten: overwrittenKeys } = applyBwikiPatchToItem(
        existing,
        cleanOverlayPatch(record, id, gameSource).bwiki,
        enrichmentFacts(record, id, gameSource)
      );
      itemById.set(id, item2);
      const at = items.findIndex((candidate) => candidate.id === id);
      if (at >= 0) items[at] = item2;
      for (const key of overwrittenKeys) addOverwritten(key, record.title);
      gaps.batch.updatedExisting += 1;
      gaps.batch.existingUpdates[item2.category] = (gaps.batch.existingUpdates[item2.category] ?? 0) + 1;
      const patch2 = cleanOverlayPatch(record, id, gameSource);
      records.push({
        kind: "update",
        id,
        title: record.title,
        provenance: provenanceOf(record, source),
        ...patch2
      });
      continue;
    }
    if (entry.target !== "candidate") continue;
    if (itemById.has(id)) {
      const existing = itemById.get(id);
      const { item: item2, overwritten: overwrittenKeys } = applyBwikiPatchToItem(
        existing,
        cleanOverlayPatch(record, id, gameSource).bwiki,
        enrichmentFacts(record, id, gameSource)
      );
      itemById.set(id, item2);
      const at = items.findIndex((candidate) => candidate.id === id);
      if (at >= 0) items[at] = item2;
      for (const key of overwrittenKeys) addOverwritten(key, record.title);
      gaps.batch.updatedExisting += 1;
      gaps.batch.existingUpdates[item2.category] = (gaps.batch.existingUpdates[item2.category] ?? 0) + 1;
      const patch2 = cleanOverlayPatch(record, id, gameSource);
      records.push({
        kind: "update",
        id,
        title: record.title,
        provenance: provenanceOf(record, source),
        ...patch2
      });
      continue;
    }
    if (!record.category) {
      gaps.unclassified.push({
        title: record.title,
        category: null,
        group: record.listGroup ?? "",
        kind: record.categoryKind ?? ""
      });
      continue;
    }
    const item = makeNewItem(record, id, gameSource);
    items.push(item);
    itemById.set(id, item);
    gaps.batch.importedNew += 1;
    gaps.qualityMissing.push({ title: record.title, category: item.category });
    const patch = cleanOverlayPatch(record, id, gameSource);
    records.push({
      kind: "new",
      id,
      title: record.title,
      provenance: provenanceOf(record, source),
      ...patch,
      item
    });
  }
  gaps.overwrittenFields = [...overwritten.entries()].map(([field, titles]) => ({ field, count: titles.size, titles: [...titles] })).sort((left, right) => left.field.localeCompare(right.field));
  gaps.batch.totalRows = parsed.length;
  gaps.totals = {
    bwikiRows: parsed.length,
    importedNew: gaps.batch.importedNew,
    updatedExisting: gaps.batch.updatedExisting,
    missingItems: gaps.missingItems.length,
    ambiguousItems: gaps.ambiguousItems.length,
    idConflicts: gaps.idConflicts.length,
    unclassified: gaps.unclassified.length,
    priceMissing: gaps.priceMissing.length,
    priceUnparsed: gaps.priceUnparsed.length,
    qualityMissing: gaps.qualityMissing.length,
    failedPages: gaps.failedPages.length
  };
  gaps.categories = summarizeGapCategories({
    items,
    baseCategories,
    gaps,
    records
  });
  return { items, records, gaps, parsed };
}
function provenanceOf(record, source = {}) {
  return {
    source: BWIKI_SOURCE_LABEL_FOR_RECORDS,
    url: `https://wiki.biligame.com/xbgd/${encodeURIComponent(record.title)}`,
    fetchedAt: record.fetchedAt ?? source?.fetchedAt ?? null,
    pageid: record.pageid ?? null,
    revision: record.revision ?? null,
    revisionTimestamp: record.timestamp ?? null
  };
}
var BWIKI_SOURCE_LABEL_FOR_RECORDS = "BWIKI \u661F\u5E03\u8C37\u5730\u56FE\u9274";
function summarizeGapCategories({ items, baseCategories, gaps, records = [] }) {
  const order = Array.isArray(baseCategories) && baseCategories.length > 0 ? baseCategories.map((category) => category.id) : [...DEFAULT_CATEGORY_ORDER, NEIGHBOR_CATEGORY];
  if (!order.includes(PLANTING_CATEGORY)) order.splice(order.indexOf(NEIGHBOR_CATEGORY) >= 0 ? order.indexOf(NEIGHBOR_CATEGORY) : order.length, 0, PLANTING_CATEGORY);
  const counts = /* @__PURE__ */ new Map();
  for (const item of items) counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
  const summarize = (kind) => {
    const result = {};
    for (const gap of gaps[kind] ?? []) {
      const key = gap.category ?? "unclassified";
      result[key] = (result[key] ?? 0) + 1;
    }
    return result;
  };
  const missing = summarize("missingItems");
  const ambiguous = summarize("ambiguousItems");
  const conflicts = summarize("idConflicts");
  const unclassified = summarize("unclassified");
  const failed = summarize("failedPages");
  const priceMissing = summarize("priceMissing");
  const priceUnparsed = summarize("priceUnparsed");
  const importedByCategory = /* @__PURE__ */ new Map();
  const processedCategories = /* @__PURE__ */ new Set();
  for (const record of records) {
    const category = record?.item?.category ?? items.find((item) => item.id === record?.id)?.category ?? null;
    if (!category) continue;
    processedCategories.add(category);
    if (record.kind === "new") {
      importedByCategory.set(category, (importedByCategory.get(category) ?? 0) + 1);
    }
  }
  return order.filter((id) => id !== NEIGHBOR_CATEGORY).map((id) => {
    const pending = (missing[id] ?? 0) + (ambiguous[id] ?? 0) + (conflicts[id] ?? 0) + (unclassified[id] ?? 0) + (failed[id] ?? 0);
    return {
      id,
      name: id,
      count: counts.get(id) ?? 0,
      status: processedCategories.has(id) && pending === 0 ? "complete" : "pending",
      importedNew: importedByCategory.get(id) ?? 0,
      updatedExisting: gaps.batch.existingUpdates?.[id] ?? 0,
      missingItems: missing[id] ?? 0,
      ambiguousItems: ambiguous[id] ?? 0,
      idConflicts: conflicts[id] ?? 0,
      unclassified: unclassified[id] ?? 0,
      priceMissing: priceMissing[id] ?? 0,
      priceUnparsed: priceUnparsed[id] ?? 0,
      failedPages: failed[id] ?? 0
    };
  });
}
function recomputeCodexCategories(baseCategories, items, neighborCount = 0) {
  const base = Array.isArray(baseCategories) ? baseCategories : [];
  const order = base.map((category) => category.id);
  if (!order.includes(PLANTING_CATEGORY)) {
    const at = order.includes(NEIGHBOR_CATEGORY) ? order.indexOf(NEIGHBOR_CATEGORY) : order.length;
    order.splice(at, 0, PLANTING_CATEGORY);
  }
  for (const id of DEFAULT_CATEGORY_ORDER) {
    if (!order.includes(id)) order.push(id);
  }
  const counts = /* @__PURE__ */ new Map();
  const subs = /* @__PURE__ */ new Map();
  for (const item of items) {
    counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    const sub = String(item.subcategory ?? "");
    if (!sub) continue;
    const key = `${item.category}\0${sub}`;
    subs.set(key, (subs.get(key) ?? 0) + 1);
  }
  const categoryOrder = (id, baseOrder) => {
    if (id === PLANTING_CATEGORY) return PLANTING_SUBCATEGORIES;
    return baseOrder;
  };
  const result = [];
  for (const id of order) {
    if (id === NEIGHBOR_CATEGORY) {
      const old2 = base.find((category) => category.id === id);
      result.push({ id, name: old2?.name ?? id, count: neighborCount || old2?.count || 0, subcategories: [] });
      continue;
    }
    const old = base.find((category) => category.id === id);
    if (!counts.has(id) && !old) continue;
    const oldOrder = (old?.subcategories ?? []).map((sub) => sub.id ?? sub.name);
    const preferred = categoryOrder(id, oldOrder);
    const present = /* @__PURE__ */ new Set();
    for (const [key] of subs) {
      const [category, sub] = key.split("\0");
      if (category === id) present.add(sub);
    }
    const ordered = [
      ...preferred.filter((sub) => present.has(sub)),
      ...[...present].filter((sub) => !preferred.includes(sub)).sort((a, b) => zhCollator.compare(a, b))
    ];
    result.push({
      id,
      name: old?.name ?? id,
      count: counts.get(id) ?? 0,
      subcategories: ordered.map((sub) => ({ id: sub, name: sub, count: subs.get(`${id}\0${sub}`) ?? 0 }))
    });
  }
  return result;
}

// src/host/codex-data-store.js
var CODEX_OVERLAY_SCHEMA = 1;
function toPath2(filePath) {
  return filePath instanceof URL ? fileURLToPath4(filePath) : String(filePath);
}
function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function nonEmpty2(value) {
  return typeof value === "string" && value.trim() !== "";
}
function resolveCodexOverlayPath({ env = process.env, homedir: homedir2 = osHomedir2() } = {}) {
  const explicit = typeof env?.PETIT_PLANET_CODEX_OVERLAY === "string" ? env.PETIT_PLANET_CODEX_OVERLAY.trim() : "";
  if (explicit !== "") return explicit;
  const configured = typeof env?.DSH_HOME === "string" ? env.DSH_HOME.trim() : "";
  const base = configured !== "" ? configured : join3(homedir2, ".dsh");
  return join3(base, "petit-planet", "codex-overlay.json");
}
function validPrice(value) {
  return isObject(value) && Number.isFinite(value.amount) && value.amount >= 0 && nonEmpty2(value.currency);
}
function validFacts(facts) {
  return Array.isArray(facts) && facts.every((fact) => isObject(fact) && nonEmpty2(fact.label) && typeof fact.value === "string");
}
function validatePatch(patch, context) {
  if (!isObject(patch)) return `${context}.bwiki \u4E0D\u662F\u5BF9\u8C61`;
  if (patch.name !== void 0 && !nonEmpty2(patch.name)) return `${context}.bwiki.name \u65E0\u6548`;
  if (patch.description !== void 0 && typeof patch.description !== "string") {
    return `${context}.bwiki.description \u65E0\u6548`;
  }
  if (patch.icon !== void 0 && typeof patch.icon !== "string") return `${context}.bwiki.icon \u65E0\u6548`;
  if (patch.purchasePrice !== void 0 && patch.purchasePrice !== null && !validPrice(patch.purchasePrice)) {
    return `${context}.bwiki.purchasePrice \u65E0\u6548`;
  }
  if (patch.sellPrice !== void 0 && patch.sellPrice !== null && !validPrice(patch.sellPrice)) {
    return `${context}.bwiki.sellPrice \u65E0\u6548`;
  }
  if (patch.facts !== void 0 && !validFacts(patch.facts)) return `${context}.bwiki.facts \u65E0\u6548`;
  if (patch.gameFallback !== void 0) {
    if (!isObject(patch.gameFallback) || !validFacts(patch.gameFallback.facts)) {
      return `${context}.bwiki.gameFallback \u65E0\u6548`;
    }
  }
  return null;
}
function validateRecordItem(item, id) {
  if (!isObject(item)) return `records \u6761\u76EE ${id} \u7F3A\u5C11 item`;
  if (item.id !== id) return `records \u6761\u76EE ${id} \u7684 item.id \u4E0D\u4E00\u81F4`;
  if (!nonEmpty2(item.name)) return `records \u6761\u76EE ${id} \u7F3A\u5C11\u540D\u79F0`;
  if (!nonEmpty2(item.category)) return `records \u6761\u76EE ${id} \u7F3A\u5C11\u5206\u7C7B`;
  if (typeof item.subcategory !== "string") return `records \u6761\u76EE ${id} \u7684\u5B50\u7C7B\u65E0\u6548`;
  if (!validFacts(item.facts)) return `records \u6761\u76EE ${id} \u7684 facts \u65E0\u6548`;
  if (item.purchasePrice !== void 0 && item.purchasePrice !== null && !validPrice(item.purchasePrice)) {
    return `records \u6761\u76EE ${id} \u7684 purchasePrice \u65E0\u6548`;
  }
  if (item.sellPrice !== void 0 && item.sellPrice !== null && !validPrice(item.sellPrice)) {
    return `records \u6761\u76EE ${id} \u7684 sellPrice \u65E0\u6548`;
  }
  return null;
}
function validateCodexOverlay(overlay, { catalog } = {}) {
  if (!isObject(overlay)) return { ok: false, reason: "overlay-not-object" };
  if (overlay.schema !== CODEX_OVERLAY_SCHEMA) return { ok: false, reason: "schema-mismatch" };
  if (!Array.isArray(overlay.records)) return { ok: false, reason: "records-not-array" };
  if (overlay.baseVersion !== void 0 && catalog?.version !== void 0 && String(overlay.baseVersion) !== String(catalog.version)) {
    return { ok: false, reason: "base-version-mismatch" };
  }
  const seen = /* @__PURE__ */ new Set();
  for (const [index, record] of overlay.records.entries()) {
    if (!isObject(record)) return { ok: false, reason: `record-${index}-not-object` };
    if (record.kind !== "update" && record.kind !== "new") {
      return { ok: false, reason: `record-${index}-kind-invalid` };
    }
    if (!nonEmpty2(record.id)) return { ok: false, reason: `record-${index}-id-invalid` };
    if (seen.has(record.id)) return { ok: false, reason: `record-duplicate-id` };
    seen.add(record.id);
    const patchError = validatePatch(record.bwiki, `record-${index}`);
    if (patchError) return { ok: false, reason: patchError };
    if (record.kind === "new") {
      const itemError = validateRecordItem(record.item, record.id);
      if (itemError) return { ok: false, reason: itemError };
    }
    if (record.gameFallback !== void 0) {
      if (!isObject(record.gameFallback) || !validFacts(record.gameFallback.facts)) {
        return { ok: false, reason: `record-${index}-gameFallback-invalid` };
      }
    }
  }
  return { ok: true };
}
function cloneItem(item) {
  return {
    ...item,
    ...Array.isArray(item.aliases) ? { aliases: [...item.aliases] } : {},
    ...Array.isArray(item.facts) ? { facts: item.facts.map((fact) => ({ ...fact })) } : {}
  };
}
function fallbackFactsOf(record) {
  const facts = record.gameFallback?.facts;
  if (Array.isArray(facts)) return facts;
  return [];
}
function applyCodexOverlay(catalog, overlay) {
  const baseItems = Array.isArray(catalog?.items) ? catalog.items : [];
  const items = baseItems.map(cloneItem);
  const byId = new Map(items.map((item, index) => [item.id, index]));
  let added = 0;
  let updated = 0;
  let skipped = 0;
  for (const record of overlay.records) {
    if (record.kind === "update") {
      const index = byId.get(record.id);
      if (index === void 0) {
        skipped += 1;
        continue;
      }
      const { item } = applyBwikiPatchToItem(items[index], record.bwiki ?? {}, fallbackFactsOf(record));
      items[index] = item;
      updated += 1;
      continue;
    }
    if (byId.has(record.id)) {
      const index = byId.get(record.id);
      items[index] = cloneItem(record.item);
      updated += 1;
    } else {
      byId.set(record.id, items.length);
      items.push(cloneItem(record.item));
      added += 1;
    }
  }
  const neighbors = Array.isArray(catalog?.neighbors) ? catalog.neighbors : [];
  const categories = recomputeCodexCategories(catalog?.categories, items, neighbors.length);
  return {
    ...catalog,
    generatedAt: overlay.generatedAt ?? catalog?.generatedAt ?? null,
    categories,
    items,
    overlay: {
      applied: true,
      state: "applied",
      schema: overlay.schema,
      generatedAt: overlay.generatedAt ?? null,
      snapshotFetchedAt: overlay.snapshotFetchedAt ?? null,
      lastSuccessAt: overlay.lastSuccessAt ?? overlay.generatedAt ?? null,
      refreshResult: overlay.result ?? null,
      warnings: Array.isArray(overlay.warnings) ? [...overlay.warnings] : [],
      source: typeof overlay.source === "string" ? overlay.source : overlay.source?.label ?? null,
      added,
      updated,
      skipped,
      items: items.length,
      gaps: isObject(overlay.gaps?.totals) ? { ...overlay.gaps.totals } : null
    }
  };
}
function appendEtag(etag, suffix) {
  return typeof etag === "string" && etag.endsWith('"') ? `${etag.slice(0, -1)}${suffix}"` : etag;
}
function invalidCatalog(catalog, reason) {
  return {
    ...catalog,
    overlay: {
      applied: false,
      state: "invalid",
      warning: "\u672C\u5730\u8986\u76D6\u5FEB\u7167\u65E0\u6548\uFF0C\u5DF2\u56DE\u9000\u968F\u5305\u57FA\u7EBF\u3002",
      reason
    }
  };
}
function createCodexDataStore({ baseStore, overlayFile, log: log3 = log }) {
  if (!baseStore || typeof baseStore.load !== "function") {
    throw new TypeError("createCodexDataStore requires baseStore.load()");
  }
  const overlayPath = overlayFile ? toPath2(overlayFile) : "";
  let cache = null;
  let lastLoggedKey = "";
  let generation = 0;
  async function readOverlay() {
    if (!overlayPath) return { key: "none", bytes: 0, state: "none" };
    let info;
    try {
      info = await stat2(overlayPath);
    } catch (error) {
      if (error?.code === "ENOENT") return { key: "missing", bytes: 0, state: "none" };
      return { key: `stat-error:${error?.code ?? "unknown"}`, bytes: 0, state: "invalid", reason: "stat-failed" };
    }
    const key = `${info.mtimeMs}:${info.size}`;
    if (cache?.key === key) return cache;
    let buffer;
    try {
      buffer = await readFile5(overlayPath);
    } catch (error) {
      return { key: `read-error:${error?.code ?? "unknown"}`, bytes: 0, state: "invalid", reason: "read-failed" };
    }
    const digest = createHash("sha256").update(buffer).digest("hex").slice(0, 16);
    let overlay;
    try {
      overlay = JSON.parse(buffer.toString("utf8"));
    } catch {
      const next2 = { key, bytes: buffer.byteLength, digest, state: "invalid", reason: "json-invalid" };
      cache = next2;
      return next2;
    }
    const next = { key, bytes: buffer.byteLength, digest, state: "ok", overlay };
    cache = next;
    return next;
  }
  async function loadEffective() {
    for (; ; ) {
      const currentGeneration = generation;
      const base = await baseStore.load();
      if (!overlayPath) return base;
      const read = await readOverlay();
      if (currentGeneration !== generation) {
        continue;
      }
      if (read.state === "none") return base;
      let reason = read.reason ?? "";
      let overlay = null;
      if (read.state === "ok") {
        const validation = validateCodexOverlay(read.overlay, { catalog: base.catalog });
        if (validation.ok) overlay = read.overlay;
        else reason = validation.reason;
      }
      const logKey = `${read.key}:${reason}`;
      if (!overlay) {
        if (logKey !== lastLoggedKey) {
          lastLoggedKey = logKey;
          log3.warn("codex.overlay.invalid", { reason: reason || "unknown" });
        }
        const catalog2 = invalidCatalog(base.catalog, reason || "unknown");
        return {
          ...base,
          catalog: catalog2,
          etag: appendEtag(base.etag, `-o${read.digest ?? read.bytes}-x`)
        };
      }
      const catalog = applyCodexOverlay(base.catalog, overlay);
      if (logKey !== lastLoggedKey) {
        lastLoggedKey = logKey;
        log3.info("codex.overlay.applied", {
          records: overlay.records.length,
          added: catalog.overlay.added,
          updated: catalog.overlay.updated
        });
      }
      return {
        ...base,
        catalog,
        etag: appendEtag(base.etag, `-o${read.digest ?? read.bytes}`)
      };
    }
  }
  return {
    load: loadEffective,
    invalidate() {
      generation += 1;
      cache = null;
      lastLoggedKey = "";
      if (typeof baseStore.invalidate === "function") baseStore.invalidate();
    },
    overlayPath
  };
}

// src/host/codex-game-data-source.js
var PLANET_WIKI_RAW_BASE = "https://raw.githubusercontent.com/jesongit/planet_wiki/main/public/data/";
var PLANET_WIKI_USER_AGENT = "dsh-petit-planet/0.1 (codex refresh)";
var GAME_FILES = ["gardening.json", "materials.json", "meta.json", "codex.json"];
var sleep2 = (ms) => new Promise((resolve2) => setTimeout(resolve2, ms));
var CodexGameDataSourceError = class extends Error {
  /**
   * @param {'network'|'timeout'|'upstream'|'malformed'|'config'} kind
   * @param {string} message
   * @param {{ status?: number, file?: string, cause?: unknown }} [details]
   */
  constructor(kind, message, details = {}) {
    super(message);
    this.name = "CodexGameDataSourceError";
    this.kind = kind;
    this.status = details.status;
    this.file = details.file;
    if (details.cause !== void 0) this.cause = details.cause;
  }
};
function validGardening(value) {
  return value && typeof value === "object" && Array.isArray(value.crops) && Array.isArray(value.chains) && Array.isArray(value.flowers) && Array.isArray(value.fertilizers) && value.gathering !== void 0;
}
function createCodexGameDataSource({
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
  baseUrl = PLANET_WIKI_RAW_BASE,
  timeoutMs = 15e3,
  retries = 1,
  retryDelayMs = 800,
  log: log3 = log
} = {}) {
  if (typeof fetchImpl !== "function") {
    throw new CodexGameDataSourceError("config", "createCodexGameDataSource \u9700\u8981\u53EF\u7528\u7684 fetch");
  }
  async function requestJson2(file, attempt = 0) {
    const url = `${baseUrl}${file}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    let text;
    try {
      response = await fetchImpl(url, {
        method: "GET",
        redirect: "follow",
        headers: {
          "user-agent": PLANET_WIKI_USER_AGENT,
          accept: "application/json"
        },
        signal: controller.signal
      });
      text = await response.text();
    } catch (error) {
      if (attempt < retries) {
        await sleep2(retryDelayMs);
        return requestJson2(file, attempt + 1);
      }
      const timedOut = error?.name === "AbortError";
      throw new CodexGameDataSourceError(
        timedOut ? "timeout" : "network",
        timedOut ? `\u6E38\u620F\u6570\u636E\u8BF7\u6C42\u8D85\u65F6\uFF08${file}\uFF09` : `\u65E0\u6CD5\u83B7\u53D6\u6E38\u620F\u6570\u636E\uFF08${file}\uFF09`,
        { file, cause: error }
      );
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok) {
      if (response.status >= 500 && attempt < retries) {
        await sleep2(retryDelayMs);
        return requestJson2(file, attempt + 1);
      }
      throw new CodexGameDataSourceError("upstream", `\u6E38\u620F\u6570\u636E\u8FD4\u56DE HTTP ${response.status}\uFF08${file}\uFF09`, {
        file,
        status: response.status
      });
    }
    try {
      return JSON.parse(text);
    } catch (error) {
      throw new CodexGameDataSourceError("malformed", `\u6E38\u620F\u6570\u636E\u4E0D\u662F\u6709\u6548\u7684 JSON\uFF08${file}\uFF09`, { file, cause: error });
    }
  }
  async function fetch() {
    log3.info("codex.game.fetch.start", { baseUrl });
    try {
      const [gardening, materials, meta, codex] = await Promise.all(GAME_FILES.map((file) => requestJson2(file)));
      const validCodex = codex && typeof codex === "object" && !Array.isArray(codex);
      if (!validGardening(gardening) || typeof materials !== "object" || materials === null || Array.isArray(materials) || !validCodex) {
        throw new CodexGameDataSourceError("malformed", "\u6E38\u620F\u6570\u636E\u7ED3\u6784\u4E0D\u7B26\u5408\u9884\u671F");
      }
      const fetchedAt = new Date(now()).toISOString();
      log3.info("codex.game.fetch.done", {
        crops: gardening.crops.length,
        chains: gardening.chains.length,
        materials: Object.keys(materials).length,
        codex: Object.keys(codex).length
      });
      return {
        gardening,
        materials,
        meta,
        codex,
        fetchedAt,
        sourceUrl: baseUrl,
        sourceLabel: "planet_wiki \u6E38\u620F\u6570\u636E"
      };
    } catch (error) {
      log3.warn("codex.game.fetch.fail", { kind: error?.kind ?? "unknown" });
      throw error;
    }
  }
  return { fetch, sourceLabel: "planet_wiki \u6E38\u620F\u6570\u636E", baseUrl };
}

// src/host/codex-refresh-engine.js
import { mkdir as mkdir3, readFile as readFile6, rename, rm, unlink, writeFile as writeFile2 } from "node:fs/promises";
import { dirname } from "node:path";

// src/shared/codex-game-source.js
var GAME_SOURCE_LABEL = "planet_wiki \u6E38\u620F\u6570\u636E";
var CODEX_DOMAINS_BY_CATEGORY = /* @__PURE__ */ new Map([
  ["\u5BB6\u5177", ["furniture"]],
  ["\u670D\u9970", ["appearance"]],
  ["\u5986\u5BB9", ["appearance"]],
  ["\u53D1\u578B", ["appearance"]],
  ["\u751F\u7269", ["creatures"]],
  ["\u690D\u7269", ["plants"]],
  ["\u79CD\u690D\u6750\u6599", ["plants"]],
  ["\u83DC\u80B4", ["cooking"]],
  ["\u6742\u7269", ["materials"]]
]);
var CODEX_CATEGORIES = /* @__PURE__ */ new Set(["furniture", "appearance", "materials", "plants", "creatures", "cooking"]);
function asId(value) {
  if (value === null || value === void 0 || value === "") return null;
  const id = String(value);
  return /^\d+$/.test(id) ? id : null;
}
function splitStageNames(value) {
  if (Array.isArray(value)) return value.map((part) => String(part ?? "").trim());
  return String(value ?? "").split(/[、,，]/).map((part) => part.trim()).filter(Boolean);
}
function createCodexGameSource({ gardening = {}, materials = {}, meta = null, codex = {} } = {}) {
  const byName = /* @__PURE__ */ new Map();
  const fallback = /* @__PURE__ */ new Map();
  const add = (name2, rawId, basis, extra = null) => {
    const id = asId(rawId);
    const title = normalizeTitle(name2);
    if (!id || !title) return;
    let ids = byName.get(title);
    if (!ids) {
      ids = /* @__PURE__ */ new Map();
      byName.set(title, ids);
    }
    if (!ids.has(id)) ids.set(id, { id, name: title, basis, ...extra ?? {} });
  };
  const crops = Array.isArray(gardening.crops) ? gardening.crops : [];
  for (const crop of crops) {
    const seedId = asId(crop?.seedId);
    add(crop?.seedName, seedId, "crop-seed");
    const sproutNames = splitStageNames(crop?.sprout);
    const stageIds = Array.isArray(crop?.stageIds) ? crop.stageIds : [];
    sproutNames.forEach((name2, index) => add(name2, stageIds[index], "crop-stage"));
    for (const variant of Array.isArray(crop?.variants) ? crop.variants : []) {
      add(variant?.plantName, variant?.plantId, "crop-plant");
      add(variant?.fruitName, variant?.fruitId, "crop-fruit");
    }
    if (seedId) {
      const fields = /* @__PURE__ */ new Map();
      if (Number.isFinite(crop?.days) && crop.days > 0) fields.set("\u6210\u719F\u5468\u671F", `${crop.days}\u5929`);
      if (fields.size > 0) fallback.set(seedId, fields);
    }
  }
  const chains = Array.isArray(gardening.chains) ? gardening.chains : [];
  for (const chain of chains) {
    add(chain?.seedName, chain?.seedId, "chain-seed");
    for (const stage of Array.isArray(chain?.stages) ? chain.stages : []) {
      add(stage?.name, stage?.id, "chain-stage");
    }
    const seedId = asId(chain?.seedId);
    const names = (Array.isArray(chain?.stages) ? chain.stages : []).map((stage) => normalizeTitle(stage?.name)).filter(Boolean);
    if (seedId && names.length > 0) {
      const fields = fallback.get(seedId) ?? /* @__PURE__ */ new Map();
      fields.set("\u751F\u957F\u9636\u6BB5", names.join(" \u2192 "));
      fallback.set(seedId, fields);
    }
  }
  for (const flower of Array.isArray(gardening.flowers) ? gardening.flowers : []) {
    add(flower?.plantName, flower?.plantId, "flower-plant");
    add(flower?.materialName, flower?.materialId, "flower-material");
    add(flower?.budName, flower?.budId, "flower-bud");
  }
  for (const fertilizer of Array.isArray(gardening.fertilizers) ? gardening.fertilizers : []) {
    add(fertilizer?.name, fertilizer?.itemId, "fertilizer");
  }
  for (const item of Array.isArray(gardening.gathering) ? gardening.gathering : []) {
    add(item?.name, item?.id, "gathering");
  }
  if (materials && typeof materials === "object") {
    for (const [id, item] of Object.entries(materials)) {
      add(item?.name, id, "material");
    }
  }
  const knownFromGame = new Set(byName.keys());
  const codexEntries = Array.isArray(codex) ? codex : codex && typeof codex === "object" ? Object.values(codex) : [];
  for (const entry of codexEntries) {
    const title = normalizeTitle(entry?.name);
    const category = String(entry?.category ?? "").trim();
    if (!title || !CODEX_CATEGORIES.has(category) || knownFromGame.has(title)) continue;
    add(entry.name, entry.id, `codex-${category}`, { codexCategory: category });
  }
  const nameRecords = (title) => {
    const ids = byName.get(normalizeTitle(title));
    if (!ids) return [];
    return [...ids.values()];
  };
  return {
    sourceLabel: GAME_SOURCE_LABEL,
    meta,
    /**
     * @param {string} title
     * @param {{ category?: string }} [options]
     * @returns {{ status: 'found' | 'ambiguous' | 'not-found', id: string | null, ids: string[], candidates: { id: string, name: string, basis: string }[] }}
     */
    resolve(title, { category } = {}) {
      let candidates = nameRecords(title);
      if (candidates.length > 1 && category) {
        const domains = CODEX_DOMAINS_BY_CATEGORY.get(String(category)) ?? [];
        const preferred = candidates.filter(
          (candidate) => candidate.codexCategory && domains.includes(candidate.codexCategory)
        );
        if (preferred.length > 0 && preferred.length < candidates.length) candidates = preferred;
      }
      if (candidates.length === 0) {
        return { status: "not-found", id: null, ids: [], candidates: [] };
      }
      if (candidates.length === 1) {
        return { status: "found", id: candidates[0].id, ids: [candidates[0].id], candidates };
      }
      return { status: "ambiguous", id: null, ids: candidates.map((item) => item.id), candidates };
    },
    /**
     * Game fields with an unambiguous mapping. Prices must never appear here.
     * @param {string} id
     * @returns {{ label: string, value: string }[]}
     */
    fallbackFacts(id) {
      const fields = fallback.get(String(id ?? "").replace(/^xinggu:/, ""));
      if (!fields) return [];
      return [...fields].map(([label, value]) => ({ label, value }));
    },
    /** Count names known to the game snapshot, useful in gap summaries. */
    get nameCount() {
      return byName.size;
    }
  };
}

// src/host/codex-refresh-engine.js
var CodexRefreshError = class extends Error {
  /**
   * @param {'config'|'refresh-running'|'reset-failed'} code
   * @param {string} message
   */
  constructor(code, message) {
    super(message);
    this.name = "CodexRefreshError";
    this.code = code;
  }
};
var STAGE_LABELS = {
  idle: "\u5C1A\u672A\u5237\u65B0",
  list: "\u6293\u53D6\u5206\u7C7B\u6E05\u5355",
  items: "\u6293\u53D6\u6761\u76EE\u9875",
  game: "\u6293\u53D6\u6E38\u620F\u6570\u636E",
  merge: "\u5408\u5E76\u56FE\u9274",
  write: "\u5199\u5165\u8986\u76D6\u5FEB\u7167",
  done: "\u5DF2\u5B8C\u6210",
  failed: "\u5931\u8D25"
};
function errorMessage3(value) {
  if (value && typeof value === "object" && typeof value.message === "string") return value.message;
  return String(value);
}
function idleTask() {
  return {
    running: false,
    stage: "idle",
    processed: 0,
    total: 0,
    failed: 0,
    startedAt: null,
    finishedAt: null,
    result: null,
    message: "\u5C1A\u672A\u5237\u65B0",
    warnings: []
  };
}
function cloneTask(task) {
  return {
    ...task,
    warnings: [...task.warnings ?? []],
    stageLabel: STAGE_LABELS[task.stage] ?? task.stage
  };
}
function emptyGameSource() {
  return {
    sourceLabel: "\u6E38\u620F\u6570\u636E\uFF08\u672C\u6B21\u4E0D\u53EF\u7528\uFF09",
    meta: null,
    resolve() {
      return { status: "not-found", ids: [], candidates: [] };
    },
    fallbackFacts() {
      return [];
    },
    nameCount: 0
  };
}
async function readOverlayFile(filePath, baseCatalog) {
  if (!filePath) return null;
  try {
    const text = await readFile6(filePath, "utf8");
    const parsed = JSON.parse(text);
    const check = validateCodexOverlay(parsed, { catalog: baseCatalog });
    return check.ok ? parsed : null;
  } catch {
    return null;
  }
}
function createCodexRefreshEngine({
  baseStore,
  dataStore = null,
  overlayFile = dataStore?.overlayPath,
  bwikiSource,
  gameDataLoader,
  now = () => Date.now(),
  log: log3 = log
} = {}) {
  if (!baseStore || typeof baseStore.load !== "function") {
    throw new CodexRefreshError("config", "createCodexRefreshEngine \u9700\u8981 baseStore");
  }
  if (!bwikiSource || typeof bwikiSource.fetch !== "function") {
    throw new CodexRefreshError("config", "createCodexRefreshEngine \u9700\u8981 bwikiSource.fetch");
  }
  if (typeof overlayFile !== "string" || overlayFile === "") {
    throw new CodexRefreshError("config", "createCodexRefreshEngine \u9700\u8981 overlayFile");
  }
  let running = false;
  let task = idleTask();
  let activeRun = null;
  let lastSuccessAt = null;
  function isoNow() {
    return new Date(now()).toISOString();
  }
  async function overlaySummary() {
    if (!dataStore || typeof dataStore.load !== "function") return null;
    try {
      const { catalog } = await dataStore.load();
      const overlay = catalog?.overlay;
      if (!overlay) return { enabled: false, state: "none", lastSuccessAt: null };
      return {
        enabled: overlay.applied === true,
        state: overlay.state ?? (overlay.applied ? "applied" : "invalid"),
        generatedAt: overlay.generatedAt ?? null,
        snapshotFetchedAt: overlay.snapshotFetchedAt ?? null,
        lastSuccessAt: overlay.lastSuccessAt ?? overlay.generatedAt ?? null,
        refreshResult: overlay.refreshResult ?? null,
        source: overlay.source ?? null,
        reason: overlay.reason ?? null,
        message: overlay.warning ?? null,
        warnings: Array.isArray(overlay.warnings) ? [...overlay.warnings] : [],
        added: overlay.added,
        updated: overlay.updated,
        skipped: overlay.skipped
      };
    } catch (error) {
      return { enabled: false, state: "unavailable", lastSuccessAt: null, message: errorMessage3(error) };
    }
  }
  async function buildStatus() {
    const overlay = await overlaySummary();
    const cloned = cloneTask(task);
    return {
      ...cloned,
      lastSuccessAt: overlay?.lastSuccessAt ?? lastSuccessAt,
      overlay
    };
  }
  function finishFailure(message) {
    running = false;
    task = {
      ...task,
      running: false,
      stage: "failed",
      failed: Math.max(1, task.failed),
      finishedAt: isoNow(),
      result: "failed",
      message,
      stageLabel: STAGE_LABELS.failed
    };
    log3.error("codex.refresh.failed", { message });
  }
  async function runRefresh() {
    const startedAt = task.startedAt;
    try {
      const base = await baseStore.load();
      const baseCatalog = base.catalog;
      const previous = await readOverlayFile(overlayFile, baseCatalog);
      task.stage = "list";
      task.stageLabel = STAGE_LABELS.list;
      let snapshot;
      try {
        snapshot = await bwikiSource.fetch({
          onList(total) {
            task.total = total;
            task.stage = "items";
            task.stageLabel = STAGE_LABELS.items;
            task.processed = 0;
          },
          onBatch(progress) {
            task.processed = progress.processed;
          }
        });
      } catch (error) {
        finishFailure(`\u6293\u53D6\u5206\u7C7B\u6E05\u5355\u5931\u8D25\uFF1A${errorMessage3(error)}`);
        return;
      }
      task.total = Array.isArray(snapshot.rows) ? snapshot.rows.length : task.total;
      task.processed = task.total;
      const failedPageCount = Array.isArray(snapshot.failedPages) ? snapshot.failedPages.length : 0;
      if (failedPageCount > 0) task.failed = failedPageCount;
      task.stage = "game";
      task.stageLabel = STAGE_LABELS.game;
      let gameData = null;
      let gameError = null;
      try {
        if (!gameDataLoader || typeof gameDataLoader.fetch !== "function") {
          throw new Error("\u6E38\u620F\u6570\u636E\u6765\u6E90\u4E0D\u53EF\u7528");
        }
        gameData = await gameDataLoader.fetch();
      } catch (error) {
        gameError = error;
        task.warnings = [...task.warnings, `\u6E38\u620F\u6570\u636E\u83B7\u53D6\u5931\u8D25\uFF1A${errorMessage3(error)}`];
        task.failed = Math.max(task.failed, 1);
      }
      task.stage = "merge";
      task.stageLabel = STAGE_LABELS.merge;
      let merged;
      try {
        const gameSource = gameData ? createCodexGameSource(gameData) : emptyGameSource();
        const pages = [
          ...Array.isArray(snapshot.pages) ? snapshot.pages : [],
          ...Array.isArray(snapshot.failedPages) ? snapshot.failedPages.map((page) => ({ ...page, ok: false })) : []
        ];
        merged = mergeCodexItems({
          baseItems: baseCatalog.items ?? [],
          baseCategories: baseCatalog.categories ?? [],
          bwikiPages: pages,
          gameSource,
          source: { label: snapshot.source, fetchedAt: snapshot.fetchedAt }
        });
      } catch (error) {
        finishFailure(`\u5408\u5E76\u4E0D\u901A\u8FC7\u6821\u9A8C\uFF1A${errorMessage3(error)}`);
        return;
      }
      const freshIds = new Set(merged.records.map((record) => record.id));
      const failedTitles = new Set(
        (snapshot.failedPages ?? []).map((page) => normalizeTitle(page.title))
      );
      const preserved = [];
      if (previous && Array.isArray(previous.records)) {
        for (const old of previous.records) {
          if (freshIds.has(old.id)) continue;
          const title = normalizeTitle(old.title ?? old.item?.name ?? "");
          if (gameError || failedTitles.has(title)) preserved.push(old);
        }
      }
      if (preserved.length > 0) {
        task.warnings = [
          ...task.warnings,
          `\u5DF2\u4FDD\u7559 ${preserved.length} \u6761\u4E0A\u6B21\u8986\u76D6\u8BB0\u5F55\uFF08\u672C\u6B21\u672A\u80FD\u91CD\u65B0\u83B7\u53D6\u6216\u6682\u65E0\u6CD5\u89E3\u6790 id\uFF09`
        ];
      }
      const records = [...merged.records, ...preserved];
      const gaps = merged.gaps ?? {};
      if (preserved.length > 0) {
        const preservedTitles = new Set(preserved.map((record) => normalizeTitle(record.title)));
        if (Array.isArray(gaps.missingItems)) {
          gaps.missingItems = gaps.missingItems.filter((gap) => !preservedTitles.has(normalizeTitle(gap.title)));
        }
        if (gaps.totals) {
          gaps.totals.missingItems = Array.isArray(gaps.missingItems) ? gaps.missingItems.length : 0;
        }
        if (Array.isArray(gaps.categories)) {
          const missingByCategory = /* @__PURE__ */ new Map();
          for (const gap of gaps.missingItems ?? []) {
            const key = gap.category ?? "unclassified";
            missingByCategory.set(key, (missingByCategory.get(key) ?? 0) + 1);
          }
          for (const category of gaps.categories) {
            category.missingItems = missingByCategory.get(category.id) ?? 0;
          }
        }
      }
      if (snapshot.inventory) {
        try {
          gaps.inventoryGaps = buildInventoryGaps({
            inventory: snapshot.inventory,
            items: merged.items,
            neighbors: baseCatalog.neighbors ?? []
          });
        } catch (error) {
          task.warnings.push(`BWIKI \u5206\u7C7B\u7F3A\u53E3\u76D8\u70B9\u5931\u8D25\uFF1A${errorMessage3(error)}`);
        }
      }
      const generatedAt = isoNow();
      const result = failedPageCount > 0 || gameError ? "partial" : "success";
      const overlay = {
        schema: 1,
        baseVersion: baseCatalog.version,
        generatedAt,
        snapshotFetchedAt: snapshot.fetchedAt ?? null,
        source: snapshot.source ?? "",
        sourceUrl: snapshot.sourceUrl ?? null,
        records,
        gaps,
        warnings: [...task.warnings],
        result,
        startedAt,
        finishedAt: generatedAt,
        lastSuccessAt: generatedAt,
        ...gameData ? {
          gameDataSource: gameData.sourceLabel ?? null,
          gameDataVersion: gameData.meta?.dataVersion ?? null
        } : {}
      };
      const validation = validateCodexOverlay(overlay, { catalog: baseCatalog });
      if (!validation.ok) {
        finishFailure(`\u5408\u5E76\u7ED3\u679C\u6821\u9A8C\u5931\u8D25\uFF1A${validation.reason}`);
        return;
      }
      task.stage = "write";
      task.stageLabel = STAGE_LABELS.write;
      const tmp = `${overlayFile}.${process.pid}.${now()}.tmp`;
      try {
        await mkdir3(dirname(overlayFile), { recursive: true });
        await writeFile2(tmp, JSON.stringify(overlay, null, 2), "utf8");
        await rename(tmp, overlayFile);
      } catch (error) {
        await rm(tmp, { force: true }).catch(() => {
        });
        finishFailure(`\u5199\u5165\u672C\u5730\u8986\u76D6\u5931\u8D25\uFF1A${errorMessage3(error)}`);
        return;
      }
      try {
        dataStore?.invalidate?.();
      } catch (error) {
        task.warnings = [...task.warnings, `\u8986\u76D6\u5199\u5165\u6210\u529F\uFF0C\u4F46\u7F13\u5B58\u5237\u65B0\u5931\u8D25\uFF1A${errorMessage3(error)}`];
      }
      lastSuccessAt = generatedAt;
      running = false;
      task = {
        ...task,
        running: false,
        stage: "done",
        stageLabel: STAGE_LABELS.done,
        finishedAt: generatedAt,
        result,
        message: result === "success" ? "\u5237\u65B0\u5B8C\u6210" : "\u5237\u65B0\u90E8\u5206\u6210\u529F"
      };
      log3.info("codex.refresh.done", {
        result,
        total: task.total,
        failed: task.failed,
        records: records.length,
        preserved: preserved.length
      });
    } catch (error) {
      finishFailure(`\u5237\u65B0\u5931\u8D25\uFF1A${errorMessage3(error)}`);
    }
  }
  async function start() {
    if (running) return { started: false, task: await buildStatus() };
    const startedAt = isoNow();
    running = true;
    task = {
      ...idleTask(),
      running: true,
      stage: "list",
      stageLabel: STAGE_LABELS.list,
      startedAt,
      message: "\u5237\u65B0\u5DF2\u5F00\u59CB",
      lastSuccessAt: null
    };
    const initial = cloneTask(task);
    const run = runRefresh();
    activeRun = run.catch((error) => {
      finishFailure(`\u5237\u65B0\u5931\u8D25\uFF1A${errorMessage3(error)}`);
    });
    void activeRun.then(() => {
      if (activeRun === run) activeRun = null;
    });
    const overlay = await overlaySummary();
    return {
      started: true,
      task: {
        ...initial,
        lastSuccessAt: overlay?.lastSuccessAt ?? lastSuccessAt,
        overlay
      }
    };
  }
  async function status() {
    return buildStatus();
  }
  async function reset() {
    if (running) {
      throw new CodexRefreshError("refresh-running", "\u5237\u65B0\u8FDB\u884C\u4E2D\uFF0C\u65E0\u6CD5\u91CD\u7F6E\u672C\u5730\u8986\u76D6");
    }
    let removed = false;
    try {
      await unlink(overlayFile);
      removed = true;
    } catch (error) {
      if (error?.code !== "ENOENT") {
        throw new CodexRefreshError("reset-failed", `\u5220\u9664\u672C\u5730\u8986\u76D6\u5931\u8D25\uFF1A${errorMessage3(error)}`);
      }
    }
    if (removed) dataStore?.invalidate?.();
    lastSuccessAt = null;
    task = idleTask();
    return { removed, task: await buildStatus() };
  }
  async function waitForIdle() {
    if (activeRun) await activeRun;
    return buildStatus();
  }
  return { start, status, reset, waitForIdle };
}

// src/shared/codex-search.js
var FIELDS = [
  ["name", 60],
  ["aliases", 45],
  ["subcategory", 30],
  ["category", 24],
  ["description", 18],
  ["facts", 14],
  ["recipe", 14]
];
function textOf(value) {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(textOf).join(" ");
  if (value && typeof value === "object") return Object.values(value).map(textOf).join(" ");
  return "";
}
function normalize2(value) {
  return value.toLowerCase().replace(/\s+/g, "");
}
function terms(query) {
  return String(query ?? "").trim().split(/\s+/).map(normalize2).filter(Boolean);
}
function scoreTerm(haystack, term, weight) {
  if (!term) return 0;
  const at = haystack.indexOf(term);
  if (at < 0) return 0;
  return weight + (at === 0 ? weight * 0.5 : 0);
}
function scoreEntry(entry, queryTerms) {
  if (queryTerms.length === 0) return 1;
  const normalized = Object.fromEntries(FIELDS.map(([field]) => [field, normalize2(textOf(entry[field]))]));
  let total = 0;
  for (const term of queryTerms) {
    let best = 0;
    for (const [field, weight] of FIELDS) {
      best = Math.max(best, scoreTerm(normalized[field], term, weight));
    }
    for (const field of ["job", "origin", "birthday", "introTitle", "introText", "likes", "giftGuide"]) {
      best = Math.max(best, scoreTerm(normalize2(textOf(entry[field])), term, 16));
    }
    if (best === 0) return 0;
    total += best;
  }
  return total;
}
function allEntries(catalog) {
  const items = Array.isArray(catalog?.items) ? catalog.items : [];
  const neighbors = Array.isArray(catalog?.neighbors) ? catalog.neighbors : [];
  return [
    ...items.map((item) => ({ ...item, kind: "item" })),
    ...neighbors.map((neighbor) => ({ ...neighbor, kind: "neighbor", category: "\u53CB\u90BB" }))
  ];
}
function searchCatalog(catalog, { query = "", category = "", subcategory = "", limit = 8, offset = 0 } = {}) {
  const queryTerms = terms(query);
  const categoryTerm = normalize2(String(category ?? ""));
  const subcategoryTerm = normalize2(String(subcategory ?? ""));
  const scored = [];
  for (const entry of allEntries(catalog)) {
    if (categoryTerm) {
      const hay = `${normalize2(textOf(entry.category))} ${normalize2(textOf(entry.categoryId))}`;
      if (!hay.includes(categoryTerm)) continue;
    }
    if (subcategoryTerm) {
      if (!normalize2(textOf(entry.subcategory)).includes(subcategoryTerm)) continue;
    }
    const score = scoreEntry(entry, queryTerms);
    if (score > 0) scored.push({ entry, score });
  }
  scored.sort((left, right) => right.score - left.score || String(left.entry.name ?? "").localeCompare(String(right.entry.name ?? ""), "zh-Hans-CN"));
  const safeLimit = Math.min(Math.max(Number(limit) || 8, 1), 50);
  const safeOffset = Math.max(Number(offset) || 0, 0);
  return {
    total: scored.length,
    offset: safeOffset,
    limit: safeLimit,
    items: scored.slice(safeOffset, safeOffset + safeLimit).map((hit) => hit.entry)
  };
}
function resolveEntry(catalog, name2) {
  const needle = normalize2(String(name2 ?? ""));
  if (!needle) return { entry: null, ambiguous: [] };
  const entries = allEntries(catalog);
  const aliasesOf = (entry) => Array.isArray(entry.aliases) ? entry.aliases.map((alias) => normalize2(textOf(alias))) : [];
  const exact = entries.filter(
    (entry) => normalize2(textOf(entry.name)) === needle || normalize2(textOf(entry.id)) === needle || aliasesOf(entry).includes(needle)
  );
  if (exact.length === 1) return { entry: exact[0], ambiguous: [] };
  if (exact.length > 1) return { entry: null, ambiguous: exact };
  const partial = entries.filter(
    (entry) => normalize2(textOf(entry.name)).includes(needle) || aliasesOf(entry).some((alias) => alias.includes(needle))
  );
  if (partial.length === 1) return { entry: partial[0], ambiguous: [] };
  return { entry: null, ambiguous: partial.slice(0, 10) };
}
function categorySummary(catalog) {
  const categories = Array.isArray(catalog?.categories) ? catalog.categories : [];
  return categories.map((category) => ({
    id: category.id,
    name: category.name,
    count: category.count,
    subcategories: Array.isArray(category.subcategories) ? category.subcategories : []
  }));
}

// src/host/codex-tool.js
var SOURCE_NOTE = "\u6570\u636E\u6765\u81EA\u793E\u533A\u6574\u7406\u7684\u661F\u5E03\u8C37\u5730\u56FE\u9274\u5FEB\u7167\uFF0C\u4E0D\u662F\u5B98\u65B9\u5B9E\u65F6\u6570\u636E\u3002";
var RECIPE_SOURCE_NOTE = "BWIKI / planet_wiki 1.0 \u516C\u6D4B\u56FE\u9274\uFF08\u793E\u533A\u6574\u7406\uFF09\uFF0C\u4E0D\u662F\u5B98\u65B9\u5B9E\u65F6\u6570\u636E\u3002";
function oneLine(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}
function clip(value, max = 110) {
  const text = oneLine(value);
  return text.length > max ? `${text.slice(0, max)}\u2026` : text;
}
function itemLine(item, index) {
  const where = [item.category, item.subcategory].filter(Boolean).join(" / ");
  const quality = item.quality ? ` \xB7 \u54C1\u8D28 ${item.quality}` : "";
  const head = `${index}. ${item.name}\uFF08${where}${quality}\uFF09`;
  const body = clip(item.description, 110);
  return body ? `${head}
   ${body}` : head;
}
function neighborLine(neighbor, index) {
  const bits = [neighbor.job, neighbor.origin, neighbor.birthday && `\u751F\u65E5 ${neighbor.birthday}`].filter(Boolean);
  const head = `${index}. ${neighbor.name}\uFF08\u53CB\u90BB${bits.length ? ` \xB7 ${bits.join(" \xB7 ")}` : ""}\uFF09`;
  const body = clip(neighbor.introTitle || neighbor.introText, 90);
  return body ? `${head}
   ${body}` : head;
}
function renderEntry(entry) {
  if (entry.kind === "neighbor") {
    const lines2 = [
      `${entry.name}\uFF5C\u53CB\u90BB`,
      [entry.job, entry.origin, entry.birthday && `\u751F\u65E5 ${entry.birthday}`].filter(Boolean).join(" \xB7 "),
      entry.introTitle ? `\u4E00\u53E5\u8BDD\uFF1A${oneLine(entry.introTitle)}` : "",
      entry.introText ? `\u4ECB\u7ECD\uFF1A${oneLine(entry.introText)}` : ""
    ];
    const likes = Array.isArray(entry.likes) ? entry.likes.map((like) => like?.name).filter(Boolean) : [];
    if (likes.length) lines2.push(`\u559C\u6B22\uFF1A${likes.join("\u3001")}`);
    if (entry.giftGuide && typeof entry.giftGuide === "object") {
      const guide = Object.entries(entry.giftGuide).map(([key, value]) => [key, oneLine(value)]).filter(([, value]) => value !== "").map(([key, value]) => `${key} ${value}`).join("\uFF1B");
      if (guide) lines2.push(`\u793C\u7269\u6307\u5357\uFF1A${guide}`);
    }
    lines2.push(SOURCE_NOTE);
    return lines2.filter(Boolean).join("\n");
  }
  const lines = [
    `${entry.name}\uFF5C${[entry.category, entry.subcategory].filter(Boolean).join(" / ")}`,
    [entry.quality && `\u54C1\u8D28 ${entry.quality}`].filter(Boolean).join(""),
    entry.description ? `\u63CF\u8FF0\uFF1A${oneLine(entry.description)}` : ""
  ];
  if (entry.purchasePrice) {
    lines.push(`\u8D2D\u4E70\u4EF7\uFF1A${entry.purchasePrice.amount} ${entry.purchasePrice.currency}`);
  }
  if (entry.sellPrice) {
    lines.push(`\u552E\u4EF7\uFF1A${entry.sellPrice.amount} ${entry.sellPrice.currency}`);
  }
  if (Array.isArray(entry.facts)) {
    for (const fact of entry.facts) {
      if (fact?.label) lines.push(`${fact.label}\uFF1A${oneLine(fact.value)}`);
    }
  }
  if (Array.isArray(entry.recipe?.slots) && entry.recipe.slots.length > 0) {
    const slots = entry.recipe.slots.map((slot) => oneLine(slot?.text)).filter(Boolean);
    if (slots.length > 0) {
      lines.push(`\u70F9\u996A\u539F\u6599\uFF1A${slots.join("\u3001")}`);
      lines.push(`\u70F9\u996A\u539F\u6599\u6765\u6E90\uFF1A${RECIPE_SOURCE_NOTE}`);
    }
  }
  if (entry.growth) {
    const growth = entry.growth;
    const sourceLabel = { seed: "\u661F\u7403\u82B1\u79CD\u5B50", islet: "\u661F\u6D77\u82B1\u79CD\u5B50", hybrid: "\u6742\u4EA4" }[growth.source] ?? "\u82B1\u5349";
    const stages = Array.isArray(growth.stages) ? growth.stages : [];
    lines.push(
      `\u751F\u957F\uFF1A${[...stages, growth.harvest].filter(Boolean).join(" \u2192 ")}\uFF08${sourceLabel}\uFF0C\u6210\u719F ${growth.maturityDays} \u5929\uFF09`
    );
    if (growth.note) lines.push(`\u6765\u6E90\uFF1A${oneLine(growth.note)}`);
  }
  if (entry.locations) {
    const regions = Array.isArray(entry.locations.regions) ? entry.locations.regions : [];
    const islands = Array.isArray(entry.locations.islands) ? entry.locations.islands : [];
    const parts = [];
    if (regions.length > 0) parts.push(regions.join(" / "));
    if (islands.length > 0) {
      const names = islands.map((island) => island.name).join("\u3001");
      parts.push(`${islands.length} \u5EA7\u661F\u5C7F\uFF1A${names}`);
    }
    if (entry.locations.condition?.badge) parts.push(entry.locations.condition.badge);
    if (entry.locations.season?.badge) parts.push(entry.locations.season.badge);
    if (entry.locations.appearance) {
      const chips = [
        ...entry.locations.appearance.times ?? [],
        ...entry.locations.appearance.weathers ?? [],
        ...entry.locations.appearance.seasons ?? []
      ];
      if (chips.length > 0) parts.push(`\u51FA\u73B0\u6761\u4EF6\uFF1A${chips.join(" / ")}`);
    }
    if (entry.locations.note) parts.push(entry.locations.note);
    if (parts.length > 0) lines.push(`\u5206\u5E03\uFF1A${parts.join("\uFF1B")}`);
  }
  lines.push(SOURCE_NOTE);
  return lines.filter(Boolean).join("\n");
}
var REFRESH_USAGE = '\u7528\u6CD5\uFF1Aplanet_codex_refresh({ action: "start" | "status" | "reset" })\u3002start \u7ACB\u5373\u8FD4\u56DE\u5E76\u5728\u540E\u53F0\u5237\u65B0\uFF0Cstatus \u67E5\u8BE2\u8FDB\u5EA6\uFF0Creset \u5220\u9664\u672C\u5730\u8986\u76D6\u5FEB\u7167\u5E76\u56DE\u9000\u968F\u5305\u57FA\u7EBF\u3002';
function refreshFailure(message) {
  return String(message ?? "").trim() || "\u672A\u77E5\u9519\u8BEF";
}
function overlayLine(overlay) {
  if (!overlay || overlay.state === "none" || overlay.enabled === false && overlay.state !== "invalid") {
    return "\u672C\u5730\u8986\u76D6\u5FEB\u7167\uFF1A\u672A\u542F\u7528\uFF08\u5F53\u524D\u4F7F\u7528\u968F\u5305\u57FA\u7EBF\uFF09\u3002";
  }
  if (overlay.state === "invalid") {
    const reason = overlay.reason || overlay.message;
    return `\u672C\u5730\u8986\u76D6\u5FEB\u7167\uFF1A\u65E0\u6548\uFF0C\u5DF2\u56DE\u9000\u968F\u5305\u57FA\u7EBF${reason ? `\uFF08${reason}\uFF09` : ""}\u3002`;
  }
  const bits = ["\u751F\u6548\u4E2D"];
  if (Number.isFinite(overlay.added)) bits.push(`\u65B0\u589E ${overlay.added} \u6761`);
  if (Number.isFinite(overlay.updated)) bits.push(`\u66F4\u65B0 ${overlay.updated} \u6761`);
  if (overlay.generatedAt) bits.push(`\u751F\u6210\u4E8E ${overlay.generatedAt}`);
  if (overlay.snapshotFetchedAt) bits.push(`\u6765\u6E90\u5FEB\u7167 ${overlay.snapshotFetchedAt}`);
  return `\u672C\u5730\u8986\u76D6\u5FEB\u7167\uFF1A${bits.join("\uFF0C")}\u3002`;
}
function renderRefreshTask(task) {
  const state = task && typeof task === "object" ? task : {};
  const lines = [];
  const progress = `${Number.isFinite(state.processed) ? state.processed : 0}/${Number.isFinite(state.total) ? state.total : 0}`;
  if (state.running) {
    lines.push(`\u5237\u65B0\u8FDB\u884C\u4E2D\uFF1A${state.stageLabel || state.stage || "\u51C6\u5907\u4E2D"}\uFF08${progress}\uFF09`);
  } else if (state.stage === "done") {
    const outcome = state.result === "success" ? "\u6210\u529F" : "\u90E8\u5206\u6210\u529F";
    const failed = Number.isFinite(state.failed) && state.failed > 0 ? `\uFF0C${state.failed} \u9879\u5931\u8D25` : "";
    lines.push(`\u4E0A\u6B21\u5237\u65B0\uFF1A${outcome}\uFF08${progress}${failed}\uFF09`);
  } else if (state.stage === "failed") {
    lines.push(`\u5237\u65B0\u5931\u8D25\uFF1A${refreshFailure(state.message)}`);
  } else {
    lines.push(`\u5237\u65B0\u72B6\u6001\uFF1A${state.message || "\u5C1A\u672A\u5237\u65B0"}`);
  }
  if (Array.isArray(state.warnings) && state.warnings.length > 0) {
    lines.push(`\u63D0\u793A\uFF1A${state.warnings.join("\uFF1B")}`);
  }
  if (state.lastSuccessAt) lines.push(`\u6700\u8FD1\u6210\u529F\u65F6\u95F4\uFF1A${state.lastSuccessAt}`);
  lines.push(overlayLine(state.overlay));
  return lines.join("\n");
}
function createCodexTools({ store, refresher = null, log: log3 = log }) {
  async function loadCatalog(reason) {
    const startedAt = Date.now();
    const { catalog: catalog2 } = await store.load();
    log3.info("tool.catalog.load", { reason, ms: Date.now() - startedAt });
    return catalog2;
  }
  const search = {
    name: "planet_codex_search",
    description: "\u67E5\u8BE2\u300A\u661F\u5E03\u8C37\u5730\u300B\u6E38\u620F\u767E\u79D1\u56FE\u9274\uFF0C\u8FD4\u56DE\u5339\u914D\u6761\u76EE\uFF08\u540D\u79F0\u3001\u5206\u7C7B\u3001\u54C1\u8D28\u3001\u7B80\u4ECB\uFF09\u3002\u51E1\u662F\u7528\u6237\u95EE\u5230\u661F\u5E03\u8C37\u5730\u91CC\u7684\u52A8\u7269\u3001\u690D\u7269\u3001\u83DC\u80B4\u3001\u5BB6\u5177\u3001\u670D\u9970\u3001\u5986\u5BB9\u3001\u53D1\u578B\u3001\u9732\u5361\u679C\u5B9E\u3001\u6742\u7269\u3001\u79CD\u690D\u6750\u6599\u6216\u53CB\u90BB\uFF08NPC\uFF09\u65F6\uFF0C\u90FD\u5E94\u5148\u7528\u8FD9\u4E2A\u5DE5\u5177\u67E5\u8BC1\u518D\u56DE\u7B54\uFF0C\u4E0D\u8981\u51ED\u5370\u8C61\u7F16\u9020\u3002\u83DC\u80B4\u53EF\u6309\u70F9\u996A\u539F\u6599\u53CD\u67E5\uFF08\u641C\u300C\u6C34\u679C\u300D\u80FD\u547D\u4E2D\u7528\u6C34\u679C\u7684\u83DC\uFF09\uFF0C\u4E5F\u80FD\u7528\u65E7\u540D\u522B\u540D\u641C\u5230\u6539\u540D\u540E\u7684\u83DC\u3002\u53EF\u6309\u5173\u952E\u8BCD\u3001\u5206\u7C7B\u6216\u5B50\u7C7B\u8FC7\u6EE4\uFF1B\u9700\u8981\u67D0\u6761\u7684\u5B8C\u6574\u8D44\u6599\u518D\u7528 planet_codex_entry\u3002",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "\u5173\u952E\u8BCD\uFF0C\u5982\u300C\u7EF5\u6735\u8389\u300D\u300C\u82F9\u679C\u300D\u300C\u6C34\u751F\u300D\uFF1B\u83DC\u80B4\u53EF\u641C\u539F\u6599\u6216\u65E7\u540D\uFF0C\u5982\u300C\u6C34\u679C\u300D\u3002\u53EF\u7559\u7A7A\u53EA\u6309\u5206\u7C7B\u6D4F\u89C8\u3002" },
        category: { type: "string", description: "\u5206\u7C7B\u540D\u6216 id\uFF1A\u5BB6\u5177\u3001\u670D\u9970\u3001\u5986\u5BB9\u3001\u53D1\u578B\u3001\u751F\u7269\u3001\u690D\u7269\u3001\u83DC\u80B4\u3001\u9732\u5361\u679C\u5B9E\u3001\u6742\u7269\u3001\u79CD\u690D\u6750\u6599\u3001\u53CB\u90BB\u3002" },
        subcategory: { type: "string", description: "\u5B50\u7C7B\u540D\uFF0C\u5982\u300C\u6C34\u751F\u300D\u300C\u529F\u80FD\u5BB6\u5177\u300D\u3002" },
        limit: { type: "integer", description: "\u8FD4\u56DE\u6761\u6570\uFF0C1-20\uFF0C\u9ED8\u8BA4 6\u3002" },
        offset: { type: "integer", description: "\u5206\u9875\u504F\u79FB\uFF0C\u9ED8\u8BA4 0\u3002" }
      },
      additionalProperties: false
    },
    output: {
      schema: { type: "string" },
      render: (_args, value) => [{ type: "text", text: String(value) }]
    },
    execute: async (args) => {
      const catalog2 = await loadCatalog("search");
      const query = String(args?.query ?? "");
      const category = String(args?.category ?? "");
      if (!query.trim() && !category.trim()) {
        const summary = categorySummary(catalog2);
        return [
          `\u56FE\u9274\u5171 ${summary.length} \u4E2A\u5206\u7C7B\uFF1A${summary.map((item) => `${item.name} ${item.count}`).join("\u3001")}\u3002`,
          "\u8BF7\u7ED9\u51FA\u5173\u952E\u8BCD\u6216\u5206\u7C7B\u540E\u518D\u67E5\u3002"
        ].join("\n");
      }
      const result = searchCatalog(catalog2, {
        query,
        category,
        subcategory: String(args?.subcategory ?? ""),
        limit: args?.limit,
        offset: args?.offset
      });
      log3.info("tool.search", { query, category, hits: result.total, returned: result.items.length });
      if (result.total === 0) {
        const summary = categorySummary(catalog2);
        return [
          `\u6CA1\u6709\u627E\u5230\u4E0E\u300C${query || category}\u300D\u5339\u914D\u7684\u56FE\u9274\u6761\u76EE\u3002`,
          `\u73B0\u6709\u5206\u7C7B\uFF1A${summary.map((item) => item.name).join("\u3001")}\u3002`,
          "\u53EF\u4EE5\u6362\u4E2A\u66F4\u77ED\u7684\u5173\u952E\u8BCD\uFF0C\u6216\u5148\u53BB\u5206\u7C7B\u91CC\u770B\u770B\u3002"
        ].join("\n");
      }
      const lines = [`\u56FE\u9274\u547D\u4E2D ${result.total} \u6761\uFF08\u7B2C ${result.offset + 1}-${result.offset + result.items.length} \u6761\uFF09`];
      result.items.forEach((entry2, index) => {
        lines.push(entry2.kind === "neighbor" ? neighborLine(entry2, result.offset + index + 1) : itemLine(entry2, result.offset + index + 1));
      });
      if (result.total > result.offset + result.items.length) {
        lines.push(`\u8FD8\u6709 ${result.total - result.offset - result.items.length} \u6761\uFF0C\u53EF\u7528 offset \u7EE7\u7EED\u7FFB\u3002`);
      }
      lines.push("\u9700\u8981\u5B8C\u6574\u8D44\u6599\uFF08\u63CF\u8FF0\u3001\u6750\u8D28\u3001\u83B7\u53D6\u65B9\u5F0F\u3001\u559C\u597D\u793C\u7269\uFF09\u65F6\u7528 planet_codex_entry\u3002");
      return lines.join("\n");
    }
  };
  const entry = {
    name: "planet_codex_entry",
    description: "\u8BFB\u53D6\u300A\u661F\u5E03\u8C37\u5730\u300B\u56FE\u9274\u91CC\u5355\u4E2A\u6761\u76EE\u7684\u5B8C\u6574\u8D44\u6599\uFF1A\u7269\u54C1\u7684\u5206\u7C7B\u3001\u54C1\u8D28\u3001\u63CF\u8FF0\u3001\u989C\u8272\u6750\u8D28\u3001\u83B7\u53D6\u65B9\u5F0F\u7B49 facts\uFF0C\u8D2D\u4E70\u4EF7\u4E0E\u552E\u4EF7\uFF0C\u83DC\u80B4\u8FD8\u4F1A\u7ED9\u51FA\u70F9\u996A\u539F\u6599\uFF08\u914D\u65B9\u69FD\u4F4D\uFF0C\u53EF\u80FD\u5E26\u54C1\u8D28\u8981\u6C42\u6216\u51E0\u9009\u4E00\uFF09\u4EE5\u53CA\u4F53\u529B\u6062\u590D\u3001\u98DF\u7528\u6548\u679C\u3001\u83DC\u8C31\u83B7\u5F97\u9014\u5F84\uFF1B\u53EF\u91C7\u96C6\u6761\u76EE\u7684\u300C\u5206\u5E03\u300D\uFF08\u6240\u5728\u533A\u57DF\u4E0E\u661F\u5C7F\uFF09\uFF0C\u6216\u53CB\u90BB\u7684\u804C\u4E1A\u3001\u751F\u65E5\u3001\u6765\u5386\u3001\u4ECB\u7ECD\u3001\u559C\u597D\u4E0E\u793C\u7269\u6307\u5357\u3002\u540D\u79F0\u53EF\u4EE5\u662F\u5168\u540D\u3001\u7B80\u79F0\u6216\u62FC\u97F3 id\u3002\u540C\u540D\u6B67\u4E49\u65F6\u4F1A\u8FD4\u56DE\u5019\u9009\u5217\u8868\u3002",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string", description: "\u6761\u76EE\u540D\u79F0\u6216 id\uFF0C\u5982\u300C\u677F\u6817\u6728\u9676\u74F7\u9A6C\u6876\u300D\u300C\u4E91\u679C\u300D\u300Cyunguo\u300D\u3002" }
      },
      required: ["name"],
      additionalProperties: false
    },
    output: {
      schema: { type: "string" },
      render: (_args, value) => [{ type: "text", text: String(value) }]
    },
    execute: async (args) => {
      const catalog2 = await loadCatalog("entry");
      const name2 = String(args?.name ?? "");
      const { entry: found, ambiguous } = resolveEntry(catalog2, name2);
      log3.info("tool.entry", { name: name2, found: Boolean(found), ambiguous: ambiguous.length });
      if (found) return renderEntry(found);
      if (ambiguous.length === 0) return `\u56FE\u9274\u91CC\u6CA1\u6709\u53EB\u300C${name2}\u300D\u7684\u6761\u76EE\uFF0C\u53EF\u4EE5\u5148\u7528 planet_codex_search \u641C\u5173\u952E\u8BCD\u3002`;
      return [
        `\u300C${name2}\u300D\u6709 ${ambiguous.length} \u4E2A\u5019\u9009\uFF0C\u8BF7\u7528\u66F4\u5B8C\u6574\u7684\u540D\u5B57\u91CD\u67E5\uFF1A`,
        ...ambiguous.map((candidate, index) => `${index + 1}. ${candidate.name}\uFF08${[candidate.category, candidate.subcategory].filter(Boolean).join(" / ") || "\u53CB\u90BB"}\uFF09`)
      ].join("\n");
    }
  };
  const catalog = {
    name: "planet_codex_catalog",
    description: "\u5217\u51FA\u300A\u661F\u5E03\u8C37\u5730\u300B\u56FE\u9274\u7684\u5168\u90E8\u5206\u7C7B\u3001\u6BCF\u7C7B\u6761\u76EE\u6570\u3001\u5B50\u7C7B\uFF0C\u4EE5\u53CA\u5FEB\u7167\u7248\u672C\u3002\u5728\u4E0D\u77E5\u9053\u67D0\u4E2A\u4E1C\u897F\u5C5E\u4E8E\u54EA\u4E00\u7C7B\u3001\u6216\u9700\u8981\u544A\u8BC9\u7528\u6237\u56FE\u9274\u8986\u76D6\u8303\u56F4\u65F6\u4F7F\u7528\u3002",
    parameters: { type: "object", properties: {}, additionalProperties: false },
    output: {
      schema: { type: "string" },
      render: (_args, value) => [{ type: "text", text: String(value) }]
    },
    execute: async () => {
      const data = await loadCatalog("catalog");
      const summary = categorySummary(data);
      const total = summary.reduce((sum, item) => sum + (Number(item.count) || 0), 0);
      const lines = [
        `\u661F\u5E03\u8C37\u5730\u56FE\u9274\uFF1A${summary.length} \u4E2A\u5206\u7C7B\uFF0C\u7EA6 ${total} \u6761\uFF08\u5FEB\u7167\u7248\u672C ${data.version ?? "\u672A\u77E5"}${data.generatedAt ? `\uFF0C\u751F\u6210\u4E8E ${data.generatedAt}` : ""}\uFF09`,
        ...summary.map((item) => {
          const subcategories = item.subcategories.map((sub) => typeof sub === "string" ? sub : sub?.name).filter(Boolean);
          return `- ${item.name}\uFF08${item.count}\uFF09${subcategories.length ? `\uFF1A${subcategories.join("\u3001")}` : ""}`;
        }),
        "\u7528 planet_codex_search \u6309\u5173\u952E\u8BCD\u6216\u5206\u7C7B\u67E5\u6761\u76EE\u3002",
        SOURCE_NOTE
      ];
      log3.info("tool.catalog", { categories: summary.length, total });
      return lines.join("\n");
    }
  };
  const refresh = refresher === null ? null : {
    name: "planet_codex_refresh",
    description: "\u66F4\u65B0\u300A\u661F\u5E03\u8C37\u5730\u300B\u56FE\u9274\u7684\u672C\u5730\u6570\u636E\uFF1A\u4F18\u5148\u4ECE BWIKI \u4E0E\u6E38\u620F\u6570\u636E\u5237\u65B0\u79CD\u690D\u6750\u6599\u7B49\u56FE\u9274\u8D44\u6599\uFF0C\u5408\u5E76\u540E\u5199\u5165\u672C\u673A\u8986\u76D6\u5FEB\u7167\u3002\u53EA\u5199\u672C\u673A\u7528\u6237\u6570\u636E\uFF0C\u4E0D\u4FEE\u6539\u4ED3\u5E93\u6216\u63D2\u4EF6\u5305\uFF0C\u4E0D\u767B\u5F55\u6E38\u620F\u8D26\u53F7\u3002start \u4F1A\u7ACB\u5373\u8FD4\u56DE\u5E76\u5728\u540E\u53F0\u5237\u65B0\uFF0C\u53EF\u80FD\u8017\u65F6\u8F83\u4E45\uFF1B\u4E4B\u540E\u7528 status \u8F6E\u8BE2\uFF0C\u4E0D\u8981\u91CD\u590D\u8C03\u7528 start\u3002reset \u5220\u9664\u672C\u5730\u8986\u76D6\u5FEB\u7167\u5E76\u7ACB\u5373\u56DE\u9000\u5230\u968F\u5305\u57FA\u7EBF\u3002",
    parameters: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["start", "status", "reset"],
          description: "start \u5F00\u59CB\u5237\u65B0\u5E76\u7ACB\u5373\u8FD4\u56DE\uFF1Bstatus \u67E5\u8BE2\u8FDB\u5EA6\uFF1Breset \u5220\u9664\u672C\u5730\u8986\u76D6\u5FEB\u7167\u5E76\u56DE\u9000\u57FA\u7EBF\u3002"
        }
      },
      required: ["action"],
      additionalProperties: false
    },
    output: {
      schema: { type: "string" },
      render: (_args, value) => [{ type: "text", text: String(value) }]
    },
    execute: async (args) => {
      const action = String(args?.action ?? "");
      if (action !== "start" && action !== "status" && action !== "reset") return REFRESH_USAGE;
      try {
        if (action === "start") {
          const started = await refresher.start();
          const task = started?.task ?? started;
          log3.info("tool.refresh", { action, started: started?.started !== false, running: task?.running });
          return [
            started?.started === false ? "\u5DF2\u6709\u56FE\u9274\u5237\u65B0\u5728\u8FDB\u884C\u4E2D\uFF0C\u672A\u91CD\u590D\u542F\u52A8\u3002" : "\u5DF2\u5F00\u59CB\u56FE\u9274\u5237\u65B0\uFF1B\u5237\u65B0\u5728\u540E\u53F0\u8FDB\u884C\uFF0C\u7A0D\u540E\u7528 status \u67E5\u8BE2\u8FDB\u5EA6\u3002\u5237\u65B0\u5B8C\u6210\u540E\u56FE\u9274\u4E0E\u67E5\u8BE2\u5DE5\u5177\u4F1A\u7ACB\u5373\u8BFB\u53D6\u65B0\u6570\u636E\u3002",
            renderRefreshTask(task)
          ].join("\n");
        }
        if (action === "status") {
          const task = await refresher.status();
          log3.info("tool.refresh", { action, running: task?.running, result: task?.result });
          const lines = [renderRefreshTask(task)];
          if (task?.running) lines.push("\u5237\u65B0\u4ECD\u5728\u8FDB\u884C\uFF0C\u53EF\u7A0D\u540E\u518D\u6B21\u7528 status \u67E5\u8BE2\uFF1B\u4E0D\u8981\u91CD\u590D start\u3002");
          return lines.join("\n");
        }
        const reset = await refresher.reset();
        log3.info("tool.refresh", { action, removed: reset?.removed });
        return [
          reset?.removed === true ? "\u5DF2\u5220\u9664\u672C\u5730\u8986\u76D6\u5FEB\u7167\uFF0C\u56FE\u9274\u7ACB\u5373\u56DE\u9000\u5230\u968F\u5305\u57FA\u7EBF\u3002" : "\u6CA1\u6709\u9700\u8981\u5220\u9664\u7684\u672C\u5730\u8986\u76D6\u5FEB\u7167\uFF0C\u56FE\u9274\u4F7F\u7528\u968F\u5305\u57FA\u7EBF\u3002",
          renderRefreshTask(reset?.task)
        ].join("\n");
      } catch (error) {
        const message = refreshFailure(error?.message ?? error);
        log3.warn("tool.refresh.error", { action, message });
        return `\u5237\u65B0\u64CD\u4F5C\u5931\u8D25\uFF1A${message}`;
      }
    }
  };
  return refresh === null ? [search, entry, catalog] : [search, entry, catalog, refresh];
}
function registerCodexTools(ctx, deps) {
  const tools = createCodexTools(deps);
  const disposers = tools.map((tool) => ctx.tools.register(tool));
  log.info("tools.registered", { count: tools.length, names: tools.map((tool) => tool.name).join(",") });
  return () => {
    for (const dispose of disposers.reverse()) dispose();
  };
}

// src/host/fishing-store.js
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath as fileURLToPath5 } from "node:url";
var DEFAULT_CANDIDATES2 = ["../../data/fishing.json", "../data/fishing.json"].map(
  (relative2) => fileURLToPath5(new URL(relative2, import.meta.url))
);
function toPath3(filePath) {
  return filePath instanceof URL ? fileURLToPath5(filePath) : String(filePath);
}
function countEntries(snapshot) {
  const waters = Array.isArray(snapshot?.waters) ? snapshot.waters : [];
  const fish = waters.reduce(
    (sum, water) => sum + (Array.isArray(water?.fish) ? water.fish.length : 0),
    0
  );
  const top = Array.isArray(snapshot?.value?.top) ? snapshot.value.top.length : 0;
  const weather = Array.isArray(snapshot?.value?.weatherFish) ? snapshot.value.weatherFish.length : 0;
  return fish + top + weather;
}
function readSnapshot(paths, log3) {
  const startedAt = Date.now();
  let failure;
  for (const path of paths) {
    log3.info("fishing.load.start", { path });
    try {
      const buffer = readFileSync(path);
      const info = statSync(path);
      const snapshot = JSON.parse(buffer.toString("utf8"));
      const bytes = buffer.byteLength;
      const etag = `"pp-fishing-${snapshot.version}-${bytes}"`;
      log3.info("fishing.load.done", {
        bytes,
        entries: countEntries(snapshot),
        stats: snapshot.stats ?? null,
        ms: Date.now() - startedAt
      });
      return { key: `${info.mtimeMs}:${info.size}`, path, snapshot, etag };
    } catch (error) {
      failure = error;
      if (error?.code !== "ENOENT") break;
    }
  }
  log3.error("fishing.load.failed", { reason: failure?.message ?? "unknown" });
  return null;
}
function createFishingStore({ filePath, log: log3 = log } = {}) {
  const paths = filePath ? [toPath3(filePath)] : DEFAULT_CANDIDATES2;
  let cached = readSnapshot(paths, log3);
  let inflight = null;
  function current() {
    return cached ? { snapshot: cached.snapshot, etag: cached.etag } : { snapshot: null, etag: null };
  }
  function isFresh() {
    if (!cached) return false;
    try {
      const info = statSync(cached.path);
      return `${info.mtimeMs}:${info.size}` === cached.key;
    } catch {
      return false;
    }
  }
  return {
    /** @returns {any | null} */
    get() {
      return cached ? cached.snapshot : null;
    },
    /** @returns {string | null} */
    get etag() {
      return cached ? cached.etag : null;
    },
    /** @returns {Promise<{snapshot: any, etag: string | null}>} */
    async load() {
      if (isFresh()) {
        log3.info("fishing.load.unchanged", { etag: cached.etag });
        return current();
      }
      if (!inflight) {
        inflight = Promise.resolve().then(() => {
          cached = readSnapshot(paths, log3);
          return current();
        }).finally(() => {
          inflight = null;
        });
      }
      return inflight;
    }
  };
}

// src/host/fishing-tool.js
var SOURCE_NOTE2 = "\u6570\u636E\u6765\u81EA\u793E\u533A\u6574\u7406\uFF0C\u7248\u672C\u5DEE\u5F02\u4EE5\u6E38\u620F\u5185\u4E3A\u51C6";
var CODEX_HINT = "\u5177\u4F53\u9C7C\u7684\u5B8C\u6574\u8D44\u6599\uFF08\u54C1\u8D28\u3001\u5206\u5E03\uFF09\u53EF\u7528 planet_codex_entry \u67E5\u8BE2\u3002";
var MISSING_TEXT = "\u9493\u9C7C\u653B\u7565\u6570\u636E\u6682\u65F6\u4E0D\u53EF\u7528\uFF08data/fishing.json \u672A\u52A0\u8F7D\uFF09\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5\u3002";
var SECTIONS = ["overview", "start", "spots", "pond", "value", "collect", "sources"];
var WATER_IDS = ["river", "lake", "waterfall", "mountain", "sea"];
function oneLine2(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}
function measured(flag) {
  return flag === true ? "\uFF08\u5B9E\u6D4B\uFF09" : "";
}
function list(value) {
  return Array.isArray(value) ? value : [];
}
function finish(lines) {
  return [...lines, SOURCE_NOTE2].join("\n");
}
function renderOverview(snapshot) {
  const stats = snapshot?.stats ?? {};
  const waters = list(snapshot?.waters);
  const waterText = waters.length > 0 ? waters.map((water) => `${oneLine2(water?.id)} ${oneLine2(water?.name)}`).join(" / ") : WATER_IDS.join(" / ");
  return [
    `\u300A\u661F\u5E03\u8C37\u5730\u300B\u9493\u9C7C\u5927\u5E08\uFF1A${stats.fishRefs ?? 0} \u6761\u9C7C\u79CD\u53C2\u8003\u3001${waters.length || WATER_IDS.length} \u7C7B\u6C34\u57DF\u3001\u6E14\u573A\u53C2\u6570\u4E0E\u9AD8\u4EF7\u9C7C\uFF0C\u4E00\u9875\u770B\u5B8C\u3002`,
    "\u56DB\u4E2A\u5206\u533A\uFF1A",
    "- \u4E0A\u624B start\uFF1A\u89E3\u9501\u94FE\u8DEF\u3001\u629B\u7AFF\u4E0E\u6536\u7EBF\u3001\u5E38\u89C1\u5751\u3001\u9493\u9C7C\u4E4B\u529B\u6599\u7406",
    "- \u9C7C\u70B9 spots\uFF1A\u4E94\u7C7B\u6C34\u57DF\u600E\u4E48\u53BB\u3001\u4EE3\u8868\u9C7C\u4E0E\u65F6\u6BB5\u5B63\u8282",
    "- \u6E14\u573A pond\uFF1A\u5355\u6C34\u4F53\u4E0A\u9650\u3001\u5237\u65B0\u65F6\u95F4\u3001\u5858\u5C3A\u5BF8\u4E0E\u5FAA\u73AF\u6446\u6CD5",
    "- \u6536\u76CA value\uFF1A\u9AD8\u4EF7\u9C7C Top 10\u3001\u5929\u6C14\u9650\u5B9A\u9C7C\u3001\u57FA\u7840\u4EF7\u53E3\u5F84",
    "\u53E6\u6709 \u6536\u96C6 collect\uFF08\u6350\u8D60\u3001\u91CC\u7A0B\u7891\u4E0E\u7528\u9014\uFF09\u4E0E \u6765\u6E90 sources\uFF08\u793E\u533A\u51FA\u5904\uFF09\u3002",
    `\u4E94\u7C7B\u6C34\u57DF\uFF1A${waterText}\u3002`,
    "\u7528 section \u53D6\u5206\u533A\uFF1Bwater \u53EA\u5F71\u54CD spots\uFF0C\u53EF\u9009 river / lake / waterfall / mountain / sea\u3002",
    CODEX_HINT
  ];
}
function renderStart(snapshot) {
  const start = snapshot?.start ?? {};
  const lines = ["\u9493\u9C7C\u5927\u5E08 \xB7 \u4E0A\u624B"];
  const unlock = list(start.unlock);
  if (unlock.length > 0) {
    lines.push("\u89E3\u9501\u94FE\u8DEF\uFF1A");
    unlock.forEach((step, index) => lines.push(`${index + 1}. ${oneLine2(step)}`));
  }
  const steps = list(start.steps);
  if (steps.length > 0) {
    lines.push("\u64CD\u4F5C\uFF1A");
    steps.forEach((step, index) => lines.push(`${index + 1}. ${oneLine2(step)}`));
  }
  const negatives = list(start.negatives).map((item) => oneLine2(item)).filter(Boolean);
  if (negatives.length > 0) {
    lines.push(`\u6CA1\u6709\uFF1A${negatives.map((item) => item.replace(/^没有/, "")).join("\u3001")}\u3002`);
  }
  const pitfalls = list(start.pitfalls);
  if (pitfalls.length > 0) {
    lines.push("\u5E38\u89C1\u5751\uFF1A");
    for (const pitfall of pitfalls) lines.push(`- ${oneLine2(pitfall)}`);
  }
  const tips = list(start.tips);
  if (tips.length > 0) {
    lines.push("\u5C0F\u6280\u5DE7\uFF1A");
    for (const tip of tips) lines.push(`- ${oneLine2(tip?.text)}${measured(tip?.measured)}`);
  }
  const dishes = list(start.dishes);
  if (dishes.length > 0) {
    lines.push("\u9493\u9C7C\u4E4B\u529B\u6599\u7406\uFF1A");
    for (const dish of dishes) {
      lines.push(`- ${oneLine2(dish?.name)}\uFF08${oneLine2(dish?.tier)} \u7EA7\uFF0C${oneLine2(dish?.duration)}\uFF09`);
    }
  }
  return lines;
}
function renderSpots(snapshot, waterId) {
  const waters = list(snapshot?.waters);
  const selected = waterId ? waters.filter((water) => oneLine2(water?.id) === waterId) : waters;
  const lines = ["\u9493\u9C7C\u5927\u5E08 \xB7 \u9C7C\u70B9"];
  selected.forEach((water, index) => {
    if (index > 0) lines.push("");
    lines.push(`${oneLine2(water?.name)}\uFF08${oneLine2(water?.id)}\uFF09\uFF5C${oneLine2(water?.access)}`);
    lines.push(`\u600E\u4E48\u53BB\uFF1A${oneLine2(water?.howTo)}`);
    const fish = list(water?.fish);
    if (fish.length > 0) {
      lines.push("\u4EE3\u8868\u9C7C\uFF1A");
      for (const item of fish) {
        const region = oneLine2(item?.region);
        const quality = oneLine2(item?.quality);
        lines.push(
          `- ${oneLine2(item?.name)}\uFF1A${oneLine2(item?.time)} / ${oneLine2(item?.season)} / ${oneLine2(item?.weather)}${region ? `\uFF1B${region}` : ""}${quality ? `\uFF08${quality}\uFF09` : ""}`
        );
      }
    }
    for (const tip of list(water?.tips)) {
      lines.push(`  \u63D0\u793A\uFF1A${oneLine2(tip?.text)}${measured(tip?.measured)}`);
    }
  });
  lines.push(CODEX_HINT);
  return lines;
}
function renderPond(snapshot) {
  const pond = snapshot?.pond ?? {};
  const lines = ["\u9493\u9C7C\u5927\u5E08 \xB7 \u6E14\u573A"];
  const params = list(pond.params);
  if (params.length > 0) {
    lines.push("\u53C2\u6570\uFF1A");
    for (const param of params) {
      const unit = oneLine2(param?.unit);
      lines.push(
        `- ${oneLine2(param?.label)}\uFF1A${oneLine2(param?.value)}${unit ? ` ${unit}` : ""}${measured(param?.measured)}`
      );
    }
  }
  const diagrams = list(pond.diagrams);
  if (diagrams.length > 0) {
    lines.push("\u793A\u610F\u56FE\uFF1A");
    for (const diagram of diagrams) {
      lines.push(
        `- ${oneLine2(diagram?.title)}\uFF5C\u5C3A\u5BF8 ${oneLine2(diagram?.size)}\uFF5C\u95F4\u8DDD ${oneLine2(diagram?.gap)}`
      );
      const caption = oneLine2(diagram?.caption);
      if (caption) lines.push(`  ${caption}`);
    }
  }
  const comparison = list(pond.comparison);
  if (comparison.length > 0) {
    lines.push("\u5BF9\u7167\u8868\uFF1A");
    for (const row2 of comparison) lines.push(`- ${oneLine2(row2?.label)}\uFF1A${oneLine2(row2?.detail)}`);
  }
  const cycle = pond.cycle ?? {};
  const cycleSteps = list(cycle.steps);
  if (cycleSteps.length > 0) {
    lines.push("\u5FAA\u73AF\u6E14\u573A\uFF1A");
    cycleSteps.forEach((step, index) => lines.push(`${index + 1}. ${oneLine2(step)}`));
    const note = oneLine2(cycle.note);
    if (note) lines.push(`\u8BF4\u660E\uFF1A${note}`);
  }
  const cautions = list(pond.cautions);
  if (cautions.length > 0) {
    lines.push("\u6CE8\u610F\uFF1A");
    for (const caution of cautions) lines.push(`- ${oneLine2(caution?.text)}${measured(caution?.measured)}`);
  }
  return lines;
}
function renderValue(snapshot) {
  const value = snapshot?.value ?? {};
  const lines = ["\u9493\u9C7C\u5927\u5E08 \xB7 \u6536\u76CA"];
  const top = list(value.top);
  if (top.length > 0) {
    lines.push(`\u9AD8\u4EF7\u9C7C Top ${top.length}\uFF08\u57FA\u7840\u4EF7\uFF09\uFF1A`);
    top.forEach((row2, index) => {
      lines.push(
        `${index + 1}. ${oneLine2(row2?.fish)}\uFF5C\u57FA\u7840\u4EF7 ${oneLine2(row2?.price)} ${oneLine2(value?.currency ?? "\u788E\u94B1")}\uFF5C${oneLine2(row2?.water)}\uFF5C${oneLine2(row2?.time)}\uFF5C${oneLine2(row2?.season)}`
      );
    });
  }
  const notes = list(value.notes);
  if (notes.length > 0) {
    lines.push("\u8BF4\u660E\uFF1A");
    for (const note of notes) lines.push(`- ${oneLine2(note)}`);
  }
  const weatherFish = list(value.weatherFish);
  if (weatherFish.length > 0) {
    lines.push("\u5929\u6C14\u9650\u5B9A\u9C7C\uFF1A");
    for (const row2 of weatherFish) {
      lines.push(
        `- ${oneLine2(row2?.fish)}\uFF5C${oneLine2(row2?.water)}\uFF5C${oneLine2(row2?.time)}\uFF5C${oneLine2(row2?.weather)}\uFF5C${oneLine2(row2?.season)}`
      );
    }
  }
  return lines;
}
function renderCollect(snapshot) {
  const collect = snapshot?.collect ?? {};
  const lines = ["\u9493\u9C7C\u5927\u5E08 \xB7 \u6536\u96C6"];
  if (oneLine2(collect.donate)) lines.push(`\u6350\u8D60\uFF1A${oneLine2(collect.donate)}`);
  const milestones = list(collect.milestones);
  if (milestones.length > 0) {
    lines.push("\u91CC\u7A0B\u7891\uFF1A");
    for (const milestone of milestones) {
      lines.push(`- ${oneLine2(milestone?.count)} \u79CD\uFF1A${oneLine2(milestone?.reward)}`);
    }
  }
  if (oneLine2(collect.fourSeasons)) lines.push(`\u9C7C\u8361\u56DB\u5B63\uFF1A${oneLine2(collect.fourSeasons)}`);
  const uses = list(collect.uses);
  if (uses.length > 0) {
    lines.push("\u591A\u4F59\u9C7C\u7684\u7528\u9014\uFF1A");
    for (const use of uses) lines.push(`- ${oneLine2(use)}`);
  }
  return lines;
}
function renderSources(snapshot) {
  const sources = list(snapshot?.sources);
  const lines = ["\u9493\u9C7C\u5927\u5E08 \xB7 \u6765\u6E90"];
  sources.forEach((source, index) => {
    lines.push(`${index + 1}. ${oneLine2(source?.name)}\uFF5C${oneLine2(source?.url)}`);
    const note = oneLine2(source?.note);
    if (note) lines.push(`   ${note}`);
  });
  return lines;
}
var RENDERERS = {
  overview: renderOverview,
  start: renderStart,
  spots: renderSpots,
  pond: renderPond,
  value: renderValue,
  collect: renderCollect,
  sources: renderSources
};
function createFishingTools({ store, log: log3 = log } = {}) {
  async function snapshotOrNull() {
    if (!store || typeof store.load !== "function") return { snapshot: null, failed: false };
    try {
      const loaded = await store.load();
      const snapshot = loaded?.snapshot ?? (typeof store.get === "function" ? store.get() : null);
      return { snapshot: snapshot ?? null, failed: false };
    } catch (error) {
      log3.warn("tool.fishing.failed", {
        reason: error instanceof Error ? error.message : String(error)
      });
      return { snapshot: null, failed: true };
    }
  }
  const guide = {
    name: "planet_fishing_guide",
    description: "\u67E5\u8BE2\u300A\u661F\u5E03\u8C37\u5730\u300B\u300C\u9493\u9C7C\u5927\u5E08\u300D\u653B\u7565\uFF1A\u89E3\u9501\u4E0E\u64CD\u4F5C\u3001\u4E94\u7C7B\u6C34\u57DF\u9C7C\u70B9\u3001\u6E14\u573A\u53C2\u6570\u4E0E\u6446\u6CD5\u3001\u9AD8\u4EF7\u9C7C\u4E0E\u5929\u6C14\u9650\u5B9A\u9C7C\u3001\u6536\u96C6\u91CC\u7A0B\u7891\u3001\u793E\u533A\u6765\u6E90\u3002section \u53EF\u9009 overview / start / spots / pond / value / collect / sources\uFF1Bwater \u53EA\u5F71\u54CD spots\uFF0C\u53EF\u9009 river / lake / waterfall / mountain / sea\u3002\u5177\u4F53\u9C7C\u7684\u5B8C\u6574\u8D44\u6599\u8BF7\u7528 planet_codex_entry \u67E5\uFF0C\u4E0D\u8981\u51ED\u5370\u8C61\u7F16\u9020\u3002",
    parameters: {
      type: "object",
      properties: {
        section: {
          type: "string",
          enum: SECTIONS,
          description: "\u5206\u533A\uFF1B\u4E0D\u4F20\u8FD4\u56DE\u603B\u89C8\u3002"
        },
        water: {
          type: "string",
          enum: WATER_IDS,
          description: "\u6C34\u57DF id\uFF0C\u53EA\u5BF9 spots \u751F\u6548\u3002"
        }
      },
      additionalProperties: false
    },
    output: {
      schema: { type: "string" },
      render: (_args, value) => [{ type: "text", text: String(value) }]
    },
    execute: async (args) => {
      const { snapshot, failed } = await snapshotOrNull();
      if (!snapshot) {
        if (!failed) log3.info("tool.fishing.missing", { reason: "no-snapshot" });
        return MISSING_TEXT;
      }
      const section = oneLine2(args?.section);
      const water = oneLine2(args?.water);
      if (section === "") {
        log3.info("tool.fishing.list", { sections: SECTIONS.length });
        return finish(renderOverview(snapshot));
      }
      if (!SECTIONS.includes(section)) {
        log3.info("tool.fishing.unknown", { kind: "section", section });
        log3.info("tool.fishing.section", { section, water: water || null, ok: false });
        return finish([`\u672A\u77E5\u5206\u533A\u300C${section}\u300D\u3002`, `\u53EF\u7528\uFF1A${SECTIONS.join(" / ")}\u3002`]);
      }
      if (section === "spots" && water !== "" && !WATER_IDS.includes(water)) {
        log3.info("tool.fishing.unknown", { kind: "water", water });
        log3.info("tool.fishing.section", { section, water, ok: false });
        return finish([`\u672A\u77E5\u6C34\u57DF\u300C${water}\u300D\uFF0C\u53EF\u7528 id\uFF1A${WATER_IDS.join(" / ")}\u3002`]);
      }
      log3.info("tool.fishing.section", { section, water: water || null, ok: true });
      return finish(RENDERERS[section](snapshot, water));
    }
  };
  return [guide];
}
function registerFishingTools(ctx, deps) {
  const tools = createFishingTools(deps);
  const disposers = tools.map((tool) => ctx.tools.register(tool));
  const log3 = deps?.log ?? log;
  log3.info("fishing.tools.registered", {
    count: tools.length,
    names: tools.map((tool) => tool.name).join(",")
  });
  return () => {
    for (const dispose of disposers.reverse()) dispose();
  };
}

// src/host/flower-store.js
import { readFile as readFile7, stat as stat3 } from "node:fs/promises";
import { fileURLToPath as fileURLToPath6 } from "node:url";
var DEFAULT_CANDIDATES3 = ["../../data/flowers.json", "../data/flowers.json"].map(
  (relative2) => fileURLToPath6(new URL(relative2, import.meta.url))
);
function toPath4(filePath) {
  return filePath instanceof URL ? fileURLToPath6(filePath) : String(filePath);
}
function countRecipes(flowers) {
  const colors = Array.isArray(flowers?.colors) ? flowers.colors : [];
  let count2 = 0;
  for (const color of colors) {
    const parents = color?.recipe?.parents;
    if (Array.isArray(parents) && parents.length === 2) count2 += 1;
  }
  return count2;
}
function createFlowerStore({ filePath, log: log3 = log } = {}) {
  const paths = filePath ? [toPath4(filePath)] : DEFAULT_CANDIDATES3;
  const ownPath = filePath ? toPath4(filePath) : "";
  const locationPaths = filePath ? ownPath.endsWith("flowers.json") ? [ownPath.replace(/flowers\.json$/, "locations.json")] : [] : LOCATION_CANDIDATES;
  let cached = null;
  let inflight = null;
  async function read() {
    const startedAt = Date.now();
    let failure;
    for (const path of paths) {
      log3.info("flowers.load.start", { path });
      try {
        const [buffer, info] = await Promise.all([readFile7(path), stat3(path)]);
        const flowers = JSON.parse(buffer.toString("utf8"));
        const locations = await readLocations(locationPaths);
        const merged = attachLocations(flowers.colors, locations);
        if (merged > 0 && locations?.note) flowers.locationsNote = locations.note;
        const bytes = buffer.byteLength;
        const suffix = locations?.byteLength ? `-${locations.byteLength}` : "";
        const etag = `"pp-flowers-${flowers.version}-${bytes}${suffix}"`;
        log3.info("flowers.load.done", {
          bytes,
          locations: merged,
          families: Array.isArray(flowers.families) ? flowers.families.length : 0,
          colors: Array.isArray(flowers.colors) ? flowers.colors.length : 0,
          recipes: countRecipes(flowers),
          ms: Date.now() - startedAt
        });
        return { key: `${info.mtimeMs}:${info.size}`, path, flowers, etag };
      } catch (error) {
        failure = error;
        if (error?.code !== "ENOENT") break;
      }
    }
    log3.error("flowers.load.failed", { reason: failure?.message ?? "unknown" });
    throw new MiyousheError("server", "\u82B1\u5349\u6570\u636E\u8BFB\u53D6\u5931\u8D25", { cause: failure });
  }
  async function isFresh() {
    if (!cached) return false;
    try {
      const info = await stat3(cached.path);
      return `${info.mtimeMs}:${info.size}` === cached.key;
    } catch {
      return false;
    }
  }
  return {
    async load() {
      if (await isFresh()) return { flowers: cached.flowers, etag: cached.etag };
      if (!inflight) {
        inflight = read().then((entry) => {
          cached = entry;
          return { flowers: entry.flowers, etag: entry.etag };
        }).finally(() => {
          inflight = null;
        });
      }
      return inflight;
    }
  };
}

// src/shared/flower-guide.js
var TIERS = Object.freeze(["base", "blue", "purple", "gold"]);
var TIER_LABELS = Object.freeze({
  base: "\u57FA\u7840\u8272",
  blue: "\u84DD\u8272",
  purple: "\u7D2B\u8272",
  gold: "\u91D1\u8272"
});
var MAX_CHAIN_STEPS = 8;
var TIER_RANK = new Map(TIERS.map((tier, index) => [tier, index]));
function normalize3(value) {
  return typeof value === "string" ? value.trim() : "";
}
function buildIndex(flowers) {
  const families = Array.isArray(flowers?.families) ? flowers.families : [];
  const colors = Array.isArray(flowers?.colors) ? flowers.colors : [];
  const byId = /* @__PURE__ */ new Map();
  const byName = /* @__PURE__ */ new Map();
  const recipeByResult = /* @__PURE__ */ new Map();
  for (const color of colors) {
    if (!color || typeof color !== "object") continue;
    const id = normalize3(color.id);
    if (id !== "" && !byId.has(id)) byId.set(id, color);
    const name2 = normalize3(color.name);
    if (name2 !== "" && !byName.has(name2)) byName.set(name2, color);
  }
  for (const color of colors) {
    const recipe = color?.recipe;
    if (!recipe || !Array.isArray(recipe.parents) || recipe.parents.length !== 2) continue;
    const id = normalize3(color.id);
    if (id !== "" && !recipeByResult.has(id)) recipeByResult.set(id, recipe);
  }
  return { families, colors, byId, byName, recipeByResult };
}
function resolveColor(index, colorIdOrName) {
  const key = normalize3(colorIdOrName);
  if (key === "") return null;
  return index.byId.get(key) ?? index.byName.get(key) ?? null;
}
function resolveParents(index, recipe) {
  const parents = Array.isArray(recipe?.parents) ? recipe.parents : [];
  if (parents.length !== 2) return null;
  const first = resolveColor(index, parents[0]);
  const second = resolveColor(index, parents[1]);
  if (!first || !second) return null;
  return [first, second];
}
function compareRecipes(a, b) {
  const byTier = (TIER_RANK.get(a.color?.tier) ?? TIERS.length) - (TIER_RANK.get(b.color?.tier) ?? TIERS.length);
  if (byTier !== 0) return byTier;
  const byName = String(a.color?.name ?? "").localeCompare(String(b.color?.name ?? ""), "zh");
  if (byName !== 0) return byName;
  return String(a.color?.id ?? "").localeCompare(String(b.color?.id ?? ""));
}
function recipesForFamily(flowers, familyId) {
  const index = buildIndex(flowers);
  const recipes = [];
  for (const color of index.colors) {
    if (!color || typeof color !== "object" || color.familyId !== familyId) continue;
    const recipe = index.recipeByResult.get(normalize3(color.id));
    if (!recipe) continue;
    const parents = resolveParents(index, recipe);
    if (!parents) continue;
    recipes.push({
      color,
      parents,
      self: recipe.self === true || parents[0].id === parents[1].id
    });
  }
  return recipes.sort(compareRecipes);
}
function dedupeSteps(steps) {
  const seen = /* @__PURE__ */ new Set();
  const unique = [];
  for (const step of steps) {
    const key = normalize3(step.result?.id);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(step);
  }
  return unique;
}
function collectSteps(color, index, path) {
  if (color.tier === "base") return [];
  const id = normalize3(color.id);
  if (id === "" || path.has(id)) return null;
  if (path.size >= MAX_CHAIN_STEPS) return null;
  const recipe = index.recipeByResult.get(id);
  if (!recipe) return null;
  const parents = resolveParents(index, recipe);
  if (!parents) return null;
  path.add(id);
  const left = collectSteps(parents[0], index, path);
  const right = left === null ? null : collectSteps(parents[1], index, path);
  path.delete(id);
  if (left === null || right === null) return null;
  const steps = dedupeSteps([...left, ...right, { parents, result: color }]);
  return steps.length > MAX_CHAIN_STEPS ? null : steps;
}
function chainFor(flowers, colorIdOrName) {
  const index = buildIndex(flowers);
  const target = resolveColor(index, colorIdOrName);
  if (!target) return null;
  if (target.tier === "base") return { color: target, steps: [] };
  const steps = collectSteps(target, index, /* @__PURE__ */ new Set());
  if (!steps) return null;
  return { color: target, steps };
}
function resultOfPair(flowers, firstIdOrName, secondIdOrName) {
  const index = buildIndex(flowers);
  const first = resolveColor(index, firstIdOrName);
  const second = resolveColor(index, secondIdOrName);
  if (!first || !second) return null;
  for (const color of index.colors) {
    const recipe = index.recipeByResult.get(normalize3(color?.id));
    if (!recipe) continue;
    const parents = resolveParents(index, recipe);
    if (!parents) continue;
    const matches = parents[0].id === first.id && parents[1].id === second.id || parents[0].id === second.id && parents[1].id === first.id;
    if (matches) return color;
  }
  return null;
}

// src/shared/flower-rules.js
var FLOWER_RULES = [
  { title: "\u540C\u54C1\u79CD\u3001\u914D\u65B9\u5185\u76F8\u90BB", text: "\u516B\u4E2A\u65B9\u5411\u90FD\u7B97\u76F8\u90BB\uFF1B\u767E\u5408\u53EA\u80FD\u914D\u767E\u5408\uFF0C\u989C\u8272\u8981\u7B26\u5408\u914D\u65B9\u8868\u3002" },
  { title: "\u9010\u682A\u5224\u5B9A", text: "\u88AB\u6D47\u8FC7\u6C34\u7684\u82B1\u4F1A\u6570\u5468\u56F4 8 \u683C\uFF1A\u6709\u51E0\u682A\u914D\u65B9\u5185\u7684\u4EB2\u672C\uFF0C\u5C31\u5224\u51E0\u6B21\u3002" },
  { title: "\u6BCF\u682A\u6BCF\u5929\u53EA\u6210\u4E00\u6B21", text: "\u4E00\u682A\u82B1\u5F53\u5929\u6700\u591A\u5192\u4E00\u6761\u65B0\u82B1\uFF0C\u4E0D\u4F1A\u540C\u65F6\u914D\u4E24\u682A\u3002" },
  { title: "\u5E7C\u82D7\u4E0D\u7B97", text: "\u521A\u79CD\u4E0B\u7684\u5E7C\u82D7\u4E0D\u80FD\u6742\u4EA4\uFF1B\u957F\u6210\u82B1\u82DE\u548C\u5F00\u82B1\u4E4B\u540E\u90FD\u53EF\u4EE5\u3002" },
  { title: "\u522B\u628A\u4E5D\u5BAB\u56F4\u6EE1", text: "\u4E2D\u5FC3\u682A\u56DB\u5468\u5168\u88AB\u5360\u6389\uFF0C\u81EA\u5DF1\u62FF\u4E0D\u5230\u7A7A\u5730\uFF0C\u4F1A\u635F\u5931 7\uFF5E8 \u6B21\u5224\u5B9A\u2014\u2014\u8FD9\u662F\u300C\u8D8A\u79CD\u8D8A\u4E0D\u51FA\u300D\u6700\u5E38\u89C1\u7684\u539F\u56E0\u3002" },
  { title: "\u6570\u91CF\u51B3\u5B9A\u6446\u6CD5", text: "\u4E24\u8272\u6570\u91CF\u63A5\u8FD1\u7528\u4E24\u6392\u4EA4\u66FF\uFF1B\u7A00\u6709\u53EA\u6709\u4E00\u4E24\u682A\uFF0C\u7528\u4E03\u767D\u56F4\u4E00\u3002" }
];
var FLOWER_LIMITS = "\u6BCF\u65E5\u6742\u4EA4\u4E0A\u9650\uFF08\u4E09\u6D4B\uFF09\uFF1A\u84DD 10 / \u7D2B 8 / \u91D1 6 \u682A\uFF1B\u91C7\u6458\u9000\u5316\uFF1A\u84DD 7 \u6B21\u3001\u7D2B 6 \u6B21\u3001\u91D1 5 \u6B21\u3002\u57FA\u7840\u82B1\u7530 240 \u6735\u81EA\u5DF1\u6D47\u5C31\u80FD\u5403\u6EE1\u4E0A\u9650\u3002";
var A = "a";
var B = "b";
var R = "r";
var G = "gap";
function row(kind, count2) {
  return Array.from({ length: count2 }, () => kind);
}
var FLOWER_LAYOUTS = [
  {
    id: "strips",
    group: "common",
    title: "\u4E24\u6392\u4EA4\u66FF",
    fit: "\u4E24\u8272\u6570\u91CF\u63A5\u8FD1",
    cols: 6,
    cells: [...row(G, 6), ...row(A, 6), ...row(B, 6), ...row(G, 6)],
    note: "A\u3001B \u5404\u4E00\u6392\u8D34\u7740\u79CD\uFF0C\u4E0A\u4E0B\u7559\u7A7A\u884C\u3002\u4E2D\u95F4\u6BCF\u682A\u90FD\u6328\u7740\u5BF9\u9762\u4E24\u682A\uFF0C\u4E00\u5929\u80FD\u5224 4 \u6B21\uFF1B\u60F3\u591A\u79CD\u5C31\u628A\u4E24\u6392\u62C9\u957F\uFF0C\u65B0\u624B\u6700\u7A33\u3002"
  },
  {
    id: "corner",
    group: "common",
    title: "3\xD73 \u6316\u4E00\u89D2",
    fit: "\u540C\u8272\u81EA\u4EA4",
    cols: 3,
    cells: [A, A, G, A, A, A, A, A, A],
    note: "\u6574\u5757\u540C\u8272\uFF0C\u6316\u6389\u4E00\u4E2A\u89D2\u5F53\u51FA\u82BD\u53E3\uFF1B\u628A\u5355\u5143\u6A2A\u5411\u590D\u5236\uFF0C\u4E00\u6B21\u6D47\u6C34\u6B63\u597D\u76D6\u4F4F 9 \u683C\u3002\u81EA\u4EA4\u5347\u4E00\u6863\uFF08\u7D2B\u971E\u6708\u5B63 \u2192 \u9ED1\u7ED2\u6708\u5B63\uFF09\u7528\u5B83\u3002"
  },
  {
    id: "seven",
    group: "rare",
    title: "\u4E03\u767D\u56F4\u4E00",
    fit: "\u7A00\u6709\u53EA\u6709 1\uFF5E2 \u682A",
    cols: 3,
    cells: [G, A, A, A, R, A, A, A, A],
    note: "\u7A00\u6709\u653E\u4E2D\u5FC3\uFF0C7 \u682A\u666E\u901A\u82B1\u56F4\u4F4F\uFF0C\u7A7A\u51FA\u4E00\u89D2\uFF1A\u7A00\u6709\u8FD9\u4E00\u682A\u6BCF\u5929\u6700\u591A\u5224 7 \u6B21\u3002\u666E\u901A\u591A\u3001\u7A00\u6709\u5C11\u65F6\uFF0C\u6BD4\u56DB\u89D2\u7559\u7A7A\u66F4\u5212\u7B97\u3002"
  },
  {
    id: "rare-row",
    group: "rare",
    title: "\u6574\u6392\u66FF\u6362",
    fit: "\u7A00\u6709\u591F\u4E00\u6574\u6392",
    cols: 6,
    cells: [...row(G, 6), ...row(R, 6), ...row(A, 6), ...row(G, 6)],
    note: "\u628A\u4E24\u6392\u4EA4\u66FF\u91CC\u7684\u4E00\u6392\u6574\u6392\u6362\u6210\u7A00\u6709\uFF0C\u53E6\u4E00\u6392\u4FDD\u7559\u666E\u901A\uFF1A\u7A00\u6709\u6574\u6392\u90FD\u80FD\u5403\u5230\u5224\u5B9A\uFF0C\u666E\u901A\u90A3\u6392\u7EE7\u7EED\u7E41\u6B96\u3002"
  },
  {
    id: "full",
    group: "avoid",
    title: "\u4E5D\u5BAB\u56F4\u6EE1",
    fit: "\u522B\u8FD9\u6837\u6446",
    cols: 3,
    cells: [A, A, A, A, R, A, A, A, A],
    warn: true,
    note: "\u4E2D\u5FC3\u682A\u56DB\u4E2A\u65B9\u5411\u5168\u88AB\u5360\uFF0C\u81EA\u5DF1\u62FF\u4E0D\u5230\u7A7A\u5730\uFF0C\u76F4\u63A5\u635F\u5931 7\uFF5E8 \u6B21\u5224\u5B9A\u3002\u7559\u4E00\u4E2A\u7F3A\u53E3\uFF0C\u6BD4\u591A\u585E\u4E00\u682A\u5F3A\u3002"
  }
];
var CELL_MARKS = { a: "A", b: "B", r: "\u7A00", gap: "\xB7" };
function layoutRows(layout) {
  const cols = layout.cols > 0 ? layout.cols : 1;
  const rows = [];
  for (let start = 0; start < layout.cells.length; start += cols) {
    rows.push(layout.cells.slice(start, start + cols).map((cell) => CELL_MARKS[cell] ?? "\xB7").join(" "));
  }
  return rows;
}
function layoutById(id) {
  return FLOWER_LAYOUTS.find((layout) => layout.id === id) ?? null;
}

// src/host/flower-tool.js
var SOURCE_NOTE3 = "\u6570\u636E\u6765\u81EA\u793E\u533A\u6574\u7406\u7684\u661F\u5E03\u8C37\u5730\u9C9C\u82B1\u6742\u4EA4\u653B\u7565\uFF0C\u4E0D\u662F\u5B98\u65B9\u5B9E\u65F6\u6570\u636E\u3002";
var INVALID_TEXT = "\u8BF7\u53EA\u63D0\u4F9B family / color / pair \u4E2D\u7684\u4E00\u4E2A\u3002";
function oneLine3(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}
function buildIndex2(flowers) {
  const families = Array.isArray(flowers?.families) ? flowers.families : [];
  const colors = Array.isArray(flowers?.colors) ? flowers.colors : [];
  const familyById = /* @__PURE__ */ new Map();
  const familyByName = /* @__PURE__ */ new Map();
  const colorById = /* @__PURE__ */ new Map();
  const colorByName = /* @__PURE__ */ new Map();
  for (const family of families) {
    if (!family || typeof family !== "object") continue;
    const id = oneLine3(family.id);
    const name2 = oneLine3(family.name);
    if (id !== "" && !familyById.has(id)) familyById.set(id, family);
    if (name2 !== "" && !familyByName.has(name2)) familyByName.set(name2, family);
  }
  for (const color of colors) {
    if (!color || typeof color !== "object") continue;
    const id = oneLine3(color.id);
    const name2 = oneLine3(color.name);
    if (id !== "" && !colorById.has(id)) colorById.set(id, color);
    if (name2 !== "" && !colorByName.has(name2)) colorByName.set(name2, color);
  }
  return { familyById, familyByName, colorById, colorByName };
}
function resolveFamily(index, query) {
  if (query === "") return null;
  return index.familyById.get(query) ?? index.familyByName.get(query) ?? null;
}
function resolveColor2(index, query) {
  if (query === "") return null;
  return index.colorById.get(query) ?? index.colorByName.get(query) ?? null;
}
function familyColorCount(family) {
  if (Number.isInteger(family?.colorCount)) return family.colorCount;
  const tiers = family?.tiers && typeof family.tiers === "object" ? family.tiers : {};
  let count2 = 0;
  for (const list4 of Object.values(tiers)) {
    if (Array.isArray(list4)) count2 += list4.length;
  }
  return count2;
}
function missingText(query) {
  return `\u6CA1\u6709\u627E\u5230\u300C${query}\u300D\uFF1B\u8BF7\u786E\u8BA4\u540D\u79F0\uFF0C\u6216\u5148\u7528 planet_codex_search \u67E5\u82B1\u8272\u3002`;
}
function pairLine(first, second, result) {
  return `${first.name} + ${second.name} \u2192 ${result.name}`;
}
function renderFamily(flowers, index, family) {
  const recipes = recipesForFamily(flowers, family.id);
  const lines = [`\u82B1\u79CD ${family.name}\uFF08${familyColorCount(family)} \u8272\uFF0C${recipes.length} \u6761\u914D\u65B9\uFF09`];
  recipes.forEach((recipe, position) => {
    lines.push(`${position + 1}. ${pairLine(recipe.parents[0], recipe.parents[1], recipe.color)}`);
  });
  if (recipes.length === 0) lines.push("\u6682\u65E0\u914D\u65B9\u8BB0\u5F55\u3002");
  const tiers = family?.tiers && typeof family.tiers === "object" ? family.tiers : {};
  for (const tier of TIERS) {
    const ids = Array.isArray(tiers[tier]) ? tiers[tier] : [];
    const colors = ids.map((id) => index.colorById.get(oneLine3(id))).filter(Boolean);
    if (colors.length === 0) continue;
    const names = colors.map((color) => {
      const self = color?.recipe?.self === true;
      const gate = color?.condition ? `\uFF08${color.condition.label}\uFF09` : "";
      return self ? `${color.name}\uFF08\u81EA\u4EA4\uFF09${gate}` : `${color.name}${gate}`;
    });
    lines.push(`${TIER_LABELS[tier]}\uFF1A${names.join("\u3001")}`);
  }
  lines.push(SOURCE_NOTE3);
  return lines.join("\n");
}
function renderColor(flowers, index, color) {
  const family = index.familyById.get(oneLine3(color.familyId));
  const tier = TIER_LABELS[color.tier] ?? (oneLine3(color.tier) || "\u672A\u77E5");
  const where = [family?.name, tier].filter(Boolean).join(" \xB7 ");
  const lines = [`${color.name}\uFF08${where}\uFF09`];
  if (color.tier === "base") {
    lines.push("\u57FA\u7840\u8272\uFF0C\u53EF\u76F4\u63A5\u91C7\u96C6\u6216\u5728\u5546\u5E97\u8D2D\u4E70\u3002");
  } else {
    const chain = chainFor(flowers, color.id);
    const steps = chain?.steps ?? [];
    if (steps.length === 0) {
      lines.push("\u6CA1\u6709\u8BB0\u5F55\u5230\u4ECE\u57FA\u7840\u8272\u5230\u8BE5\u82B1\u8272\u7684\u57F9\u80B2\u94FE\u3002");
    } else {
      steps.forEach((step, position) => {
        lines.push(`${position + 1}. ${pairLine(step.parents[0], step.parents[1], step.result)}`);
      });
    }
  }
  if (color.condition) {
    lines.push(`\u51FA\u73B0\u6761\u4EF6\uFF1A${color.condition.badge}\uFF08${color.condition.hint || color.condition.label}\uFF09`);
  }
  if (color.season) {
    lines.push(`\u5B63\u8282\uFF1A${color.season.badge}\uFF0C\u53EA\u5728 ${color.season.label} \u7684\u661F\u5C7F\u4E0A\u51FA\u73B0`);
  }
  const locations = color.locations;
  if (locations) {
    const parts = [];
    if (Array.isArray(locations.regions) && locations.regions.length > 0) {
      parts.push(locations.regions.join(" / "));
    }
    if (Array.isArray(locations.islands) && locations.islands.length > 0) {
      parts.push(`${locations.islands.length} \u5EA7\u661F\u5C7F\uFF1A${locations.islands.map((island) => island.name).join("\u3001")}`);
    }
    if (locations.note) parts.push(locations.note);
    if (parts.length > 0) lines.push(`\u5206\u5E03\uFF1A${parts.join("\uFF1B")}`);
  }
  lines.push(SOURCE_NOTE3);
  return lines.join("\n");
}
function createFlowerTools({ store, log: log3 = log }) {
  const guide = {
    name: "planet_flower_guide",
    description: '\u67E5\u8BE2\u300A\u661F\u5E03\u8C37\u5730\u300B\u9C9C\u82B1\u6742\u4EA4\u8D44\u6599\uFF1A\u67D0\u4E2A\u82B1\u79CD\u7684\u5168\u90E8\u914D\u65B9\u3001\u67D0\u4E2A\u82B1\u8272\u7684\u57F9\u80B2\u94FE\uFF0C\u6216\u4E24\u682A\u82B1\u8272\u914D\u51FA\u7684\u7ED3\u679C\u3002\u53C2\u6570 family / color / pair \u4E09\u9009\u4E00\uFF1Afamily \u4F20\u82B1\u79CD\u540D\uFF08\u5982\u300C\u767E\u5408\u300D\uFF09\uFF0Ccolor \u4F20\u82B1\u8272\u540D\uFF08\u5982\u300C\u9ED1\u7ED2\u767E\u5408\u300D\uFF09\uFF0Cpair \u4F20\u4E24\u4E2A\u82B1\u8272\u540D\uFF08\u5982 ["\u9752\u767E\u5408","\u9752\u767E\u5408"]\uFF09\u3002\u6570\u636E\u6765\u81EA\u793E\u533A\u6574\u7406\u7684\u653B\u7565\u5FEB\u7167\uFF0C\u4E0D\u662F\u5B98\u65B9\u5B9E\u65F6\u6570\u636E\uFF1B\u67E5\u4E0D\u5230\u65F6\u660E\u786E\u8BF4\u6CA1\u6709\u8BB0\u5F55\uFF0C\u4E0D\u8981\u731C\u6D4B\u7ED3\u679C\u3002',
    parameters: {
      type: "object",
      properties: {
        family: { type: "string", description: "\u82B1\u79CD\u540D\u6216 id\uFF0C\u5982\u300C\u767E\u5408\u300D\u3002\u4E0E color / pair \u4E09\u9009\u4E00\u3002" },
        color: { type: "string", description: "\u82B1\u8272\u540D\u6216 id\uFF0C\u5982\u300C\u9ED1\u7ED2\u767E\u5408\u300D\u3002\u4E0E family / pair \u4E09\u9009\u4E00\u3002" },
        pair: {
          type: "array",
          items: { type: "string" },
          minItems: 2,
          maxItems: 2,
          description: '\u4E24\u4E2A\u82B1\u8272\u540D\uFF0C\u5982 ["\u9752\u767E\u5408","\u9752\u767E\u5408"]\u3002\u4E0E family / color \u4E09\u9009\u4E00\u3002'
        }
      },
      additionalProperties: false
    },
    output: {
      schema: { type: "string" },
      render: (_args, value) => [{ type: "text", text: String(value) }]
    },
    execute: async (args) => {
      const { flowers } = await store.load();
      const index = buildIndex2(flowers);
      const familyQuery = oneLine3(args?.family);
      const colorQuery = oneLine3(args?.color);
      const pairInput = Array.isArray(args?.pair) ? args.pair : [];
      const pairQueries = pairInput.map((value) => oneLine3(value)).filter((value) => value !== "");
      const hasPair = Array.isArray(args?.pair) && pairInput.length > 0;
      const provided = [familyQuery !== "", colorQuery !== "", hasPair].filter(Boolean).length;
      if (provided !== 1) {
        const reason = provided === 0 ? "no-query" : "multiple";
        log3.info("tool.flower.invalid", { reason });
        return INVALID_TEXT;
      }
      if (familyQuery !== "") {
        const family = resolveFamily(index, familyQuery);
        if (!family) {
          log3.info("tool.flower.missing", { query: familyQuery });
          return missingText(familyQuery);
        }
        const recipes = recipesForFamily(flowers, family.id);
        log3.info("tool.flower.family", {
          family: family.name,
          colors: familyColorCount(family),
          recipes: recipes.length
        });
        return renderFamily(flowers, index, family);
      }
      if (colorQuery !== "") {
        const color = resolveColor2(index, colorQuery);
        if (!color) {
          log3.info("tool.flower.missing", { query: colorQuery });
          return missingText(colorQuery);
        }
        const chainLength = color.tier === "base" ? 0 : chainFor(flowers, color.id)?.steps.length ?? 0;
        log3.info("tool.flower.color", { color: color.name, chainLength });
        return renderColor(flowers, index, color);
      }
      if (pairQueries.length !== 2) {
        log3.info("tool.flower.invalid", { reason: "pair-size" });
        return `${INVALID_TEXT}pair \u9700\u8981\u6070\u597D\u4E24\u4E2A\u82B1\u8272\u3002`;
      }
      const first = resolveColor2(index, pairQueries[0]);
      const second = resolveColor2(index, pairQueries[1]);
      if (!first || !second) {
        const missing = [first ? null : pairQueries[0], second ? null : pairQueries[1]].filter(Boolean);
        const query = [...new Set(missing)].join("\u3001");
        log3.info("tool.flower.missing", { query });
        return missingText(query);
      }
      const result = resultOfPair(flowers, first.id, second.id);
      log3.info("tool.flower.pair", { pair: `${first.name} + ${second.name}`, hit: Boolean(result) });
      const lines = [
        result ? `${pairLine(first, second, result)}\uFF08${TIER_LABELS[result.tier] ?? "\u672A\u77E5"}\u54C1\u8D28\uFF09` : `${first.name} + ${second.name}\uFF1A\u8FD9\u4E24\u79CD\u989C\u8272\u914D\u4E0D\u51FA\u65B0\u989C\u8272\u3002`,
        SOURCE_NOTE3
      ];
      return lines.join("\n");
    }
  };
  function renderLayout(layout) {
    const group = { common: "\u5E38\u89C4\u6446\u6CD5", rare: "\u7A00\u6709\u4E00\u65B9\u592A\u5C11\u65F6", avoid: "\u522B\u8FD9\u6837\u6446" }[layout.group] ?? "\u5E38\u89C4\u6446\u6CD5";
    const rows = layoutRows(layout).map((line) => `  ${line}`).join("\n");
    return [
      `${layout.title}\uFF08${group} \xB7 ${layout.fit}\uFF09`,
      "",
      rows,
      "",
      layout.note,
      "",
      "\u56FE\u4F8B\uFF1AA / B = \u4E24\u682A\u4EB2\u672C\u82B1\uFF0C\u7A00 = \u7A00\u6709\u4EB2\u672C\uFF0C\xB7 = \u7A7A\u5730\uFF08\u65B0\u82B1\u53EA\u4F1A\u957F\u5728\u8FD9\u91CC\uFF09\u3002",
      SOURCE_NOTE3
    ].join("\n");
  }
  function renderRulesIndex() {
    return [
      "\u9C9C\u82B1\u6742\u4EA4\u7684\u57FA\u7840\u89C4\u5219\uFF1A",
      ...FLOWER_RULES.map((rule, index) => `${index + 1}. ${rule.title}\uFF1A${rule.text}`),
      "",
      FLOWER_LIMITS,
      "",
      "\u683D\u79CD\u6446\u6CD5\uFF08\u4F20 layout \u67E5\u770B\u793A\u610F\u683C\u4E0E\u8BF4\u660E\uFF09\uFF1A",
      ...FLOWER_LAYOUTS.map((layout) => `- ${layout.id}\uFF5C${layout.title}\uFF1A${layout.fit}`),
      "",
      `\u4F20 layout \u53EF\u4EE5\u53EA\u770B\u67D0\u4E00\u79CD\uFF1A${FLOWER_LAYOUTS.map((layout) => layout.id).join(" / ")}\u3002`,
      SOURCE_NOTE3
    ].join("\n");
  }
  const rules = {
    name: "planet_flower_rules",
    description: "\u67E5\u8BE2\u300A\u661F\u5E03\u8C37\u5730\u300B\u9C9C\u82B1\u6742\u4EA4\u7684\u901A\u7528\u89C4\u5219\uFF08\u76F8\u90BB\u3001\u7559\u7A7A\u3001\u6D47\u6C34\u3001\u7ED3\u7B97\u65F6\u95F4\u3001\u81EA\u4EA4\u3001\u9000\u5316\u4E0E\u4E0A\u9650\uFF09\u548C\u4E94\u79CD\u683D\u79CD\u6446\u6CD5\u3002\u4E0D\u4F20\u53C2\u6570\u8FD4\u56DE\u89C4\u5219\u6E05\u5355\u4E0E\u6446\u6CD5\u76EE\u5F55\uFF1B\u4F20 layout \u8FD4\u56DE\u8BE5\u6446\u6CD5\u7684\u793A\u610F\u683C\u4E0E\u9002\u5408\u573A\u666F\u3002\u7A00\u6709\u4E00\u65B9\u592A\u5C11\u65F6\u7528 rare-single / rare-row\uFF0C\u4E0D\u8981\u628A\u7A00\u6709\u82B1\u644A\u5F00\u5E73\u94FA\u3002",
    parameters: {
      type: "object",
      properties: {
        layout: {
          type: "string",
          enum: FLOWER_LAYOUTS.map((layout) => layout.id),
          description: "\u6446\u6CD5 id\uFF1B\u4E0D\u4F20\u5219\u8FD4\u56DE\u89C4\u5219\u4E0E\u6446\u6CD5\u76EE\u5F55\u3002"
        }
      },
      additionalProperties: false
    },
    output: {
      schema: { type: "string" },
      render: (_args, value) => [{ type: "text", text: String(value) }]
    },
    execute: async (args) => {
      const layoutId = oneLine3(args?.layout);
      if (layoutId === "") {
        log3.info("tool.flower.rules", { layout: "index", count: FLOWER_LAYOUTS.length });
        return renderRulesIndex();
      }
      const layout = layoutById(layoutId);
      if (!layout) {
        log3.info("tool.flower.rules.missing", { layout: layoutId });
        return `\u6CA1\u6709\u627E\u5230\u300C${layoutId}\u300D\u8FD9\u4E2A\u6446\u6CD5\u3002\u53EF\u7528\uFF1A${FLOWER_LAYOUTS.map((item) => item.id).join(" / ")}\u3002`;
      }
      log3.info("tool.flower.rules", { layout: layout.id, group: layout.group });
      return renderLayout(layout);
    }
  };
  return [guide, rules];
}
function registerFlowerTools(ctx, deps) {
  const tools = createFlowerTools(deps);
  const disposers = tools.map((tool) => ctx.tools.register(tool));
  const log3 = deps?.log ?? log;
  log3.info("flower.tools.registered", {
    count: tools.length,
    names: tools.map((tool) => tool.name).join(",")
  });
  return () => {
    for (const dispose of disposers.reverse()) dispose();
  };
}

// src/host/money-store.js
import { readFile as readFile8, stat as stat4 } from "node:fs/promises";
import { fileURLToPath as fileURLToPath7 } from "node:url";
var MONEY_CANDIDATES = ["../../data/money.json", "../data/money.json"].map(
  (relative2) => fileURLToPath7(new URL(relative2, import.meta.url))
);
function toPath5(filePath) {
  return filePath instanceof URL ? fileURLToPath7(filePath) : String(filePath);
}
function countOrders(snapshot) {
  return Array.isArray(snapshot?.order) ? snapshot.order.length : 0;
}
function createMoneyStore({ filePath, log: log3 = log, now = Date.now } = {}) {
  const paths = filePath ? [toPath5(filePath)] : MONEY_CANDIDATES;
  let cached = null;
  let inflight = null;
  async function readSnapshot2() {
    const startedAt = now();
    let failure;
    for (const path of paths) {
      log3.info("money.load.start", { path });
      try {
        const buffer = await readFile8(path);
        const info = await stat4(path);
        const snapshot = JSON.parse(buffer.toString("utf8"));
        const bytes = buffer.byteLength;
        const etag = `"pp-money-${snapshot.version}-${bytes}"`;
        log3.info("money.load.done", {
          bytes,
          version: snapshot?.version ?? null,
          orders: countOrders(snapshot),
          ms: now() - startedAt
        });
        return { key: `${info.mtimeMs}:${info.size}`, path, snapshot, etag, bytes };
      } catch (error) {
        failure = error;
        if (error?.code !== "ENOENT") break;
      }
    }
    log3.error("money.load.failed", { reason: failure?.message ?? "unknown" });
    throw failure ?? new Error("money.json \u672A\u627E\u5230");
  }
  async function isFresh() {
    if (!cached) return false;
    try {
      const info = await stat4(cached.path);
      return `${info.mtimeMs}:${info.size}` === cached.key;
    } catch {
      return false;
    }
  }
  async function load() {
    if (await isFresh()) return cached;
    if (!inflight) {
      inflight = (async () => {
        try {
          const previous = cached;
          const next = await readSnapshot2();
          if (previous) {
            log3.info("money.reload", { from: previous.etag, to: next.etag, bytes: next.bytes });
          }
          cached = next;
          return next;
        } finally {
          inflight = null;
        }
      })();
    }
    return inflight;
  }
  return {
    /** @returns {Promise<any>} */
    async get() {
      const { snapshot } = await load();
      return snapshot;
    },
    /** @returns {string | null} */
    etag() {
      return cached ? cached.etag : null;
    }
  };
}

// src/host/money-tool.js
var SOURCE_NOTE4 = "\u6570\u636E\u6765\u81EA\u793E\u533A\u653B\u7565\u6574\u7406\uFF0C\u7248\u672C\u4E0E\u6570\u503C\u53EF\u80FD\u53D8\u5316\u3002";
var CODEX_HINT2 = "\u5177\u4F53\u7269\u54C1\u4EF7\u683C\u8BF7\u7528 planet_codex_search / planet_codex_entry \u67E5\u56FE\u9274\u3002";
var MISSING_TEXT2 = "\u8D5A\u5927\u94B1\u653B\u7565\u6570\u636E\u6682\u65F6\u4E0D\u53EF\u7528\uFF08data/money.json \u672A\u52A0\u8F7D\uFF09\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5\u3002";
var SECTIONS2 = ["order", "oneOff", "daily", "loop", "long", "ruler", "goals"];
function oneLine4(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}
function list2(value) {
  return Array.isArray(value) ? value : [];
}
function amount(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return oneLine4(value);
  return String(number).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
function finish2(lines) {
  return [...lines, SOURCE_NOTE4].join("\n");
}
function badge(item) {
  const text = oneLine4(item?.badge);
  return text ? `\uFF08${text}\uFF09` : "";
}
function renderBudget(snapshot) {
  const lines = ["\u8D5A\u5927\u94B1 \xB7 \u603B\u89C8"];
  const order = list2(snapshot?.order);
  if (order.length > 0) {
    lines.push(`\u6BCF\u65E5\u987A\u5E8F\uFF1A${order.map((item, index) => `${index + 1}) ${oneLine4(item?.title)}`).join(" ")}`);
    for (const item of order) lines.push(`- ${oneLine4(item?.title)}\uFF1A${oneLine4(item?.text)}`);
  }
  const oneOff = list2(snapshot?.oneOff);
  if (oneOff.length > 0) {
    lines.push("\u5F00\u5C40\u4E00\u6B21\u6027\uFF1A");
    for (const item of oneOff) {
      lines.push(`- ${oneLine4(item?.title)}${badge(item)}\uFF1A${oneLine4(item?.text)}`);
    }
  }
  for (const [key, title] of [["daily", "\u6BCF\u65E5\u5FC5\u505A"], ["loop", "\u53EF\u5FAA\u73AF\u5237"], ["long", "\u957F\u7EBF"]]) {
    const items = list2(snapshot?.[key]);
    if (items.length > 0) lines.push(`${title}\uFF1A${items.map((item) => oneLine4(item?.title)).join(" / ")}`);
  }
  lines.push(`\u5206\u533A\uFF1A${SECTIONS2.join(" / ")}\u3002`);
  lines.push(CODEX_HINT2);
  return lines;
}
function renderOrder(snapshot) {
  const lines = ["\u8D5A\u5927\u94B1 \xB7 \u6BCF\u65E5\u987A\u5E8F"];
  list2(snapshot?.order).forEach((item, index) => {
    lines.push(`${index + 1}) ${oneLine4(item?.title)}\uFF1A${oneLine4(item?.text)}`);
  });
  return lines;
}
function renderOneOff(snapshot) {
  const lines = ["\u8D5A\u5927\u94B1 \xB7 \u5F00\u5C40\u4E00\u6B21\u6027"];
  for (const item of list2(snapshot?.oneOff)) {
    lines.push(`- ${oneLine4(item?.title)}${badge(item)}\uFF1A${oneLine4(item?.text)}`);
  }
  return lines;
}
function renderDaily(snapshot) {
  const lines = ["\u8D5A\u5927\u94B1 \xB7 \u6BCF\u65E5\u5FC5\u505A"];
  for (const item of list2(snapshot?.daily)) {
    lines.push(`${oneLine4(item?.title)}\uFF1A${oneLine4(item?.text)}`);
    for (const point of list2(item?.points)) lines.push(`- ${oneLine4(point)}`);
  }
  return lines;
}
function renderLoop(snapshot) {
  const lines = ["\u8D5A\u5927\u94B1 \xB7 \u53EF\u5FAA\u73AF\u6536\u76CA"];
  for (const item of list2(snapshot?.loop)) {
    lines.push(`- ${oneLine4(item?.title)}\uFF1A${oneLine4(item?.text)}`);
    const hint = oneLine4(item?.hint);
    if (hint) lines.push(`  \u63D0\u793A\uFF1A${hint}`);
  }
  return lines;
}
function renderLong(snapshot) {
  const lines = ["\u8D5A\u5927\u94B1 \xB7 \u957F\u671F\u5347\u503C"];
  for (const item of list2(snapshot?.long)) {
    lines.push(`- ${oneLine4(item?.title)}\uFF1A${oneLine4(item?.text)}`);
    const tiers = list2(item?.tiers).map((tier) => oneLine4(tier)).filter(Boolean);
    if (tiers.length > 0) lines.push(`  \u9636\u68AF\uFF1A${tiers.join(" / ")}`);
  }
  return lines;
}
function renderRuler(snapshot) {
  const lines = ["\u8D5A\u5927\u94B1 \xB7 \u6807\u6746\u4EF7", "\u4EF7\u683C\u53E3\u5F84\uFF1A\u57FA\u7840\u4EF7\uFF0C2 \u661F\u7EA6 +10%\u30013 \u661F\u7EA6 +30%"];
  for (const group of list2(snapshot?.ruler)) {
    const items = list2(group?.items).map((item) => `${oneLine4(item?.name)} ${amount(item?.price)}`).join(" / ");
    const note = oneLine4(group?.note);
    lines.push(`- ${oneLine4(group?.group)}\uFF1A${items}${note ? `\uFF08${note}\uFF09` : ""}`);
  }
  return lines;
}
function renderGoals(snapshot) {
  const lines = ["\u8D5A\u5927\u94B1 \xB7 \u76EE\u6807\u4E0E\u4FDD\u7559\u6750\u6599"];
  const goals = list2(snapshot?.goals);
  if (goals.length > 0) {
    lines.push("\u623F\u5C4B\uFF1A");
    for (const goal of goals) {
      const requirement = oneLine4(goal?.requirement);
      lines.push(
        `- ${oneLine4(goal?.name)}\uFF1A${amount(goal?.cost)} \u788E\u94B1${requirement ? `\uFF08${requirement}\uFF09` : ""}`
      );
    }
  }
  const keep = list2(snapshot?.keep);
  if (keep.length > 0) {
    lines.push("\u4FDD\u7559\u6750\u6599\uFF08\u522B\u5356\uFF09\uFF1A");
    for (const item of keep) lines.push(`- ${oneLine4(item?.name)}\uFF1A${oneLine4(item?.note)}`);
  }
  return lines;
}
var RENDERERS2 = {
  order: renderOrder,
  oneOff: renderOneOff,
  daily: renderDaily,
  loop: renderLoop,
  long: renderLong,
  ruler: renderRuler,
  goals: renderGoals
};
function createMoneyTools({ store, log: log3 = log } = {}) {
  async function snapshotOrNull() {
    if (!store || typeof store.get !== "function") return { snapshot: null, failed: false };
    try {
      const snapshot = await store.get();
      if (snapshot) {
        log3.info("tool.money.load", {
          version: snapshot?.version ?? null,
          orders: list2(snapshot?.order).length
        });
      }
      return { snapshot: snapshot ?? null, failed: false };
    } catch (error) {
      log3.warn("tool.money.failed", {
        reason: error instanceof Error ? error.message : String(error)
      });
      return { snapshot: null, failed: true };
    }
  }
  const guide = {
    name: "planet_dough_guide",
    description: "\u67E5\u8BE2\u300A\u661F\u5E03\u8C37\u5730\u300B\u300C\u8D5A\u5927\u94B1\u300D\u653B\u7565\uFF1A\u6BCF\u65E5\u987A\u5E8F\u3001\u5F00\u5C40\u4E00\u6B21\u6027\u6536\u5165\u3001\u661F\u8BA2\u5355\u4E0E\u83DC\u5E02\u3001\u8D76\u6D77\u9493\u9C7C\u6355\u866B\u7B49\u5FAA\u73AF\u6536\u76CA\u3001\u4F5C\u7269\u4E0E\u6742\u4EA4\u82B1\u957F\u671F\u5347\u503C\u3001\u6807\u6746\u4EF7\u3001\u623F\u5C4B\u76EE\u6807\u4E0E\u4FDD\u7559\u6750\u6599\u3002section \u53EF\u9009 order / oneOff / daily / loop / long / ruler / goals\uFF1B\u5177\u4F53\u7269\u54C1\u4EF7\u683C\u8BF7\u7528 planet_codex_search / planet_codex_entry \u67E5\uFF0C\u4E0D\u8981\u51ED\u5370\u8C61\u7F16\u9020\u3002",
    parameters: {
      type: "object",
      properties: {
        section: {
          type: "string",
          enum: SECTIONS2,
          description: "\u5206\u533A\uFF1B\u4E0D\u4F20\u8FD4\u56DE\u6BCF\u65E5\u987A\u5E8F\u4E0E\u4E00\u6B21\u6027\u6536\u5165\u603B\u89C8\u3002"
        }
      },
      additionalProperties: false
    },
    output: {
      schema: { type: "string" },
      render: (_args, value) => [{ type: "text", text: String(value) }]
    },
    execute: async (args) => {
      const { snapshot, failed } = await snapshotOrNull();
      if (!snapshot) {
        if (!failed) log3.info("tool.money.missing", { reason: "no-snapshot" });
        return MISSING_TEXT2;
      }
      const section = oneLine4(args?.section);
      if (section === "") {
        log3.info("tool.money.section", { section: null, ok: true });
        return finish2(renderBudget(snapshot));
      }
      if (!SECTIONS2.includes(section)) {
        log3.info("tool.money.section", { section, ok: false });
        return finish2([`\u6CA1\u6709\u627E\u5230\u8FD9\u4E2A\u5206\u533A\uFF0C\u53EF\u7528\uFF1A${SECTIONS2.join(" / ")}`]);
      }
      log3.info("tool.money.section", { section, ok: true });
      return finish2(RENDERERS2[section](snapshot));
    }
  };
  return [guide];
}
function registerMoneyTools(ctx, deps) {
  const tools = createMoneyTools(deps);
  const disposers = tools.map((tool) => ctx.tools.register(tool));
  const log3 = deps?.log ?? log;
  log3.info("money.tools.registered", {
    count: tools.length,
    names: tools.map((tool) => tool.name).join(",")
  });
  return () => {
    for (const dispose of disposers.reverse()) dispose();
  };
}

// src/host/market-api.js
var READ_ROUTES = /* @__PURE__ */ new Set(["home", "list", "options"]);
var TYPES = /* @__PURE__ */ new Set(["Crop", "Seed", "Goods"]);
var TARGET_IDS = /* @__PURE__ */ new Set(["official-crops", "official-seeds", "official-goods", "xbgdtool"]);
var STATUS_BY_KIND = {
  auth: 401,
  invalid: 400,
  "not-found": 404,
  conflict: 409,
  unavailable: 503,
  server: 500
};
var AUTH_REASONS = /* @__PURE__ */ new Set(["unbound", "incomplete", "expired"]);
var DEFAULT_ERROR_MESSAGES = {
  auth: "\u8BF7\u91CD\u65B0\u7ED1\u5B9A\u8D26\u53F7\u540E\u518D\u8BD5",
  invalid: "\u8BF7\u6C42\u53C2\u6570\u4E0D\u5408\u6CD5",
  "not-found": "\u672A\u627E\u5230\u5BF9\u5E94\u5185\u5BB9",
  conflict: "\u5F53\u524D\u72B6\u6001\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u8BD5",
  unavailable: "\u5E02\u96C6\u670D\u52A1\u6682\u65F6\u4E0D\u53EF\u7528\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5",
  server: "\u63D2\u4EF6\u5185\u90E8\u9519\u8BEF"
};
function normalizeRoute(route) {
  let value = typeof route === "string" ? route : "";
  value = value.replace(/^\/+/, "");
  if (value === "haoxingyou") value = "";
  else if (value.startsWith("haoxingyou/")) value = value.slice("haoxingyou/".length);
  return value;
}
function queryParams(url) {
  try {
    if (url instanceof URLSearchParams) return url;
    if (typeof url === "string") return new URL(url, "http://127.0.0.1").searchParams;
    if (url && typeof url === "object" && typeof url.search === "string") {
      return new URLSearchParams(url.search);
    }
  } catch {
  }
  return new URLSearchParams();
}
function parseRefresh(params) {
  const raw = params.get("refresh");
  return raw === "1" || raw === "true";
}
function parseNonNegativeInteger(raw, { allowBlank = false } = {}) {
  if (raw === null || raw === void 0) return { ok: true, value: 0 };
  if (allowBlank && raw === "") return { ok: true, value: 0 };
  if (!/^\d+$/.test(raw)) return { ok: false };
  const value = Number(raw);
  if (!Number.isSafeInteger(value)) return { ok: false };
  return { ok: true, value };
}
function mergeMeta(result) {
  if (result && typeof result === "object" && "data" in result) {
    const meta = result.meta ?? result.data?.meta ?? null;
    return { ...result.data ?? {}, meta };
  }
  return result;
}
function isStale(payload) {
  return payload?.meta?.stale === true;
}
function isPlainBody(body) {
  return body !== null && typeof body === "object" && !Array.isArray(body);
}
function countStatus(results, status) {
  return results.filter((result) => result?.status === status).length;
}
function isMarketError(error) {
  return error?.name === "MarketError" && typeof error.kind === "string" && Object.hasOwn(STATUS_BY_KIND, error.kind);
}
function marketErrorEnvelope(error) {
  const kind = error.kind;
  const message = typeof error.message === "string" && error.message.trim() !== "" ? error.message : DEFAULT_ERROR_MESSAGES[kind];
  const envelope = { kind, message };
  if (kind === "auth") {
    envelope.needsBinding = true;
    if (AUTH_REASONS.has(error.reason)) envelope.reason = error.reason;
  }
  return envelope;
}
function createMarketRouter({ service, publish, log: log3 = log, now } = {}) {
  const clock = typeof now === "function" ? now : Date.now;
  const logger = log3 ?? log;
  function emit3(level, event, fields) {
    const fn = logger?.[level];
    if (typeof fn === "function") fn.call(logger, event, fields);
  }
  async function handle(request = {}) {
    const { method, route, url, body } = request ?? {};
    const startedAt = clock();
    const routeName = normalizeRoute(route);
    const params = queryParams(url);
    const refresh = READ_ROUTES.has(routeName) ? parseRefresh(params) : false;
    const methodName = typeof method === "string" ? method : "";
    function finish4(status, payload, outcome, kind) {
      if (kind) {
        const fields = { route: routeName, kind, status };
        if (kind === "server") emit3("error", "market.api.error", fields);
        else emit3("warn", "market.api.error", fields);
      }
      emit3("info", "market.api.request", {
        method: methodName,
        route: routeName,
        status,
        outcome,
        durationMs: Math.max(0, clock() - startedAt),
        refresh
      });
      return { status, body: payload };
    }
    function invalid(message) {
      return finish4(400, { ok: false, error: { kind: "invalid", message } }, "error", "invalid");
    }
    try {
      if (READ_ROUTES.has(routeName)) {
        if (methodName !== "GET") return invalid("\u8BE5\u63A5\u53E3\u4EC5\u652F\u6301 GET");
        if (routeName === "home") {
          const result2 = await service.home({ refresh });
          const home = mergeMeta(result2);
          return finish4(200, { ok: true, home }, isStale(home) ? "stale" : "ok");
        }
        const type = params.get("type");
        if (!TYPES.has(type)) return invalid("type \u4EC5\u652F\u6301 Crop\u3001Seed\u3001Goods");
        if (routeName === "list") {
          const filterItemId = parseNonNegativeInteger(params.get("filterItemId"), {
            allowBlank: true
          });
          if (!filterItemId.ok) return invalid("filterItemId \u5E94\u4E3A\u975E\u8D1F\u6574\u6570");
          const result2 = await service.list({ type, filterItemId: filterItemId.value, refresh });
          const list4 = mergeMeta(result2);
          return finish4(200, { ok: true, list: list4 }, isStale(list4) ? "stale" : "ok");
        }
        const offset = parseNonNegativeInteger(params.get("offset"));
        if (!offset.ok) return invalid("offset \u5E94\u4E3A\u975E\u8D1F\u6574\u6570");
        const query = params.get("q") ?? "";
        const result = await service.filterOptions({ type, query, offset: offset.value, refresh });
        const options = mergeMeta(result);
        return finish4(200, { ok: true, options }, isStale(options) ? "stale" : "ok");
      }
      if (routeName === "publish/preview" || routeName === "publish") {
        if (methodName !== "POST") return invalid("\u8BE5\u63A5\u53E3\u4EC5\u652F\u6301 POST");
        if (!isPlainBody(body)) return invalid("\u8BF7\u6C42\u4F53\u5E94\u4E3A JSON \u5BF9\u8C61");
        if (routeName === "publish/preview") {
          const result2 = await publish.preview();
          return finish4(200, { ok: true, preview: result2 }, "ok");
        }
        if (typeof body.planId !== "string" || body.planId.trim() === "") {
          return invalid("planId \u4E0D\u80FD\u4E3A\u7A7A");
        }
        let targets;
        if (body.targets !== void 0) {
          if (!Array.isArray(body.targets)) return invalid("targets \u5E94\u4E3A\u76EE\u6807\u7F16\u53F7\u6570\u7EC4");
          const seen = /* @__PURE__ */ new Set();
          for (const target of body.targets) {
            if (typeof target !== "string" || !TARGET_IDS.has(target)) {
              return invalid("targets \u5305\u542B\u4E0D\u652F\u6301\u7684\u76EE\u6807");
            }
            if (seen.has(target)) return invalid("targets \u4E0D\u80FD\u91CD\u590D");
            seen.add(target);
          }
          targets = [...body.targets];
        }
        const input = targets === void 0 ? { planId: body.planId } : { planId: body.planId, targets };
        const result = await publish.publish(input);
        const results = Array.isArray(result?.results) ? result.results : [];
        const selectedTargets = targets !== void 0 && targets.length > 0 ? targets : results.map((entry) => entry?.id).filter((id) => typeof id === "string");
        emit3("info", "market.api.publish", {
          planId: body.planId,
          selectedTargets,
          resultCount: results.length,
          failed: countStatus(results, "failed"),
          unknown: countStatus(results, "unknown")
        });
        return finish4(200, { ok: true, results }, "ok");
      }
      return finish4(
        404,
        { ok: false, error: { kind: "not-found", message: `\u672A\u77E5\u63A5\u53E3 haoxingyou/${routeName}` } },
        "error",
        "not-found"
      );
    } catch (error) {
      if (isMarketError(error)) {
        const kind = error.kind;
        const status = STATUS_BY_KIND[kind];
        return finish4(status, { ok: false, error: marketErrorEnvelope(error) }, "error", kind);
      }
      return finish4(
        500,
        { ok: false, error: { kind: "server", message: "\u63D2\u4EF6\u5185\u90E8\u9519\u8BEF" } },
        "error",
        "server"
      );
    }
  }
  handle.handle = handle;
  return handle;
}

// src/host/market-auth.js
var DEFAULT_REFRESH_MARGIN_MS = 3e5;
var DEFAULT_MAX_AGE_SECONDS = 172800;
function makeMarketError(kind, message, detail = {}) {
  const error = new Error(message);
  error.name = "MarketError";
  error.kind = kind;
  if (detail.needsBinding === true) error.needsBinding = true;
  if (detail.reason !== void 0) error.reason = detail.reason;
  if (typeof detail.retcode === "number") error.retcode = detail.retcode;
  if (typeof detail.status === "number") error.status = detail.status;
  if (detail.uncertain === true) error.uncertain = true;
  return error;
}
function authMessage(reason) {
  if (reason === "unbound") return "\u5C1A\u672A\u7ED1\u5B9A\u7C73\u6E38\u793E\u8D26\u53F7\uFF0C\u8BF7\u5148\u5B8C\u6210\u7ED1\u5B9A";
  if (reason === "incomplete") return "\u5F53\u524D\u7ED1\u5B9A\u4FE1\u606F\u4E0D\u5B8C\u6574\uFF0C\u8BF7\u91CD\u65B0\u626B\u7801\u7ED1\u5B9A";
  return "\u597D\u661F\u53CB\u5E02\u96C6\u767B\u5F55\u6001\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u91CD\u65B0\u626B\u7801";
}
function authFailure(reason, cause) {
  const detail = { needsBinding: true, reason };
  if (typeof cause?.retcode === "number") detail.retcode = cause.retcode;
  if (typeof cause?.status === "number") detail.status = cause.status;
  return makeMarketError("auth", authMessage(reason), detail);
}
function bindingError() {
  return makeMarketError("server", "\u65E0\u6CD5\u8BFB\u53D6\u5F53\u524D\u7ED1\u5B9A\u4FE1\u606F\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5", {});
}
function failureReason(error) {
  if (typeof error?.retcode === "number") return String(error.retcode);
  if (typeof error?.reason === "string" && error.reason !== "") return error.reason;
  return "auth";
}
function isAuthFailure(error) {
  if (!error) return false;
  if (error.name === "MarketError") {
    if (error.kind === "auth") return true;
    if (error.needsBinding === true) return true;
    if (error.retcode === -100 || error.retcode === 10001) return true;
  }
  if (error.kind === "auth") return true;
  if (error.needsBinding === true) return true;
  if (error.retcode === -100 || error.retcode === 10001) return true;
  return false;
}
function isUsable(value) {
  if (typeof value === "string") return value.trim() !== "";
  if (typeof value === "number") return Number.isFinite(value);
  return false;
}
function normalizeField(value) {
  return String(value).trim();
}
function validateBinding(binding) {
  if (!binding || typeof binding !== "object" || Array.isArray(binding)) {
    return { ok: false, bound: false, reason: "unbound" };
  }
  const account = binding.account;
  const accountObject = account && typeof account === "object" && !Array.isArray(account) ? account : null;
  const roleField = (key) => {
    if (accountObject && isUsable(accountObject[key])) return accountObject[key];
    if (isUsable(binding[key])) return binding[key];
    return void 0;
  };
  const accountId = binding.accountId;
  const cookieToken = binding.cookieToken;
  const uid = roleField("uid");
  const region = roleField("region");
  if (!isUsable(accountId) || !isUsable(cookieToken) || !isUsable(uid) || !isUsable(region)) {
    return { ok: false, bound: true, reason: "incomplete" };
  }
  const identity = {
    accountId: normalizeField(accountId),
    uid: normalizeField(uid),
    region: normalizeField(region)
  };
  return {
    ok: true,
    bound: true,
    key: `${identity.accountId}\0${identity.uid}\0${identity.region}`,
    identity,
    binding
  };
}
function normalizeMaxAge(value) {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  }
  return DEFAULT_MAX_AGE_SECONDS;
}
function createMarketAuth({
  source,
  readBinding: readBinding2,
  now = () => Date.now(),
  log: log3 = log,
  refreshMarginMs = DEFAULT_REFRESH_MARGIN_MS
} = {}) {
  const margin = typeof refreshMarginMs === "number" && Number.isFinite(refreshMarginMs) && refreshMarginMs >= 0 ? refreshMarginMs : DEFAULT_REFRESH_MARGIN_MS;
  let cache = null;
  let invalidated = false;
  let generation = 0;
  let inFlight = null;
  function readNowMs() {
    const current = now();
    const ms = current instanceof Date ? current.getTime() : Number(current);
    return Number.isFinite(ms) ? ms : Date.now();
  }
  function elapsedMs(started) {
    return Math.max(0, readNowMs() - started);
  }
  async function resolveBinding() {
    try {
      return validateBinding(await readBinding2());
    } catch {
      return { ok: false, bindingError: true };
    }
  }
  function normalizeExchangeError(error) {
    if (isAuthFailure(error)) {
      const reason = error.reason === "unbound" || error.reason === "incomplete" || error.reason === "expired" ? error.reason : "expired";
      return authFailure(reason, error);
    }
    if (error?.name === "MarketError") {
      return error;
    }
    return makeMarketError("server", "\u597D\u661F\u53CB\u5E02\u96C6\u767B\u5F55\u6001\u6362\u7968\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5", {});
  }
  async function issueToken(validation, reason, startGeneration) {
    const started = readNowMs();
    try {
      const exchanged = await source.exchangeToken({
        cookieToken: validation.binding.cookieToken,
        accountId: validation.identity.accountId,
        role: { uid: validation.identity.uid, region: validation.identity.region }
      });
      if (!exchanged || typeof exchanged !== "object") {
        throw makeMarketError("server", "\u597D\u661F\u53CB\u5E02\u96C6\u767B\u5F55\u6001\u6362\u7968\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5", {});
      }
      const token = typeof exchanged.token === "string" ? exchanged.token : "";
      if (token.trim() === "") {
        throw makeMarketError("server", "\u597D\u661F\u53CB\u5E02\u96C6\u767B\u5F55\u6001\u6362\u7968\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5", {});
      }
      const maxAgeSeconds = normalizeMaxAge(exchanged.maxAgeSeconds);
      const expiresAt = readNowMs() + maxAgeSeconds * 1e3;
      if (generation === startGeneration) {
        cache = {
          key: validation.key,
          identity: { ...validation.identity },
          token,
          expiresAt
        };
        invalidated = false;
      }
      log3?.info?.("market.auth.refresh", { reason, outcome: "ok" });
      log3?.info?.("market.auth.exchange", {
        outcome: "ok",
        expiresInSec: maxAgeSeconds,
        ms: elapsedMs(started)
      });
      return token;
    } catch (error) {
      const wrapped = normalizeExchangeError(error);
      log3?.warn?.("market.auth.refresh", { reason, outcome: "error" });
      log3?.warn?.("market.auth.exchange", {
        outcome: "error",
        reason: wrapped.reason ?? wrapped.kind ?? "error",
        ms: elapsedMs(started)
      });
      throw wrapped;
    }
  }
  function startIssue(validation, reason) {
    if (inFlight && inFlight.key === validation.key && inFlight.generation === generation) {
      return inFlight.promise;
    }
    const startGeneration = generation;
    let promise;
    promise = (async () => {
      try {
        return await issueToken(validation, reason, startGeneration);
      } finally {
        if (inFlight?.promise === promise) inFlight = null;
      }
    })();
    inFlight = { key: validation.key, generation: startGeneration, promise };
    return promise;
  }
  async function getToken() {
    const validation = await resolveBinding();
    if (validation.bindingError) {
      log3?.warn?.("market.auth.check", { outcome: "error", reason: "binding-error" });
      throw bindingError();
    }
    if (!validation.ok) {
      log3?.info?.("market.auth.check", {
        outcome: validation.reason,
        reason: validation.reason
      });
      throw authFailure(validation.reason);
    }
    log3?.info?.("market.auth.check", { outcome: "ok" });
    const nowMs = readNowMs();
    if (cache && cache.key === validation.key) {
      if (cache.expiresAt - nowMs > margin) {
        return cache.token;
      }
      return startIssue(validation, "expiring");
    }
    const hadOtherIdentity = cache !== null && cache.key !== validation.key;
    if (hadOtherIdentity) cache = null;
    const reason = !hadOtherIdentity && invalidated ? "invalidated" : "missing";
    return startIssue(validation, reason);
  }
  function invalidate() {
    generation += 1;
    if (cache !== null) {
      log3?.info?.("market.auth.refresh", { reason: "invalidated", outcome: "cleared" });
    }
    cache = null;
    invalidated = true;
  }
  async function status() {
    const validation = await resolveBinding();
    if (validation.bindingError) {
      log3?.warn?.("market.auth.check", { outcome: "error", reason: "binding-error" });
      return {
        bound: false,
        complete: false,
        ready: false,
        identity: null,
        hasToken: false,
        expiresAt: null
      };
    }
    if (!validation.ok) {
      return {
        bound: validation.bound,
        complete: false,
        ready: false,
        reason: validation.reason,
        identity: null,
        hasToken: false,
        expiresAt: null
      };
    }
    const nowMs = readNowMs();
    const tokenCached = cache !== null && cache.key === validation.key && cache.expiresAt > nowMs;
    return {
      bound: true,
      complete: true,
      ready: true,
      identity: { ...validation.identity },
      accountKey: validation.key,
      hasToken: tokenCached,
      expiresAt: tokenCached ? new Date(cache.expiresAt).toISOString() : null
    };
  }
  function assertRunner(fn) {
    if (typeof fn !== "function") {
      throw makeMarketError("invalid", "\u5E02\u96C6\u64CD\u4F5C\u56DE\u8C03\u5FC5\u987B\u4E3A\u51FD\u6570", {});
    }
  }
  async function runRead(fn) {
    assertRunner(fn);
    const token = await getToken();
    let failure;
    try {
      return await fn(token);
    } catch (error) {
      if (!isAuthFailure(error)) throw error;
      failure = error;
    }
    invalidate();
    log3?.warn?.("market.auth.retry", { op: "read", attempt: 1, reason: failureReason(failure) });
    const freshToken = await getToken();
    try {
      return await fn(freshToken);
    } catch (error) {
      if (!isAuthFailure(error)) throw error;
      invalidate();
      throw authFailure("expired", error);
    }
  }
  async function runPublish(fn) {
    assertRunner(fn);
    const token = await getToken();
    try {
      return await fn(token);
    } catch (error) {
      if (!isAuthFailure(error)) throw error;
      invalidate();
      throw authFailure("expired", error);
    }
  }
  return { runRead, runPublish, invalidate, status };
}

// src/host/market-publish.js
import { randomUUID } from "node:crypto";
var TARGET_ORDER = ["official-crops", "official-seeds", "official-goods", "xbgdtool"];
var LABELS = {
  "official-crops": "\u5B98\u65B9\u83DC\u5E02\uFF08\u4F5C\u7269\uFF09",
  "official-seeds": "\u5B98\u65B9\u83DC\u5E02\uFF08\u79CD\u5B50\uFF09",
  "official-goods": "\u5B98\u65B9\u5546\u5E97\uFF08\u5546\u54C1\uFF09",
  xbgdtool: "\u661F\u5E03\u7EC8\u7AEF\uFF08\u83DC\u4EF7/\u79CD\u5B50/\u5546\u5E97\uFF09"
};
var VALID_KINDS = /* @__PURE__ */ new Set(["auth", "invalid", "not-found", "conflict", "unavailable", "server"]);
var DEFAULT_TTL_MS = 6e5;
var SEED_LIMIT = 30;
var SHOP_LIMIT = 40;
var FALLBACK_ACCOUNT_KEY = "anonymous";
var STALE_MESSAGE = "\u65E0\u6CD5\u786E\u8BA4\u5F53\u524D\u5E02\u96C6\u6570\u636E\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5";
var FINGERPRINT_MESSAGE = "\u5E02\u96C6\u6570\u636E\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u9884\u89C8\u540E\u518D\u53D1\u5E03";
var NOT_FOUND_MESSAGE = "\u53D1\u5E03\u8BA1\u5212\u4E0D\u5B58\u5728\uFF0C\u8BF7\u91CD\u65B0\u9884\u89C8";
var ACCOUNT_MESSAGE = "\u5F53\u524D\u7ED1\u5B9A\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u9884\u89C8";
var RETRY_WARNING = "\u91CD\u8BD5\u53EF\u80FD\u91CD\u590D\u53D1\u5E03\u516C\u5F00\u6570\u636E";
var PUBLIC_WARNING = "\u53D1\u5E03\u5230\u5B98\u65B9\u5E02\u96C6\u7684\u5185\u5BB9\u4F1A\u516C\u5F00\u5C55\u793A\u7ED9\u5176\u4ED6\u73A9\u5BB6\uFF0C\u8BF7\u786E\u8BA4\u540E\u518D\u53D1\u5E03\u3002";
var SYNC_WARNING = "\u53D1\u5E03\u5230\u661F\u5E03\u7EC8\u7AEF\u53EF\u80FD\u540C\u6B65\u5230\u661F\u5149\u5C0F\u7AD9\uFF08shareSanha \u9ED8\u8BA4\u5F00\u542F\uFF09";
var NO_CODE_REASON = "\u7F3A\u5C11\u53EF\u7528\u7684\u661F\u7A7A\u7801";
var NO_CONTENT_REASON = "\u6CA1\u6709\u53EF\u6620\u5C04\u7684\u53D1\u5E03\u5185\u5BB9";
var FAILED_FALLBACK_MESSAGE = "\u53D1\u5E03\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5";
function marketError(kind, message, extra = {}) {
  const error = new Error(message);
  error.name = "MarketError";
  error.kind = kind;
  for (const [key, value] of Object.entries(extra)) {
    if (value !== void 0) error[key] = value;
  }
  return error;
}
function normalizeError(error) {
  if (error && error.name === "MarketError" && VALID_KINDS.has(error.kind)) return error;
  return marketError("server", "\u670D\u52A1\u6682\u65F6\u4E0D\u53EF\u7528\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5");
}
function stableString(value) {
  return JSON.stringify(value);
}
function sortedItems(items) {
  return (Array.isArray(items) ? items : []).map((item) => ({
    itemId: item?.itemId === void 0 || item?.itemId === null ? "" : String(item.itemId),
    price: item?.price ?? null
  })).sort((left, right) => {
    const a = stableString([left.itemId, left.price]);
    const b = stableString([right.itemId, right.price]);
    return a < b ? -1 : a > b ? 1 : 0;
  });
}
function buildFingerprint(home) {
  const countdowns = home?.countdowns ?? {};
  const visitCode = home?.visitCode;
  return {
    visitCode: {
      available: visitCode?.available === true,
      code: visitCode?.code ?? null
    },
    lastSaveTime: home?.lastSaveTime ?? null,
    cropRefreshEnd: countdowns.crop?.refreshEnd ?? null,
    seedRefreshEnd: countdowns.seed?.refreshEnd ?? null,
    goodsRefreshEnd: countdowns.goods?.refreshEnd ?? null,
    weeklyRefreshEnd: countdowns.weekly?.refreshEnd ?? null,
    crops: sortedItems(home?.crops),
    seeds: sortedItems(home?.seeds),
    goods: sortedItems(home?.goods)
  };
}
function diffFingerprints(previous, next) {
  const changed = [];
  for (const key of [
    "visitCode",
    "lastSaveTime",
    "cropRefreshEnd",
    "seedRefreshEnd",
    "goodsRefreshEnd",
    "weeklyRefreshEnd",
    "crops",
    "seeds",
    "goods"
  ]) {
    if (stableString(previous[key]) !== stableString(next[key])) changed.push(key);
  }
  return changed;
}
function staleHomeError(meta) {
  const warnings = Array.isArray(meta?.warnings) ? meta.warnings : [];
  const authWarning = warnings.find((warning) => warning && warning.kind === "auth");
  if (authWarning) {
    const message = typeof authWarning.message === "string" && authWarning.message.trim() ? authWarning.message.trim() : "\u767B\u5F55\u6001\u5DF2\u5931\u6548\uFF0C\u8BF7\u91CD\u65B0\u7ED1\u5B9A";
    const reason = authWarning.reason === "unbound" || authWarning.reason === "incomplete" || authWarning.reason === "expired" ? authWarning.reason : "expired";
    return marketError("auth", message, { needsBinding: true, reason });
  }
  return marketError("unavailable", STALE_MESSAGE);
}
function safeStatusForSkip(status) {
  if (status === "ambiguous") return "\u5339\u914D\u5230\u591A\u4E2A\u7269\u54C1\uFF0C\u5DF2\u8DF3\u8FC7";
  if (status === "not-mapped") return "\u7269\u54C1\u672A\u6620\u5C04";
  return "\u672A\u627E\u5230\u5339\u914D\u7269\u54C1";
}
function evaluateLookup(result) {
  if (result?.status === "unique") {
    if (!result.item) return { ok: false, reason: "\u672A\u627E\u5230\u5339\u914D\u7269\u54C1" };
    if (result.item.available === false) return { ok: false, reason: "\u7269\u54C1\u5F53\u524D\u4E0D\u53EF\u7528" };
    return { ok: true, item: result.item };
  }
  return { ok: false, reason: safeStatusForSkip(result?.status) };
}
function toPayload(item, matchedName) {
  if (item?.onlineItemId === void 0 || item?.onlineItemId === null || item.onlineItemId === "") {
    return null;
  }
  const title = typeof item.title === "string" && item.title.trim() ? item.title : matchedName;
  return { name: title, onlineItemId: item.onlineItemId };
}
function markSeen(state, payload) {
  const idKey = payload.onlineItemId === void 0 || payload.onlineItemId === null ? null : String(payload.onlineItemId);
  const isDuplicate = idKey !== null && state.seenIds.has(idKey) || state.seenNames.has(payload.name);
  if (idKey !== null) state.seenIds.add(idKey);
  state.seenNames.add(payload.name);
  return isDuplicate;
}
function officialNames(items) {
  return (Array.isArray(items) ? items : []).map(
    (item) => typeof item?.name === "string" ? item.name : String(item?.name ?? "")
  );
}
function extractRemoteIds(value) {
  const ids = [];
  const list4 = Array.isArray(value?.remoteIds) ? value.remoteIds : [];
  for (const value2 of list4) {
    if (typeof value2 !== "string" && typeof value2 !== "number") continue;
    if (typeof value2 === "number" && !Number.isFinite(value2)) continue;
    const text = String(value2).trim();
    if (!text || ids.includes(text)) continue;
    ids.push(text);
  }
  return ids;
}
function normalizeWriterCounts(value, payload) {
  const raw = value?.counts;
  const countOf = (candidate, fallback) => Number.isInteger(candidate) && candidate >= 0 ? candidate : fallback;
  return {
    prices: countOf(raw?.prices, payload.prices.length),
    seeds: countOf(raw?.seeds, payload.seeds.length),
    shop: countOf(raw?.shop, payload.shop.length)
  };
}
function createMarketPublisher({
  auth,
  source,
  service,
  lookup,
  writer,
  getDayContext,
  now = Date.now,
  log: log3 = log,
  planTtlMs = DEFAULT_TTL_MS,
  generateId
} = {}) {
  const logger = log3 ?? log;
  const clock = typeof now === "function" ? now : () => Date.now();
  const getNow = () => {
    const value = Number(clock());
    return Number.isFinite(value) ? value : Date.now();
  };
  const ttlMs = Number.isFinite(planTtlMs) ? planTtlMs : DEFAULT_TTL_MS;
  const plans = /* @__PURE__ */ new Map();
  const nextPlanId = () => typeof generateId === "function" ? String(generateId()) : randomUUID();
  async function readAccountKey() {
    try {
      const status = typeof auth?.status === "function" ? await auth.status() : null;
      if (status && typeof status.accountKey === "string" && status.accountKey.length > 0) {
        return status.accountKey;
      }
    } catch {
    }
    return FALLBACK_ACCOUNT_KEY;
  }
  function pruneExpiredPlans() {
    const current = getNow();
    for (const [planId, plan] of plans) {
      if (current >= plan.expiresAt) {
        plans.delete(planId);
        logger.warn("market.publish.plan", { outcome: "expired", planId });
      }
    }
  }
  async function readFreshHome() {
    let response;
    try {
      response = await service.home({ refresh: true });
    } catch (error) {
      throw normalizeError(error);
    }
    const meta = response?.meta ?? {};
    if (meta.stale) {
      logger.warn("market.publish.conflict", { reason: "stale-home" });
      throw staleHomeError(meta);
    }
    if (!response || !response.data || typeof response.data !== "object") {
      throw marketError("unavailable", STALE_MESSAGE);
    }
    return response.data;
  }
  async function safeResolve(name2) {
    try {
      return { result: await lookup.resolve(name2) };
    } catch {
      return { error: true };
    }
  }
  async function buildPreviewPlan(home, dayContextRaw) {
    const skipped = [];
    const dayCrops = Array.isArray(dayContextRaw?.crops) ? dayContextRaw.crops.filter((name2) => typeof name2 === "string") : [];
    const daySet = new Set(dayCrops);
    const rawDay = dayContextRaw?.day;
    const day = typeof rawDay === "string" && rawDay.trim() ? rawDay : typeof rawDay === "number" && Number.isFinite(rawDay) ? String(rawDay) : "";
    if (!day) throw marketError("server", "\u65E0\u6CD5\u83B7\u53D6\u4ECA\u65E5\u83DC\u5E02\u6570\u636E\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5");
    const priceOk = (price) => typeof price === "number" && Number.isInteger(price) && price >= 1 && price <= 99999;
    const homeCrops = Array.isArray(home?.crops) ? home.crops : [];
    const homeSeeds = Array.isArray(home?.seeds) ? home.seeds : [];
    const homeGoods = Array.isArray(home?.goods) ? home.goods : [];
    const cropEntries = [];
    const cropSeen = { seenIds: /* @__PURE__ */ new Set(), seenNames: /* @__PURE__ */ new Set() };
    for (const item of homeCrops) {
      const originalName = typeof item?.name === "string" ? item.name : String(item?.name ?? "");
      if (!daySet.has(originalName)) {
        skipped.push({ name: originalName, type: "crop", reason: "\u4E0D\u5728\u661F\u5E03\u7EC8\u7AEF\u4ECA\u65E5\u83DC\u5E02" });
        continue;
      }
      if (!priceOk(item?.price)) {
        skipped.push({ name: originalName, type: "crop", reason: "\u4EF7\u683C\u8D85\u51FA\u8303\u56F4" });
        continue;
      }
      const resolved = await safeResolve(originalName);
      if (resolved.error) {
        skipped.push({ name: originalName, type: "crop", reason: "\u7269\u54C1\u67E5\u8BE2\u5931\u8D25" });
        continue;
      }
      const outcome = evaluateLookup(resolved.result);
      if (!outcome.ok) {
        skipped.push({ name: originalName, type: "crop", reason: outcome.reason });
        continue;
      }
      const payload = toPayload(outcome.item, originalName);
      if (!payload) {
        skipped.push({ name: originalName, type: "crop", reason: "\u7269\u54C1\u672A\u6620\u5C04" });
        continue;
      }
      if (markSeen(cropSeen, payload)) continue;
      cropEntries.push({ name: payload.name, onlineItemId: payload.onlineItemId, price: item.price });
    }
    const seedEntries = [];
    const seedSeen = { seenIds: /* @__PURE__ */ new Set(), seenNames: /* @__PURE__ */ new Set() };
    for (const item of homeSeeds) {
      const originalName = typeof item?.name === "string" ? item.name : String(item?.name ?? "");
      const attempts = originalName.endsWith("\u79CD\u5B50") ? [originalName] : [originalName, `${originalName}\u79CD\u5B50`];
      let outcome = null;
      let matchedName = originalName;
      let lookupFailed = false;
      for (const candidate of attempts) {
        const resolved = await safeResolve(candidate);
        if (resolved.error) {
          lookupFailed = true;
          break;
        }
        const evaluated = evaluateLookup(resolved.result);
        if (evaluated.ok) {
          outcome = evaluated;
          matchedName = candidate;
          break;
        }
        outcome = evaluated;
      }
      if (lookupFailed) {
        skipped.push({ name: originalName, type: "seed", reason: "\u7269\u54C1\u67E5\u8BE2\u5931\u8D25" });
        continue;
      }
      if (!outcome?.ok) {
        skipped.push({ name: originalName, type: "seed", reason: outcome?.reason ?? "\u672A\u627E\u5230\u5339\u914D\u7269\u54C1" });
        continue;
      }
      const payload = toPayload(outcome.item, matchedName);
      if (!payload) {
        skipped.push({ name: originalName, type: "seed", reason: "\u7269\u54C1\u672A\u6620\u5C04" });
        continue;
      }
      if (markSeen(seedSeen, payload)) continue;
      if (seedEntries.length >= SEED_LIMIT) {
        skipped.push({ name: originalName, type: "seed", reason: "\u8D85\u51FA\u6570\u91CF\u4E0A\u9650" });
        continue;
      }
      seedEntries.push(payload);
    }
    const shopEntries = [];
    const shopSeen = { seenIds: /* @__PURE__ */ new Set(), seenNames: /* @__PURE__ */ new Set() };
    for (const item of homeGoods) {
      const originalName = typeof item?.name === "string" ? item.name : String(item?.name ?? "");
      if (!priceOk(item?.price)) {
        skipped.push({ name: originalName, type: "good", reason: "\u4EF7\u683C\u8D85\u51FA\u8303\u56F4" });
        continue;
      }
      const resolved = await safeResolve(originalName);
      if (resolved.error) {
        skipped.push({ name: originalName, type: "good", reason: "\u7269\u54C1\u67E5\u8BE2\u5931\u8D25" });
        continue;
      }
      const outcome = evaluateLookup(resolved.result);
      if (!outcome.ok) {
        skipped.push({ name: originalName, type: "good", reason: outcome.reason });
        continue;
      }
      const payload = toPayload(outcome.item, originalName);
      if (!payload) {
        skipped.push({ name: originalName, type: "good", reason: "\u7269\u54C1\u672A\u6620\u5C04" });
        continue;
      }
      if (markSeen(shopSeen, payload)) continue;
      if (shopEntries.length >= SHOP_LIMIT) {
        skipped.push({ name: originalName, type: "good", reason: "\u8D85\u51FA\u6570\u91CF\u4E0A\u9650" });
        continue;
      }
      shopEntries.push({ name: payload.name, onlineItemId: payload.onlineItemId, price: item.price });
    }
    const prices = cropEntries.map((entry) => ({ ...entry }));
    const seeds = seedEntries.map((entry) => ({ ...entry }));
    const shop = shopEntries.map((entry) => ({ ...entry }));
    const visitCode = home?.visitCode;
    const rawCode = typeof visitCode?.code === "string" ? visitCode.code : visitCode?.code === void 0 || visitCode?.code === null ? "" : String(visitCode.code);
    const hasCode = rawCode.trim().length > 0;
    const withVisitCode = visitCode?.available === true && hasCode;
    const code = withVisitCode ? rawCode : null;
    const xbgNames = [...prices.map((entry) => entry.name), ...seeds.map((entry) => entry.name), ...shop.map((entry) => entry.name)];
    const xbgAvailable = withVisitCode && xbgNames.length > 0;
    const xbgReason = !withVisitCode ? NO_CODE_REASON : !xbgNames.length ? NO_CONTENT_REASON : void 0;
    const cropNames = officialNames(homeCrops);
    const seedNames = officialNames(homeSeeds);
    const goodsNames = officialNames(homeGoods);
    const targets = [
      {
        id: "official-crops",
        label: LABELS["official-crops"],
        available: true,
        count: cropNames.length,
        names: cropNames
      },
      {
        id: "official-seeds",
        label: LABELS["official-seeds"],
        available: true,
        count: seedNames.length,
        names: seedNames
      },
      {
        id: "official-goods",
        label: LABELS["official-goods"],
        available: true,
        count: goodsNames.length,
        names: goodsNames
      },
      {
        id: "xbgdtool",
        label: LABELS.xbgdtool,
        available: xbgAvailable,
        ...xbgAvailable ? {} : { reason: xbgReason },
        count: xbgNames.length,
        names: xbgNames,
        counts: { prices: prices.length, seeds: seeds.length, shop: shop.length }
      }
    ];
    return {
      targets,
      skipped,
      payloads: {
        "official-crops": { type: "Crop", withVisitCode },
        "official-seeds": { type: "Seed", withVisitCode },
        "official-goods": { withVisitCode },
        xbgdtool: {
          code,
          shareSanha: true,
          day,
          prices,
          seeds,
          shop
        }
      },
      dayContext: { day, crops: [...dayCrops] },
      hasCode,
      withVisitCode,
      code,
      xbgdtoolAvailable: xbgAvailable
    };
  }
  async function preview() {
    pruneExpiredPlans();
    try {
      const home = await readFreshHome();
      const dayContext = await getDayContext();
      const built = await buildPreviewPlan(home, dayContext);
      const planId = nextPlanId();
      const expiresAtMs = getNow() + ttlMs;
      const expiresAt = new Date(expiresAtMs).toISOString();
      const preview2 = {
        planId,
        expiresAt,
        withVisitCode: built.withVisitCode,
        shareSanha: true,
        code: built.code,
        targets: built.targets,
        skipped: built.skipped,
        warnings: [PUBLIC_WARNING, SYNC_WARNING]
      };
      const availableTargets = built.targets.filter((target) => target.available).map((target) => target.id);
      const plan = {
        accountKey: await readAccountKey(),
        expiresAt: expiresAtMs,
        fingerprint: buildFingerprint(home),
        preview: preview2,
        availableTargets,
        payloads: built.payloads,
        dayContext: built.dayContext,
        results: {}
      };
      plans.set(planId, plan);
      logger.info("market.publish.preview", {
        outcome: "ok",
        availableTargets: availableTargets.length,
        skipped: built.skipped.length,
        hasCode: built.hasCode,
        withVisitCode: built.withVisitCode,
        shareSanha: true,
        xbgdtoolAvailable: built.xbgdtoolAvailable
      });
      logger.info("market.publish.plan", { outcome: "created", planId });
      return preview2;
    } catch (error) {
      const failure = normalizeError(error);
      logger.warn("market.publish.preview", {
        outcome: "error",
        availableTargets: 0,
        skipped: 0,
        hasCode: false,
        withVisitCode: false,
        shareSanha: true,
        xbgdtoolAvailable: false
      });
      throw failure;
    }
  }
  function validateTargets(plan, requested) {
    const available = plan.availableTargets;
    if (requested === void 0) return [...available];
    if (!Array.isArray(requested)) return null;
    if (requested.length === 0) return [...available];
    const seen = /* @__PURE__ */ new Set();
    for (const id of requested) {
      if (typeof id !== "string" || !available.includes(id) || seen.has(id)) return null;
      seen.add(id);
    }
    return TARGET_ORDER.filter((id) => seen.has(id));
  }
  async function executeTarget(plan, id) {
    const payload = plan.payloads[id];
    if (id === "official-crops" || id === "official-seeds") {
      const type = id === "official-crops" ? "Crop" : "Seed";
      return await auth.runPublish(
        (token) => source.publishMarket(token, { type, withVisitCode: payload.withVisitCode })
      );
    }
    if (id === "official-goods") {
      return await auth.runPublish(
        (token) => source.publishGoods(token, { withVisitCode: payload.withVisitCode })
      );
    }
    if (id === "xbgdtool") {
      return await writer.publish({
        code: payload.code,
        shareSanha: true,
        day: payload.day,
        prices: payload.prices.map((entry) => ({ ...entry })),
        seeds: payload.seeds.map((entry) => ({ ...entry })),
        shop: payload.shop.map((entry) => ({ ...entry }))
      });
    }
    throw marketError("invalid", "\u53D1\u5E03\u76EE\u6807\u65E0\u6548\uFF0C\u8BF7\u91CD\u65B0\u9884\u89C8");
  }
  function classifyTargetFailure(error) {
    const isMarket = error && error.name === "MarketError";
    const baseMessage = isMarket && typeof error.message === "string" && error.message.trim() ? error.message.trim() : FAILED_FALLBACK_MESSAGE;
    const retcode = error && error.retcode !== void 0 && error.retcode !== null ? error.retcode : void 0;
    const uncertain = error?.uncertain === true;
    const isAuth = error && error.kind === "auth" || Number(error?.retcode) === -100;
    if (isAuth) {
      return { status: "failed", message: baseMessage, hasUncertain: uncertain, retcode };
    }
    if (uncertain) {
      const message = baseMessage.includes(RETRY_WARNING) ? baseMessage : `${baseMessage}\uFF1B${RETRY_WARNING}\uFF0C\u8BF7\u5148\u786E\u8BA4\u540E\u518D\u91CD\u8BD5`;
      return { status: "unknown", message, hasUncertain: true, retcode };
    }
    return { status: "failed", message: baseMessage, hasUncertain: false, retcode };
  }
  function successResult(plan, id, meta, value) {
    const result = {
      id,
      label: meta?.label ?? LABELS[id],
      status: "success",
      message: "\u53D1\u5E03\u6210\u529F"
    };
    const remoteIds = extractRemoteIds(value);
    if (remoteIds.length > 0) result.remoteIds = remoteIds;
    if (id === "xbgdtool") {
      result.counts = normalizeWriterCounts(value, plan.payloads.xbgdtool);
      result.skipped = plan.preview.skipped.map((entry) => ({ ...entry }));
    }
    return result;
  }
  function failureResult(plan, id, meta, failure) {
    return {
      id,
      label: meta?.label ?? LABELS[id],
      status: failure.status,
      message: failure.message
    };
  }
  async function publish(input = {}) {
    const request = input && typeof input === "object" ? input : {};
    const planId = typeof request.planId === "string" && request.planId.length > 0 ? request.planId : null;
    const plan = planId ? plans.get(planId) : null;
    if (!plan) {
      logger.warn("market.publish.plan", planId ? { outcome: "not-found", planId } : { outcome: "not-found" });
      throw marketError("not-found", NOT_FOUND_MESSAGE);
    }
    if (getNow() >= plan.expiresAt) {
      plans.delete(planId);
      logger.warn("market.publish.plan", { outcome: "expired", planId });
      logger.warn("market.publish.conflict", { reason: "expired" });
      throw marketError("conflict", "\u53D1\u5E03\u8BA1\u5212\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u91CD\u65B0\u9884\u89C8");
    }
    if (await readAccountKey() !== plan.accountKey) {
      logger.warn("market.publish.plan", { outcome: "account-mismatch", planId });
      throw marketError("conflict", ACCOUNT_MESSAGE);
    }
    const selected = validateTargets(plan, request.targets);
    if (!selected) {
      logger.warn("market.publish.plan", { outcome: "invalid-targets", planId });
      throw marketError("invalid", "\u53D1\u5E03\u76EE\u6807\u65E0\u6548\uFF0C\u8BF7\u91CD\u65B0\u9884\u89C8");
    }
    const freshHome = await readFreshHome();
    const freshFingerprint = buildFingerprint(freshHome);
    const changed = diffFingerprints(plan.fingerprint, freshFingerprint);
    if (changed.length > 0) {
      logger.warn("market.publish.conflict", { reason: "fingerprint", changed });
      throw marketError("conflict", FINGERPRINT_MESSAGE);
    }
    const previewTargets = new Map(plan.preview.targets.map((target) => [target.id, target]));
    const results = [];
    let executed = 0;
    let reused = 0;
    for (const id of selected) {
      const meta = previewTargets.get(id);
      const previous = plan.results[id];
      if (previous?.status === "success") {
        results.push({ ...previous });
        reused += 1;
        const count3 = typeof meta?.count === "number" ? meta.count : 0;
        logger.info("market.publish.target", {
          target: id,
          status: previous.status,
          durationMs: 0,
          count: count3,
          hasUncertain: false,
          reused: true
        });
        continue;
      }
      executed += 1;
      const started = getNow();
      let result;
      let hasUncertain = false;
      let retcode;
      try {
        const value = await executeTarget(plan, id);
        result = successResult(plan, id, meta, value);
      } catch (error) {
        const failure = classifyTargetFailure(error);
        hasUncertain = failure.hasUncertain === true;
        retcode = failure.retcode;
        result = failureResult(plan, id, meta, failure);
      }
      const durationMs = Math.max(0, getNow() - started);
      const count2 = typeof meta?.count === "number" ? meta.count : 0;
      logger.info("market.publish.target", {
        target: id,
        status: result.status,
        durationMs,
        count: count2,
        hasUncertain,
        reused: false,
        ...retcode === void 0 ? {} : { retcode }
      });
      plan.results[id] = result;
      results.push(result);
    }
    const allSuccess = TARGET_ORDER.every((id) => plan.results[id]?.status === "success");
    if (allSuccess) plans.delete(planId);
    const summary = { success: 0, failed: 0, unknown: 0 };
    for (const result of results) summary[result.status] = (summary[result.status] ?? 0) + 1;
    logger.info("market.publish.result", {
      planId,
      selected: selected.length,
      success: summary.success,
      failed: summary.failed,
      unknown: summary.unknown,
      executed,
      reused,
      planKept: !allSuccess
    });
    return { results };
  }
  return { preview, publish };
}

// src/host/market-service.js
var DEFAULT_TTL = Object.freeze({ home: 6e4, list: 6e4, options: 3e5 });
var OPTIONS_LIMIT = 10;
var ANONYMOUS_IDENTITY = "anonymous";
var ERROR_KINDS = /* @__PURE__ */ new Set(["auth", "invalid", "not-found", "conflict", "unavailable", "server"]);
function createClock(now) {
  return () => {
    const value = typeof now === "function" ? now() : now;
    if (value instanceof Date) return value.getTime();
    const ms = Number(value);
    return Number.isFinite(ms) ? ms : Date.now();
  };
}
function resolveTtl(ttlMs) {
  const ttl = { ...DEFAULT_TTL };
  if (typeof ttlMs === "number" && Number.isFinite(ttlMs) && ttlMs >= 0) {
    return { home: ttlMs, list: ttlMs, options: ttlMs };
  }
  if (ttlMs && typeof ttlMs === "object") {
    for (const op of ["home", "list", "options"]) {
      const value = ttlMs[op];
      if (typeof value === "number" && Number.isFinite(value) && value >= 0) ttl[op] = value;
    }
    const optionsValue = ttlMs.filterOptions;
    if (typeof optionsValue === "number" && Number.isFinite(optionsValue) && optionsValue >= 0) {
      ttl.options = optionsValue;
    }
  }
  return ttl;
}
function makeCacheKey(identity, op, parts) {
  return JSON.stringify([identity, op, parts]);
}
function responseFromEntry(entry) {
  return {
    data: entry.data,
    meta: {
      fetchedAt: entry.fetchedAt,
      stale: entry.stale,
      warnings: entry.warnings.map((warning) => ({ ...warning }))
    }
  };
}
function normalizeError2(error) {
  if (error && error.name === "MarketError" && ERROR_KINDS.has(error.kind)) return error;
  const normalized = new Error("\u597D\u661F\u53CB\u5E02\u96C6\u670D\u52A1\u5F02\u5E38\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5");
  normalized.name = "MarketError";
  normalized.kind = "server";
  return normalized;
}
function warningFromError(error) {
  const warning = { kind: error.kind, message: error.message };
  if (error.kind === "auth") {
    warning.needsBinding = true;
    if (error.reason !== void 0) warning.reason = error.reason;
  }
  return warning;
}
function createMarketService({ auth, source, now = Date.now, log: log3 = log, ttlMs } = {}) {
  const clock = createClock(now);
  const logger = log3 ?? log;
  const ttl = resolveTtl(ttlMs);
  const cache = /* @__PURE__ */ new Map();
  const inflight = /* @__PURE__ */ new Map();
  let generation = 0;
  function emit3(level, event, fields) {
    const fn = logger?.[level];
    if (typeof fn === "function") fn(event, fields);
  }
  function emitRequest(op, parts, refresh, outcome, startedAt) {
    emit3("info", "market.service.request", {
      op,
      ...parts,
      refresh,
      outcome,
      ms: Math.max(0, Math.round(clock() - startedAt))
    });
  }
  function invokeSource(op, parts, token) {
    if (op === "home") return source.home(token);
    if (op === "list") return source.list(token, { type: parts.type, filterItemId: parts.filterItemId });
    return source.filterOptions(token, {
      type: parts.type,
      query: parts.query,
      offset: parts.offset,
      limit: parts.limit
    });
  }
  async function identity() {
    try {
      const status = await auth?.status?.();
      const key = status?.accountKey;
      if (key !== void 0 && key !== null && key !== "") return String(key);
    } catch {
    }
    return ANONYMOUS_IDENTITY;
  }
  async function runTask(key, gen, op, parts) {
    try {
      const raw = await auth.runRead((token) => invokeSource(op, parts, token));
      const fetchedAtMs = clock();
      const entry = {
        data: raw,
        fetchedAtMs,
        fetchedAt: new Date(fetchedAtMs).toISOString(),
        stale: false,
        warnings: []
      };
      if (gen === generation) cache.set(key, entry);
      return { entry, outcome: "fresh" };
    } catch (error) {
      const normalized = normalizeError2(error);
      const cached = gen === generation ? cache.get(key) : void 0;
      if (cached) {
        const warning = warningFromError(normalized);
        const entry = {
          data: cached.data,
          fetchedAtMs: cached.fetchedAtMs,
          fetchedAt: cached.fetchedAt,
          stale: true,
          warnings: [...cached.warnings, warning]
        };
        cache.set(key, entry);
        emit3("warn", "market.service.stale", {
          op,
          reason: normalized.reason ?? normalized.kind,
          hasAuthWarning: warning.kind === "auth"
        });
        return { entry, outcome: "stale" };
      }
      throw normalized;
    }
  }
  async function read(op, parts, { refresh } = {}) {
    const flag = Boolean(refresh);
    const startedAt = clock();
    const key = makeCacheKey(await identity(), op, parts);
    let task = inflight.get(key);
    const joined = Boolean(task);
    if (!task) {
      const cached = cache.get(key);
      if (!flag && cached && clock() - cached.fetchedAtMs < ttl[op]) {
        emitRequest(op, parts, flag, "cache", startedAt);
        return responseFromEntry(cached);
      }
      const gen = generation;
      task = runTask(key, gen, op, parts);
      inflight.set(key, task);
      const cleanup = () => {
        if (inflight.get(key) === task) inflight.delete(key);
      };
      task.then(cleanup, cleanup);
    }
    try {
      const outcome = await task;
      emitRequest(op, parts, flag, joined ? "merged" : outcome.outcome, startedAt);
      return responseFromEntry(outcome.entry);
    } catch (error) {
      const normalized = normalizeError2(error);
      emitRequest(op, parts, flag, "error", startedAt);
      emit3("error", "market.service.error", {
        op,
        kind: normalized.kind,
        hasOldData: Boolean(cache.get(key))
      });
      throw normalized;
    }
  }
  async function home({ refresh } = {}) {
    return read("home", {}, { refresh });
  }
  async function list4({ type, filterItemId, refresh } = {}) {
    const parts = { type: type ?? null, filterItemId: filterItemId ?? 0 };
    return read("list", parts, { refresh });
  }
  async function filterOptions({ type, query, offset, refresh } = {}) {
    const parts = {
      type: type ?? null,
      query: query ?? "",
      offset: offset ?? 0,
      limit: OPTIONS_LIMIT
    };
    return read("options", parts, { refresh });
  }
  function invalidate() {
    const cleared = cache.size;
    cache.clear();
    inflight.clear();
    generation += 1;
    try {
      if (typeof auth?.invalidate === "function") auth.invalidate();
    } catch {
    }
    emit3("info", "market.service.invalidate", { cleared });
    return cleared;
  }
  return { home, list: list4, filterOptions, invalidate };
}

// src/host/market-source.js
var DEFAULT_TIMEOUT_MS = 1e4;
var DEFAULT_MAX_CONCURRENT = 4;
var GAME_BIZ2 = "hyg_cn";
var LANG = "zh-cn";
var BROWSER_USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
var MARKET_HEADERS = Object.freeze({
  Accept: "application/json",
  Origin: "https://act.mihoyo.com",
  Referer: "https://act.mihoyo.com/",
  "User-Agent": BROWSER_USER_AGENT
});
var MARKET_PATHS = Object.freeze({
  home: "/event/hyg_wet_market/shop/home",
  list: "/event/hyg_wet_market/market/list",
  filterOptions: "/event/hyg_wet_market/market/filter_options",
  publishMarket: "/event/hyg_wet_market/market/publish",
  publishGoods: "/event/hyg_wet_market/goods/publish",
  goodsList: "/event/hyg_wet_market/goods/list"
});
var GOODS_L1 = Object.freeze([4, 5]);
var GOODS_DICT_TYPES = Object.freeze(["furniture", "clothing"]);
var DICT_TYPES = Object.freeze({ Crop: "crop", Seed: "seed", Goods: "goods" });
var MARKET_TYPES = /* @__PURE__ */ new Set(["Crop", "Seed", "Goods"]);
var PUBLISH_TYPES = /* @__PURE__ */ new Set(["Crop", "Seed"]);
var MarketError = class extends Error {
  /**
   * @param {string} message
   * @param {{
   *   kind: 'auth'|'invalid'|'not-found'|'conflict'|'unavailable'|'server',
   *   needsBinding?: true,
   *   reason?: 'unbound'|'incomplete'|'expired',
   *   retcode?: number,
   *   status?: number,
   *   uncertain?: true,
   * }} [detail]
   */
  constructor(message, detail = {}) {
    super(message);
    this.name = "MarketError";
    if (detail.kind !== void 0) this.kind = detail.kind;
    if (detail.needsBinding === true) this.needsBinding = true;
    if (detail.reason !== void 0) this.reason = detail.reason;
    if (detail.retcode !== void 0 && detail.retcode !== null) this.retcode = detail.retcode;
    if (detail.status !== void 0 && detail.status !== null) this.status = detail.status;
    if (detail.uncertain === true) this.uncertain = true;
  }
};
function makeError(kind, message, detail = {}) {
  return new MarketError(message, { ...detail, kind });
}
function malformed() {
  return makeError("server", "\u597D\u661F\u53CB\u5E02\u96C6\u54CD\u5E94\u683C\u5F0F\u5F02\u5E38", {});
}
function authExpired(status, retcode) {
  return makeError("auth", "\u597D\u661F\u53CB\u5E02\u96C6\u767B\u5F55\u6001\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u91CD\u65B0\u626B\u7801", {
    needsBinding: true,
    reason: "expired",
    status,
    retcode
  });
}
function errorForRetcode(retcode, status) {
  if (retcode === -100 || retcode === 10001) return authExpired(status, retcode);
  return makeError("unavailable", "\u597D\u661F\u53CB\u5E02\u96C6\u8FD4\u56DE\u5F02\u5E38\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5", { status, retcode });
}
function errorForStatus(status, retcode) {
  if (status === 401 || status === 403) return authExpired(status, retcode);
  return makeError("unavailable", "\u597D\u661F\u53CB\u5E02\u96C6\u670D\u52A1\u6682\u65F6\u4E0D\u53EF\u7528\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5", { status, retcode });
}
function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function numeric(value, fallback = 0) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}
function optionalNumber(value) {
  if (value === null || value === void 0 || value === "") return null;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw malformed();
    return value;
  }
  if (typeof value === "string") {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) throw malformed();
    return parsed;
  }
  throw malformed();
}
function toIso(value) {
  if (value === null || value === void 0 || value === "") return null;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0) return null;
    const ms = value >= 1e12 ? value : value * 1e3;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") return null;
    if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
      const seconds = Number(trimmed);
      if (!Number.isFinite(seconds) || seconds <= 0) return null;
      const ms = seconds >= 1e12 ? seconds : seconds * 1e3;
      const date = new Date(ms);
      return Number.isNaN(date.getTime()) ? null : date.toISOString();
    }
    const parsed = Date.parse(trimmed);
    if (Number.isNaN(parsed)) return null;
    return new Date(parsed).toISOString();
  }
  return null;
}
function firstString(...values) {
  for (const value of values) {
    if (typeof value === "string") return value;
  }
  return "";
}
function normalizePlayer(raw) {
  if (!isPlainObject(raw)) throw malformed();
  return {
    uid: raw.uid === void 0 || raw.uid === null ? "" : String(raw.uid),
    nickname: typeof raw.nickname === "string" ? raw.nickname : "",
    avatar: firstString(raw.avatar_url, raw.avatar)
  };
}
function normalizeItem(raw) {
  if (!isPlainObject(raw)) throw malformed();
  const rawId = raw.item_id ?? raw.itemId ?? raw.id;
  if (rawId === void 0 || rawId === null || typeof rawId !== "string" && typeof rawId !== "number" || String(rawId).trim() === "") {
    throw malformed();
  }
  if (raw.name !== void 0 && raw.name !== null && typeof raw.name !== "string") throw malformed();
  const icon = raw.icon_url ?? raw.iconUrl;
  if (icon !== void 0 && icon !== null && typeof icon !== "string") throw malformed();
  return {
    itemId: String(rawId),
    name: typeof raw.name === "string" ? raw.name : "",
    iconUrl: typeof icon === "string" ? icon : "",
    price: optionalNumber(raw.price),
    priceMultiplier: optionalNumber(raw.price_multiplier ?? raw.priceMultiplier ?? null),
    categoryName: String(raw.category_name ?? raw.categoryName ?? ""),
    categoryL1: String(raw.category_l1 ?? raw.categoryL1 ?? ""),
    categoryL2: String(raw.category_l2 ?? raw.categoryL2 ?? "")
  };
}
function normalizeCountdown(raw) {
  if (raw === void 0 || raw === null) {
    return { remainSeconds: 0, refreshStart: null, refreshEnd: null, serverTime: null };
  }
  if (!isPlainObject(raw)) throw malformed();
  return {
    remainSeconds: numeric(raw.remain_seconds ?? raw.remainSeconds, 0),
    refreshStart: toIso(raw.refresh_start_time ?? raw.refreshStartTime ?? null),
    refreshEnd: toIso(raw.refresh_end_time ?? raw.refreshEndTime ?? null),
    serverTime: toIso(raw.server_time ?? raw.serverTime ?? null)
  };
}
function normalizeVisitCode(raw) {
  if (raw === void 0 || raw === null) {
    return { available: false, code: null, remainSeconds: 0 };
  }
  if (typeof raw === "string") {
    const code = raw.trim();
    return { available: code !== "", code: code !== "" ? code : null, remainSeconds: 0 };
  }
  if (!isPlainObject(raw)) throw malformed();
  const available = raw.available === true || raw.available === 1 || raw.available === "1";
  return {
    available,
    code: typeof raw.code === "string" && raw.code !== "" ? raw.code : null,
    remainSeconds: numeric(raw.remain_seconds ?? raw.remainSeconds, 0)
  };
}
function normalizeStalePeriod(raw) {
  if (raw === void 0 || raw === null) {
    return { remainSeconds: 0, expireAt: null };
  }
  if (typeof raw === "boolean") {
    return { remainSeconds: 0, expireAt: null };
  }
  if (!isPlainObject(raw)) throw malformed();
  return {
    remainSeconds: numeric(raw.remain_seconds ?? raw.remainSeconds, 0),
    expireAt: toIso(
      raw.expire_at ?? raw.expire_time ?? raw.expireAt ?? raw.expireTime ?? null
    )
  };
}
function normalizeIdString(value) {
  return value === void 0 || value === null ? "" : String(value);
}
function normalizeNullableId(value) {
  return value === void 0 || value === null || value === "" ? null : String(value);
}
function normalizeListEntry(raw) {
  if (!isPlainObject(raw)) throw malformed();
  const itemRaw = raw.item !== void 0 && raw.item !== null ? raw.item : raw;
  const publisherRaw = raw.publisher === void 0 || raw.publisher === null ? {} : raw.publisher;
  if (!isPlainObject(publisherRaw)) throw malformed();
  return {
    publishId: normalizeIdString(raw.publish_id ?? raw.publishId),
    batchId: normalizeIdString(raw.batch_id ?? raw.batchId),
    publisher: normalizePlayer(publisherRaw),
    item: normalizeItem(itemRaw),
    visitCode: normalizeVisitCode(raw.visit_code),
    stalePeriod: normalizeStalePeriod(raw.stale_period)
  };
}
function normalizeHome({ json }) {
  if (!isPlainObject(json) || !isPlainObject(json.data)) throw malformed();
  const data = json.data;
  if (!isPlainObject(data.player)) throw malformed();
  if (!Array.isArray(data.crops) || !Array.isArray(data.seeds) || !Array.isArray(data.goods)) {
    throw malformed();
  }
  return {
    player: normalizePlayer(data.player),
    crops: data.crops.map(normalizeItem),
    seeds: data.seeds.map(normalizeItem),
    goods: data.goods.map(normalizeItem),
    countdowns: {
      crop: normalizeCountdown(data.crop_countdown),
      seed: normalizeCountdown(data.seed_countdown),
      goods: normalizeCountdown(data.goods_countdown),
      weekly: normalizeCountdown(data.weekly_countdown)
    },
    visitCode: normalizeVisitCode(data.visit_code),
    timezone: typeof data.timezone === "string" ? data.timezone : "",
    flags: {
      cropPriceFromMuip: Boolean(data.crop_price_from_muip),
      cropPriceFromMarketPool: Boolean(data.crop_price_from_market_pool)
    },
    lastSaveTime: toIso(data.last_save_time ?? null)
  };
}
function comparePublishIdsDesc(left, right) {
  if (left === right) return 0;
  if (left === "") return 1;
  if (right === "") return -1;
  if (/^\d+$/.test(left) && /^\d+$/.test(right)) {
    const a = BigInt(left);
    const b = BigInt(right);
    return a === b ? 0 : a > b ? -1 : 1;
  }
  return left.localeCompare(right);
}
function mergeGoodsLists(left, right) {
  const seen = /* @__PURE__ */ new Map();
  for (const entry of [...left.entries, ...right.entries]) {
    const key = entry.publishId !== "" ? `publish:${entry.publishId}` : `item:${entry.batchId}:${entry.item.itemId}:${entry.item.price}`;
    if (!seen.has(key)) seen.set(key, entry);
  }
  return {
    type: "Goods",
    entries: [...seen.values()].sort(
      (a, b) => comparePublishIdsDesc(a.publishId, b.publishId)
    ),
    pageSize: Math.max(left.pageSize, right.pageSize),
    curBatchId: left.curBatchId || right.curBatchId,
    prevBatchId: left.prevBatchId ?? right.prevBatchId,
    curRefreshEndTime: left.curRefreshEndTime ?? right.curRefreshEndTime
  };
}
function mergeGoodsOptions(left, right) {
  const seen = /* @__PURE__ */ new Set();
  const items = [];
  for (const item of [...left.items, ...right.items]) {
    if (seen.has(item.itemId)) continue;
    seen.add(item.itemId);
    items.push(item);
  }
  return {
    type: "Goods",
    items,
    offset: Math.max(left.offset, right.offset),
    hasMore: left.hasMore || right.hasMore
  };
}
function normalizeList({ json }, type) {
  if (!isPlainObject(json) || !isPlainObject(json.data)) throw malformed();
  const data = json.data;
  if (!Array.isArray(data.entries)) throw malformed();
  return {
    type,
    entries: data.entries.map(normalizeListEntry),
    pageSize: numeric(data.page_size ?? data.pageSize, 0),
    curBatchId: normalizeIdString(data.cur_batch_id ?? data.curBatchId),
    prevBatchId: normalizeNullableId(data.prev_batch_id ?? data.prevBatchId),
    curRefreshEndTime: toIso(data.cur_refresh_end_time ?? data.curRefreshEndTime ?? null)
  };
}
function normalizeOptions({ json }, type) {
  if (!isPlainObject(json) || !isPlainObject(json.data)) throw malformed();
  const data = json.data;
  if (!Array.isArray(data.items)) throw malformed();
  return {
    type,
    items: data.items.map((entry) => {
      if (!isPlainObject(entry)) throw malformed();
      const rawId = entry.id ?? entry.item_id ?? entry.itemId;
      if (rawId === void 0 || rawId === null || String(rawId).trim() === "") {
        throw malformed();
      }
      const name2 = entry.value ?? entry.name;
      return {
        itemId: String(rawId),
        name: typeof name2 === "string" ? name2 : String(name2 ?? "")
      };
    }),
    offset: numeric(data.offset, 0),
    hasMore: data.has_more === true || data.has_more === 1 || data.has_more === "1" || data.hasMore === true
  };
}
function normalizePublishResult({ json }) {
  if (!isPlainObject(json)) throw malformed();
  const data = json.data;
  if (data === void 0 || data === null) return {};
  if (!isPlainObject(data)) throw malformed();
  const ids = [];
  for (const key of ["publish_id", "batch_id"]) {
    const value = data[key];
    if (value !== void 0 && value !== null && value !== "") ids.push(String(value));
  }
  return ids.length > 0 ? { remoteIds: ids } : {};
}
function splitCookieHeader(value) {
  return String(value).split(/,(?=\s*[^;,=\s]+=)/).map((piece) => piece.trim()).filter(Boolean);
}
function readSetCookies(headers) {
  if (!headers) return [];
  if (typeof headers.getSetCookie === "function") {
    const list4 = headers.getSetCookie();
    if (Array.isArray(list4) && list4.length > 0) return list4.map(String);
  }
  if (typeof headers.get === "function") {
    const joined = headers.get("set-cookie");
    if (joined) return splitCookieHeader(joined);
  }
  if (typeof headers === "object") {
    const raw = headers["set-cookie"] ?? headers["Set-Cookie"];
    if (Array.isArray(raw)) return raw.map(String);
    if (typeof raw === "string") return splitCookieHeader(raw);
  }
  return [];
}
function deriveTokenFromHeaders(headers) {
  let token = null;
  let maxAgeSeconds;
  for (const cookie of readSetCookies(headers)) {
    const first = cookie.split(";")[0] ?? "";
    const index = first.indexOf("=");
    if (index <= 0) continue;
    const name2 = first.slice(0, index).trim();
    const value = first.slice(index + 1).trim();
    if (name2.toLowerCase() !== "e_hyg_token" || value === "") continue;
    token = value;
    const match = /(?:^|;)\s*max-age\s*=\s*(-?\d+)/i.exec(cookie);
    if (match) {
      const parsed = Number(match[1]);
      maxAgeSeconds = Number.isFinite(parsed) && parsed >= 0 ? parsed : void 0;
    } else {
      maxAgeSeconds = void 0;
    }
  }
  return { token, maxAgeSeconds };
}
function normalizeExchange({ json, headers }) {
  const fromHeader = deriveTokenFromHeaders(headers);
  let token = fromHeader.token;
  let maxAgeSeconds = fromHeader.maxAgeSeconds;
  if (!token && isPlainObject(json)) {
    const data = isPlainObject(json.data) ? json.data : null;
    const candidates = [json.token, json.e_hyg_token, data?.token, data?.e_hyg_token];
    for (const candidate of candidates) {
      if (typeof candidate === "string" && candidate !== "") {
        token = candidate;
        break;
      }
    }
  }
  if (!token) {
    throw makeError("server", "\u597D\u661F\u53CB\u5E02\u96C6\u6362\u7968\u54CD\u5E94\u7F3A\u5C11\u51ED\u8BC1", {});
  }
  const result = { token };
  if (typeof maxAgeSeconds === "number") result.maxAgeSeconds = maxAgeSeconds;
  return result;
}
function buildExchangeCookie({ accountId, cookieToken }) {
  const parts = [];
  if (accountId) {
    parts.push(`account_id_v2=${accountId}`, `account_id=${accountId}`);
  }
  if (cookieToken) {
    parts.push(`cookie_token_v2=${cookieToken}`, `cookie_token=${cookieToken}`);
  }
  return parts.join("; ");
}
function buildQuery(params) {
  const search = new URLSearchParams();
  for (const [key, value] of params) search.append(key, value);
  const query = search.toString();
  return query ? `?${query}` : "";
}
function createSemaphore(limit) {
  let active = 0;
  const waiters = [];
  function grant() {
    active += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      active -= 1;
      while (active < limit && waiters.length > 0) {
        const next = waiters.shift();
        next();
      }
    };
  }
  return function acquire() {
    return new Promise((resolve2) => {
      if (active < limit) resolve2(grant());
      else waiters.push(() => resolve2(grant()));
    });
  };
}
function toMarketError(error, context) {
  let result;
  if (error?.name === "MarketError" && typeof error.kind === "string") {
    result = error;
  } else if (error?.kind === "auth") {
    result = makeError("auth", "\u597D\u661F\u53CB\u5E02\u96C6\u767B\u5F55\u6001\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u91CD\u65B0\u626B\u7801", {
      needsBinding: true,
      reason: error.reason ?? "expired",
      retcode: error.retcode
    });
  } else {
    result = makeError("server", "\u597D\u661F\u53CB\u5E02\u96C6\u8FD4\u56DE\u4E86\u65E0\u6CD5\u89E3\u6790\u7684\u54CD\u5E94", {});
  }
  if (result.status === void 0 && typeof context.status === "number") {
    result.status = context.status;
  }
  if (result.retcode === void 0 && typeof context.retcode === "number") {
    result.retcode = context.retcode;
  }
  if (context.isWrite && result.kind === "server" && result.uncertain === void 0 && typeof context.status === "number" && context.status >= 200 && context.status < 300) {
    result.uncertain = true;
  }
  return result;
}
function validateNonNegativeInt(value, fallback, label) {
  if (value === void 0 || value === null || value === "") return fallback;
  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    return Number(value.trim());
  }
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw makeError("invalid", `${label} \u5FC5\u987B\u662F\u975E\u8D1F\u6574\u6570`, {});
  }
  return value;
}
function createMarketSource({
  fetchImpl = globalThis.fetch,
  now = () => /* @__PURE__ */ new Date(),
  timeoutMs = DEFAULT_TIMEOUT_MS,
  exchangeBaseUrl = "https://api-takumi.mihoyo.com",
  marketBaseUrl = "https://api-takumi.mihoyo.com",
  maxConcurrent = DEFAULT_MAX_CONCURRENT,
  log: log3 = log
} = {}) {
  const exchangeOrigin = String(exchangeBaseUrl).replace(/\/+$/, "");
  const marketOrigin = String(marketBaseUrl).replace(/\/+$/, "");
  const limit = typeof maxConcurrent === "number" && Number.isInteger(maxConcurrent) && maxConcurrent > 0 ? maxConcurrent : DEFAULT_MAX_CONCURRENT;
  const acquire = createSemaphore(limit);
  function readNow() {
    const current = now();
    const value = current instanceof Date ? current.getTime() : Number(current);
    return Number.isFinite(value) ? value : 0;
  }
  function elapsedMs(started) {
    return Math.max(0, readNow() - started);
  }
  function logRequest(op, status, started, outcome) {
    log3?.info?.("market.source.request", {
      op,
      status: typeof status === "number" ? status : null,
      ms: elapsedMs(started),
      outcome
    });
  }
  function logError(op, error, started) {
    const fields = { op, kind: error.kind, ms: elapsedMs(started) };
    if (typeof error.status === "number") fields.status = error.status;
    if (typeof error.retcode === "number") fields.retcode = error.retcode;
    log3?.warn?.("market.source.error", fields);
  }
  function requireToken(token) {
    if (typeof token !== "string" || token === "") {
      throw makeError("auth", "\u597D\u661F\u53CB\u5E02\u96C6\u767B\u5F55\u6001\u7F3A\u5931\uFF0C\u8BF7\u91CD\u65B0\u626B\u7801", {
        needsBinding: true,
        reason: "expired"
      });
    }
    return token;
  }
  async function execute(op, {
    url,
    method = "GET",
    headers,
    body,
    isWrite = false,
    exchange = false,
    normalize: normalize6
  }) {
    const release = await acquire();
    const started = readNow();
    let status = null;
    let retcode;
    let timer;
    try {
      const controller = new AbortController();
      const timeoutError = new Error("market-source-timeout");
      timeoutError.name = "MarketTimeoutError";
      const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(timeoutError);
        }, timeoutMs);
      });
      let response;
      try {
        const fetchPromise = Promise.resolve().then(
          () => fetchImpl(url, {
            method,
            headers,
            body: body === void 0 ? void 0 : JSON.stringify(body),
            signal: controller.signal,
            credentials: "omit",
            redirect: "manual"
          })
        );
        response = await Promise.race([fetchPromise, timeoutPromise]);
      } catch (error) {
        if (error?.name === "AbortError" || error?.name === "MarketTimeoutError") {
          throw makeError("unavailable", "\u597D\u661F\u53CB\u5E02\u96C6\u8BF7\u6C42\u8D85\u65F6\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5", isWrite ? { uncertain: true } : {});
        }
        throw makeError("unavailable", "\u65E0\u6CD5\u8FDE\u63A5\u597D\u661F\u53CB\u5E02\u96C6\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5", isWrite ? { uncertain: true } : {});
      }
      status = typeof response?.status === "number" ? response.status : null;
      const ok = status !== null ? status >= 200 && status < 300 : response?.ok === true;
      let text = "";
      try {
        const textPromise = Promise.resolve().then(async () => {
          if (response && typeof response.text === "function") return await response.text();
          if (response && typeof response.json === "function") {
            const data = await response.json();
            return data === void 0 ? "" : JSON.stringify(data);
          }
          return "";
        });
        text = await Promise.race([textPromise, timeoutPromise]);
      } catch (error) {
        if (error?.name === "AbortError" || error?.name === "MarketTimeoutError") {
          throw makeError("unavailable", "\u597D\u661F\u53CB\u5E02\u96C6\u8BF7\u6C42\u8D85\u65F6\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5", isWrite ? { uncertain: true } : {});
        }
        throw makeError("unavailable", "\u65E0\u6CD5\u8FDE\u63A5\u597D\u661F\u53CB\u5E02\u96C6\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5", isWrite ? { uncertain: true } : {});
      }
      let json = null;
      let jsonParsed = false;
      if (typeof text === "string" && text.trim() !== "") {
        try {
          json = JSON.parse(text);
          jsonParsed = true;
        } catch {
          json = null;
          jsonParsed = false;
        }
      }
      if (isPlainObject(json)) {
        const rawRetcode = json.retcode;
        if (typeof rawRetcode === "number" && Number.isFinite(rawRetcode)) {
          retcode = rawRetcode;
        } else if (typeof rawRetcode === "string" && /^-?\d+$/.test(rawRetcode.trim())) {
          retcode = Number(rawRetcode);
        }
      }
      if (!ok) {
        throw errorForStatus(status, retcode);
      }
      if (retcode !== void 0 && retcode !== 0) {
        throw errorForRetcode(retcode, status);
      }
      if (!jsonParsed && !exchange) {
        throw makeError("server", "\u597D\u661F\u53CB\u5E02\u96C6\u8FD4\u56DE\u4E86\u65E0\u6CD5\u89E3\u6790\u7684\u54CD\u5E94", {
          status,
          retcode,
          ...isWrite ? { uncertain: true } : {}
        });
      }
      const value = normalize6({
        json,
        jsonParsed,
        headers: response?.headers ?? null,
        status,
        text
      });
      logRequest(op, status, started, "ok");
      return value;
    } catch (error) {
      const marketError3 = toMarketError(error, { status, retcode, isWrite });
      logRequest(op, status, started, "error");
      logError(op, marketError3, started);
      throw marketError3;
    } finally {
      if (timer !== void 0) clearTimeout(timer);
      release();
    }
  }
  return {
    async exchangeToken({ cookieToken, accountId, role } = {}) {
      const uid = role?.uid === void 0 || role?.uid === null ? "" : String(role.uid);
      const region = typeof role?.region === "string" ? role.region : "";
      const account = accountId === void 0 || accountId === null ? "" : String(accountId);
      const cookie = typeof cookieToken === "string" ? cookieToken : "";
      if (!cookie || !account || !uid || !region) {
        throw makeError("auth", "\u5F53\u524D\u7ED1\u5B9A\u7F3A\u5C11\u597D\u661F\u53CB\u5E02\u96C6\u6362\u7968\u6240\u9700\u4FE1\u606F", {
          needsBinding: true,
          reason: "incomplete"
        });
      }
      return execute("exchange", {
        url: `${exchangeOrigin}/common/badge/v1/login/account?game_biz=${GAME_BIZ2}&lang=${LANG}`,
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          "User-Agent": BROWSER_USER_AGENT,
          Cookie: buildExchangeCookie({ accountId: account, cookieToken: cookie })
        },
        body: { game_biz: GAME_BIZ2, lang: LANG, region, uid },
        exchange: true,
        normalize: normalizeExchange
      });
    },
    async home(token) {
      const value = requireToken(token);
      return execute("home", {
        url: `${marketOrigin}${MARKET_PATHS.home}?game_biz=${GAME_BIZ2}&lang=${LANG}`,
        method: "GET",
        headers: { ...MARKET_HEADERS, Cookie: `e_hyg_token=${value}` },
        normalize: normalizeHome
      });
    },
    async list(token, { type, filterItemId } = {}) {
      const value = requireToken(token);
      if (!MARKET_TYPES.has(type)) {
        throw makeError("invalid", "\u65E0\u6548\u7684\u5E02\u96C6\u7C7B\u578B", {});
      }
      const filterId = validateNonNegativeInt(filterItemId, 0, "filterItemId");
      if (type === "Goods") {
        const pages = await Promise.all(
          GOODS_L1.map(
            (categoryL1) => execute("list", {
              url: `${marketOrigin}${MARKET_PATHS.goodsList}` + buildQuery([
                ["category_l1", String(categoryL1)],
                ["category_l2", "0"],
                ["filter_item_id", String(filterId)],
                ["game_biz", GAME_BIZ2],
                ["lang", LANG]
              ]),
              method: "GET",
              headers: { ...MARKET_HEADERS, Cookie: `e_hyg_token=${value}` },
              normalize: (context) => normalizeList(context, type)
            })
          )
        );
        return mergeGoodsLists(pages[0], pages[1]);
      }
      return execute("list", {
        url: `${marketOrigin}${MARKET_PATHS.list}` + buildQuery([
          ["type", type],
          ["filter_item_id", String(filterId)],
          ["game_biz", GAME_BIZ2],
          ["lang", LANG]
        ]),
        method: "GET",
        headers: { ...MARKET_HEADERS, Cookie: `e_hyg_token=${value}` },
        normalize: (context) => normalizeList(context, type)
      });
    },
    async filterOptions(token, { type, query, offset, limit: limit2 } = {}) {
      const value = requireToken(token);
      if (!MARKET_TYPES.has(type)) {
        throw makeError("invalid", "\u65E0\u6548\u7684\u5E02\u96C6\u7C7B\u578B", {});
      }
      const safeOffset = validateNonNegativeInt(offset, 0, "offset");
      const safeLimit = validateNonNegativeInt(limit2, 10, "limit");
      const safeQuery = typeof query === "string" ? query : "";
      const dictTypes = type === "Goods" ? GOODS_DICT_TYPES : [DICT_TYPES[type]];
      const pages = await Promise.all(
        dictTypes.map(
          (dictType) => execute("filterOptions", {
            url: `${marketOrigin}${MARKET_PATHS.filterOptions}` + buildQuery([
              ["dict_type", dictType],
              ["offset", String(safeOffset)],
              ["limit", String(safeLimit)],
              ...safeQuery !== "" ? [["value", safeQuery]] : [],
              ["game_biz", GAME_BIZ2],
              ["lang", LANG]
            ]),
            method: "GET",
            headers: { ...MARKET_HEADERS, Cookie: `e_hyg_token=${value}` },
            normalize: (context) => normalizeOptions(context, type)
          })
        )
      );
      return type === "Goods" ? mergeGoodsOptions(pages[0], pages[1]) : pages[0];
    },
    async publishMarket(token, { type, withVisitCode } = {}) {
      const value = requireToken(token);
      if (!PUBLISH_TYPES.has(type)) {
        throw makeError("invalid", "\u65E0\u6548\u7684\u5E02\u96C6\u4E0A\u67B6\u7C7B\u578B", {});
      }
      const payload = { type };
      if (withVisitCode !== void 0 && withVisitCode !== null) {
        payload.with_visit_code = Boolean(withVisitCode);
      }
      return execute("publishMarket", {
        url: `${marketOrigin}${MARKET_PATHS.publishMarket}?game_biz=${GAME_BIZ2}&lang=${LANG}`,
        method: "POST",
        headers: {
          ...MARKET_HEADERS,
          "Content-Type": "application/json",
          Cookie: `e_hyg_token=${value}`
        },
        body: payload,
        isWrite: true,
        normalize: normalizePublishResult
      });
    },
    async publishGoods(token, { withVisitCode } = {}) {
      const value = requireToken(token);
      const payload = {};
      if (withVisitCode !== void 0 && withVisitCode !== null) {
        payload.with_visit_code = Boolean(withVisitCode);
      }
      return execute("publishGoods", {
        url: `${marketOrigin}${MARKET_PATHS.publishGoods}?game_biz=${GAME_BIZ2}&lang=${LANG}`,
        method: "POST",
        headers: {
          ...MARKET_HEADERS,
          "Content-Type": "application/json",
          Cookie: `e_hyg_token=${value}`
        },
        body: payload,
        isWrite: true,
        normalize: normalizePublishResult
      });
    }
  };
}

// src/host/market-xbgdtool-writer.js
var DEFAULT_BASE_URL = "https://xbgdtool.com";
var API_BASE_PATH = "/9QOGpLQP5SxypD4W";
var PUBLISH_PATH = "/v1/guest/publish";
var DEFAULT_TIMEOUT_MS2 = 1e4;
var MAX_MESSAGE_LENGTH = 200;
var MAX_ID_LENGTH = 128;
var VALID_KINDS2 = /* @__PURE__ */ new Set(["auth", "invalid", "not-found", "conflict", "unavailable", "server"]);
function marketError2(kind, message, extra = {}) {
  const error = new Error(message);
  error.name = "MarketError";
  error.kind = kind;
  for (const [key, value] of Object.entries(extra)) {
    if (value !== void 0) error[key] = value;
  }
  return error;
}
function isMarketError2(error) {
  return Boolean(error) && error.name === "MarketError" && VALID_KINDS2.has(error.kind);
}
function readableMessage(value) {
  if (typeof value !== "string") return "";
  const trimmed = value.replace(/\s+/g, " ").trim();
  if (!trimmed) return "";
  return trimmed.length > MAX_MESSAGE_LENGTH ? `${trimmed.slice(0, MAX_MESSAGE_LENGTH)}\u2026` : trimmed;
}
function numeric2(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : void 0;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : void 0;
  }
  return void 0;
}
function normalizeDay(value) {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : value;
}
function defaultHttpMessage(status) {
  return typeof status === "number" && status >= 400 ? `\u661F\u5E03\u7EC8\u7AEF\u53D1\u5E03\u5931\u8D25\uFF08HTTP ${status}\uFF09` : "\u661F\u5E03\u7EC8\u7AEF\u53D1\u5E03\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5";
}
function positiveIntegerId(value) {
  const parsed = numeric2(value);
  return parsed !== void 0 && Number.isInteger(parsed) && parsed > 0 ? parsed : void 0;
}
function serializePrices(entries) {
  const prices = {};
  for (const entry of entries) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw marketError2("invalid", "\u661F\u5E03\u7EC8\u7AEF\u53D1\u5E03\u53C2\u6570\u4E0D\u6B63\u786E");
    }
    const name2 = typeof entry.name === "string" ? entry.name.trim() : "";
    const price = numeric2(entry.price);
    if (!name2 || price === void 0) {
      throw marketError2("invalid", "\u661F\u5E03\u7EC8\u7AEF\u53D1\u5E03\u53C2\u6570\u4E0D\u6B63\u786E");
    }
    prices[name2] = price;
  }
  return prices;
}
function serializeIds(entries) {
  const ids = [];
  for (const entry of entries) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw marketError2("invalid", "\u661F\u5E03\u7EC8\u7AEF\u53D1\u5E03\u53C2\u6570\u4E0D\u6B63\u786E");
    }
    const id = positiveIntegerId(entry.onlineItemId);
    if (id === void 0) {
      throw marketError2("invalid", "\u661F\u5E03\u7EC8\u7AEF\u53D1\u5E03\u53C2\u6570\u4E0D\u6B63\u786E");
    }
    ids.push(id);
  }
  return ids;
}
function normalizeInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw marketError2("invalid", "\u661F\u5E03\u7EC8\u7AEF\u53D1\u5E03\u53C2\u6570\u4E0D\u6B63\u786E");
  }
  const { code, day, shareSanha } = input;
  const priceEntries = input.prices === void 0 ? [] : input.prices;
  const seedEntries = input.seeds === void 0 ? [] : input.seeds;
  const shopEntries = input.shop === void 0 ? [] : input.shop;
  if (typeof code !== "string" || code.trim().length === 0) {
    throw marketError2("invalid", "\u661F\u5E03\u7EC8\u7AEF\u53D1\u5E03\u53C2\u6570\u4E0D\u6B63\u786E");
  }
  const dayValid = typeof day === "string" && day.trim().length > 0 || typeof day === "number" && Number.isFinite(day);
  if (!dayValid) throw marketError2("invalid", "\u661F\u5E03\u7EC8\u7AEF\u53D1\u5E03\u53C2\u6570\u4E0D\u6B63\u786E");
  if (!Array.isArray(priceEntries) || !Array.isArray(seedEntries) || !Array.isArray(shopEntries)) {
    throw marketError2("invalid", "\u661F\u5E03\u7EC8\u7AEF\u53D1\u5E03\u53C2\u6570\u4E0D\u6B63\u786E");
  }
  const prices = serializePrices(priceEntries);
  const seeds = serializeIds(seedEntries);
  const shop = serializeIds(shopEntries);
  return {
    code,
    day: normalizeDay(day),
    shareSanha: shareSanha === void 0 ? true : Boolean(shareSanha),
    prices,
    seeds,
    shop,
    counts: {
      prices: Object.keys(prices).length,
      seeds: seeds.length,
      shop: shop.length
    }
  };
}
function extractUpstreamError(body, status, secrets = []) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const error = body.error;
  const errorFlag = body.ok === false || body.success === false;
  const errorPresence = typeof error === "string" && error.trim() !== "" || error !== null && typeof error === "object" && !Array.isArray(error) || error === true;
  const retcode = numeric2(body.retcode);
  const code = numeric2(body.code);
  const retcodeError = retcode !== void 0 && retcode !== 0 && retcode !== 200;
  const codeError = code !== void 0 && code !== 0 && code !== 200;
  if (!errorFlag && !errorPresence && !retcodeError && !codeError) return null;
  const candidates = [
    typeof error === "string" ? error : "",
    error && typeof error === "object" ? error.message : "",
    error && typeof error === "object" ? error.msg : "",
    error && typeof error === "object" ? error.error : "",
    body.message,
    body.msg
  ];
  let message = "";
  for (const candidate of candidates) {
    message = readableMessage(candidate);
    if (message) break;
  }
  for (const secret of secrets) {
    if (typeof secret === "string" && secret.length > 0) {
      message = message.split(secret).join("[redacted]");
    }
  }
  message = readableMessage(message);
  return { message: message || defaultHttpMessage(status) };
}
function pushRemoteId(target, seen, value) {
  if (typeof value !== "string" && typeof value !== "number") return;
  if (typeof value === "number" && !Number.isFinite(value)) return;
  const text = String(value).trim();
  if (!text || text.length > MAX_ID_LENGTH || /[\u0000-\u001f\u007f]/.test(text)) return;
  if (seen.has(text)) return;
  seen.add(text);
  target.push(text);
}
function extractRemoteIds2(body) {
  const ids = [];
  const seen = /* @__PURE__ */ new Set();
  for (const list4 of [body.remoteIds, body.remote_ids, body.data?.remoteIds, body.data?.remote_ids]) {
    if (!Array.isArray(list4)) continue;
    for (const value of list4) pushRemoteId(ids, seen, value);
  }
  for (const value of [
    body.publish_id,
    body.batch_id,
    body.publishId,
    body.batchId,
    body.id,
    body.data?.publish_id,
    body.data?.batch_id,
    body.data?.publishId,
    body.data?.batchId,
    body.data?.id
  ]) {
    pushRemoteId(ids, seen, value);
  }
  return ids;
}
async function readBodyText(response) {
  if (typeof response.text === "function") return response.text();
  if (typeof response.json === "function") {
    const value = await response.json();
    return JSON.stringify(value);
  }
  if (typeof response.body === "string") return response.body;
  throw new Error("missing response body reader");
}
function createXbgdtoolWriter({
  fetchImpl,
  now = Date.now,
  timeoutMs = DEFAULT_TIMEOUT_MS2,
  baseUrl = DEFAULT_BASE_URL,
  log: log3 = log
} = {}) {
  const logger = log3 ?? log;
  const clock = typeof now === "function" ? now : () => Date.now();
  const effectiveTimeout = Number.isFinite(timeoutMs) && timeoutMs >= 0 ? timeoutMs : DEFAULT_TIMEOUT_MS2;
  const normalizedBaseUrl = String(baseUrl ?? DEFAULT_BASE_URL).trim().replace(/\/+$/, "") || DEFAULT_BASE_URL;
  const doFetch = typeof fetchImpl === "function" ? fetchImpl : typeof globalThis.fetch === "function" ? globalThis.fetch.bind(globalThis) : null;
  const elapsed = (started) => {
    const value = Number(clock()) - started;
    return Number.isFinite(value) && value >= 0 ? value : 0;
  };
  async function publish(input) {
    const { code, day, shareSanha, prices, seeds, shop, counts } = normalizeInput(input);
    const url = `${normalizedBaseUrl}${API_BASE_PATH}${PUBLISH_PATH}`;
    const controller = new AbortController();
    let timer;
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        const error = new Error("timeout");
        error.__timeout = true;
        reject(error);
      }, effectiveTimeout);
    });
    const started = Number(clock());
    try {
      if (!doFetch) {
        throw marketError2("unavailable", "\u65E0\u6CD5\u8FDE\u63A5\u661F\u5E03\u7EC8\u7AEF\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5");
      }
      const init = {
        method: "POST",
        credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, shareSanha, day, prices, seeds, shop }),
        signal: controller.signal
      };
      let response;
      try {
        response = await Promise.race([Promise.resolve().then(() => doFetch(url, init)), timeoutPromise]);
      } catch (error) {
        const timedOut = error?.__timeout === true || controller.signal.aborted === true;
        throw marketError2(
          "unavailable",
          timedOut ? "\u661F\u5E03\u7EC8\u7AEF\u8BF7\u6C42\u8D85\u65F6\uFF0C\u53D1\u5E03\u7ED3\u679C\u672A\u77E5" : "\u661F\u5E03\u7EC8\u7AEF\u8FDE\u63A5\u5931\u8D25\uFF0C\u53D1\u5E03\u7ED3\u679C\u672A\u77E5",
          { uncertain: true }
        );
      }
      if (!response || typeof response !== "object") {
        throw marketError2("unavailable", "\u661F\u5E03\u7EC8\u7AEF\u8FD4\u56DE\u4E0D\u5B8C\u6574\uFF0C\u53D1\u5E03\u7ED3\u679C\u672A\u77E5", { uncertain: true });
      }
      const status = typeof response.status === "number" ? response.status : void 0;
      const ok = typeof response.ok === "boolean" ? response.ok : status !== void 0 && status >= 200 && status < 300;
      let text;
      try {
        text = await Promise.race([readBodyText(response), timeoutPromise]);
      } catch (error) {
        if (!ok) {
          throw marketError2("unavailable", defaultHttpMessage(status), status === void 0 ? {} : { status });
        }
        const timedOut = error?.__timeout === true || controller.signal.aborted === true;
        throw marketError2(
          "unavailable",
          timedOut ? "\u661F\u5E03\u7EC8\u7AEF\u8BF7\u6C42\u8D85\u65F6\uFF0C\u53D1\u5E03\u7ED3\u679C\u672A\u77E5" : "\u661F\u5E03\u7EC8\u7AEF\u54CD\u5E94\u8BFB\u53D6\u5931\u8D25\uFF0C\u53D1\u5E03\u7ED3\u679C\u672A\u77E5",
          { uncertain: true }
        );
      }
      if (!ok) {
        let upstream2 = null;
        if (typeof text === "string" && text.trim() !== "") {
          try {
            upstream2 = extractUpstreamError(JSON.parse(text), status, [code]);
          } catch {
            upstream2 = null;
          }
        }
        throw marketError2(
          "unavailable",
          upstream2?.message || defaultHttpMessage(status),
          status === void 0 ? {} : { status }
        );
      }
      if (typeof text !== "string" || text.trim() === "") {
        throw marketError2(
          "unavailable",
          "\u661F\u5E03\u7EC8\u7AEF\u8FD4\u56DE\u4E0D\u5B8C\u6574\uFF0C\u53D1\u5E03\u7ED3\u679C\u672A\u77E5",
          status === void 0 ? { uncertain: true } : { uncertain: true, status }
        );
      }
      let body;
      try {
        body = JSON.parse(text);
      } catch {
        throw marketError2(
          "unavailable",
          "\u661F\u5E03\u7EC8\u7AEF\u8FD4\u56DE\u4E0D\u5B8C\u6574\uFF0C\u53D1\u5E03\u7ED3\u679C\u672A\u77E5",
          status === void 0 ? { uncertain: true } : { uncertain: true, status }
        );
      }
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw marketError2(
          "unavailable",
          "\u661F\u5E03\u7EC8\u7AEF\u8FD4\u56DE\u4E0D\u5B8C\u6574\uFF0C\u53D1\u5E03\u7ED3\u679C\u672A\u77E5",
          status === void 0 ? { uncertain: true } : { uncertain: true, status }
        );
      }
      const upstream = extractUpstreamError(body, status, [code]);
      if (upstream) {
        throw marketError2(
          "unavailable",
          upstream.message,
          status === void 0 ? {} : { status }
        );
      }
      const remoteIds = extractRemoteIds2(body);
      logger.info("market.xbgdtool.request", {
        outcome: "ok",
        ...status === void 0 ? {} : { status },
        ms: elapsed(started),
        ...counts,
        shareSanha
      });
      return remoteIds.length > 0 ? { remoteIds, counts } : { counts };
    } catch (error) {
      const failure = isMarketError2(error) ? error : marketError2(
        "unavailable",
        controller.signal.aborted ? "\u661F\u5E03\u7EC8\u7AEF\u8BF7\u6C42\u8D85\u65F6\uFF0C\u53D1\u5E03\u7ED3\u679C\u672A\u77E5" : "\u661F\u5E03\u7EC8\u7AEF\u8FDE\u63A5\u5931\u8D25\uFF0C\u53D1\u5E03\u7ED3\u679C\u672A\u77E5",
        { uncertain: true }
      );
      const status = typeof failure.status === "number" ? failure.status : void 0;
      logger.warn("market.xbgdtool.request", {
        outcome: "error",
        ...status === void 0 ? {} : { status },
        ms: elapsed(started),
        ...counts,
        shareSanha
      });
      logger.warn("market.xbgdtool.error", {
        kind: failure.kind,
        ...status === void 0 ? {} : { status },
        uncertain: failure.uncertain === true
      });
      throw failure;
    } finally {
      clearTimeout(timer);
    }
  }
  return { publish };
}

// src/host/starsea-store.js
import { readFile as readFile9, stat as stat5 } from "node:fs/promises";
import { fileURLToPath as fileURLToPath8 } from "node:url";
var STARSEA_CANDIDATES = ["../../data/starsea.json", "../data/starsea.json"].map(
  (relative2) => fileURLToPath8(new URL(relative2, import.meta.url))
);
function toPath6(filePath) {
  return filePath instanceof URL ? fileURLToPath8(filePath) : String(filePath);
}
function countZones(snapshot) {
  return Array.isArray(snapshot?.zones) ? snapshot.zones.length : 0;
}
function countIslands(snapshot) {
  return Array.isArray(snapshot?.zones) ? snapshot.zones.reduce((total, zone) => total + (Array.isArray(zone?.islands) ? zone.islands.length : 0), 0) : 0;
}
function createStarseaStore({ filePath, log: log3 = log, now = Date.now } = {}) {
  const paths = filePath ? [toPath6(filePath)] : STARSEA_CANDIDATES;
  let cached = null;
  let inflight = null;
  async function readSnapshot2() {
    const startedAt = now();
    let failure;
    for (const path of paths) {
      log3.info("starsea.load.start", { path });
      try {
        const buffer = await readFile9(path);
        const info = await stat5(path);
        const snapshot = JSON.parse(buffer.toString("utf8"));
        const bytes = buffer.byteLength;
        const etag = `"pp-starsea-${snapshot.version}-${bytes}"`;
        log3.info("starsea.load.done", {
          bytes,
          version: snapshot?.version ?? null,
          zones: countZones(snapshot),
          islands: countIslands(snapshot),
          ms: now() - startedAt
        });
        return { key: `${info.mtimeMs}:${info.size}`, path, snapshot, etag, bytes };
      } catch (error) {
        failure = error;
        if (error?.code !== "ENOENT") break;
      }
    }
    log3.error("starsea.load.failed", { reason: failure?.message ?? "unknown" });
    throw failure ?? new Error("starsea.json \u672A\u627E\u5230");
  }
  async function isFresh() {
    if (!cached) return false;
    try {
      const info = await stat5(cached.path);
      return `${info.mtimeMs}:${info.size}` === cached.key;
    } catch {
      return false;
    }
  }
  async function load() {
    if (await isFresh()) return cached;
    if (!inflight) {
      inflight = (async () => {
        try {
          const previous = cached;
          const next = await readSnapshot2();
          if (previous) {
            log3.info("starsea.reload", { from: previous.etag, to: next.etag, bytes: next.bytes });
          }
          cached = next;
          return next;
        } finally {
          inflight = null;
        }
      })();
    }
    return inflight;
  }
  return {
    /** @returns {Promise<any>} */
    async get() {
      const { snapshot } = await load();
      return snapshot;
    },
    /** @returns {string | null} */
    etag() {
      return cached ? cached.etag : null;
    }
  };
}

// src/shared/starsea-query.js
var CATEGORY_ORDER = Object.freeze([
  "\u6811",
  "\u82B1",
  "\u679C\u5B9E\u4E0E\u4F5C\u7269",
  "\u77FF\u77F3\u4E0E\u6750\u6599",
  "\u9C7C",
  "\u6606\u866B",
  "\u8D76\u6D77\u7269",
  "\u5176\u4ED6"
]);
var STATE_IDS = Object.freeze(["normal", "rich", "bounty"]);
var STATE_LABELS = Object.freeze({
  normal: "\u666E\u901A",
  rich: "\u4E30\u5BCC",
  bounty: "\u4E30\u9976"
});
var STATE_ALIASES = /* @__PURE__ */ new Map([
  ["normal", "normal"],
  ["rich", "rich"],
  ["bounty", "bounty"],
  ["\u666E\u901A", "normal"],
  ["\u4E30\u5BCC", "rich"],
  ["\u4E30\u9976", "bounty"],
  ["\u7269\u4EA7\u4E30\u5BCC\u4E4B\u5C7F", "rich"],
  ["\u7269\u4EA7\u4E30\u9976\u4E4B\u5C7F", "bounty"]
]);
function normalize4(value) {
  return typeof value === "string" ? value.trim() : "";
}
function isObject2(value) {
  return value !== null && typeof value === "object";
}
function zonesOf(snapshot) {
  return Array.isArray(snapshot?.zones) ? snapshot.zones : [];
}
function firstIslandOf(zone) {
  if (!isObject2(zone)) return null;
  const islands = Array.isArray(zone.islands) ? zone.islands : [];
  for (const island of islands) {
    if (isObject2(island) && normalize4(island.id) !== "") return island;
  }
  return null;
}
function normalizeState(snapshot, value) {
  const key = normalize4(value);
  if (key === "") return null;
  const lower = key.toLowerCase();
  if (STATE_IDS.includes(lower)) return (
    /** @type {StateId} */
    lower
  );
  if (isObject2(snapshot?.states)) {
    for (const stateId of STATE_IDS) {
      const state = snapshot.states[stateId];
      if (!isObject2(state)) continue;
      if (normalize4(state.label) === key || normalize4(state.fullLabel) === key) {
        return (
          /** @type {StateId} */
          stateId
        );
      }
    }
  }
  const alias = STATE_ALIASES.get(key);
  return alias ? (
    /** @type {StateId} */
    alias
  ) : null;
}
function normalizeStateEntry(rawState, stateId) {
  if (!isObject2(rawState)) return { label: STATE_LABELS[stateId], mechanism: [] };
  const label = normalize4(rawState.label);
  const mechanism = Array.isArray(rawState.mechanism) ? rawState.mechanism : [];
  if (label !== "" && mechanism === rawState.mechanism) return rawState;
  return {
    ...rawState,
    label: label !== "" ? rawState.label : STATE_LABELS[stateId],
    mechanism
  };
}
function findZone(snapshot, input) {
  const key = normalize4(input);
  if (key === "") return null;
  const keyLower = key.toLowerCase();
  for (const zone of zonesOf(snapshot)) {
    if (!isObject2(zone)) continue;
    if (normalize4(zone.id) === key) return zone;
    const code = normalize4(zone.code);
    if (code !== "" && code.toLowerCase() === keyLower) return zone;
    if (normalize4(zone.name) === key) return zone;
  }
  return null;
}
function findIsland(snapshot, input, options = {}) {
  const key = normalize4(input);
  if (key === "") return null;
  const zoneKey = normalize4(isObject2(options) ? options.zoneId : void 0);
  let zones = zonesOf(snapshot);
  if (zoneKey !== "") {
    const zone = findZone(snapshot, zoneKey);
    if (!zone) return null;
    zones = [zone];
  }
  const matches = [];
  for (const zone of zones) {
    if (!isObject2(zone)) continue;
    const islands = Array.isArray(zone.islands) ? zone.islands : [];
    for (const island of islands) {
      if (!isObject2(island)) continue;
      if (normalize4(island.id) === key || normalize4(island.name) === key) {
        matches.push({ zone, island });
      }
    }
  }
  if (matches.length === 0) return null;
  if (matches.length === 1) return { zone: matches[0].zone, island: matches[0].island };
  return {
    candidates: matches.map(({ zone, island }) => ({
      zoneId: normalize4(zone.id),
      zoneName: normalize4(zone.name) || normalize4(zone.id),
      islandId: normalize4(island.id),
      islandName: normalize4(island.name) || normalize4(island.id)
    }))
  };
}
function defaultSelection(snapshot) {
  for (const zone of zonesOf(snapshot)) {
    if (!isObject2(zone)) continue;
    const zoneId = normalize4(zone.id);
    if (zoneId === "") continue;
    const island = firstIslandOf(zone);
    if (!island) continue;
    return { zoneId, islandId: normalize4(island.id), stateId: "normal" };
  }
  return null;
}
function resolveIslandInZone(snapshot, zone, input) {
  const key = normalize4(input);
  if (key === "" || !isObject2(zone)) return null;
  const zoneRef = normalize4(zone.id) || normalize4(zone.code) || normalize4(zone.name);
  const found = findIsland(snapshot, key, { zoneId: zoneRef });
  return found && "island" in found ? found.island : null;
}
function nextSelection(snapshot, selection, patch) {
  const current = isObject2(selection) ? selection : {};
  const change = isObject2(patch) ? patch : {};
  if (zonesOf(snapshot).length === 0) return null;
  let zone = findZone(snapshot, current.zoneId);
  if (!zone) {
    const fallback = defaultSelection(snapshot);
    if (!fallback) return null;
    zone = findZone(snapshot, fallback.zoneId);
    if (!zone) return null;
  }
  let island = resolveIslandInZone(snapshot, zone, current.islandId) ?? firstIslandOf(zone);
  if (!island) return null;
  let stateId = normalizeState(snapshot, current.stateId) ?? "normal";
  const zoneKey = normalize4(change.zoneId);
  if (zoneKey !== "") {
    const nextZone = findZone(snapshot, zoneKey);
    if (nextZone) {
      const nextFirst = firstIslandOf(nextZone);
      if (nextFirst) {
        zone = nextZone;
        island = nextFirst;
      }
    }
  }
  const islandKey = normalize4(change.islandId);
  if (islandKey !== "") {
    const nextIsland = resolveIslandInZone(snapshot, zone, islandKey);
    if (nextIsland) island = nextIsland;
  }
  const stateKey = normalize4(change.stateId);
  if (stateKey !== "") {
    const nextState = normalizeState(snapshot, stateKey);
    if (nextState) stateId = nextState;
  }
  const zoneId = normalize4(zone.id);
  const islandId = normalize4(island.id);
  if (zoneId === "" || islandId === "") return null;
  return { zoneId, islandId, stateId };
}
function copyItem(value) {
  return isObject2(value) ? { ...value } : (
    /** @type {StarseaItem} */
    value
  );
}
function withAdded(value, added) {
  return isObject2(value) ? { ...value, added } : (
    /** @type {StarseaViewItem} */
    value
  );
}
function buildIslandView(snapshot, selection = {}) {
  const { zoneId, islandId, stateId: rawStateId } = isObject2(selection) ? selection : {};
  const zone = findZone(snapshot, zoneId);
  if (!zone) return null;
  const island = resolveIslandInZone(snapshot, zone, islandId);
  if (!island) return null;
  const stateId = normalizeState(snapshot, rawStateId) ?? "normal";
  const rawState = isObject2(snapshot?.states) ? snapshot.states[stateId] : void 0;
  const state = normalizeStateEntry(rawState, stateId);
  const baseRaw = Array.isArray(island.base) ? island.base : [];
  const additions = isObject2(island.additions) ? island.additions : {};
  const additionRaw = stateId !== "normal" && Array.isArray(additions[stateId]) ? additions[stateId] : [];
  const baseItems = baseRaw.map(copyItem);
  const additionItems = additionRaw.map(copyItem);
  const items = [
    ...baseItems.map((entry) => withAdded(entry, false)),
    ...additionItems.map((entry) => withAdded(entry, true))
  ];
  const grouped = new Map(CATEGORY_ORDER.map((category) => [category, []]));
  for (const entry of items) {
    const rawCategory = isObject2(entry) ? normalize4(entry.category) : "";
    const category = grouped.has(rawCategory) ? rawCategory : "\u5176\u4ED6";
    grouped.get(category).push(entry);
  }
  const groups = [];
  for (const category of CATEGORY_ORDER) {
    const groupItems = grouped.get(category);
    if (groupItems.length > 0) groups.push({ category, items: groupItems });
  }
  const hasAdditions = additionItems.length > 0;
  const stateLabel = normalize4(state.label) || STATE_LABELS[stateId];
  const emptyAdditionText = stateId !== "normal" && !hasAdditions ? `\u672A\u67E5\u5230\u8BE5\u5C9B\u4EC5\u5728${stateLabel}\u4E4B\u5C7F\u51FA\u73B0\u7684\u5177\u4F53\u7269\u54C1\u3002` : "";
  return {
    zone,
    island,
    stateId,
    state,
    baseItems,
    additionItems,
    items,
    groups,
    hasAdditions,
    emptyAdditionText
  };
}
function buildThreeStateView(snapshot, selection = {}) {
  const { zoneId, islandId } = isObject2(selection) ? selection : {};
  const normal = buildIslandView(snapshot, { zoneId, islandId, stateId: "normal" });
  if (!normal) return null;
  const rich = buildIslandView(snapshot, { zoneId, islandId, stateId: "rich" });
  const bounty = buildIslandView(snapshot, { zoneId, islandId, stateId: "bounty" });
  if (!rich || !bounty) return null;
  return { zone: normal.zone, island: normal.island, normal, rich, bounty };
}
function rateForZone(snapshot, zoneId) {
  const key = normalize4(zoneId);
  if (key === "") return null;
  const zone = findZone(snapshot, key);
  const keyLower = key.toLowerCase();
  const rates = Array.isArray(snapshot?.rates) ? snapshot.rates : [];
  for (const rate of rates) {
    if (!isObject2(rate)) continue;
    const rateZoneId = normalize4(rate.zoneId);
    const rateCode = normalize4(rate.code);
    const rateZoneName = normalize4(rate.zoneName);
    if (zone) {
      if (rateZoneId !== "" && rateZoneId === normalize4(zone.id)) return rate;
      const zoneCode = normalize4(zone.code);
      if (rateCode !== "" && zoneCode !== "" && rateCode.toLowerCase() === zoneCode.toLowerCase()) {
        return rate;
      }
      const zoneName = normalize4(zone.name);
      if (rateZoneName !== "" && zoneName !== "" && rateZoneName === zoneName) return rate;
    } else {
      if (rateZoneId !== "" && rateZoneId === key) return rate;
      if (rateCode !== "" && rateCode.toLowerCase() === keyLower) return rate;
      if (rateZoneName !== "" && rateZoneName === key) return rate;
    }
  }
  return null;
}
function conflictBelongsToZone(snapshot, conflict, zone) {
  if (!isObject2(conflict)) return false;
  const key = normalize4(conflict.zoneId);
  if (key === "") return false;
  const resolved = findZone(snapshot, key);
  if (resolved) {
    return resolved === zone || normalize4(resolved.id) !== "" && normalize4(resolved.id) === normalize4(zone.id);
  }
  return normalize4(zone.id) === key || normalize4(zone.code) !== "" && normalize4(zone.code).toLowerCase() === key.toLowerCase() || normalize4(zone.name) === key;
}
function buildZoneView(snapshot, zoneId) {
  const zone = findZone(snapshot, zoneId);
  if (!zone) return null;
  const rate = rateForZone(snapshot, normalize4(zone.id) || zoneId);
  const conflictsRaw = Array.isArray(snapshot?.conflicts) ? snapshot.conflicts : [];
  const conflicts = conflictsRaw.filter((conflict) => conflictBelongsToZone(snapshot, conflict, zone));
  const islands = Array.isArray(zone.islands) ? zone.islands.slice() : [];
  return { zone, rate, conflicts, islands };
}

// src/host/starsea-tool.js
var SOURCE_NOTE5 = "\u6570\u636E\u6765\u81EA\u793E\u533A\u653B\u7565\u6574\u7406\uFF0C\u7248\u672C\u4E0E\u6570\u503C\u53EF\u80FD\u53D8\u5316\u3002";
var CODEX_HINT3 = "\u5177\u4F53\u7269\u54C1\u8D44\u6599\u8BF7\u7528 planet_codex_search / planet_codex_entry \u67E5\u8BE2\u56FE\u9274\u3002";
var MISSING_TEXT3 = "\u661F\u6D77\u65C5\u884C\u6570\u636E\u6682\u65F6\u4E0D\u53EF\u7528\uFF08starsea \u5FEB\u7167\u672A\u52A0\u8F7D\uFF09\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5";
var SECTIONS3 = ["unlock", "states", "vitality", "drift", "companions", "gates", "checklist", "islands", "sources"];
var NON_ISLAND_SECTIONS = ["unlock", "states", "vitality", "drift", "companions", "gates", "checklist", "sources"];
function oneLine5(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}
function list3(value) {
  return Array.isArray(value) ? value : [];
}
function nameOf(value) {
  if (typeof value === "string") return oneLine5(value);
  return oneLine5(value?.name);
}
function finish3(lines) {
  return [...lines, SOURCE_NOTE5, CODEX_HINT3].join("\n");
}
function commonText(zone) {
  return list3(zone?.common).map(nameOf).filter(Boolean).join(" / ");
}
function zoneHint(zones) {
  return zones.map((zone) => `${oneLine5(zone?.name)} ${oneLine5(zone?.id)}/${oneLine5(zone?.code)}`).join("\u3001");
}
function rateLines(snapshot, zone) {
  const rate = rateForZone(snapshot, zone?.id);
  if (!rate) return [];
  const tiers = list3(rate.tiers);
  const tierText = tiers.map((tier) => `${oneLine5(tier?.label)} ${tier?.percent}%${tier?.included === false ? "\uFF08\u672C\u671F\u672A\u6536\u5F55\uFF09" : ""}`).join(" / ");
  const lines = [`\u6982\u7387\uFF1A${tierText}`];
  if (oneLine5(rate.note)) lines.push(`\u6982\u7387\u8BF4\u660E\uFF1A${oneLine5(rate.note)}`);
  for (const tier of tiers) {
    if (tier?.included === false) {
      lines.push(`\u811A\u6CE8\uFF1A${oneLine5(tier.label)} ${tier.percent}% \u672C\u671F\u672A\u6536\u5F55\uFF08\u4E0D\u4EA7\u751F\u7269\u54C1\u5C42\uFF09\u3002`);
    }
  }
  return lines;
}
function conflictLines(snapshot, zone) {
  const conflicts = list3(buildZoneView(snapshot, zone?.id)?.conflicts);
  return conflicts.map((conflict) => {
    const source = oneLine5(conflict?.source) || "\u793E\u533A";
    return `\u51B2\u7A81\uFF08${source}\uFF09\uFF1A${oneLine5(conflict?.note)}`;
  });
}
function mechanismLines(state) {
  const label = oneLine5(state?.label);
  const lines = [`\u673A\u5236\uFF08${label}\uFF09\uFF1A`];
  for (const entry of list3(state?.mechanism)) {
    const source = oneLine5(entry?.source);
    lines.push(`- ${oneLine5(entry?.text)}${source ? `\uFF08\u6765\u6E90\uFF1A${source}\uFF09` : ""}`);
  }
  return lines;
}
function itemText(item, badge2) {
  const name2 = oneLine5(item?.name);
  if (!item?.added) return name2;
  return `+${name2}${badge2 ? `\uFF08${badge2}\uFF09` : ""}`;
}
function groupLines(groups, badge2, options = {}) {
  const lines = [];
  for (const group of list3(groups)) {
    const items = list3(group?.items).filter((item) => !options.onlyAdded || item?.added);
    if (items.length === 0) continue;
    lines.push(`${oneLine5(group?.category)}\uFF1A${items.map((item) => itemText(item, badge2)).join(" / ")}`);
  }
  return lines;
}
function islandHeader(snapshot, zone, island) {
  const lines = [`\u661F\u6D77\u65C5\u884C \xB7 ${oneLine5(island?.name)}\uFF08${oneLine5(island?.id)}\uFF09\xB7 ${oneLine5(zone?.name)} ${oneLine5(zone?.code)}`];
  lines.push(`\u901A\u7528\u4EA7\u51FA\uFF1A${commonText(zone)}`);
  if (oneLine5(zone?.commonNote)) lines.push(`\u901A\u7528\u8BF4\u660E\uFF1A${oneLine5(zone.commonNote)}`);
  if (oneLine5(island?.unlockNote)) lines.push(`\u89E3\u9501\u8BF4\u660E\uFF1A${oneLine5(island.unlockNote)}`);
  lines.push(...rateLines(snapshot, zone));
  lines.push(...conflictLines(snapshot, zone));
  return lines;
}
function renderIslandState(snapshot, view) {
  const { zone, island, state } = view;
  const lines = islandHeader(snapshot, zone, island);
  const label = oneLine5(state?.label) || view.stateId;
  const title = view.stateId === "normal" ? "\u666E\u901A" : oneLine5(state?.fullLabel) ? `${label} \xB7 ${oneLine5(state.fullLabel)}` : label;
  lines.push(`\u4EA7\u51FA\uFF08${title}\uFF09\uFF1A`);
  if (oneLine5(state?.hint)) lines.push(`\u72B6\u6001\u8BF4\u660E\uFF1A${oneLine5(state.hint)}`);
  lines.push(...groupLines(view.groups, oneLine5(state?.badge)));
  if (view.stateId !== "normal") {
    if (!view.hasAdditions && view.emptyAdditionText) lines.push(`\u7A7A\u6001\uFF1A${view.emptyAdditionText}`);
    lines.push(...mechanismLines(state));
  }
  return lines;
}
function renderThreeState(snapshot, three) {
  const { zone, island } = three;
  const lines = islandHeader(snapshot, zone, island);
  lines.push("\u4E09\u6001\u6458\u8981\uFF08\u666E\u901A / \u4E30\u5BCC / \u4E30\u9976\uFF09\uFF1A");
  lines.push("\u666E\u901A\u4EA7\u51FA\uFF1A");
  lines.push(...groupLines(three.normal.groups, oneLine5(three.normal.state?.badge)));
  for (const stateId of ["rich", "bounty"]) {
    const view = three[stateId];
    const label = oneLine5(view.state?.label);
    lines.push(`${label}\u8FFD\u52A0\uFF08\u666E\u901A\u4EA7\u51FA\u540C\u4E0A\uFF09\uFF1A`);
    if (!view.hasAdditions) {
      lines.push(`- ${view.emptyAdditionText}`);
    } else {
      lines.push(...groupLines(view.groups, oneLine5(view.state?.badge), { onlyAdded: true }));
    }
    lines.push(...mechanismLines(view.state));
  }
  return lines;
}
function renderZone(snapshot, zone, options = {}) {
  const view = buildZoneView(snapshot, zone.id);
  const islands = list3(view?.islands ?? zone?.islands);
  const lines = [`\u661F\u6D77\u65C5\u884C \xB7 ${oneLine5(zone?.name)}\uFF08${oneLine5(zone?.id)} / ${oneLine5(zone?.code)}\uFF09`];
  lines.push(`\u901A\u7528\u4EA7\u51FA\uFF1A${commonText(zone)}`);
  if (oneLine5(zone?.commonNote)) lines.push(`\u901A\u7528\u8BF4\u660E\uFF1A${oneLine5(zone.commonNote)}`);
  if (oneLine5(zone?.unlockNote)) lines.push(`\u89E3\u9501\u8BF4\u660E\uFF1A${oneLine5(zone.unlockNote)}`);
  lines.push(...rateLines(snapshot, zone));
  lines.push(...conflictLines(snapshot, zone));
  if (options.stateGiven) lines.push("\u63D0\u793A\uFF1Astate \u53EA\u7528\u4E8E\u5C9B\u5C7F\u4EA7\u51FA\u67E5\u8BE2\uFF0C\u9700\u540C\u65F6\u63D0\u4F9B island\u3002");
  lines.push(`\u661F\u5C7F\uFF08${islands.length}\uFF09\uFF1A`);
  for (const island of islands) {
    const unlock = oneLine5(island?.unlockNote);
    lines.push(`- ${oneLine5(island?.no)}. ${oneLine5(island?.name)}\uFF08${oneLine5(island?.id)}\uFF09${unlock ? `\uFF5C${unlock}` : ""}`);
  }
  return lines;
}
function renderOverview2(snapshot) {
  const zones = list3(snapshot?.zones);
  const lines = ["\u661F\u6D77\u65C5\u884C \xB7 \u6982\u89C8", "\u5730\u533A\u4E0E\u4EA7\u51FA\u6458\u8981\uFF1A"];
  for (const zone of zones) {
    lines.push(`- ${oneLine5(zone?.name)}\uFF08${oneLine5(zone?.id)} / ${oneLine5(zone?.code)}\uFF09\uFF1A${list3(zone?.islands).length} \u5EA7\u661F\u5C7F\uFF1B\u901A\u7528\u4EA7\u51FA\uFF1A${commonText(zone)}`);
  }
  lines.push(`\u53EF\u7528\u5206\u533A\uFF1A${SECTIONS3.join(" / ")}`);
  lines.push("\u7528\u6CD5\uFF1A\u7528 section \u67E5\u770B\u89C4\u5219\u5206\u533A\uFF1B\u7528 zone \u67E5\u770B\u5730\u533A\u6458\u8981\uFF1B\u7528 island\uFF08\u53EF\u52A0 zone\u3001state\uFF09\u67E5\u8BE2\u5C9B\u5C7F\u4E09\u6001\u4EA7\u51FA\u6216\u5355\u4E00\u72B6\u6001\u4EA7\u51FA\u3002");
  return lines;
}
function renderSection(snapshot, id) {
  if (id === "checklist") {
    const checklist = snapshot?.guide?.checklist;
    const lines2 = ["\u661F\u6D77\u65C5\u884C \xB7 \u6E05\u5355", "\u6BCF\u65E5\u6E05\u5355\uFF1A"];
    for (const entry of list3(checklist?.daily)) lines2.push(`- ${oneLine5(entry)}`);
    lines2.push("\u6BCF\u6B21\u51FA\u884C\u6E05\u5355\uFF1A");
    for (const entry of list3(checklist?.trip)) lines2.push(`- ${oneLine5(entry)}`);
    return lines2;
  }
  if (id === "sources") {
    const lines2 = ["\u661F\u6D77\u65C5\u884C \xB7 \u6765\u6E90\u4E0E\u7248\u672C"];
    for (const source of list3(snapshot?.sources)) {
      lines2.push(`- ${oneLine5(source?.label)}\uFF5C${oneLine5(source?.url)}\uFF5C${oneLine5(source?.date)}`);
    }
    lines2.push(`\u8BF4\u660E\uFF1A${oneLine5(snapshot?.sourceNote)}`);
    lines2.push(`\u751F\u6210\u65E5\u671F\uFF1A${oneLine5(snapshot?.generatedAt)}`);
    return lines2;
  }
  const section = list3(snapshot?.guide?.sections).find((entry) => entry?.id === id);
  if (!section) return [`\u661F\u6D77\u65C5\u884C \xB7 ${id}`, "\u8BE5\u5206\u533A\u6682\u65E0\u5185\u5BB9\u3002"];
  const lines = [`\u661F\u6D77\u65C5\u884C \xB7 ${oneLine5(section.title)}`];
  if (oneLine5(section.summary)) lines.push(`\u6458\u8981\uFF1A${oneLine5(section.summary)}`);
  if (list3(section.points).length > 0) {
    lines.push("\u8981\u70B9\uFF1A");
    for (const point of list3(section.points)) {
      const measured2 = point?.measured ? "\uFF08\u5B9E\u6D4B\uFF09" : "";
      const source = oneLine5(point?.source);
      lines.push(`- ${oneLine5(point?.text)}${measured2}${source ? `\uFF08\u6765\u6E90\uFF1A${source}\uFF09` : ""}`);
    }
  }
  return lines;
}
function resolveStateId(snapshot, raw) {
  const key = oneLine5(raw);
  const lower = key.toLowerCase();
  if (STATE_IDS.includes(lower)) return lower;
  const states = snapshot?.states;
  for (const id of STATE_IDS) {
    const state = states?.[id];
    if (!state) continue;
    if (oneLine5(state.label) === key || oneLine5(state.fullLabel) === key) return id;
  }
  return null;
}
function unknownSectionLines(raw) {
  return [`\u6CA1\u6709\u627E\u5230\u8FD9\u4E2A\u5206\u533A\u300C${raw}\u300D\uFF0C\u53EF\u7528\uFF1A${SECTIONS3.join(" / ")}`];
}
function zoneUnknownLines(snapshot, raw) {
  return [`\u672A\u77E5\u5730\u533A\u300C${raw}\u300D\uFF0C\u53EF\u7528\u5730\u533A\uFF1A${zoneHint(list3(snapshot?.zones))}`];
}
function islandList(zone) {
  return list3(zone?.islands).map((island) => `${oneLine5(island?.name)}\uFF08${oneLine5(island?.id)}\uFF09`).join(" / ");
}
function allIslandLines(snapshot) {
  return list3(snapshot?.zones).map((zone) => `- ${oneLine5(zone?.name)} ${oneLine5(zone?.code)}\uFF1A${islandList(zone)}`);
}
function candidateLines(snapshot, candidates) {
  const lines = [`\u661F\u5C7F\u300C${oneLine5(candidates[0]?.islandName)}\u300D\u5728\u591A\u4E2A\u5730\u533A\u5B58\u5728\uFF0C\u8BF7\u7528 zone \u6307\u5B9A\u5730\u533A\uFF1A`];
  for (const candidate of candidates) {
    const zone = findZone(snapshot, candidate?.zoneId);
    const label = zone ? `${oneLine5(zone.name)} ${oneLine5(zone.code)}` : oneLine5(candidate?.zoneName);
    lines.push(`- ${label}\uFF1A${oneLine5(candidate?.islandName)}\uFF08${oneLine5(candidate?.islandId)}\uFF09`);
  }
  return lines;
}
function createStarseaTools(deps = {}) {
  const log3 = deps?.log ?? log;
  const store = deps?.store;
  let loadedSnapshot = null;
  async function getSnapshot() {
    if (!store || typeof store.get !== "function") {
      log3.info("tool.starsea.missing", { reason: "no-snapshot" });
      return null;
    }
    let snapshot;
    try {
      snapshot = await store.get();
    } catch (error) {
      log3.error("tool.starsea.failed", { reason: error?.message ?? "unknown" });
      return null;
    }
    if (!snapshot) {
      log3.info("tool.starsea.missing", { reason: "no-snapshot" });
      return null;
    }
    if (snapshot !== loadedSnapshot) {
      loadedSnapshot = snapshot;
      log3.info("tool.starsea.load", {
        version: snapshot?.version ?? null,
        zones: list3(snapshot?.zones).length,
        islands: list3(snapshot?.zones).reduce((sum, zone) => sum + list3(zone?.islands).length, 0)
      });
    }
    return snapshot;
  }
  async function execute(args = {}) {
    const snapshot = await getSnapshot();
    if (!snapshot) return MISSING_TEXT3;
    const sectionRaw = oneLine5(args?.section);
    const zoneRaw = oneLine5(args?.zone);
    const islandRaw = oneLine5(args?.island);
    const stateRaw = oneLine5(args?.state);
    const zones = list3(snapshot?.zones);
    const emit3 = (kind, ok, fields = {}) => {
      log3.info("tool.starsea.query", {
        section: sectionRaw || null,
        zone: zoneRaw || null,
        island: islandRaw || null,
        state: stateRaw || null,
        kind,
        ok,
        zoneId: fields.zoneId ?? null,
        islandId: fields.islandId ?? null,
        stateId: fields.stateId ?? null,
        error: fields.error ?? null,
        unknown: fields.unknown ?? null,
        candidates: fields.candidates ?? null
      });
    };
    if (sectionRaw && sectionRaw !== "islands") {
      if (!NON_ISLAND_SECTIONS.includes(sectionRaw)) {
        emit3("section-unknown", false, { error: "section", unknown: sectionRaw });
        return finish3(unknownSectionLines(sectionRaw));
      }
      emit3("section", true);
      return finish3(renderSection(snapshot, sectionRaw));
    }
    const queryPath = sectionRaw === "islands" || zoneRaw !== "" || islandRaw !== "" || stateRaw !== "";
    if (queryPath) {
      let zone = null;
      if (zoneRaw) {
        zone = findZone(snapshot, zoneRaw);
        if (!zone) {
          emit3("zone-unknown", false, { error: "zone", unknown: zoneRaw });
          return finish3(zoneUnknownLines(snapshot, zoneRaw));
        }
      }
      if (islandRaw) {
        const found = findIsland(snapshot, islandRaw, zone ? { zoneId: zone.id } : {});
        if (!found) {
          const lines = [`\u6CA1\u6709\u627E\u5230\u661F\u5C7F\u300C${islandRaw}\u300D\uFF0C\u53EF\u7528\u661F\u5C7F${zone ? `\uFF08${oneLine5(zone.name)} ${oneLine5(zone.code)}\uFF09` : "\uFF1A"}`];
          if (zone) {
            lines[0] = `\u6CA1\u6709\u627E\u5230\u661F\u5C7F\u300C${islandRaw}\u300D\uFF0C\u53EF\u7528\u661F\u5C7F\uFF08${oneLine5(zone.name)} ${oneLine5(zone.code)}\uFF09\uFF1A${islandList(zone)}`;
          } else {
            lines.push(...allIslandLines(snapshot));
          }
          emit3("island-not-found", false, {
            zoneId: zone?.id ?? null,
            error: "island-not-found",
            unknown: islandRaw
          });
          return finish3(lines);
        }
        if ("candidates" in found) {
          const candidates = list3(found.candidates);
          emit3("island-candidates", false, {
            error: "ambiguous-island",
            unknown: islandRaw,
            candidates: candidates.map((candidate) => `${candidate.zoneId}/${candidate.islandId}`).join(",")
          });
          return finish3(candidateLines(snapshot, candidates));
        }
        let stateId = null;
        if (stateRaw) {
          stateId = resolveStateId(snapshot, stateRaw);
          if (!stateId) {
            emit3("island-state", false, {
              zoneId: found.zone.id,
              islandId: found.island.id,
              error: "state",
              unknown: stateRaw
            });
            return finish3([`\u672A\u77E5\u72B6\u6001\u300C${stateRaw}\u300D\uFF0C\u53EF\u7528\u72B6\u6001\uFF1A${STATE_IDS.join(" / ")}`]);
          }
        }
        const base = defaultSelection(snapshot) ?? { zoneId: found.zone.id, islandId: found.island.id, stateId: "normal" };
        const selection = nextSelection(
          snapshot,
          { ...base, zoneId: found.zone.id, islandId: found.island.id },
          { zoneId: found.zone.id, islandId: found.island.id, ...stateId ? { stateId } : {} }
        );
        const zoneId = selection?.zoneId ?? found.zone.id;
        const islandId = selection?.islandId ?? found.island.id;
        if (stateId) {
          const view = buildIslandView(snapshot, { zoneId, islandId, stateId });
          if (!view) return MISSING_TEXT3;
          emit3("island-state", true, { zoneId: view.zone.id, islandId: view.island.id, stateId: view.stateId });
          return finish3(renderIslandState(snapshot, view));
        }
        const three = buildThreeStateView(snapshot, { zoneId, islandId });
        if (!three) return MISSING_TEXT3;
        emit3("island-three", true, { zoneId: three.zone.id, islandId: three.island.id });
        return finish3(renderThreeState(snapshot, three));
      }
      if (zone) {
        const stateId = stateRaw ? resolveStateId(snapshot, stateRaw) : null;
        emit3("zone", true, { zoneId: zone.id, stateId });
        return finish3(renderZone(snapshot, zone, { stateGiven: stateRaw !== "" }));
      }
      if (stateRaw) {
        emit3("state-needs-island", false, { error: "island-required" });
        return finish3(["state \u53EA\u7528\u4E8E\u5C9B\u5C7F\u4EA7\u51FA\u67E5\u8BE2\uFF0C\u8BF7\u540C\u65F6\u63D0\u4F9B island\uFF08\u661F\u5C7F\u540D\u79F0\u6216 id\uFF09\u3002"]);
      }
    }
    emit3("overview", true);
    return finish3(renderOverview2(snapshot));
  }
  return [
    {
      name: "planet_starsea_guide",
      description: "\u67E5\u8BE2\u300A\u661F\u5E03\u8C37\u5730\u300B\u661F\u6D77\u65C5\u884C\u7684\u89C4\u5219\u3001\u5206\u533A\u8BF4\u660E\u3001\u5730\u533A\u6458\u8981\u4E0E\u661F\u5C7F\u4E09\u6001\u4EA7\u51FA\uFF08\u661F\u6D77\u65C5\u884C\u653B\u7565\uFF1B\u5177\u4F53\u7269\u54C1\u8D44\u6599\u8BF7\u7528 planet_codex_search / planet_codex_entry \u67E5\u56FE\u9274\uFF09\u3002",
      parameters: {
        type: "object",
        properties: {
          section: {
            type: "string",
            enum: SECTIONS3,
            description: "\u8981\u67E5\u770B\u7684\u5206\u533A\uFF1Aunlock/states/vitality/drift/companions/gates/checklist/islands/sources\u3002"
          },
          zone: {
            type: "string",
            description: "\u5730\u533A\u540D\u79F0\u3001id \u6216\u4EE3\u7801\uFF1A\u5854\u6CD5 t31/T31\u3001\u79BE\u590F h83/H83\u3001\u6C90\u96EA\u5B63 h84/H84\u3002"
          },
          island: {
            type: "string",
            description: "\u661F\u5C7F\u540D\u79F0\u6216 id\uFF1B\u53EF\u4E0E zone \u642D\u914D\u9650\u5B9A\u5730\u533A\u3002"
          },
          state: {
            type: "string",
            enum: ["normal", "rich", "bounty"],
            description: "\u5C9B\u5C7F\u72B6\u6001\uFF1Anormal \u666E\u901A\u3001rich \u4E30\u5BCC\u3001bounty \u4E30\u9976\uFF1B\u9700\u4E0E island \u4E00\u8D77\u4F7F\u7528\u3002"
          }
        },
        additionalProperties: false
      },
      output: {
        schema: { type: "string" },
        render: (_args, value) => [{ type: "text", text: String(value) }]
      },
      execute
    }
  ];
}
function registerStarseaTools(ctx, deps = {}) {
  const tools = createStarseaTools(deps);
  const disposers = tools.map((tool) => ctx.tools.register(tool));
  const log3 = deps?.log ?? log;
  log3.info("starsea.tools.registered", {
    count: tools.length,
    names: tools.map((tool) => tool.name).join(",")
  });
  return () => {
    for (const dispose of disposers.reverse()) dispose();
  };
}

// src/host/online-source.js
var ONLINE_SOURCE_LABEL = "\u661F\u5E03\u7EC8\u7AEF\uFF08xbgdtool.com\uFF09";
var API_BASE_PATH2 = "/9QOGpLQP5SxypD4W";
var BLUEPRINT_NOT_FOUND_TEXT = "\u84DD\u56FE\u7F16\u53F7\u4E0D\u5BF9";
var PATHS = Object.freeze({
  boot: "/v1/boot",
  market: "/v1/market",
  marketTops: "/v1/market/tops",
  shops: "/v1/shops",
  consign: "/v1/consign",
  blueprints: "/v1/blueprints",
  blueprint: "/v1/blueprint",
  pbp: "/v1/pbp",
  planet: "/v1/planet"
});
var ERROR_MESSAGES = Object.freeze({
  timeout: () => "\u4E0A\u6E38\u8BF7\u6C42\u8D85\u65F6",
  network: () => "\u65E0\u6CD5\u8FDE\u63A5\u4E0A\u6E38\u670D\u52A1",
  upstream: (status) => `\u4E0A\u6E38\u8FD4\u56DE\u5F02\u5E38\u72B6\u6001\uFF08HTTP ${status ?? "\u672A\u77E5"}\uFF09`,
  malformed: () => "\u4E0A\u6E38\u54CD\u5E94\u683C\u5F0F\u5F02\u5E38"
});
var OnlineSourceError = class extends Error {
  /**
   * @param {string} message
   * @param {{ kind?: 'timeout' | 'network' | 'upstream' | 'malformed', status?: number, op?: string }} [details]
   */
  constructor(message, { kind, status, op } = {}) {
    super(message);
    this.name = "OnlineSourceError";
    this.kind = kind;
    if (status !== void 0) this.status = status;
    if (op !== void 0) this.op = op;
  }
};
function isPlainObject2(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function bad() {
  throw new Error("malformed");
}
function requireString(value) {
  if (typeof value !== "string") bad();
  return value;
}
function optionalString(value) {
  if (value === null || value === void 0) return null;
  if (typeof value !== "string") bad();
  return value;
}
function optionalNumber2(value) {
  if (value === null || value === void 0) return null;
  if (typeof value !== "number" || !Number.isFinite(value)) bad();
  return value;
}
function toIsoSeconds(value) {
  if (value === null || value === void 0) return null;
  if (typeof value !== "number" || !Number.isFinite(value)) bad();
  const date = new Date(value * 1e3);
  if (Number.isNaN(date.getTime())) bad();
  return date.toISOString();
}
function isBlueprintMissing(status, text) {
  return status === 404 || status === 400 && text.includes(BLUEPRINT_NOT_FOUND_TEXT);
}
function normalizeBoot(data) {
  if (!isPlainObject2(data)) bad();
  const { config, summary } = data;
  if (!isPlainObject2(config) || !isPlainObject2(summary)) bad();
  if (!isPlainObject2(config.market)) bad();
  if (typeof config.day !== "number" || !Number.isFinite(config.day)) bad();
  if (typeof config.market.note !== "string") bad();
  if (!Array.isArray(config.market.crops) || !config.market.crops.every((crop) => typeof crop === "string")) {
    bad();
  }
  if (typeof summary.n !== "number" || !Number.isFinite(summary.n)) bad();
  return {
    gameDay: String(config.day),
    crops: config.market.crops.slice(),
    cropNote: config.market.note,
    activePlanets: summary.n,
    marketSummary: normalizeCropSummary(summary.m),
    shopCounts: normalizeItemCounts(summary.s),
    seedCounts: normalizeItemCounts(summary.e),
    consignCounts: normalizeConsignCounts(summary.c),
    specialCounts: normalizeItemCounts(summary.f)
  };
}
function normalizeCropSummary(value) {
  if (value === void 0 || value === null) return {};
  if (!isPlainObject2(value)) bad();
  const output = {};
  for (const [crop, row2] of Object.entries(value)) {
    if (crop.trim() === "" || !Array.isArray(row2) || row2.length < 2) bad();
    output[crop] = {
      price: optionalNumber2(row2[0]),
      planetCount: requireNumber(row2[1]),
      quoteCount: row2.length > 2 ? requireNumber(row2[2]) : 0
    };
  }
  return output;
}
function normalizeItemCounts(value) {
  if (value === void 0 || value === null) return [];
  if (!Array.isArray(value) || value.length % 2 !== 0) bad();
  const output = [];
  for (let index = 0; index < value.length; index += 2) {
    output.push({
      onlineItemId: requireNumber(value[index]),
      count: requireNumber(value[index + 1])
    });
  }
  return output;
}
function normalizeConsignCounts(value) {
  if (value === void 0 || value === null) return [];
  if (!Array.isArray(value) || value.length % 3 !== 0) bad();
  const output = [];
  for (let index = 0; index < value.length; index += 3) {
    output.push({
      onlineItemId: requireNumber(value[index]),
      planetCount: requireNumber(value[index + 1]),
      minPrice: requireNumber(value[index + 2])
    });
  }
  return output;
}
function buildPath(path, params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === void 0 || value === null) continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}
function normalizeMarket(data) {
  if (!isPlainObject2(data)) bad();
  const crop = requireString(data.crop);
  if (!Array.isArray(data.l)) bad();
  const quotes = data.l.map((row2) => {
    if (!Array.isArray(row2)) bad();
    return {
      code: requireString(row2[0]),
      price: optionalNumber2(row2[1]),
      updatedAt: toIsoSeconds(row2[2]),
      source: optionalString(row2[3])
    };
  });
  return { crop, quotes };
}
function normalizeMarketTops(data) {
  if (!isPlainObject2(data) || !isPlainObject2(data.codes)) bad();
  const entries = [];
  for (const [crop, codes] of Object.entries(data.codes)) {
    if (!Array.isArray(codes) || !codes.every((code) => typeof code === "string")) bad();
    entries.push([crop, codes.slice()]);
  }
  return Object.fromEntries(entries);
}
function requireNumber(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) bad();
  return value;
}
function findLastString(row2, start) {
  for (let index = row2.length - 1; index >= start; index -= 1) {
    if (typeof row2[index] === "string") return row2[index];
  }
  return null;
}
function normalizeShops(data) {
  if (!isPlainObject2(data) || !Array.isArray(data.l)) bad();
  return data.l.map((row2) => {
    if (!Array.isArray(row2)) bad();
    const code = requireString(row2[0]);
    if (!Array.isArray(row2[1])) bad();
    let seeds = [];
    if (row2[2] !== void 0 && row2[2] !== null) {
      if (!Array.isArray(row2[2])) bad();
      seeds = row2[2].filter(Number.isFinite);
    }
    const shelves = row2[1].filter(Number.isFinite);
    return {
      code,
      updatedAt: toIsoSeconds(row2[3]),
      source: findLastString(row2, 5),
      galaxy: optionalNumber2(row2[4]),
      shelves,
      seeds
    };
  });
}
function resolveImage(value, apiBase) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed === "") return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("//")) return `https:${trimmed}`;
  return `${apiBase}${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
}
function blueprintIdOf(raw, fallbackId) {
  if (typeof raw.id === "string" && raw.id !== "") return raw.id;
  if (typeof raw.id === "number" && Number.isFinite(raw.id)) return String(raw.id);
  if (fallbackId !== void 0 && fallbackId !== null && fallbackId !== "") return String(fallbackId);
  bad();
}
function normalizeBlueprintItem(raw, fallbackId, apiBase) {
  if (!isPlainObject2(raw)) bad();
  const id = blueprintIdOf(raw, fallbackId);
  if (raw.title !== void 0 && raw.title !== null && typeof raw.title !== "string") bad();
  if (raw.author !== void 0 && raw.author !== null && typeof raw.author !== "string") bad();
  if (raw.desc !== void 0 && raw.desc !== null && typeof raw.desc !== "string") bad();
  let tags = [];
  if (raw.tags !== void 0 && raw.tags !== null) {
    if (!Array.isArray(raw.tags)) bad();
    tags = raw.tags.filter((tag) => typeof tag === "string");
  }
  return {
    id,
    title: typeof raw.title === "string" ? raw.title : "",
    author: typeof raw.author === "string" ? raw.author : "",
    tags,
    summary: typeof raw.desc === "string" ? raw.desc : "",
    thumbnailUrl: resolveImage(raw.thumb, apiBase) ?? resolveImage(raw.img, apiBase),
    stats: {
      views: optionalNumber2(raw.views),
      likes: optionalNumber2(raw.likes),
      copies: optionalNumber2(raw.copies)
    },
    createdAt: toIsoSeconds(raw.created),
    code: optionalString(raw.code)
  };
}
function normalizeBlueprints(data, apiBase) {
  if (!isPlainObject2(data) || !Array.isArray(data.l)) bad();
  return {
    items: data.l.map((raw) => normalizeBlueprintItem(raw, void 0, apiBase)),
    page: requireNumber(data.page),
    totalPages: requireNumber(data.pages),
    total: requireNumber(data.total)
  };
}
function normalizeBlueprintDetail(data, requestedId, apiBase) {
  let value = data;
  if (Array.isArray(value)) {
    if (value.length === 0) return null;
    value = value[0];
  }
  if (value === null || value === void 0) return null;
  if (!isPlainObject2(value)) bad();
  if (value.found === false) return null;
  if (Object.keys(value).length === 0) return null;
  const item = normalizeBlueprintItem(value, requestedId, apiBase);
  let codes = [];
  if (Array.isArray(value.codes)) {
    codes = value.codes.filter((entry) => typeof entry === "string");
  }
  if (codes.length === 0 && typeof value.code === "string" && value.code !== "") codes = [value.code];
  const code = typeof value.code === "string" && value.code !== "" ? value.code : codes[0] ?? null;
  const description = typeof value.description === "string" ? value.description : item.summary;
  return { ...item, code, description, codes };
}
function optionalArray(value) {
  if (value === void 0 || value === null) return [];
  if (!Array.isArray(value)) bad();
  return value;
}
function optionalStringArray(value) {
  if (value === void 0 || value === null) return [];
  if (!Array.isArray(value)) bad();
  return value.filter((entry) => typeof entry === "string");
}
function readOnlineItemId(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (Array.isArray(value)) {
    if (value.length === 0) bad();
    return readOnlineItemId(value[0]);
  }
  if (isPlainObject2(value)) {
    for (const key of ["onlineItemId", "itemId", "id", "item"]) {
      if (value[key] !== void 0 && value[key] !== null) return readOnlineItemId(value[key]);
    }
  }
  bad();
}
function readFlags(values) {
  const flags = [];
  for (const value of values) {
    if (typeof value === "string") flags.push(value);
  }
  return flags;
}
function normalizePlanet(data, requestedCode) {
  if (!isPlainObject2(data)) bad();
  if (data.found === false) {
    const code2 = typeof data.code === "string" && data.code !== "" ? data.code : requestedCode;
    return { code: code2, found: false };
  }
  if (data.found !== true) bad();
  const code = requireString(data.code);
  let isPublic;
  if (typeof data.pub === "boolean") isPublic = data.pub;
  else if (data.pub === 0 || data.pub === 1) isPublic = data.pub === 1;
  else bad();
  const updatedAt = toIsoSeconds(data.updated);
  const galaxyId = optionalString(data.galaxy);
  const spec = optionalString(data.spec);
  const source = optionalString(data.src);
  let prices = [];
  if (data.prices !== void 0 && data.prices !== null) {
    if (!isPlainObject2(data.prices)) bad();
    prices = Object.entries(data.prices).map(([crop, price]) => ({
      crop,
      price: optionalNumber2(price),
      updatedAt,
      source
    }));
  }
  const shelves = optionalArray(data.shop).map((entry) => ({
    onlineItemId: readOnlineItemId(entry)
  }));
  const seeds = optionalArray(data.seeds).map((entry) => ({
    onlineItemId: readOnlineItemId(entry)
  }));
  const consign = optionalArray(data.consign).map((entry) => {
    if (Array.isArray(entry)) {
      return {
        onlineItemId: readOnlineItemId(entry),
        price: optionalNumber2(entry[1]),
        flags: readFlags(entry.slice(3))
      };
    }
    if (isPlainObject2(entry)) {
      return {
        onlineItemId: readOnlineItemId(entry),
        price: optionalNumber2(entry.price),
        flags: optionalStringArray(entry.flags)
      };
    }
    bad();
  });
  return {
    code,
    found: true,
    public: isPublic,
    spec,
    updatedAt,
    galaxyId,
    prices,
    shelves,
    seeds,
    consign,
    consignAt: toIsoSeconds(data.consignAt),
    sources: optionalStringArray(data.sources),
    source
  };
}
function normalizeConsign(data, targetItemId) {
  if (!isPlainObject2(data) || !Array.isArray(data.l)) bad();
  const rows = data.l.map((row2) => {
    if (!Array.isArray(row2)) bad();
    const code = requireString(row2[0]);
    if (!Array.isArray(row2[1])) bad();
    const entries = row2[1].map((entry) => {
      if (!Array.isArray(entry)) bad();
      return {
        onlineItemId: requireNumber(entry[0]),
        count: optionalNumber2(entry[1]),
        price: optionalNumber2(entry[2]),
        note: optionalString(entry[3]),
        sold: optionalNumber2(entry[4]),
        flags: readFlags(entry.slice(5))
      };
    });
    const ts = optionalNumber2(row2[2]);
    const source = typeof row2[3] === "string" ? row2[3] : findLastString(row2, 4);
    const target = entries.find((entry) => entry.onlineItemId === targetItemId);
    return {
      ts,
      result: {
        code,
        updatedAt: toIsoSeconds(ts),
        source,
        price: target ? target.price : null,
        entries
      }
    };
  });
  rows.sort((left, right) => {
    if (left.ts === null) return right.ts === null ? 0 : 1;
    if (right.ts === null) return -1;
    return right.ts - left.ts;
  });
  return rows.map((row2) => row2.result);
}
function createOnlineSource({
  fetchImpl = globalThis.fetch,
  now = () => /* @__PURE__ */ new Date(),
  timeoutMs = 1e4,
  baseUrl = "https://xbgdtool.com",
  log: log3 = log
} = {}) {
  const origin = String(baseUrl).replace(/\/+$/, "");
  const apiBase = `${origin}${API_BASE_PATH2}`;
  function readNow() {
    const current = now();
    const value = current instanceof Date ? current.getTime() : Number(current);
    return Number.isFinite(value) ? value : 0;
  }
  function elapsedMs(started) {
    return Math.max(0, readNow() - started);
  }
  function logSuccess(op, status, started) {
    log3?.info?.("online.source.request", {
      op,
      status: status ?? null,
      ms: elapsedMs(started)
    });
  }
  function logFailure(op, kind, status, started) {
    log3?.warn?.("online.source.error", {
      op,
      kind,
      status: status ?? null,
      ms: elapsedMs(started)
    });
  }
  function fail(op, kind, status, started) {
    logFailure(op, kind, status, started);
    return new OnlineSourceError(ERROR_MESSAGES[kind](status), {
      kind,
      op,
      ...typeof status === "number" ? { status } : {}
    });
  }
  async function readText(response) {
    if (response && typeof response.text === "function") return await response.text();
    if (response && typeof response.json === "function") {
      const data = await response.json();
      return data === void 0 ? null : JSON.stringify(data);
    }
    return null;
  }
  async function perform(op, path, { missing, allowEmpty = false } = {}) {
    const started = readNow();
    const controller = new AbortController();
    let timedOut = false;
    let timer;
    try {
      const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => {
          timedOut = true;
          controller.abort();
          reject(new OnlineSourceError(ERROR_MESSAGES.timeout(), { kind: "timeout", op }));
        }, timeoutMs);
      });
      let fetchPromise;
      try {
        fetchPromise = Promise.resolve(
          fetchImpl(apiBase + path, {
            method: "GET",
            credentials: "omit",
            signal: controller.signal
          })
        );
      } catch (error) {
        fetchPromise = Promise.reject(error);
      }
      let response;
      try {
        response = await Promise.race([fetchPromise, timeoutPromise]);
      } catch (error) {
        if (timedOut || error?.name === "AbortError" || error?.kind === "timeout") {
          throw fail(op, "timeout", null, started);
        }
        throw fail(op, "network", null, started);
      }
      const status = typeof response?.status === "number" ? response.status : null;
      const ok = status !== null ? status >= 200 && status < 300 : response?.ok === true;
      let text;
      try {
        text = await Promise.race([readText(response), timeoutPromise]);
      } catch (error) {
        if (timedOut || error?.name === "AbortError" || error?.kind === "timeout") {
          throw fail(op, "timeout", null, started);
        }
        throw fail(op, "network", status, started);
      }
      if (timedOut) throw fail(op, "timeout", null, started);
      if (!ok) {
        if (typeof missing === "function" && status !== null && missing(status, text ?? "")) {
          logFailure(op, "upstream", status, started);
          return { outcome: "missing", status, started };
        }
        throw fail(op, "upstream", status, started);
      }
      if (typeof text !== "string") throw fail(op, "malformed", status, started);
      if (text.trim() === "") {
        if (allowEmpty) return { outcome: "empty", status, started };
        throw fail(op, "malformed", status, started);
      }
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        throw fail(op, "malformed", status, started);
      }
      return { outcome: "ok", data, status, started };
    } finally {
      clearTimeout(timer);
    }
  }
  function finish4(op, status, started, normalize6) {
    let result;
    try {
      result = normalize6();
    } catch {
      throw fail(op, "malformed", status, started);
    }
    logSuccess(op, status, started);
    return result;
  }
  async function fetchBoot() {
    const op = "boot";
    const res = await perform(op, PATHS.boot);
    return finish4(op, res.status, res.started, () => normalizeBoot(res.data));
  }
  async function fetchMarket(crop) {
    const op = "market";
    if (typeof crop !== "string" || crop.trim() === "") {
      throw new OnlineSourceError("\u65E0\u6548\u7684\u4F5C\u7269\u540D\u79F0", { kind: "malformed", op });
    }
    const res = await perform(op, buildPath(PATHS.market, { crop }));
    return finish4(op, res.status, res.started, () => normalizeMarket(res.data));
  }
  async function fetchMarketTops() {
    const op = "marketTops";
    const res = await perform(op, PATHS.marketTops);
    return finish4(op, res.status, res.started, () => normalizeMarketTops(res.data));
  }
  function normalizeItemId(value, op) {
    let numeric3 = NaN;
    if (typeof value === "number") numeric3 = value;
    else if (typeof value === "string" && /^\d+$/.test(value)) numeric3 = Number(value);
    if (!Number.isFinite(numeric3)) {
      throw new OnlineSourceError("\u65E0\u6548\u7684\u7269\u54C1 id", { kind: "malformed", op });
    }
    return numeric3;
  }
  async function fetchShops(onlineItemId) {
    const op = "shops";
    const item = normalizeItemId(onlineItemId, op);
    const res = await perform(op, buildPath(PATHS.shops, { item }));
    return finish4(op, res.status, res.started, () => normalizeShops(res.data));
  }
  async function fetchShopList({ page = 1, limit = 18 } = {}) {
    const op = "shops";
    const res = await perform(op, buildPath(PATHS.shops, { n: limit, page }));
    return finish4(op, res.status, res.started, () => normalizeShops(res.data));
  }
  async function fetchConsign(onlineItemId) {
    const op = "consign";
    const item = normalizeItemId(onlineItemId, op);
    const res = await perform(op, buildPath(PATHS.consign, { item, sort: "new" }));
    return finish4(op, res.status, res.started, () => normalizeConsign(res.data, item));
  }
  function normalizeBlueprintId2(value, op) {
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
    if (typeof value === "string" && value.trim() !== "") return value;
    throw new OnlineSourceError("\u65E0\u6548\u7684\u84DD\u56FE\u7F16\u53F7", { kind: "malformed", op });
  }
  async function fetchBlueprints({ query = "", page = 1 } = {}) {
    const op = "blueprints";
    const res = await perform(op, buildPath(PATHS.blueprints, { q: query, page }));
    return finish4(op, res.status, res.started, () => normalizeBlueprints(res.data, apiBase));
  }
  async function fetchBlueprint(id) {
    const op = "blueprint";
    const blueprintId = normalizeBlueprintId2(id, op);
    const options = { missing: isBlueprintMissing, allowEmpty: true };
    const pbp = await perform(op, buildPath(PATHS.pbp, { id: blueprintId }), options);
    if (pbp.outcome === "empty") {
      logSuccess(op, pbp.status, pbp.started);
      return null;
    }
    if (pbp.outcome !== "missing") {
      return finish4(
        op,
        pbp.status,
        pbp.started,
        () => normalizeBlueprintDetail(pbp.data, blueprintId, apiBase)
      );
    }
    const fallback = await perform(
      op,
      buildPath(PATHS.blueprint, { id: blueprintId }),
      options
    );
    if (fallback.outcome === "missing") return null;
    if (fallback.outcome === "empty") {
      logSuccess(op, fallback.status, fallback.started);
      return null;
    }
    return finish4(
      op,
      fallback.status,
      fallback.started,
      () => normalizeBlueprintDetail(fallback.data, blueprintId, apiBase)
    );
  }
  async function fetchPlanet(code) {
    const op = "planet";
    if (typeof code !== "string" || code.trim() === "") {
      throw new OnlineSourceError("\u65E0\u6548\u7684\u661F\u7403\u7801", { kind: "malformed", op });
    }
    const res = await perform(op, buildPath(PATHS.planet, { code }), {
      missing: (status) => status === 404
    });
    if (res.outcome === "missing") {
      return { code, found: false };
    }
    return finish4(op, res.status, res.started, () => normalizePlanet(res.data, code));
  }
  return {
    fetchBoot,
    fetchMarket,
    fetchMarketTops,
    fetchShops,
    fetchShopList,
    fetchConsign,
    fetchBlueprints,
    fetchBlueprint,
    fetchPlanet
  };
}

// src/host/online-item-map.js
var online_item_map_exports = {};
__export(online_item_map_exports, {
  ONLINE_MAP_CANDIDATES: () => ONLINE_MAP_CANDIDATES,
  createOnlineItemMap: () => createOnlineItemMap,
  mappingMeta: () => mappingMeta,
  toCatalogItem: () => toCatalogItem,
  toOnlineId: () => toOnlineId,
  toOnlineName: () => toOnlineName
});
import { readFileSync as readFileSync2 } from "node:fs";
import { fileURLToPath as fileURLToPath9 } from "node:url";
var ONLINE_MAP_CANDIDATES = [
  "../../data/online-item-map.json",
  "../data/online-item-map.json"
].map((relative2) => fileURLToPath9(new URL(relative2, import.meta.url)));
var EMPTY_COUNTS = () => ({ matched: 0, unmatched: 0, ambiguous: 0 });
var EMPTY_META = () => ({
  generatedAt: null,
  snapshotAt: null,
  source: null,
  counts: EMPTY_COUNTS()
});
function isPlainObject3(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function validatePayload(payload) {
  if (!isPlainObject3(payload)) return "invalid-structure: payload is not an object";
  if (payload.version !== 1) return "invalid-structure: unsupported version";
  if (!isPlainObject3(payload.items)) return "invalid-structure: items is not an object";
  if (!isPlainObject3(payload.reverse)) return "invalid-structure: reverse is not an object";
  if (payload.names !== void 0 && payload.names !== null && !isPlainObject3(payload.names)) {
    return "invalid-structure: names is not an object";
  }
  return null;
}
function createOnlineItemMap({ filePath, log: log3 = log } = {}) {
  const paths = filePath ? [filePath instanceof URL ? fileURLToPath9(filePath) : String(filePath)] : ONLINE_MAP_CANDIDATES;
  let attempted = false;
  let items = null;
  let reverse = null;
  let names = null;
  let meta = EMPTY_META();
  function fail(reason) {
    log3.warn("online.map.load.fail", { reason });
  }
  function ensureLoaded() {
    if (attempted) return;
    attempted = true;
    let reason = "missing";
    for (const path of paths) {
      let text;
      try {
        text = readFileSync2(path, "utf8");
      } catch (error) {
        if (error?.code === "ENOENT") continue;
        reason = `read-failed: ${error?.message ?? error}`;
        break;
      }
      let payload;
      try {
        payload = JSON.parse(text);
      } catch (error) {
        reason = `invalid-json: ${error?.message ?? error}`;
        break;
      }
      const problem = validatePayload(payload);
      if (problem) {
        reason = problem;
        break;
      }
      const nextItems = /* @__PURE__ */ new Map();
      for (const [catalogId, onlineId] of Object.entries(payload.items)) {
        if (typeof onlineId === "number" && Number.isFinite(onlineId)) {
          nextItems.set(catalogId, onlineId);
        }
      }
      const nextReverse = /* @__PURE__ */ new Map();
      for (const [onlineId, catalogId] of Object.entries(payload.reverse)) {
        if (typeof catalogId === "string" && catalogId !== "") nextReverse.set(onlineId, catalogId);
      }
      const nextNames = /* @__PURE__ */ new Map();
      if (isPlainObject3(payload.names)) {
        for (const [onlineId, title] of Object.entries(payload.names)) {
          if (typeof title === "string" && title.trim() !== "") nextNames.set(onlineId, title);
        }
      }
      const counts = isPlainObject3(payload.counts) ? payload.counts : {};
      items = nextItems;
      reverse = nextReverse;
      names = nextNames;
      meta = {
        generatedAt: typeof payload.generatedAt === "string" ? payload.generatedAt : null,
        snapshotAt: typeof payload.snapshotAt === "string" ? payload.snapshotAt : null,
        source: typeof payload.source === "string" ? payload.source : null,
        counts: {
          matched: Number.isFinite(counts.matched) ? counts.matched : 0,
          unmatched: Number.isFinite(counts.unmatched) ? counts.unmatched : 0,
          ambiguous: Number.isFinite(counts.ambiguous) ? counts.ambiguous : 0
        }
      };
      log3.info("online.map.load", {
        entries: nextItems.size,
        reverseEntries: nextReverse.size,
        generatedAt: meta.generatedAt
      });
      return;
    }
    fail(reason);
  }
  return {
    /** @param {unknown} catalogId @returns {number | null} */
    toOnlineId(catalogId) {
      ensureLoaded();
      if (!items || typeof catalogId !== "string") return null;
      const value = items.get(catalogId);
      return typeof value === "number" ? value : null;
    },
    /** @param {unknown} onlineId @returns {string | null} */
    toCatalogItem(onlineId) {
      ensureLoaded();
      if (!reverse || onlineId === null || onlineId === void 0) return null;
      const value = reverse.get(String(onlineId));
      return typeof value === "string" ? value : null;
    },
    /** @param {unknown} onlineId @returns {string | null} */
    toOnlineName(onlineId) {
      ensureLoaded();
      if (!names || onlineId === null || onlineId === void 0) return null;
      const value = names.get(String(onlineId));
      return typeof value === "string" ? value : null;
    },
    /** @returns {{generatedAt: string|null, snapshotAt: string|null, source: string|null, counts: {matched:number, unmatched:number, ambiguous:number}}} */
    mappingMeta() {
      ensureLoaded();
      return {
        generatedAt: meta.generatedAt,
        snapshotAt: meta.snapshotAt,
        source: meta.source,
        counts: { ...meta.counts }
      };
    }
  };
}
var defaultMap = createOnlineItemMap();
function toOnlineId(catalogId) {
  return defaultMap.toOnlineId(catalogId);
}
function toCatalogItem(onlineId) {
  return defaultMap.toCatalogItem(onlineId);
}
function toOnlineName(onlineId) {
  return defaultMap.toOnlineName(onlineId);
}
function mappingMeta() {
  return defaultMap.mappingMeta();
}

// src/host/online-gateway.js
var DEFAULT_TTL_MS2 = 45e3;
var DEFAULT_MAX_CONCURRENT2 = 4;
var REGION2 = "cn";
var SHOP_PAGE_SIZE = 18;
var HOT_ITEMS_LIMIT = 12;
var SOURCE_ERROR_MESSAGES = Object.freeze({
  timeout: "\u661F\u5E03\u7EC8\u7AEF\u54CD\u5E94\u8D85\u65F6\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5",
  network: "\u65E0\u6CD5\u8FDE\u63A5\u661F\u5E03\u7EC8\u7AEF\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5",
  upstream: "\u661F\u5E03\u7EC8\u7AEF\u670D\u52A1\u6682\u65F6\u4E0D\u53EF\u7528\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5",
  malformed: "\u661F\u5E03\u7EC8\u7AEF\u8FD4\u56DE\u7684\u6570\u636E\u683C\u5F0F\u5F02\u5E38\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5"
});
var DEFAULT_ERROR_MESSAGES2 = Object.freeze({
  invalid: "\u8BF7\u6C42\u53C2\u6570\u4E0D\u6B63\u786E",
  "not-mapped": "\u8BE5\u7269\u54C1\u6682\u65E0\u8054\u673A\u6570\u636E",
  "not-found": "\u6CA1\u6709\u627E\u5230\u5BF9\u5E94\u6570\u636E",
  unavailable: "\u8054\u673A\u6570\u636E\u6682\u65F6\u4E0D\u53EF\u7528\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5",
  server: "\u8054\u673A\u6570\u636E\u670D\u52A1\u5185\u90E8\u9519\u8BEF"
});
var TOP_FAILED_WARNING = "\u661F\u6D77\u83DC\u5E02\u7F6E\u9876\u661F\u7A7A\u7801\u6682\u65F6\u4E0D\u53EF\u7528\uFF0C\u5DF2\u4EC5\u8FD4\u56DE\u62A5\u4EF7";
var TOP_MISSING_WARNING = "\u661F\u6D77\u83DC\u5E02\u6682\u672A\u63D0\u4F9B\u8BE5\u4F5C\u7269\u7684\u7F6E\u9876\u661F\u7A7A\u7801";
var OnlineError = class extends Error {
  /**
   * @param {'invalid' | 'not-mapped' | 'not-found' | 'unavailable' | 'server'} kind
   * @param {string} [message]
   */
  constructor(kind, message) {
    const text = typeof message === "string" && message !== "" ? message : DEFAULT_ERROR_MESSAGES2[kind] ?? DEFAULT_ERROR_MESSAGES2.server;
    super(text);
    this.name = "OnlineError";
    this.kind = kind;
  }
};
function classifyError(error) {
  if (error instanceof OnlineError) return error;
  const sourceKind = error?.kind;
  if (error instanceof OnlineSourceError || error?.name === "OnlineSourceError" || typeof sourceKind === "string" && Object.prototype.hasOwnProperty.call(SOURCE_ERROR_MESSAGES, sourceKind)) {
    return new OnlineError(
      "unavailable",
      SOURCE_ERROR_MESSAGES[sourceKind] ?? DEFAULT_ERROR_MESSAGES2.unavailable
    );
  }
  return new OnlineError("server", DEFAULT_ERROR_MESSAGES2.server);
}
function readRefresh(options) {
  if (typeof options === "boolean") return options;
  return options?.refresh === true;
}
function normalizeCrop(crop) {
  if (typeof crop !== "string") throw new OnlineError("invalid", "\u7F3A\u5C11\u4F5C\u7269\u540D\u79F0");
  const trimmed = crop.trim();
  if (trimmed === "") throw new OnlineError("invalid", "\u7F3A\u5C11\u4F5C\u7269\u540D\u79F0");
  return trimmed;
}
function normalizeQuery(query) {
  if (query === void 0 || query === null) return "";
  if (typeof query !== "string") throw new OnlineError("invalid", "\u641C\u7D22\u8BCD\u683C\u5F0F\u4E0D\u6B63\u786E");
  return query.trim();
}
function normalizePage(page) {
  if (page === void 0) return 1;
  if (typeof page !== "number" || !Number.isInteger(page) || page < 1) {
    throw new OnlineError("invalid", "\u9875\u7801\u5E94\u4E3A\u6B63\u6574\u6570");
  }
  return page;
}
function normalizePlanetCode(code) {
  if (typeof code !== "string") throw new OnlineError("invalid", "\u661F\u7A7A\u7801\u5E94\u4E3A 8 \u4F4D\u5B57\u6BCD\u6216\u6570\u5B57");
  const normalized = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{8}$/.test(normalized)) {
    throw new OnlineError("invalid", "\u661F\u7A7A\u7801\u5E94\u4E3A 8 \u4F4D\u5B57\u6BCD\u6216\u6570\u5B57");
  }
  return normalized;
}
function normalizeBlueprintId(id) {
  if (typeof id === "number" && Number.isFinite(id)) return String(id);
  if (typeof id === "string") {
    const trimmed = id.trim();
    if (trimmed !== "") return trimmed;
  }
  throw new OnlineError("invalid", "\u7F3A\u5C11\u84DD\u56FE\u7F16\u53F7");
}
function makeKey(resource, ...parts) {
  return [REGION2, resource, ...parts].join(":");
}
function createOnlineGateway({
  source,
  catalogStore,
  itemMap = online_item_map_exports,
  log: log3 = log,
  ttlMs = DEFAULT_TTL_MS2,
  maxConcurrent = DEFAULT_MAX_CONCURRENT2,
  now = () => Date.now()
} = {}) {
  const effectiveTtl = Number.isFinite(ttlMs) ? ttlMs : DEFAULT_TTL_MS2;
  const concurrency = Number.isInteger(maxConcurrent) && maxConcurrent > 0 ? maxConcurrent : DEFAULT_MAX_CONCURRENT2;
  const cache = /* @__PURE__ */ new Map();
  const inflight = /* @__PURE__ */ new Map();
  let active = 0;
  const waiters = [];
  function readNow() {
    const value = now();
    const ms = value instanceof Date ? value.getTime() : Number(value);
    return Number.isFinite(ms) ? ms : 0;
  }
  function isoOf(ms) {
    return new Date(ms).toISOString();
  }
  function acquireSlot() {
    if (active < concurrency) {
      active += 1;
      return Promise.resolve();
    }
    return new Promise((resolve2) => {
      waiters.push(resolve2);
    });
  }
  function releaseSlot() {
    const next = waiters.shift();
    if (next) next();
    else active -= 1;
  }
  async function withSlot(task) {
    await acquireSlot();
    try {
      return await task();
    } finally {
      releaseSlot();
    }
  }
  function successResult(entry) {
    const meta = { source: ONLINE_SOURCE_LABEL, fetchedAt: entry.fetchedAt, stale: false };
    if (entry.warnings.length > 0) meta.warnings = entry.warnings.slice();
    return { data: entry.data, meta };
  }
  function staleResult(entry) {
    return {
      data: entry.data,
      meta: {
        source: ONLINE_SOURCE_LABEL,
        fetchedAt: entry.fetchedAt,
        stale: true,
        warnings: entry.warnings.slice()
      }
    };
  }
  async function liveCall({ resource, key, refresh, param, page, hasQuery, run }) {
    const fields = () => {
      const output = { resource };
      if (param !== void 0) output.param = param;
      if (page !== void 0) output.page = page;
      if (hasQuery !== void 0) output.hasQuery = hasQuery;
      return output;
    };
    const pending = inflight.get(key);
    if (pending) {
      log3?.info?.("online.gateway.coalesce", fields());
      return pending.promise;
    }
    if (!refresh) {
      const hit = cache.get(key);
      if (hit) {
        const ageMs = Math.max(0, readNow() - hit.fetchedAtMs);
        if (ageMs < effectiveTtl) {
          log3?.info?.("online.gateway.cache.hit", { ...fields(), ageMs });
          return successResult(hit);
        }
      }
    }
    const startedMs = readNow();
    const holder = {};
    const promise = (async () => {
      await Promise.resolve();
      try {
        const outcome = await run();
        const fetchedAtMs = readNow();
        const warnings = Array.isArray(outcome?.warnings) ? outcome.warnings.slice() : [];
        const entry = {
          data: outcome?.data,
          warnings,
          fetchedAtMs,
          fetchedAt: isoOf(fetchedAtMs)
        };
        cache.set(key, entry);
        log3?.info?.("online.gateway.fetch.ok", {
          ...fields(),
          ms: Math.max(0, fetchedAtMs - startedMs)
        });
        return successResult(entry);
      } catch (error) {
        const onlineError = classifyError(error);
        const canStale = onlineError.kind === "unavailable" || onlineError.kind === "server";
        const cachedEntry = canStale ? cache.get(key) : void 0;
        if (cachedEntry) {
          log3?.warn?.("online.gateway.fetch.fail", {
            ...fields(),
            kind: onlineError.kind,
            staleFallback: true
          });
          const ageMs = Math.max(0, readNow() - cachedEntry.fetchedAtMs);
          log3?.warn?.("online.gateway.stale", { ...fields(), ageMs });
          return staleResult(cachedEntry);
        }
        log3?.warn?.("online.gateway.fetch.fail", {
          ...fields(),
          kind: onlineError.kind,
          staleFallback: false
        });
        throw onlineError;
      } finally {
        if (inflight.get(key) === holder) inflight.delete(key);
      }
    })();
    holder.promise = promise;
    inflight.set(key, holder);
    return promise;
  }
  async function loadCatalog() {
    const loaded = await catalogStore.load();
    return loaded?.catalog;
  }
  function findEntry(catalog, catalogId) {
    if (!catalog || typeof catalog !== "object") return null;
    const items = Array.isArray(catalog.items) ? catalog.items : [];
    const item = items.find((entry) => entry && entry.id === catalogId);
    if (item) return item;
    const neighbors = Array.isArray(catalog.neighbors) ? catalog.neighbors : [];
    return neighbors.find((entry) => entry && entry.id === catalogId) ?? null;
  }
  function requestItemShape(entry, onlineItemId) {
    const category = typeof entry.category === "string" ? entry.category : "";
    const subcategory = typeof entry.subcategory === "string" ? entry.subcategory : "";
    return {
      catalogId: entry.id,
      title: typeof entry.name === "string" ? entry.name : "",
      category,
      subcategory,
      isCrop: category === "\u690D\u7269" && subcategory === "\u4F5C\u7269",
      onlineItemId,
      available: true
    };
  }
  async function prepareItem(catalogId) {
    if (typeof catalogId !== "string" || catalogId.trim() === "") {
      throw new OnlineError("invalid", "\u7F3A\u5C11\u7269\u54C1\u7F16\u53F7");
    }
    const id = catalogId.trim();
    let catalog;
    try {
      catalog = await loadCatalog();
    } catch (error) {
      throw classifyError(error);
    }
    const entry = findEntry(catalog, id);
    if (!entry) throw new OnlineError("not-found", "\u56FE\u9274\u4E2D\u6CA1\u6709\u8BE5\u7269\u54C1");
    const raw = typeof itemMap?.toOnlineId === "function" ? itemMap.toOnlineId(entry.id) : null;
    const onlineItemId = typeof raw === "number" && Number.isFinite(raw) ? raw : null;
    if (onlineItemId === null) throw new OnlineError("not-mapped", "\u8BE5\u7269\u54C1\u6682\u65E0\u8054\u673A\u7F16\u53F7");
    return { entry, onlineItemId, catalog };
  }
  function reverseLookup(onlineItemId, catalog) {
    const raw = typeof itemMap?.toCatalogItem === "function" ? itemMap.toCatalogItem(onlineItemId) : null;
    const catalogId = typeof raw === "string" && raw !== "" ? raw : null;
    const entry = catalogId === null ? null : findEntry(catalog, catalogId);
    if (!entry) {
      const fallbackTitle = typeof itemMap?.toOnlineName === "function" ? itemMap.toOnlineName(onlineItemId) : null;
      return {
        catalogId: null,
        title: typeof fallbackTitle === "string" ? fallbackTitle : null,
        category: null,
        subcategory: null,
        icon: null
      };
    }
    return {
      catalogId: entry.id,
      title: typeof entry.name === "string" ? entry.name : null,
      category: typeof entry.category === "string" ? entry.category : null,
      subcategory: typeof entry.subcategory === "string" ? entry.subcategory : null,
      icon: typeof entry.icon === "string" && entry.icon !== "" ? entry.icon : null
    };
  }
  function flattenIds(value) {
    const ids = [];
    for (const entry of Array.isArray(value) ? value : []) {
      if (Array.isArray(entry)) {
        for (const nested of entry) {
          if (typeof nested === "number" && Number.isFinite(nested)) ids.push(nested);
        }
      } else if (typeof entry === "number" && Number.isFinite(entry)) {
        ids.push(entry);
      }
    }
    return ids;
  }
  function mapItemRef(onlineItemId, catalog) {
    const reverse = reverseLookup(onlineItemId, catalog);
    return {
      onlineItemId,
      catalogId: reverse.catalogId,
      title: reverse.title,
      category: reverse.category,
      subcategory: reverse.subcategory,
      icon: reverse.icon
    };
  }
  function mapShelfRef(onlineItemId, catalog) {
    const ref = mapItemRef(onlineItemId, catalog);
    const entry = ref.catalogId === null ? null : findEntry(catalog, ref.catalogId);
    const price = entry?.purchasePrice;
    if (!price || typeof price.amount !== "number" || typeof price.currency !== "string") {
      return ref;
    }
    return {
      ...ref,
      purchasePrice: { amount: price.amount, currency: price.currency }
    };
  }
  function mapStore(store, catalog) {
    return {
      code: typeof store?.code === "string" ? store.code : "",
      updatedAt: store?.updatedAt ?? null,
      source: store?.source ?? null,
      galaxy: store?.galaxy ?? null,
      shelves: flattenIds(store?.shelves).map(
        (onlineItemId) => mapShelfRef(onlineItemId, catalog)
      ),
      seeds: flattenIds(store?.seeds).map((onlineItemId) => mapShelfRef(onlineItemId, catalog))
    };
  }
  function mapListing(listing, catalog) {
    const entries = (Array.isArray(listing?.entries) ? listing.entries : []).map((entry) => {
      const onlineItemId = entry?.onlineItemId;
      const ref = mapItemRef(onlineItemId, catalog);
      return {
        ...ref,
        count: entry?.count ?? null,
        price: entry?.price ?? null,
        note: entry?.note ?? null,
        sold: entry?.sold ?? null,
        flags: Array.isArray(entry?.flags) ? entry.flags.slice() : []
      };
    });
    return {
      code: typeof listing?.code === "string" ? listing.code : "",
      updatedAt: listing?.updatedAt ?? null,
      source: listing?.source ?? null,
      price: listing?.price ?? null,
      entries
    };
  }
  function attachPlanetItems(raw, catalog) {
    const attach = (entry) => ({
      ...entry,
      ...mapItemRef(entry?.onlineItemId, catalog)
    });
    return {
      ...raw,
      shelves: Array.isArray(raw.shelves) ? raw.shelves.map(attach) : [],
      seeds: Array.isArray(raw.seeds) ? raw.seeds.map(attach) : [],
      consign: Array.isArray(raw.consign) ? raw.consign.map(attach) : []
    };
  }
  function findCatalogEntryByName(catalog, name2) {
    const items = Array.isArray(catalog?.items) ? catalog.items : [];
    const matches = items.filter((entry) => entry && entry.name === name2);
    if (matches.length === 0) return null;
    return matches.find((entry) => entry.category === "\u690D\u7269" && entry.subcategory === "\u4F5C\u7269") ?? matches[0];
  }
  function buildCropDetails(boot, catalog) {
    return boot.crops.map((crop) => {
      const entry = findCatalogEntryByName(catalog, crop);
      const summary = boot.marketSummary?.[crop];
      return {
        name: crop,
        catalogId: entry?.id ?? null,
        icon: typeof entry?.icon === "string" && entry.icon !== "" ? entry.icon : null,
        price: summary?.price ?? null,
        planetCount: summary?.planetCount ?? null,
        quoteCount: summary?.quoteCount ?? null
      };
    });
  }
  function buildHotItems(boot, catalog) {
    const counts = /* @__PURE__ */ new Map();
    for (const list4 of [boot.shopCounts, boot.seedCounts, boot.specialCounts]) {
      for (const item of Array.isArray(list4) ? list4 : []) {
        if (!Number.isFinite(item?.onlineItemId) || !Number.isFinite(item?.count)) continue;
        counts.set(item.onlineItemId, (counts.get(item.onlineItemId) ?? 0) + item.count);
      }
    }
    return [...counts.entries()].sort((left, right) => right[1] - left[1] || left[0] - right[0]).slice(0, HOT_ITEMS_LIMIT).map(([onlineItemId, count2]) => ({
      ...mapItemRef(onlineItemId, catalog),
      count: count2
    }));
  }
  function buildConsignItems(boot, catalog) {
    return (Array.isArray(boot.consignCounts) ? boot.consignCounts : []).map((item) => ({
      ...mapItemRef(item.onlineItemId, catalog),
      count: item.planetCount,
      minPrice: item.minPrice
    })).sort(
      (left, right) => right.count - left.count || left.minPrice - right.minPrice || left.onlineItemId - right.onlineItemId
    );
  }
  async function overview(options = {}) {
    return liveCall({
      resource: "overview",
      key: makeKey("overview"),
      refresh: readRefresh(options),
      run: async () => {
        const boot = await withSlot(() => source.fetchBoot());
        const warnings = [];
        let catalog = null;
        try {
          catalog = await loadCatalog();
        } catch {
          warnings.push("\u56FE\u9274\u5FEB\u7167\u6682\u4E0D\u53EF\u7528\uFF0C\u7269\u54C1\u56FE\u6807\u4E0E\u540D\u79F0\u53EF\u80FD\u7F3A\u5931");
          log3?.warn?.("online.gateway.warn", { resource: "overview", warning: warnings[0] });
        }
        return {
          data: {
            gameDay: boot.gameDay,
            crops: boot.crops,
            cropNote: boot.cropNote,
            activePlanets: boot.activePlanets,
            cropDetails: buildCropDetails(boot, catalog),
            hotItems: buildHotItems(boot, catalog),
            consignItems: buildConsignItems(boot, catalog)
          },
          warnings
        };
      }
    });
  }
  async function fetchMarketData(crop) {
    const quotesPromise = withSlot(() => source.fetchMarket(crop)).then(
      (value) => ({ ok: true, value }),
      (error) => ({ ok: false, error })
    );
    const topsPromise = withSlot(() => source.fetchMarketTops()).then(
      (value) => ({ ok: true, value }),
      (error) => ({ ok: false, error })
    );
    const [quotesOutcome, topsOutcome] = await Promise.all([quotesPromise, topsPromise]);
    if (!quotesOutcome.ok) throw quotesOutcome.error;
    const market2 = quotesOutcome.value;
    const warnings = [];
    let tops = [];
    if (!topsOutcome.ok) {
      warnings.push(TOP_FAILED_WARNING);
    } else {
      const codes = topsOutcome.value;
      const list4 = codes && typeof codes === "object" ? codes[crop] : void 0;
      if (Array.isArray(list4)) tops = list4.slice();
      else warnings.push(TOP_MISSING_WARNING);
    }
    for (const warning of warnings) {
      log3?.warn?.("online.gateway.warn", { resource: "market", warning });
    }
    return {
      data: {
        crop: typeof market2?.crop === "string" ? market2.crop : crop,
        quotes: Array.isArray(market2?.quotes) ? market2.quotes : [],
        tops
      },
      warnings
    };
  }
  async function market(crop, options = {}) {
    const normalizedCrop = normalizeCrop(crop);
    return liveCall({
      resource: "market",
      param: normalizedCrop,
      key: makeKey("market", encodeURIComponent(normalizedCrop)),
      refresh: readRefresh(options),
      run: () => fetchMarketData(normalizedCrop)
    });
  }
  async function shops(catalogId, options = {}) {
    const refresh = readRefresh(options);
    const { entry, onlineItemId, catalog } = await prepareItem(catalogId);
    return liveCall({
      resource: "shops",
      param: onlineItemId,
      key: makeKey("shops", onlineItemId),
      refresh,
      run: async () => {
        const rows = await withSlot(() => source.fetchShops(onlineItemId));
        const stores = (Array.isArray(rows) ? rows : []).map((store) => mapStore(store, catalog));
        return {
          data: { item: requestItemShape(entry, onlineItemId), stores },
          warnings: []
        };
      }
    });
  }
  async function shopList(options = {}) {
    const refresh = readRefresh(options);
    const page = normalizePage(options.page);
    return liveCall({
      resource: "shops",
      page,
      key: makeKey("shops", "list", page),
      refresh,
      run: async () => {
        const warnings = [];
        let catalog = null;
        try {
          catalog = await loadCatalog();
        } catch {
          warnings.push("\u56FE\u9274\u5FEB\u7167\u6682\u4E0D\u53EF\u7528\uFF0C\u7269\u54C1\u56FE\u6807\u4E0E\u540D\u79F0\u53EF\u80FD\u7F3A\u5931");
          log3?.warn?.("online.gateway.warn", { resource: "shops", warning: warnings[0] });
        }
        const rows = await withSlot(
          () => source.fetchShopList({ page, limit: SHOP_PAGE_SIZE })
        );
        const stores = (Array.isArray(rows) ? rows : []).map((store) => mapStore(store, catalog));
        return {
          data: { stores, page, hasMore: stores.length >= SHOP_PAGE_SIZE },
          warnings
        };
      }
    });
  }
  async function consign(catalogId, options = {}) {
    const refresh = readRefresh(options);
    const { entry, onlineItemId, catalog } = await prepareItem(catalogId);
    return liveCall({
      resource: "consign",
      param: onlineItemId,
      key: makeKey("consign", onlineItemId),
      refresh,
      run: async () => {
        const rows = await withSlot(() => source.fetchConsign(onlineItemId));
        const listings = (Array.isArray(rows) ? rows : []).map(
          (listing) => mapListing(listing, catalog)
        );
        return {
          data: { item: requestItemShape(entry, onlineItemId), listings },
          warnings: []
        };
      }
    });
  }
  async function blueprints(options = {}) {
    const opts = options && typeof options === "object" ? options : {};
    const refresh = readRefresh(options);
    const query = normalizeQuery(opts.query);
    const page = normalizePage(opts.page);
    return liveCall({
      resource: "blueprints",
      page,
      hasQuery: query !== "",
      key: makeKey("blueprints", page, encodeURIComponent(query)),
      refresh,
      run: async () => {
        const result = await withSlot(() => source.fetchBlueprints({ query, page }));
        return {
          data: {
            items: Array.isArray(result?.items) ? result.items : [],
            page: result?.page ?? page,
            totalPages: result?.totalPages ?? 0,
            total: result?.total ?? 0
          },
          warnings: []
        };
      }
    });
  }
  async function blueprint(id, options = {}) {
    const normalizedId = normalizeBlueprintId(id);
    return liveCall({
      resource: "blueprint",
      param: normalizedId,
      key: makeKey("blueprint", encodeURIComponent(normalizedId)),
      refresh: readRefresh(options),
      run: async () => {
        const detail = await withSlot(() => source.fetchBlueprint(normalizedId));
        if (detail === null || detail === void 0) {
          throw new OnlineError("not-found", "\u672A\u627E\u5230\u8BE5\u84DD\u56FE");
        }
        return { data: { blueprint: detail }, warnings: [] };
      }
    });
  }
  async function planet(code, options = {}) {
    const normalizedCode = normalizePlanetCode(code);
    return liveCall({
      resource: "planet",
      param: normalizedCode,
      key: makeKey("planet", normalizedCode),
      refresh: readRefresh(options),
      run: async () => {
        const raw = await withSlot(() => source.fetchPlanet(normalizedCode));
        if (!raw || raw.found === false) {
          const planetData = raw && raw.found === false ? { ...raw } : { code: normalizedCode, found: false };
          return { data: { planet: planetData }, warnings: [] };
        }
        const catalog = await loadCatalog();
        return { data: { planet: attachPlanetItems(raw, catalog) }, warnings: [] };
      }
    });
  }
  return { overview, market, shops, shopList, consign, blueprints, blueprint, planet };
}

// src/host/online-api.js
var ROUTES = /* @__PURE__ */ new Set([
  "overview",
  "items",
  "market",
  "shops",
  "consign",
  "blueprints",
  "blueprint",
  "planet"
]);
var STATUS_BY_KIND2 = {
  invalid: 400,
  "not-mapped": 404,
  "not-found": 404,
  unavailable: 503,
  server: 500
};
function isOnlineError(error) {
  return error instanceof OnlineError || error?.name === "OnlineError";
}
function queryParams2(url) {
  if (url instanceof URLSearchParams) return url;
  if (typeof url === "string") return new URL(url, "http://127.0.0.1").searchParams;
  if (url && typeof url === "object" && typeof url.search === "string") {
    return new URLSearchParams(url.search);
  }
  return new URLSearchParams();
}
function positiveInteger(raw) {
  if (typeof raw !== "string" || !/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}
function refreshOptions(params) {
  return params.get("refresh") === "1" ? { refresh: true } : {};
}
function createOnlineRouter({ gateway, lookup, log: log3 = log } = {}) {
  return async function handle({ method, route, url } = {}) {
    const startedAt = Date.now();
    const routeName = typeof route === "string" ? route : "";
    function finish4(status, body, kind) {
      const fields = { route: routeName, status, ms: Date.now() - startedAt };
      if (kind) fields.kind = kind;
      log3.info("online.api.request", fields);
      return { status, body };
    }
    function invalid(field, message) {
      log3.warn("online.api.invalid", { route: routeName, field });
      return finish4(400, { ok: false, error: { kind: "invalid", message } }, "invalid");
    }
    try {
      if (method !== "GET") {
        return finish4(
          405,
          { ok: false, error: { kind: "invalid", message: "\u8054\u673A\u63A5\u53E3\u4EC5\u652F\u6301 GET" } },
          "invalid"
        );
      }
      if (!ROUTES.has(routeName)) {
        return finish4(
          404,
          { ok: false, error: { kind: "not-found", message: `\u672A\u77E5\u63A5\u53E3 online/${routeName}` } },
          "not-found"
        );
      }
      const params = queryParams2(url);
      const options = refreshOptions(params);
      switch (routeName) {
        case "overview": {
          const result = await gateway.overview(options);
          return finish4(200, { ok: true, overview: result.data, meta: result.meta });
        }
        case "items": {
          const q = (params.get("q") ?? "").trim();
          if (!q) return invalid("q", "\u7F3A\u5C11\u641C\u7D22\u5173\u952E\u8BCD");
          const rawLimit = params.get("limit");
          let limit = 20;
          if (rawLimit !== null) {
            const parsed = positiveInteger(rawLimit);
            if (parsed === null || parsed > 50) return invalid("limit", "limit \u5E94\u4E3A 1 \u5230 50 \u7684\u6574\u6570");
            limit = parsed;
          }
          const rawCategory = params.get("category");
          const category = rawCategory === null ? void 0 : rawCategory.trim() || void 0;
          const result = await lookup.search(q, category, limit);
          const mapping = typeof lookup.mappingMeta === "function" ? lookup.mappingMeta() : null;
          return finish4(200, {
            ok: true,
            total: result.total,
            items: result.items,
            mapping
          });
        }
        case "market": {
          const crop = (params.get("crop") ?? "").trim();
          if (!crop) return invalid("crop", "\u7F3A\u5C11\u4F5C\u7269\u540D\u79F0");
          const result = await gateway.market(crop, options);
          return finish4(200, {
            ok: true,
            crop: result.data.crop,
            quotes: result.data.quotes,
            tops: result.data.tops,
            meta: result.meta
          });
        }
        case "shops": {
          const rawItem = params.get("item");
          const item = (rawItem ?? "").trim();
          if (rawItem !== null && item === "") return invalid("item", "\u7F3A\u5C11\u7269\u54C1\u7F16\u53F7");
          if (!item) {
            const rawPage = params.get("page");
            let page = 1;
            if (rawPage !== null) {
              const parsed = positiveInteger(rawPage);
              if (parsed === null) return invalid("page", "page \u5E94\u4E3A\u6B63\u6574\u6570");
              page = parsed;
            }
            const request = { page };
            if (options.refresh) request.refresh = true;
            const result2 = await gateway.shopList(request);
            return finish4(200, {
              ok: true,
              item: null,
              stores: result2.data.stores,
              page: result2.data.page,
              hasMore: result2.data.hasMore,
              meta: result2.meta
            });
          }
          const result = await gateway.shops(item, options);
          return finish4(200, {
            ok: true,
            item: result.data.item,
            stores: result.data.stores,
            meta: result.meta
          });
        }
        case "consign": {
          const item = (params.get("item") ?? "").trim();
          if (!item) return invalid("item", "\u7F3A\u5C11\u7269\u54C1\u7F16\u53F7");
          const rawSort = params.get("sort");
          if (rawSort !== null && rawSort !== "new") {
            return invalid("sort", "\u6392\u5E8F\u53C2\u6570\u4EC5\u652F\u6301 new");
          }
          const result = await gateway.consign(item, options);
          return finish4(200, {
            ok: true,
            item: result.data.item,
            listings: result.data.listings,
            meta: result.meta
          });
        }
        case "blueprints": {
          const rawQuery = params.get("q");
          const query = rawQuery === null ? "" : rawQuery.trim();
          const rawPage = params.get("page");
          let page = 1;
          if (rawPage !== null) {
            const parsed = positiveInteger(rawPage);
            if (parsed === null) return invalid("page", "page \u5E94\u4E3A\u6B63\u6574\u6570");
            page = parsed;
          }
          const request = { query, page };
          if (options.refresh) request.refresh = true;
          const result = await gateway.blueprints(request);
          return finish4(200, {
            ok: true,
            items: result.data.items,
            page: result.data.page,
            totalPages: result.data.totalPages,
            total: result.data.total,
            meta: result.meta
          });
        }
        case "blueprint": {
          const id = (params.get("id") ?? "").trim();
          if (!id) return invalid("id", "\u7F3A\u5C11\u84DD\u56FE\u7F16\u53F7");
          const result = await gateway.blueprint(id, options);
          return finish4(200, {
            ok: true,
            blueprint: result.data.blueprint,
            meta: result.meta
          });
        }
        case "planet": {
          const code = (params.get("code") ?? "").trim().toUpperCase();
          if (!/^[A-Z0-9]{8}$/.test(code)) {
            return invalid("code", "\u661F\u7A7A\u7801\u5E94\u4E3A 8 \u4F4D\u5B57\u6BCD\u6216\u6570\u5B57");
          }
          const result = await gateway.planet(code, options);
          return finish4(200, { ok: true, planet: result.data.planet, meta: result.meta });
        }
        default:
          return finish4(
            404,
            { ok: false, error: { kind: "not-found", message: `\u672A\u77E5\u63A5\u53E3 online/${routeName}` } },
            "not-found"
          );
      }
    } catch (error) {
      if (isOnlineError(error)) {
        const status = STATUS_BY_KIND2[error.kind] ?? 500;
        return finish4(
          status,
          { ok: false, error: { kind: error.kind, message: error.message } },
          error.kind
        );
      }
      log3.error("online.api.unexpected", { route: routeName });
      return finish4(
        500,
        { ok: false, error: { kind: "server", message: "\u63D2\u4EF6\u5185\u90E8\u9519\u8BEF" } },
        "server"
      );
    }
  };
}

// src/host/online-item-lookup.js
var DEFAULT_LIMIT = 20;
var MAX_LIMIT = 50;
var MAX_AMBIGUOUS = 10;
var EMPTY_MAPPING_META = () => ({
  generatedAt: null,
  snapshotAt: null,
  source: null,
  counts: { matched: 0, unmatched: 0, ambiguous: 0 }
});
function normalizeCategory(category) {
  if (typeof category !== "string") return null;
  const trimmed = category.trim();
  return trimmed === "" ? null : trimmed;
}
function normalizeQuery2(query) {
  if (typeof query === "string") return query.trim();
  if (query === void 0 || query === null) return "";
  return String(query).trim();
}
function clampLimit(limit) {
  if (limit === void 0 || limit === null || limit === "") return DEFAULT_LIMIT;
  const value = Number(limit);
  if (!Number.isFinite(value)) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, Math.max(1, Math.trunc(value)));
}
function onlineItemIdOf(entry, itemMap) {
  const raw = typeof itemMap?.toOnlineId === "function" ? itemMap.toOnlineId(entry.id) : null;
  return typeof raw === "number" && Number.isFinite(raw) ? raw : null;
}
function toItem(entry, itemMap) {
  const category = typeof entry.category === "string" ? entry.category : "";
  const subcategory = typeof entry.subcategory === "string" ? entry.subcategory : "";
  const onlineItemId = onlineItemIdOf(entry, itemMap);
  return {
    catalogId: typeof entry.id === "string" ? entry.id : String(entry.id ?? ""),
    title: typeof entry.name === "string" ? entry.name : "",
    category,
    subcategory,
    isCrop: category === "\u690D\u7269" && subcategory === "\u4F5C\u7269",
    onlineItemId,
    available: onlineItemId !== null
  };
}
function catalogForCategory(catalog, category) {
  if (category === null) return catalog;
  const items = Array.isArray(catalog?.items) ? catalog.items.filter((item) => item && item.category === category) : [];
  const neighbors = Array.isArray(catalog?.neighbors) ? catalog.neighbors : [];
  return {
    ...catalog,
    items,
    neighbors: category === "\u53CB\u90BB" ? neighbors : []
  };
}
function countAvailableMatches(scoped, trimmedQuery, result, itemMap) {
  if (result.items.length >= result.total) {
    return result.items.filter((entry) => onlineItemIdOf(entry, itemMap) !== null).length;
  }
  if (trimmedQuery === "") {
    return allEntries(scoped).filter((entry) => onlineItemIdOf(entry, itemMap) !== null).length;
  }
  let available = 0;
  for (const entry of result.items) {
    if (onlineItemIdOf(entry, itemMap) !== null) available += 1;
  }
  let offset = result.items.length;
  while (offset < result.total) {
    const page = searchCatalog(scoped, { query: trimmedQuery, limit: MAX_LIMIT, offset });
    if (page.items.length === 0) break;
    for (const entry of page.items) {
      if (onlineItemIdOf(entry, itemMap) !== null) available += 1;
    }
    offset += page.items.length;
  }
  return available;
}
function createOnlineItemLookup({
  catalogStore,
  itemMap = online_item_map_exports,
  log: log3 = log
} = {}) {
  async function loadCatalog() {
    const loaded = await catalogStore.load();
    return loaded?.catalog;
  }
  async function search(query, category, limit = DEFAULT_LIMIT) {
    const safeLimit = clampLimit(limit);
    const categoryName = normalizeCategory(category);
    const trimmedQuery = normalizeQuery2(query);
    const hasQuery = trimmedQuery !== "";
    const catalog = await loadCatalog();
    const scoped = catalogForCategory(catalog, categoryName);
    const result = searchCatalog(scoped, { query: trimmedQuery, limit: safeLimit });
    const items = result.items.map((entry) => toItem(entry, itemMap));
    const available = countAvailableMatches(scoped, trimmedQuery, result, itemMap);
    log3?.info?.("online.lookup.search", {
      hasQuery,
      category: categoryName,
      total: result.total,
      available
    });
    return { total: result.total, items };
  }
  async function resolve2(name2, category) {
    const categoryName = normalizeCategory(category);
    const catalog = await loadCatalog();
    const scoped = categoryName === null ? catalog : catalogForCategory(catalog, categoryName);
    const trimmed = typeof name2 === "string" ? name2.trim() : "";
    let outcome = { status: "not-found" };
    if (trimmed !== "") {
      const found = resolveEntry(scoped, trimmed);
      let candidates = found.entry ? [found.entry] : Array.isArray(found.ambiguous) ? found.ambiguous : [];
      if (categoryName !== null) {
        candidates = candidates.filter((entry) => entry.category === categoryName);
      }
      if (candidates.length === 1) {
        const item = toItem(candidates[0], itemMap);
        outcome = item.available ? { status: "unique", item } : { status: "not-mapped", item };
      } else if (candidates.length > 1) {
        outcome = {
          status: "ambiguous",
          candidates: candidates.slice(0, MAX_AMBIGUOUS).map((entry) => toItem(entry, itemMap))
        };
      }
    }
    log3?.info?.("online.lookup.resolve", { status: outcome.status, category: categoryName });
    return outcome;
  }
  function mappingMeta2() {
    if (typeof itemMap?.mappingMeta === "function") return itemMap.mappingMeta();
    return EMPTY_MAPPING_META();
  }
  return { search, resolve: resolve2, mappingMeta: mappingMeta2 };
}

// src/host/online-tool.js
var FOOTER = "\u6570\u636E\u6765\u81EA\u661F\u5E03\u7EC8\u7AEF\uFF08xbgdtool.com\uFF09\uFF0C\u73A9\u5BB6\u793E\u533A\u6574\u7406\uFF0C\u975E\u5B98\u65B9\uFF1B\u661F\u7A7A\u7801\u53EF\u80FD\u5DF2\u88AB\u4E3B\u4EBA\u5173\u95ED\u3002";
var USAGE = "\u7528\u6CD5\uFF1Aplanet_online_codes({ name: '\u7269\u54C1\u540D\u79F0', category: '\u5206\u7C7B\uFF08\u53EF\u9009\uFF09', limit: 20 })\u3002name \u4E0D\u80FD\u4E3A\u7A7A\uFF0Climit \u4E3A 1-50 \u7684\u6574\u6570\u3002";
var DESCRIPTION = "\u67E5\u8BE2\u56FE\u9274\u7269\u54C1\u5728\u661F\u5E03\u7EC8\u7AEF\u8054\u673A\u6570\u636E\u4E2D\u7684\u661F\u7A7A\u7801\uFF1A\u683C\u8FDE\u5546\u5E97\u3001\u5BC4\u552E\uFF0C\u4EE5\u53CA\u4F5C\u7269\u5728\u661F\u6D77\u83DC\u5E02\u7684\u884C\u60C5\u3002\u6570\u636E\u6765\u81EA\u661F\u5E03\u7EC8\u7AEF\uFF08xbgdtool.com\uFF09\uFF0C\u73A9\u5BB6\u793E\u533A\u6574\u7406\uFF0C\u975E\u5B98\u65B9\uFF1B\u661F\u7A7A\u7801\u53EF\u80FD\u5DF2\u88AB\u4E3B\u4EBA\u5173\u95ED\u3002";
var PARAMETERS = {
  type: "object",
  properties: {
    name: { type: "string", description: "\u56FE\u9274\u7269\u54C1\u540D\u79F0\uFF08\u5FC5\u586B\uFF09" },
    category: { type: "string", description: "\u53EF\u9009\u56FE\u9274\u5206\u7C7B\uFF0C\u7528\u4E8E\u540C\u540D\u6536\u7A84" },
    limit: {
      type: "integer",
      minimum: 1,
      maximum: 50,
      default: 20,
      description: "\u6BCF\u4E2A\u677F\u5757\u6700\u591A\u663E\u793A\u7684\u6761\u6570"
    }
  },
  required: ["name"],
  additionalProperties: false
};
function normalizeArgs(args) {
  if (!args || typeof args !== "object") return null;
  if (typeof args.name !== "string") return null;
  const name2 = args.name.trim();
  if (!name2) return null;
  let category;
  if (args.category !== void 0 && args.category !== null) {
    if (typeof args.category !== "string") return null;
    category = args.category.trim() || void 0;
  }
  let limit = 20;
  if (args.limit !== void 0) {
    if (typeof args.limit !== "number" || !Number.isInteger(args.limit) || args.limit < 1 || args.limit > 50) {
      return null;
    }
    limit = args.limit;
  }
  return { name: name2, category, limit };
}
function failureInfo(error) {
  const kind = typeof error?.kind === "string" && error.kind ? error.kind : "server";
  const message = typeof error?.message === "string" && error.message ? error.message : "\u672A\u77E5\u9519\u8BEF";
  return { kind, message };
}
function display(value, fallback) {
  if (value === null || value === void 0 || value === "") return fallback;
  return String(value);
}
function hasPrice(value) {
  return typeof value === "number" && Number.isFinite(value);
}
function count(value) {
  return Array.isArray(value) ? value.length : 0;
}
function metaLine(meta) {
  const fetchedAt = typeof meta?.fetchedAt === "string" && meta.fetchedAt ? meta.fetchedAt : "\u672A\u77E5\u65F6\u95F4";
  return `\u6570\u636E\u83B7\u53D6\u65F6\u95F4\uFF1A${fetchedAt}${meta?.stale === true ? "\uFF08\u5DF2\u8FC7\u671F\uFF09" : ""}`;
}
function totalLine(total, limit, unit = "\u6761") {
  return total > limit ? `\u5171 ${total} ${unit}\uFF0C\u4EC5\u663E\u793A\u524D ${limit} ${unit}` : `\u5171 ${total} ${unit}`;
}
function failureLine(section) {
  return `\u67E5\u8BE2\u5931\u8D25\uFF1A${section.kind} - ${section.message}`;
}
function isTargetEntry(entry, item) {
  const sameId = entry?.onlineItemId != null && entry.onlineItemId === item.onlineItemId;
  const sameCatalog = entry?.catalogId != null && entry.catalogId === item.catalogId;
  return sameId || sameCatalog;
}
function renderShops(section, limit) {
  const lines = ["\u3010\u683C\u8FDE\u5546\u5E97\u3011"];
  if (!section.ok) {
    lines.push(failureLine(section));
    return lines;
  }
  lines.push(metaLine(section.meta));
  const stores = Array.isArray(section.data?.stores) ? section.data.stores : [];
  if (stores.length === 0) {
    lines.push("\u672A\u627E\u5230\u683C\u8FDE\u5546\u5E97\u8BB0\u5F55\u3002");
    lines.push(totalLine(0, limit));
    return lines;
  }
  for (const store of stores.slice(0, limit)) {
    lines.push(
      `- \u661F\u7A7A\u7801\uFF1A${display(store?.code, "\u672A\u63D0\u4F9B")} \xB7 \u66F4\u65B0\u65F6\u95F4\uFF1A${display(store?.updatedAt, "\u672A\u63D0\u4F9B")} \xB7 \u6765\u6E90\uFF1A${display(store?.source, "\u672A\u6807\u6CE8")}`
    );
    const shelves = Array.isArray(store?.shelves) ? store.shelves : [];
    if (shelves.length === 0) {
      lines.push("  \u8D27\u67B6\u7269\u54C1\uFF1A\u65E0");
    } else {
      const names = shelves.map((shelf) => {
        if (typeof shelf?.title === "string" && shelf.title) return shelf.title;
        return `#${display(shelf?.onlineItemId, "\u672A\u77E5")}`;
      });
      lines.push(`  \u8D27\u67B6\u7269\u54C1\uFF1A${names.join("\u3001")}`);
    }
  }
  lines.push(totalLine(stores.length, limit));
  return lines;
}
function renderConsign(section, limit, targetItem) {
  const lines = ["\u3010\u5BC4\u552E\u3011"];
  if (!section.ok) {
    lines.push(failureLine(section));
    return lines;
  }
  lines.push(metaLine(section.meta));
  const listings = Array.isArray(section.data?.listings) ? section.data.listings : [];
  if (listings.length === 0) {
    lines.push("\u672A\u627E\u5230\u5BC4\u552E\u8BB0\u5F55\u3002");
    lines.push(totalLine(0, limit));
    return lines;
  }
  for (const listing of listings.slice(0, limit)) {
    const parts = [`\u661F\u7A7A\u7801\uFF1A${display(listing?.code, "\u672A\u63D0\u4F9B")}`];
    if (hasPrice(listing?.price)) parts.push(`\u4EF7\u683C\uFF1A${listing.price}`);
    parts.push(`\u66F4\u65B0\u65F6\u95F4\uFF1A${display(listing?.updatedAt, "\u672A\u63D0\u4F9B")}`);
    parts.push(`\u6765\u6E90\uFF1A${display(listing?.source, "\u672A\u6807\u6CE8")}`);
    lines.push(`- ${parts.join(" \xB7 ")}`);
    const entries = Array.isArray(listing?.entries) ? listing.entries : [];
    const siblings = entries.filter((entry) => !isTargetEntry(entry, targetItem));
    if (siblings.length > 0) {
      const descriptions = siblings.map((entry) => {
        const bits = [display(entry?.title, `#${display(entry?.onlineItemId, "\u672A\u77E5")}`)];
        if (hasPrice(entry?.price)) bits.push(`\u4EF7\u683C\uFF1A${entry.price}`);
        if (Array.isArray(entry?.flags) && entry.flags.length > 0) {
          bits.push(entry.flags.join("\u3001"));
        }
        return bits.join(" ");
      });
      lines.push(`  \u540C\u5E97\u5176\u5B83\u5BC4\u552E\uFF1A${descriptions.join("\uFF1B")}`);
    }
  }
  lines.push(totalLine(listings.length, limit));
  return lines;
}
function renderMarket(section, limit) {
  const lines = ["\u3010\u661F\u6D77\u83DC\u5E02\u3011"];
  if (!section.ok) {
    lines.push(failureLine(section));
    return lines;
  }
  lines.push(metaLine(section.meta));
  const tops = Array.isArray(section.data?.tops) ? section.data.tops : [];
  if (tops.length > 0) {
    lines.push(`\u7F6E\u9876\u661F\u7A7A\u7801\uFF1A${tops.slice(0, limit).join("\u3001")}`);
    if (tops.length > limit) {
      lines.push(`\u7F6E\u9876\u5171 ${tops.length} \u4E2A\uFF0C\u4EC5\u663E\u793A\u524D ${limit} \u4E2A`);
    }
  }
  const quotes = Array.isArray(section.data?.quotes) ? section.data.quotes : [];
  if (quotes.length === 0) {
    lines.push("\u672A\u627E\u5230\u62A5\u4EF7\u8BB0\u5F55\u3002");
    lines.push(totalLine(0, limit));
    return lines;
  }
  for (const quote of quotes.slice(0, limit)) {
    const parts = [`\u661F\u7A7A\u7801\uFF1A${display(quote?.code, "\u672A\u63D0\u4F9B")}`];
    if (hasPrice(quote?.price)) parts.push(`\u4EF7\u683C\uFF1A${quote.price}`);
    parts.push(`\u66F4\u65B0\u65F6\u95F4\uFF1A${display(quote?.updatedAt, "\u672A\u63D0\u4F9B")}`);
    parts.push(`\u6765\u6E90\uFF1A${display(quote?.source, "\u672A\u6807\u6CE8")}`);
    lines.push(`- ${parts.join(" \xB7 ")}`);
  }
  lines.push(totalLine(quotes.length, limit));
  return lines;
}
function sectionTruncated(name2, section, limit) {
  if (!section.ok) return false;
  if (name2 === "shops") return count(section.data?.stores) > limit;
  if (name2 === "consign") return count(section.data?.listings) > limit;
  if (name2 === "market") {
    return count(section.data?.quotes) > limit || count(section.data?.tops) > limit;
  }
  return false;
}
async function runSections({ gateway, log: log3, item, category, limit }) {
  const plan = [
    { name: "shops", run: () => gateway.shops(item.catalogId) },
    { name: "consign", run: () => gateway.consign(item.catalogId) }
  ];
  if (item.isCrop) {
    plan.push({ name: "market", run: () => gateway.market(item.title) });
  }
  const settled = await Promise.allSettled(plan.map((entry) => (async () => entry.run())()));
  const sections = {};
  plan.forEach((entry, index) => {
    const outcome = settled[index];
    if (outcome.status === "fulfilled") {
      sections[entry.name] = {
        ok: true,
        data: outcome.value?.data,
        meta: outcome.value?.meta
      };
    } else {
      const info = failureInfo(outcome.reason);
      sections[entry.name] = { ok: false, kind: info.kind, message: info.message };
      log3.warn("online.tool.section.fail", { section: entry.name, kind: info.kind });
    }
  });
  const sectionsStatus = Object.fromEntries(
    plan.map((entry) => [entry.name, sections[entry.name].ok ? "ok" : "failed"])
  );
  const allFailed = plan.every((entry) => !sections[entry.name].ok);
  const stale = plan.some(
    (entry) => sections[entry.name].ok && sections[entry.name].meta?.stale === true
  );
  const truncated = plan.some(
    (entry) => sectionTruncated(entry.name, sections[entry.name], limit)
  );
  log3.info("online.tool.query", {
    status: allFailed ? "failed" : "ok",
    catalogId: item.catalogId,
    category: category ?? null,
    limit,
    sections: sectionsStatus,
    stale,
    truncated
  });
  const lines = [
    `\u7269\u54C1\uFF1A${display(item.title, "\u672A\u547D\u540D\u7269\u54C1")}`,
    `\u56FE\u9274 id\uFF1A${display(item.catalogId, "\u672A\u77E5")} \xB7 \u8054\u673A\u7F16\u53F7\uFF1A${display(item.onlineItemId, "\u672A\u77E5")}`,
    "",
    ...renderShops(sections.shops, limit),
    "",
    ...renderConsign(sections.consign, limit, item)
  ];
  if (sections.market) {
    lines.push("", ...renderMarket(sections.market, limit));
  }
  lines.push("", FOOTER);
  return lines.join("\n");
}
function renderNotMapped(item, name2, category, limit, log3) {
  const fields = {
    status: "not-mapped",
    category: category ?? null,
    limit,
    sections: {},
    stale: false,
    truncated: false
  };
  if (item?.catalogId) fields.catalogId = item.catalogId;
  log3.info("online.tool.query", fields);
  const title = display(item?.title, name2);
  const catalogId = display(item?.catalogId, "\u672A\u77E5");
  return `\u7269\u54C1\u300C${title}\u300D\uFF08\u56FE\u9274 id\uFF1A${catalogId}\uFF09\u6682\u65E0\u8054\u673A\u7F16\u53F7\u6216\u8054\u673A\u6570\u636E\uFF0C\u65E0\u6CD5\u67E5\u8BE2\u661F\u7A7A\u7801\u3002

${FOOTER}`;
}
async function queryOnline({ gateway, lookup, log: log3, args }) {
  const normalized = normalizeArgs(args);
  if (!normalized) return USAGE;
  const { name: name2, category, limit } = normalized;
  let resolved;
  try {
    resolved = await lookup.resolve(name2, category);
  } catch (error) {
    const info = failureInfo(error);
    log3.info("online.tool.query", {
      status: "failed",
      category: category ?? null,
      limit,
      sections: {},
      stale: false,
      truncated: false
    });
    return `\u67E5\u8BE2\u5931\u8D25\uFF1A${info.kind} - ${info.message}

${FOOTER}`;
  }
  const status = resolved?.status;
  if (status === "ambiguous") {
    log3.info("online.tool.query", {
      status: "ambiguous",
      category: category ?? null,
      limit,
      sections: {},
      stale: false,
      truncated: false
    });
    const lines = ["\u627E\u5230\u591A\u4E2A\u540C\u540D\u56FE\u9274\u7269\u54C1\uFF0C\u8BF7\u7528 category \u53C2\u6570\u6309\u5206\u7C7B\u6536\u7A84\u540E\u518D\u67E5\u8BE2\uFF0C\u5019\u9009\u9879\u5982\u4E0B\uFF1A"];
    const candidates = Array.isArray(resolved.candidates) ? resolved.candidates : [];
    for (const candidate of candidates) {
      const categoryText = [candidate?.category, candidate?.subcategory].filter(Boolean).join(" / ") || "\u672A\u5206\u7C7B";
      const onlineText = candidate?.available === true && candidate?.onlineItemId != null ? `\u8054\u673A\u7F16\u53F7\uFF1A${candidate.onlineItemId}` : "\u6682\u65E0\u8054\u673A\u7F16\u53F7";
      lines.push(
        `- ${display(candidate?.title, "\u672A\u547D\u540D\u7269\u54C1")}\uFF08${categoryText}\uFF09\uFF0C\u56FE\u9274 id\uFF1A${display(candidate?.catalogId, "\u672A\u77E5")}\uFF0C${onlineText}`
      );
    }
    lines.push("", FOOTER);
    return lines.join("\n");
  }
  if (status === "not-found") {
    log3.info("online.tool.query", {
      status: "not-found",
      category: category ?? null,
      limit,
      sections: {},
      stale: false,
      truncated: false
    });
    return `\u56FE\u9274\u4E2D\u6CA1\u6709\u627E\u5230\u540D\u4E3A\u300C${name2}\u300D\u7684\u7269\u54C1\uFF0C\u8BF7\u786E\u8BA4\u540D\u79F0\u540E\u91CD\u8BD5\u3002

${FOOTER}`;
  }
  if (status === "not-mapped") {
    return renderNotMapped(resolved.item, name2, category, limit, log3);
  }
  if (status === "unique") {
    const item = resolved.item;
    if (!item || item.available !== true || item.onlineItemId == null) {
      return renderNotMapped(item, name2, category, limit, log3);
    }
    return runSections({ gateway, log: log3, item, category, limit });
  }
  log3.info("online.tool.query", {
    status: "failed",
    category: category ?? null,
    limit,
    sections: {},
    stale: false,
    truncated: false
  });
  return `\u67E5\u8BE2\u5931\u8D25\uFF1Aserver - \u56FE\u9274\u89E3\u6790\u7ED3\u679C\u65E0\u6548

${FOOTER}`;
}
function createOnlineTools({ gateway, lookup, log: log3 = log } = {}) {
  const tool = {
    name: "planet_online_codes",
    description: DESCRIPTION,
    parameters: PARAMETERS,
    output: {
      schema: { type: "string" },
      render: (_args, value) => [{ type: "text", text: String(value) }]
    },
    execute: async (args) => queryOnline({ gateway, lookup, log: log3, args })
  };
  return [tool];
}
function registerOnlineTools(ctx, { gateway, lookup, log: log3 = log } = {}) {
  const tools = createOnlineTools({ gateway, lookup, log: log3 });
  const disposers = tools.map((tool) => ctx.tools.register(tool));
  log3.info("online.tools.registered", {
    count: tools.length,
    names: tools.map((tool) => tool.name)
  });
  return () => {
    for (const dispose of disposers.reverse()) {
      if (typeof dispose === "function") dispose();
    }
  };
}

// src/host/routes.js
import { readFile as readFile10 } from "node:fs/promises";
import { dirname as dirname2, join as join4 } from "node:path";
import { fileURLToPath as fileURLToPath10 } from "node:url";

// src/host/assistant-workspace-api.js
var STATE_ROUTE = "assistant/state";
var RETRY_ROUTE = "assistant/retry";
var ICON_MODE_ROUTE = "assistant/icon-mode";
var ICON_MODES = /* @__PURE__ */ new Set(["css", "emoji"]);
var INVALID_MODE_MESSAGE = "\u56FE\u6807\u6A21\u5F0F\u4EC5\u652F\u6301 css \u6216 emoji";
var INVALID_JSON_MESSAGE = "\u8BF7\u6C42\u4F53\u4E0D\u662F\u5408\u6CD5 JSON";
var MAX_LOGGED_MODE_LENGTH = 32;
var MISSING_MODE = "missing";
function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(payload));
}
async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk2 of req) chunks.push(Buffer.from(chunk2));
  const text = Buffer.concat(chunks).toString("utf8");
  if (text.trim() === "") return {};
  return JSON.parse(text);
}
function describeMode(value) {
  let text;
  if (value === void 0) text = MISSING_MODE;
  else if (value === null) text = "null";
  else if (typeof value === "string") text = value;
  else if (typeof value === "number" || typeof value === "boolean") text = String(value);
  else if (Array.isArray(value)) text = "array";
  else text = typeof value;
  return text.length > MAX_LOGGED_MODE_LENGTH ? text.slice(0, MAX_LOGGED_MODE_LENGTH) : text;
}
function stateFields(state) {
  return { status: state?.status, workspaceId: state?.workspaceId, stage: state?.stage };
}
function createAssistantWorkspaceApi({ workspace, log: log3 = log } = {}) {
  const runtimeLog = log3 ?? log;
  async function handleIconMode(req, res) {
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      const state2 = workspace.getState();
      runtimeLog.warn("assistant.api.icon-mode", {
        outcome: "rejected",
        ...stateFields(state2),
        reason: "invalid-json"
      });
      sendJson(res, 200, { ok: false, error: { kind: "server", message: INVALID_JSON_MESSAGE } });
      return true;
    }
    const mode = body !== null && typeof body === "object" ? body.mode : void 0;
    if (!ICON_MODES.has(mode)) {
      const state2 = workspace.getState();
      runtimeLog.warn("assistant.api.icon-mode", {
        providedMode: describeMode(mode),
        outcome: "rejected",
        ...stateFields(state2),
        reason: "invalid-mode"
      });
      sendJson(res, 200, { ok: false, error: { kind: "server", message: INVALID_MODE_MESSAGE } });
      return true;
    }
    const state = await workspace.setIconMode(mode);
    runtimeLog.info("assistant.api.icon-mode", {
      requestedMode: mode,
      outcome: "applied",
      ...stateFields(state),
      reason: "applied"
    });
    sendJson(res, 200, { ok: true, state });
    return true;
  }
  return async function handle(route, req, res) {
    if (route === STATE_ROUTE && req.method === "GET") {
      const state = workspace.getState();
      runtimeLog.info("assistant.api.state", stateFields(state));
      sendJson(res, 200, { ok: true, state });
      return true;
    }
    if (route === RETRY_ROUTE && req.method === "POST") {
      const state = await workspace.ensure();
      runtimeLog.info("assistant.api.retry", stateFields(state));
      sendJson(res, 200, { ok: true, state });
      return true;
    }
    if (route === ICON_MODE_ROUTE && req.method === "POST") {
      return handleIconMode(req, res);
    }
    return false;
  };
}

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

// src/host/miyoushe.js
import { createHash as createHash2 } from "node:crypto";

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
  const check = createHash2("md5").update(`salt=${salt}&t=${seconds}&r=${nonce}`).digest("hex");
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
  const { cookie, deviceId = "petit-planet", fetchImpl = globalThis.fetch, log: log3 = log } = options;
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
      const list4 = Array.isArray(data.list) ? data.list : [];
      log3.info("roles.loaded", { count: list4.length });
      return list4.map((item) => ({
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
      const list4 = Array.isArray(data.nap_list) ? data.nap_list : [];
      log3.info("residents.loaded", { count: list4.length });
      return list4.map((item) => ({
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
  const { ctx, cookie, deviceId, createClient = createMiyousheClient, log: log3 = log } = input;
  const fields = cookieFields(parseCookie(cookie));
  if (!fields.ltuid || !fields.ltoken) {
    log3.warn("bind.rejected", { reason: "missing-ltuid-or-ltoken" });
    throw new MiyousheError("auth", "Cookie \u7F3A\u5C11 ltuid \u6216 ltoken \u5B57\u6BB5");
  }
  const normalized = formatCookie(fields);
  const client = createClient({ cookie: normalized, deviceId, log: log3 });
  log3.info("bind.verify.start", { account: fields.ltuid.slice(-4) });
  const roles = await client.getGameRoles();
  if (roles.length === 0) {
    throw new MiyousheError("empty", "\u8FD9\u4E2A\u7C73\u6E38\u793E\u8D26\u53F7\u4E0B\u6CA1\u6709\u661F\u5E03\u8C37\u5730\u89D2\u8272");
  }
  const role = roles.find((item) => item.isChosen) ?? roles[0];
  const profile = await client.getRoleProfile(role.uid).catch((error) => {
    log3.warn("bind.profile.unavailable", { kind: error?.kind ?? "unknown", uid: role.uid });
    return null;
  });
  const bbsUser = await client.getUserProfile(fields.ltuid).catch((error) => {
    log3.warn("bind.avatar.unavailable", { kind: error?.kind ?? "unknown" });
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
  log3.info("bind.saved", {
    uid: binding.account.uid,
    nickname: binding.account.nickname,
    region: binding.account.region,
    hasAvatar: Boolean(binding.account.avatarUrl)
  });
  return binding;
}

// src/host/archive.js
function degrade(section, error) {
  if (error instanceof MiyousheError) {
    return { section, kind: error.kind, message: error.message };
  }
  return { section, kind: "server", message: "\u8FD9\u4E00\u90E8\u5206\u6682\u65F6\u65E0\u6CD5\u8BFB\u53D6" };
}
async function loadArchive(client, input) {
  const { uid, mysUid, now, account: bound = {}, log: log3 = log } = input;
  const startedMs = now.getTime();
  log3.info("archive.load.start", { uid, hasMysUid: Boolean(mysUid) });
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
    log3.warn("archive.section.failed", { section: name2, kind: reason.kind });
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
  log3.info("archive.load.complete", {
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
  const { deviceId = "petit-planet", now = Date.now, fetchImpl = globalThis.fetch, log: log3 } = options;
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
      log3?.info("qr.created", { ticket: ticket.slice(0, 8), ttlSec: Math.round((expiresMs - now()) / 1e3) });
      return { ticket, qrUrl, qrDataUrl, expiresAt: new Date(expiresMs).toISOString() };
    },
    async pollQrLogin(ticket) {
      const session = sessions.get(ticket);
      if (!ticket || !session) {
        return { state: "expired", message: "\u4E8C\u7EF4\u7801\u5DF2\u5931\u6548\uFF0C\u8BF7\u5237\u65B0" };
      }
      if (now() > session.expiresMs) {
        sessions.delete(ticket);
        log3?.info("qr.expired", { ticket: ticket.slice(0, 8) });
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
        log3?.warn("qr.poll.failed", { ticket: ticket.slice(0, 8), reason: cause?.message ?? "unknown" });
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
          log3?.info("qr.confirmed", { ticket: ticket.slice(0, 8), cookieFields: setCookies.length, tokens: tokens.length });
          return { state: "confirmed", cookie: cookieHeader };
        }
        log3?.warn("qr.confirmed.no_cookie", { ticket: ticket.slice(0, 8) });
        return { state: "error", message: "\u5DF2\u786E\u8BA4\uFF0C\u4F46\u6CA1\u6709\u62FF\u5230\u767B\u5F55\u51ED\u8BC1\uFF0C\u8BF7\u91CD\u8BD5\u6216\u6539\u7528 Cookie \u7ED1\u5B9A" };
      }
      if (state === "scanned") return { state: "scanned" };
      return { state: "pending" };
    }
  };
}

// src/host/routes.js
var ASSETS_DIR = join4(dirname2(fileURLToPath10(import.meta.url)), "..", "..", "assets");
var MIME = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".webp": "image/webp"
};
function sendJson2(res, status, payload) {
  const body = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(body);
}
function sendError(res, error) {
  if (error instanceof MiyousheError) {
    sendJson2(res, 200, { ok: false, error: error.toJSON() });
    return;
  }
  log.error("route.unexpected", { message: error?.message ?? String(error) });
  sendJson2(res, 500, { ok: false, error: { kind: "server", message: "\u63D2\u4EF6\u5185\u90E8\u9519\u8BEF" } });
}
function sendSnapshotJson(res, payload, etag) {
  res.statusCode = 200;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("etag", etag);
  res.setHeader("cache-control", "private, max-age=300");
  res.end(JSON.stringify(payload));
}
function etagMatches(req, etag) {
  const header = req.headers?.["if-none-match"];
  if (!header) return false;
  const normalize6 = (value) => value.trim().replace(/^W\//i, "").replace(/^"(.*)"$/, "$1");
  const target = normalize6(etag);
  return String(header).split(",").some((candidate) => candidate.trim() === "*" || normalize6(candidate) === target);
}
async function readJsonBody2(req, { invalidMessage = "\u8BF7\u6C42\u4F53\u4E0D\u662F\u5408\u6CD5 JSON" } = {}) {
  const chunks = [];
  for await (const chunk2 of req) chunks.push(Buffer.from(chunk2));
  const text = Buffer.concat(chunks).toString("utf8");
  if (text.trim() === "") return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new MiyousheError("server", invalidMessage);
  }
}
function isMarketOfficialEnabled(env = process.env) {
  return (env?.PETIT_PLANET_MARKET_OFFICIAL ?? env?.DSH_PETIT_PLANET_MARKET_OFFICIAL) !== "0";
}
function createApiHandler(ctx, runtime) {
  const handlerLog = runtime.log ?? log;
  const assistantApi = runtime.assistantWorkspace ? createAssistantWorkspaceApi({ workspace: runtime.assistantWorkspace, log: handlerLog }) : null;
  const passport = runtime.passport ?? createPassport({ deviceId: runtime.deviceId, log });
  const catalogStore = runtime.catalogStore ?? createCatalogStore({ filePath: runtime.catalogFile, log: handlerLog });
  const flowerStore = runtime.flowerStore ?? createFlowerStore({ filePath: runtime.flowerFile, log: handlerLog });
  const fishingStore = runtime.fishingStore ?? createFishingStore({ filePath: runtime.fishingFile, log: handlerLog });
  let moneyStore = runtime.moneyStore;
  const getMoneyStore = () => moneyStore ??= createMoneyStore({ filePath: runtime.moneyFile, log: handlerLog });
  let starseaStore = runtime.starseaStore;
  const getStarseaStore = () => starseaStore ??= createStarseaStore({ filePath: runtime.starseaFile, log: handlerLog });
  return async function handle(req, res) {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    if (!url.pathname.startsWith(`${ROUTE_PREFIX}/`)) return false;
    const route = url.pathname.slice(ROUTE_PREFIX.length + 1);
    try {
      if (route === "state" && req.method === "GET") {
        const binding = await readBinding(ctx);
        sendJson2(res, 200, { ok: true, bound: Boolean(binding), account: publicAccount(binding) });
        return true;
      }
      if (route === "qr/create" && req.method === "POST") {
        const qr = await passport.createQrLogin();
        sendJson2(res, 200, { ok: true, ...qr });
        return true;
      }
      if (route === "qr/poll") {
        const ticket = url.searchParams.get("ticket") ?? "";
        const result = await passport.pollQrLogin(ticket);
        if (result.state === "confirmed" && result.cookie) {
          try {
            const binding = await bindWithCookie({ ctx, cookie: result.cookie, deviceId: runtime.deviceId });
            sendJson2(res, 200, { ok: true, state: "confirmed", account: publicAccount(binding) });
          } catch (error) {
            handlerLog.error("qr.bind.failed", {
              message: error instanceof Error ? error.message : String(error)
            });
            if (error instanceof MiyousheError) {
              sendJson2(res, 200, { ok: false, error: error.toJSON() });
            } else {
              sendJson2(res, 200, {
                ok: false,
                error: { kind: "server", message: "\u626B\u7801\u6210\u529F\uFF0C\u4F46\u8BFB\u53D6\u6863\u6848\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5" }
              });
            }
          }
          return true;
        }
        sendJson2(res, 200, { ok: true, state: result.state, message: result.message });
        return true;
      }
      if (route === "binding/cookie" && req.method === "POST") {
        const body = await readJsonBody2(req);
        const binding = await bindWithCookie({ ctx, cookie: String(body.cookie ?? ""), deviceId: runtime.deviceId });
        sendJson2(res, 200, { ok: true, account: publicAccount(binding) });
        return true;
      }
      if (route === "binding/logout" && req.method === "POST") {
        await clearBinding(ctx);
        handlerLog.info("binding.cleared");
        sendJson2(res, 200, { ok: true });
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
        sendSnapshotJson(res, { ok: true, catalog }, etag);
        return true;
      }
      if (route === "flowers" && req.method === "GET") {
        const { flowers, etag } = await flowerStore.load();
        if (etagMatches(req, etag)) {
          handlerLog.info("flowers.not_modified", { etag });
          res.statusCode = 304;
          res.setHeader("etag", etag);
          res.setHeader("cache-control", "private, max-age=300");
          res.end();
          return true;
        }
        handlerLog.info("flowers.served", {
          etag,
          families: Array.isArray(flowers?.families) ? flowers.families.length : 0,
          colors: Array.isArray(flowers?.colors) ? flowers.colors.length : 0,
          recipes: countRecipes(flowers)
        });
        sendSnapshotJson(res, { ok: true, flowers }, etag);
        return true;
      }
      if (route === "fishing" && req.method === "GET") {
        const { snapshot, etag } = await fishingStore.load();
        if (!snapshot || !etag) {
          sendJson2(res, 200, {
            ok: false,
            error: { kind: "server", message: "\u653B\u7565\u6570\u636E\u6682\u65F6\u4E0D\u53EF\u7528" }
          });
          return true;
        }
        if (etagMatches(req, etag)) {
          handlerLog.info("fishing.not_modified", { etag });
          res.statusCode = 304;
          res.setHeader("etag", etag);
          res.setHeader("cache-control", "private, max-age=300");
          res.end();
          return true;
        }
        handlerLog.info("fishing.served", {
          etag,
          waters: Array.isArray(snapshot?.waters) ? snapshot.waters.length : 0,
          entries: countEntries(snapshot)
        });
        sendSnapshotJson(res, { ok: true, fishing: snapshot }, etag);
        return true;
      }
      if (route === "money" && req.method === "GET") {
        try {
          const store = getMoneyStore();
          const snapshot = await store.get();
          const etag = store.etag();
          if (!snapshot || !etag) {
            sendJson2(res, 200, {
              ok: false,
              error: { kind: "empty", message: "\u8D5A\u5927\u94B1\u6570\u636E\u6682\u65F6\u4E0D\u53EF\u7528" }
            });
            return true;
          }
          if (etagMatches(req, etag)) {
            handlerLog.info("money.not_modified", { etag });
            res.statusCode = 304;
            res.setHeader("etag", etag);
            res.setHeader("cache-control", "private, max-age=300");
            res.end();
            return true;
          }
          handlerLog.info("money.served", {
            etag,
            orders: Array.isArray(snapshot?.order) ? snapshot.order.length : 0
          });
          sendSnapshotJson(res, { ok: true, money: snapshot }, etag);
          return true;
        } catch (error) {
          handlerLog.error("money.served.failed", {
            message: error instanceof Error ? error.message : String(error)
          });
          sendJson2(res, 200, {
            ok: false,
            error: { kind: "empty", message: "\u8D5A\u5927\u94B1\u6570\u636E\u6682\u65F6\u4E0D\u53EF\u7528" }
          });
          return true;
        }
      }
      if (route === "starsea" && req.method === "GET") {
        try {
          const store = getStarseaStore();
          const snapshot = await store.get();
          const etag = store.etag();
          if (!snapshot || !etag) {
            sendJson2(res, 200, {
              ok: false,
              error: { kind: "empty", message: "\u661F\u6D77\u65C5\u884C\u6570\u636E\u6682\u65F6\u4E0D\u53EF\u7528" }
            });
            return true;
          }
          const zones = Array.isArray(snapshot?.zones) ? snapshot.zones : [];
          const islands = zones.reduce(
            (total, zone) => total + (Array.isArray(zone?.islands) ? zone.islands.length : 0),
            0
          );
          if (etagMatches(req, etag)) {
            handlerLog.info("starsea.not_modified", { etag });
            res.statusCode = 304;
            res.setHeader("etag", etag);
            res.setHeader("cache-control", "private, max-age=300");
            res.end();
            return true;
          }
          handlerLog.info("starsea.served", {
            etag,
            version: snapshot?.version ?? null,
            zones: zones.length,
            islands
          });
          sendSnapshotJson(res, { ok: true, starsea: snapshot }, etag);
          return true;
        } catch (error) {
          handlerLog.error("starsea.served.failed", {
            message: error instanceof Error ? error.message : String(error)
          });
          sendJson2(res, 200, {
            ok: false,
            error: { kind: "empty", message: "\u661F\u6D77\u65C5\u884C\u6570\u636E\u6682\u65F6\u4E0D\u53EF\u7528" }
          });
          return true;
        }
      }
      if (route === "archive" && req.method === "GET") {
        const binding = await readBinding(ctx);
        if (!binding) {
          sendJson2(res, 200, { ok: false, error: { kind: "auth", message: "\u5C1A\u672A\u7ED1\u5B9A\u7C73\u6E38\u793E\u8D26\u53F7" } });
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
        sendJson2(res, 200, { ok: true, archive });
        return true;
      }
      if (assistantApi && await assistantApi(route, req, res)) return true;
      if (route === "online" || route.startsWith("online/")) {
        const onlineRouter = runtime.onlineRouter;
        const onlineHandle = typeof onlineRouter === "function" ? onlineRouter : typeof onlineRouter?.handle === "function" ? (request) => onlineRouter.handle(request) : null;
        if (onlineHandle) {
          const sub = route === "online" ? "" : route.slice("online/".length);
          const result = await onlineHandle({ method: req.method, route: sub, url });
          sendJson2(res, result.status, result.body);
          return true;
        }
      }
      if (route === "haoxingyou" || route.startsWith("haoxingyou/")) {
        const sub = route === "haoxingyou" ? "" : route.slice("haoxingyou/".length);
        if (!isMarketOfficialEnabled()) {
          handlerLog.info("market.official.disabled", { route: sub });
          sendJson2(res, 503, {
            ok: false,
            error: { kind: "unavailable", message: "\u597D\u661F\u53CB\u5E02\u96C6\u5B98\u65B9\u9002\u914D\u5DF2\u505C\u7528" }
          });
          return true;
        }
        const marketRouter = runtime.marketRouter;
        const marketHandle = typeof marketRouter === "function" ? marketRouter : typeof marketRouter?.handle === "function" ? (request) => marketRouter.handle(request) : null;
        if (marketHandle) {
          const publishesJson = sub === "publish/preview" || sub === "publish";
          const request = { method: req.method, route: sub, url };
          if (req.method === "POST" && publishesJson) {
            try {
              request.body = await readJsonBody2(req, { invalidMessage: "\u8BF7\u6C42\u4F53\u4E0D\u662F\u6709\u6548\u7684 JSON" });
            } catch (error) {
              if (error instanceof MiyousheError) {
                handlerLog.warn("market.request.rejected", {
                  route: sub,
                  reason: "invalid-json",
                  status: 400
                });
                sendJson2(res, 400, {
                  ok: false,
                  error: { kind: "invalid", message: "\u8BF7\u6C42\u4F53\u4E0D\u662F\u6709\u6548\u7684 JSON" }
                });
                return true;
              }
              throw error;
            }
          }
          const result = await marketHandle(request);
          sendJson2(res, result.status, result.body);
          return true;
        }
      }
      sendJson2(res, 404, { ok: false, error: { kind: "server", message: `\u672A\u77E5\u63A5\u53E3 ${route}` } });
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
      const bytes = await readFile10(join4(ASSETS_DIR, name2));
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

// src/workshop/index.js
import { homedir } from "node:os";
import { join as join6, sep as sep2 } from "node:path";
import { fileURLToPath as fileURLToPath11 } from "node:url";

// src/workshop/bridge.js
import { randomBytes } from "node:crypto";

// src/workshop/constants.js
var PLUGIN_VERSION = "0.2.0";
var WORKSHOP_PAGE_VERSION = "0.1.0";
var ROUTE_PREFIX2 = "/petit-workshop";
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

// src/workshop/log.js
var PREFIX2 = "[petit-workshop]";
var VERBOSE_FLAGS2 = /* @__PURE__ */ new Set(["1", "on", "true", "yes", "verbose", "debug"]);
var SILENT_FLAGS2 = /* @__PURE__ */ new Set(["0", "off", "false", "no", "none", "silent"]);
function normalize5(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}
function resolveLogMode2({ env = {} } = {}) {
  const flag = normalize5(env.PETIT_WORKSHOP_LOG ?? env.DSH_PETIT_WORKSHOP_LOG);
  if (SILENT_FLAGS2.has(flag)) return "silent";
  if (VERBOSE_FLAGS2.has(flag)) return "verbose";
  const nodeEnv = normalize5(env.NODE_ENV);
  if (nodeEnv === "production") return "silent";
  if (nodeEnv === "development") return "verbose";
  return "silent";
}
var activeMode2 = null;
function logMode2() {
  if (activeMode2 === null) activeMode2 = resolveLogMode2({ env: process.env });
  return activeMode2;
}
function isLogEnabled2() {
  return logMode2() === "verbose";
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
function emit2(level, event, fields) {
  if (!isLogEnabled2()) return;
  const parts = [PREFIX2, `event=${event}`];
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
var log2 = {
  /** @param {string} event @param {Record<string, unknown>} [fields] */
  info: (event, fields) => emit2("info", event, fields),
  /** @param {string} event @param {Record<string, unknown>} [fields] */
  warn: (event, fields) => emit2("warn", event, fields),
  /** @param {string} event @param {Record<string, unknown>} [fields] */
  error: (event, fields) => emit2("error", event, fields),
  /** @returns {'verbose' | 'silent'} */
  mode: () => logMode2()
};

// src/workshop/bridge.js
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
  pageVersion = WORKSHOP_PAGE_VERSION,
  hostVersion = PLUGIN_VERSION,
  log: log3 = log2,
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
  const pageUrl = (sessionId, token) => `${ROUTE_PREFIX2}/?session=${encodeURIComponent(sessionId)}&token=${encodeURIComponent(token)}`;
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
      log3.warn("bridge.ensure.failed", { sessionId, stage: "call", errorCode: "page_closed" });
      call.reject(new BridgeError("page_closed", MESSAGES.pageClosed));
    }
    const disconnectLog = reason === "client" ? log3.info : log3.warn;
    disconnectLog("bridge.page.disconnect", { sessionId, reason, pendingCallFailed });
    log3.info("bridge.lease.released", { sessionId, reason });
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
      log3.warn("bridge.ensure.failed", { sessionId, stage, errorCode });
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
        log3.warn("bridge.ensure.failed", { sessionId, stage: "call", errorCode: "page_closed" });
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
    log3.info("bridge.call.delivered", fields);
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
    log3.info("bridge.page.connect", {
      sessionId: sessionId ?? "",
      pageVersion: extra.pageVersion,
      protocol: extra.protocol,
      accepted: false
    });
    log3.warn("bridge.page.connect.rejected", { sessionId: sessionId ?? "", reason });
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
    log3.info("bridge.page.connect", {
      sessionId,
      pageVersion: incomingVersion,
      protocol,
      accepted: true
    });
    log3.info("bridge.lease.acquired", { sessionId, reason: "connect" });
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
        hostVersion,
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
    const completedLog = ok ? log3.info : log3.warn;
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
      log3.warn("bridge.ensure.failed", { sessionId, stage: "occupied", errorCode: "occupied" });
      throw new BridgeError("occupied", MESSAGES.occupied);
    }
    if (lease && lease.sessionId === sessionId) {
      enqueueClientRequest(sessionId, "focus", {});
      log3.info("bridge.ensure.focus.sent", { sessionId, pageConnected: true });
      log3.info("bridge.ensure.connected", { sessionId, waitMs: 0 });
      return;
    }
    const token = issueToken(sessionId);
    log3.info("bridge.ensure.open.requested", { sessionId, timeoutMs: connectTimeoutMs });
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
        log3.warn("bridge.ensure.failed", { sessionId, stage: "connect", errorCode: "connect_timeout" });
        reject(new BridgeError("connect_timeout", MESSAGES.notReady));
      }, connectTimeoutMs);
    });
    log3.info("bridge.ensure.connected", { sessionId, waitMs: Math.max(0, now() - startedAt) });
  }
  function startCallTimer(call) {
    call.timer = setTimeout(() => {
      if (call.settled) return;
      call.settled = true;
      if (inFlight.get(call.sessionId) === call) inFlight.delete(call.sessionId);
      log3.warn("bridge.call.timed_out", {
        sessionId: call.sessionId,
        callId: call.id,
        timeoutMs: callTimeoutMs
      });
      log3.warn("bridge.ensure.failed", {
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
    log3.info("bridge.tool.call.start", startFields);
    const existing = inFlight.get(sessionId);
    if (existing) {
      log3.warn("bridge.call.rejected_busy", { sessionId, inFlightCallId: existing.id });
      log3.warn("bridge.ensure.failed", { sessionId, stage: "busy", errorCode: "busy" });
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
      log3.warn("bridge.ensure.failed", { sessionId, stage: "call", errorCode: "page_closed" });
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

// src/workshop/map-store.js
import { constants as fsConstants } from "node:fs";
import { open, copyFile, mkdir as mkdir4, readFile as readFile11, rename as rename2, rm as rm2 } from "node:fs/promises";
import { join as join5 } from "node:path";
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
function isPlainObject4(value) {
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}
function createWorkshopMapStore({ dir, maxBytes = MAX_MAP_BYTES, log: log3 = log2 }) {
  const savePath = join5(dir, SAVE_FILE);
  const prevPath = join5(dir, PREV_FILE);
  let chain = Promise.resolve();
  async function readEnvelope(path) {
    let raw;
    try {
      raw = await readFile11(path);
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
    if (!isPlainObject4(parsed) || !Number.isInteger(parsed.revision) || parsed.revision < 0 || !isPlainObject4(parsed.document)) {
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
    if (fields.outcome === "corrupt") log3.warn("map.load", fields);
    else if (fields.outcome === "read_failed") log3.error("map.load", fields);
    else log3.info("map.load", fields);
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
    const write = reason === "write_failed" ? log3.error : log3.warn;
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
    if (!isPlainObject4(document)) {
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
      const tempPath = join5(dir, `.map.save.${process.pid}.${Date.now()}.${tempCounter++}.tmp`);
      let backupWritten = false;
      try {
        await mkdir4(dir, { recursive: true });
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
        await rename2(tempPath, savePath);
      } catch {
        await rm2(tempPath, { force: true }).catch(() => {
        });
        throw reject("write_failed", expectedRevision, currentRevision);
      }
      log3.info("map.save.accepted", {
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
        log3.warn("map.restore.rejected", { reason: "no_backup" });
        throw new WorkshopMapError("no_backup", "\u6CA1\u6709\u53EF\u6062\u590D\u7684\u4E0A\u4E00\u7248\u5730\u56FE\u5907\u4EFD");
      }
      let currentRaw = null;
      try {
        await readFile11(savePath);
        currentRaw = true;
      } catch (error) {
        if (error?.code !== "ENOENT") {
          log3.error("map.restore.rejected", { reason: "read_failed" });
          throw new WorkshopMapError("read_failed", "\u5730\u56FE\u6587\u4EF6\u8BFB\u53D6\u5931\u8D25");
        }
      }
      let preserved = null;
      let tempPath = null;
      try {
        await mkdir4(dir, { recursive: true });
        if (currentRaw !== null) {
          const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-");
          const name2 = `${CORRUPT_PREFIX}${stamp}-${process.pid}-${tempCounter++}.json`;
          await copyFile(savePath, join5(dir, name2), fsConstants.COPYFILE_EXCL);
          preserved = name2;
        }
        const revision = backup.revision;
        const payload = JSON.stringify({ revision, document: backup.document });
        tempPath = join5(dir, `.map.restore.${process.pid}.${Date.now()}.${tempCounter++}.tmp`);
        const handle = await open(tempPath, "wx", 384);
        try {
          await handle.writeFile(payload, "utf8");
          await handle.sync();
        } finally {
          await handle.close();
        }
        await rename2(tempPath, savePath);
        log3.info("map.restore.accepted", { revision, preserved });
        return { revision, preserved };
      } catch (error) {
        if (tempPath !== null) await rm2(tempPath, { force: true }).catch(() => {
        });
        if (error instanceof WorkshopMapError) throw error;
        log3.error("map.restore.rejected", { reason: "write_failed" });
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

// src/workshop/static-assets.js
import { readFile as readFile12, realpath as realpath2 } from "node:fs/promises";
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
function createStaticAssets({ assetsDir, log: log3 = log2 }) {
  const base = resolve(assetsDir);
  function resolveRelative(pathname) {
    let rest = pathname.startsWith(ROUTE_PREFIX2) ? pathname.slice(ROUTE_PREFIX2.length) : pathname;
    if (pathname === ROUTE_PREFIX2) rest = "/";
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
      log3.warn("routes.static.serve", { path: pathname, status, bytes: bytes2, source });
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
      baseReal = await realpath2(base);
    } catch {
      fail(503, MESSAGES.missingAssets);
      return;
    }
    let bytes;
    try {
      const targetReal = await realpath2(target);
      if (targetReal !== baseReal && !targetReal.startsWith(baseReal + sep)) {
        fail(404, NOT_FOUND_TEXT);
        return;
      }
      bytes = await readFile12(targetReal);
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
    log3.info("routes.static.serve", {
      path: pathname,
      status: 200,
      bytes: written,
      source: isIndex ? "index" : "asset"
    });
  }
  return { assetsDir: base, serve };
}

// src/workshop/routes.js
var MAX_MAP_BODY_BYTES = MAX_MAP_BYTES + MAX_JSON_BODY_BYTES;
function sendJson3(res, status, body) {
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
    function finish4(result) {
      if (done) return;
      done = true;
      req.off("data", onData);
      req.off("end", onEnd);
      req.off("error", onError);
      req.off("aborted", onAborted);
      req.off("close", onClose);
      resolve2(result);
    }
    function onData(chunk2) {
      if (done) return;
      size += chunk2.length;
      if (size > limit) {
        finish4({ ok: false, status: 413, error: "too_large" });
        req.resume();
        return;
      }
      chunks.push(chunk2);
    }
    function onEnd() {
      if (done) return;
      const text = Buffer.concat(chunks).toString("utf8");
      if (text.trim() === "") {
        finish4({ ok: true, value: {} });
        return;
      }
      try {
        const value = JSON.parse(text);
        if (value === null || typeof value !== "object" || Array.isArray(value)) {
          finish4({ ok: false, status: invalidStatus, error: "invalid" });
          return;
        }
        finish4({ ok: true, value });
      } catch {
        finish4({ ok: false, status: invalidStatus, error: "invalid" });
      }
    }
    function onError() {
      finish4({ ok: false, status: 400, error: "invalid" });
    }
    function onAborted() {
      finish4({ ok: false, status: 400, error: "invalid", aborted: true });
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
        sendJson3(res, result.status, result.body);
      } else {
        sendJson3(res, 200, result);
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
  sendJson3(res, result.status, result.body);
}
function createWorkshopRoutes({ bridge, mapStore, assetsDir, log: log3 = log2 }) {
  const staticAssets = createStaticAssets({ assetsDir, log: log3 });
  return async function handler(req, res) {
    let safePath = "";
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      const pathname = url.pathname;
      safePath = pathname;
      if (!pathname.startsWith(ROUTE_PREFIX2)) {
        sendJson3(res, 404, { error: "not_found" });
        return;
      }
      const sub = pathname.slice(ROUTE_PREFIX2.length);
      const method = (req.method ?? "GET").toUpperCase();
      if (sub === "" || sub === "/" || !sub.startsWith("/api/")) {
        if (method !== "GET" && method !== "HEAD") {
          sendJson3(res, 405, { error: "method_not_allowed" });
          return;
        }
        await staticAssets.serve(req, res, pathname);
        return;
      }
      if (sub === "/api/client/entry") {
        if (method !== "GET") return sendJson3(res, 405, { error: "method_not_allowed" });
        const session = sessionOf(url.searchParams.get("session"));
        if (!session) return sendJson3(res, 400, { error: "missing_session" });
        const { url: pageUrl } = bridge.issueEntry(session);
        return sendJson3(res, 200, { url: pageUrl });
      }
      if (sub === "/api/client/poll") {
        if (method !== "GET") return sendJson3(res, 405, { error: "method_not_allowed" });
        const session = sessionOf(url.searchParams.get("session"));
        if (!session) return sendJson3(res, 400, { error: "missing_session" });
        return await pollWithAbort(
          req,
          res,
          (signal) => bridge.clientPoll(session, url.searchParams.get("wait") ?? void 0, signal)
        );
      }
      if (sub === "/api/page/connect") {
        if (method !== "POST") return sendJson3(res, 405, { error: "method_not_allowed" });
        const parsed = await readJson(req, MAX_JSON_BODY_BYTES);
        if (!parsed.ok) {
          if (parsed.aborted) return;
          return sendJson3(res, parsed.status, { error: parsed.error });
        }
        return sendBridgeResult(res, bridge.pageConnect(parsed.value));
      }
      if (sub === "/api/page/poll") {
        if (method !== "GET") return sendJson3(res, 405, { error: "method_not_allowed" });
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
        if (method !== "POST") return sendJson3(res, 405, { error: "method_not_allowed" });
        const parsed = await readJson(req, MAX_MAP_BODY_BYTES);
        if (!parsed.ok) {
          if (parsed.aborted) return;
          return sendJson3(res, parsed.status, { error: parsed.error });
        }
        return sendBridgeResult(res, bridge.pageResult(parsed.value));
      }
      if (sub === "/api/page/disconnect") {
        if (method !== "POST") return sendJson3(res, 405, { error: "method_not_allowed" });
        const parsed = await readJson(req, MAX_JSON_BODY_BYTES);
        if (!parsed.ok) {
          if (parsed.aborted) return;
          return sendJson3(res, parsed.status, { error: parsed.error });
        }
        return sendBridgeResult(res, bridge.pageDisconnect(parsed.value));
      }
      if (sub === "/api/page/map/restore") {
        if (method !== "POST") return sendJson3(res, 405, { error: "method_not_allowed" });
        const parsed = await readJson(req, MAX_JSON_BODY_BYTES);
        if (!parsed.ok) {
          if (parsed.aborted) return;
          return sendJson3(res, parsed.status, { error: parsed.error });
        }
        const auth = bridge.pageAuth(sessionOf(parsed.value.session), parsed.value.token);
        if (!auth.ok) return sendJson3(res, 401, { error: auth.error });
        try {
          const restored = await mapStore.restoreBackup();
          return sendJson3(res, 200, { ok: true, revision: restored.revision });
        } catch (error) {
          if (error instanceof WorkshopMapError) {
            if (error.code === "no_backup") return sendJson3(res, 404, { error: "no_backup" });
            if (error.code === "read_failed") return sendJson3(res, 500, { error: "read_failed" });
          }
          return sendJson3(res, 500, { error: "restore_failed" });
        }
      }
      if (sub === "/api/page/map") {
        if (method !== "GET" && method !== "POST") {
          return sendJson3(res, 405, { error: "method_not_allowed" });
        }
        if (method === "GET") {
          const auth2 = bridge.pageAuth(
            url.searchParams.get("session") ?? "",
            url.searchParams.get("token") ?? ""
          );
          if (!auth2.ok) return sendJson3(res, 401, { error: auth2.error });
          try {
            const { document, revision } = await mapStore.load();
            return sendJson3(res, 200, { revision, document });
          } catch (error) {
            if (error instanceof WorkshopMapError && error.code === "corrupt") {
              const backupAvailable = await mapStore.backupAvailable();
              return sendJson3(res, 422, { error: "corrupt", backupAvailable });
            }
            return sendJson3(res, 500, { error: "read_failed" });
          }
        }
        const parsed = await readJson(req, MAX_MAP_BODY_BYTES, 422);
        if (!parsed.ok) {
          if (parsed.aborted) return;
          if (parsed.status === 413) {
            log3.warn("map.save.rejected", {
              reason: "too_large",
              expectedRevision: null,
              currentRevision: null
            });
          }
          return sendJson3(res, parsed.status, { error: parsed.error });
        }
        const body = parsed.value;
        const auth = bridge.pageAuth(sessionOf(body.session), body.token);
        if (!auth.ok) return sendJson3(res, 401, { error: auth.error });
        try {
          const saved = await mapStore.save({
            expectedRevision: body.expectedRevision,
            document: body.document
          });
          return sendJson3(res, 200, { ok: true, revision: saved.revision });
        } catch (error) {
          if (error instanceof WorkshopMapError) {
            if (error.code === "conflict") {
              return sendJson3(res, 409, { error: "conflict", currentRevision: error.currentRevision });
            }
            if (error.code === "too_large") return sendJson3(res, 413, { error: "too_large" });
            if (error.code === "invalid") return sendJson3(res, 422, { error: "invalid" });
          }
          return sendJson3(res, 500, { error: "write_failed" });
        }
      }
      return sendJson3(res, 404, { error: "not_found" });
    } catch (error) {
      log3.error("routes.error", {
        path: safePath,
        message: error instanceof Error ? error.message : String(error)
      });
      if (!res.headersSent && !res.destroyed && !res.writableEnded) sendJson3(res, 500, { error: "internal" });
      else if (!res.writableEnded) res.end();
    }
  };
}

// src/workshop/tools.js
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
function createWorkshopTools({ bridge, log: log3 = log2 }) {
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
        log3.warn("tool.workshop.run_script", {
          sessionId: "",
          codeLength,
          outcome: "invalid",
          durationMs: 0,
          errorCode: "no_session"
        });
        return MESSAGES.invalidSession;
      }
      if (typeof code !== "string" || code.trim() === "") {
        log3.warn("tool.workshop.run_script", {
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
        log3.info("tool.workshop.run_script", {
          sessionId,
          codeLength,
          outcome: "ok",
          durationMs: Date.now() - startedAt,
          errorCode: ""
        });
        return textOutput(result);
      } catch (error) {
        const errorCode = errorCodeOf(error);
        log3.warn("tool.workshop.run_script", {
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
        log3.warn("tool.workshop.guide", {
          sessionId: "",
          section,
          outcome: "invalid",
          chars: 0
        });
        return MESSAGES.invalidSession;
      }
      if (!GUIDE_SECTIONS.includes(section)) {
        log3.warn("tool.workshop.guide", {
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
        log3.info("tool.workshop.guide", {
          sessionId,
          section,
          outcome: "ok",
          chars: result.length
        });
        return result;
      } catch (error) {
        log3.warn("tool.workshop.guide", {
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
function registerWorkshopTools(ctx, { bridge, log: log3 = log2 }) {
  const tools = createWorkshopTools({ bridge, log: log3 });
  const names = tools.map((tool) => tool.name);
  const disposers = tools.map((tool) => ctx.tools.register(tool));
  log3.info("tools.register", { count: tools.length, names: names.join(",") });
  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    for (let index = disposers.length - 1; index >= 0; index -= 1) {
      try {
        const dispose = disposers[index];
        if (typeof dispose === "function") dispose();
      } catch (error) {
        log3.warn("tools.dispose.failed", {
          name: names[index] ?? "",
          message: error instanceof Error ? error.message : String(error)
        });
      }
    }
    log3.info("tools.dispose", { names: names.join(",") });
  };
}

// src/workshop/index.js
function registerSessionDisposed(ctx, bridge) {
  if (typeof ctx?.on !== "function") return () => {
  };
  return ctx.on("session/disposed", (session) => {
    const sessionId = typeof session?.id === "string" ? session.id : "";
    if (sessionId !== "") bridge.endSession(sessionId);
  });
}
function resolveStoreDir(env = process.env) {
  const configured = typeof env.DSH_HOME === "string" ? env.DSH_HOME.trim() : "";
  const home = configured !== "" ? configured : join6(homedir(), ".dsh");
  return join6(home, "petit_workshop");
}
function resolveAssetsDir() {
  const here = fileURLToPath11(new URL(".", import.meta.url));
  const packageRoot = here.endsWith(`${sep2}lib${sep2}`) ? join6(here, "..") : join6(here, "..", "..");
  return join6(packageRoot, "assets", "workshop", "page");
}
function apply(ctx) {
  const mapStore = createWorkshopMapStore({ dir: resolveStoreDir() });
  const bridge = createWorkshopBridge({
    mapStore,
    pageVersion: WORKSHOP_PAGE_VERSION,
    hostVersion: PLUGIN_VERSION
  });
  const routes = createWorkshopRoutes({ bridge, mapStore, assetsDir: resolveAssetsDir() });
  ctx.effect(() => () => bridge.close(), "petit-workshop: bridge");
  ctx.effect(
    () => ctx.webServer.register({ kind: "prefix", path: ROUTE_PREFIX2, handler: routes }),
    "petit-workshop: routes"
  );
  ctx.effect(() => registerWorkshopTools(ctx, { bridge }), "petit-workshop: tools");
  ctx.effect(
    () => registerSessionDisposed(ctx, bridge),
    "petit-workshop: session disposed"
  );
}

// src/host/index.js
var ASSISTANT_API_ROUTES = ["assistant/state", "assistant/retry", "assistant/icon-mode"];
var name = PLUGIN_ID;
var inject = ["webServer", "credentials", "tools"];
async function fetchGlobal(...args) {
  if (typeof globalThis.fetch !== "function") throw new Error("fetch unavailable");
  return await globalThis.fetch(...args);
}
function scheduleAssistantEnsure(workspace, logger = log) {
  const reportDispatchFailure = (error) => {
    logger.error("assistant.ensure.dispatch.failed", {
      message: error instanceof Error ? error.message : String(error)
    });
  };
  let ensureScheduled = false;
  try {
    const pending = workspace.ensure();
    ensureScheduled = true;
    if (typeof pending?.catch === "function") void pending.catch(reportDispatchFailure);
  } catch (error) {
    reportDispatchFailure(error);
  }
  return ensureScheduled;
}
function apply2(ctx) {
  const deviceId = randomUUID2();
  const baseCatalogStore = createCatalogStore({ log });
  const codexOverlayPath = resolveCodexOverlayPath();
  const catalogStore = createCodexDataStore({
    baseStore: baseCatalogStore,
    overlayFile: codexOverlayPath,
    log
  });
  const codexBwikiSource = createCodexBwikiSource({ log });
  const codexGameDataSource = createCodexGameDataSource({ log });
  const codexRefreshEngine = createCodexRefreshEngine({
    baseStore: baseCatalogStore,
    dataStore: catalogStore,
    overlayFile: codexOverlayPath,
    bwikiSource: codexBwikiSource,
    gameDataLoader: codexGameDataSource,
    log
  });
  const flowerStore = createFlowerStore({ log });
  const fishingStore = createFishingStore({ log });
  const moneyStore = createMoneyStore({ log });
  const starseaStore = createStarseaStore({ log });
  const onlineSource = createOnlineSource({ log });
  const onlineGateway = createOnlineGateway({ source: onlineSource, catalogStore, log });
  const onlineLookup = createOnlineItemLookup({ catalogStore, log });
  const onlineRouter = createOnlineRouter({ gateway: onlineGateway, lookup: onlineLookup, log });
  const marketSource = createMarketSource({
    fetchImpl: fetchGlobal,
    now: () => /* @__PURE__ */ new Date(),
    log
  });
  const marketAuth = createMarketAuth({
    source: marketSource,
    readBinding: () => readBinding(ctx),
    now: Date.now,
    log
  });
  const marketService = createMarketService({
    auth: marketAuth,
    source: marketSource,
    now: Date.now,
    log
  });
  const marketWriter = createXbgdtoolWriter({
    fetchImpl: fetchGlobal,
    now: Date.now,
    log
  });
  const marketDayProvider = async () => {
    const overview = await onlineGateway.overview();
    return { day: overview?.data?.gameDay, crops: overview?.data?.crops };
  };
  const marketPublisher = createMarketPublisher({
    auth: marketAuth,
    source: marketSource,
    service: marketService,
    lookup: onlineLookup,
    writer: marketWriter,
    getDayContext: marketDayProvider,
    now: Date.now,
    log
  });
  const marketRouter = createMarketRouter({
    service: marketService,
    publish: marketPublisher,
    log
  });
  const assistantWorkspace = createAssistantWorkspace({ ctx, log });
  const api = createApiHandler(ctx, {
    deviceId,
    catalogStore,
    flowerStore,
    fishingStore,
    moneyStore,
    starseaStore,
    assistantWorkspace,
    onlineRouter,
    marketRouter
  });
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
  ctx.effect(
    () => registerCodexTools(ctx, { store: catalogStore, refresher: codexRefreshEngine, log }),
    "petit-planet: codex tools"
  );
  ctx.effect(() => registerFlowerTools(ctx, { store: flowerStore }), "petit-planet: flower tools");
  ctx.effect(() => registerFishingTools(ctx, { store: fishingStore }), "petit-planet: fishing tools");
  ctx.effect(() => registerMoneyTools(ctx, { store: moneyStore }), "petit-planet: money tools");
  ctx.effect(() => registerStarseaTools(ctx, { store: starseaStore }), "petit-planet: starsea tools");
  ctx.effect(
    () => registerOnlineTools(ctx, { gateway: onlineGateway, lookup: onlineLookup, log }),
    "petit-planet: online tools"
  );
  apply(ctx);
  const fishing = fishingStore.get();
  log.info("fishing.ready", {
    loaded: Boolean(fishing),
    entries: fishing ? countEntries(fishing) : 0
  });
  const ensureScheduled = scheduleAssistantEnsure(assistantWorkspace, log);
  log.info("assistant.wiring", {
    routes: ASSISTANT_API_ROUTES,
    workspace: Boolean(assistantWorkspace),
    ensureScheduled
  });
  log.info("online.wiring", {
    routePrefix: `${ROUTE_PREFIX}/online`,
    tool: "planet_online_codes",
    region: "cn",
    readOnly: true
  });
  log.info("market.wiring", {
    enabled: true,
    officialEnabled: isMarketOfficialEnabled(),
    hasLookup: Boolean(onlineLookup),
    hasDayProvider: typeof marketDayProvider === "function"
  });
  log.info("codex.wiring", {
    overlay: true,
    refreshTool: "planet_codex_refresh",
    refresher: Boolean(codexRefreshEngine)
  });
  log.info("plugin.ready", { route: ROUTE_PREFIX, assets: ASSET_PREFIX, online: true });
  log.info("plugin.log.mode", { mode: log.mode() });
}
export {
  apply2 as apply,
  inject,
  name,
  scheduleAssistantEnsure
};
