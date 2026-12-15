/**
 * Host-side assistant workspace state machine.
 *
 * Resolves the workspace directory, ensures a DSH workspace record for it,
 * mounts matching sessions once for a freshly created record, and keeps the
 * managed AGENTS.md instructions up to date. Optional DSH services are looked
 * up lazily through `ctx.get(...)`; every failure is soft and surfaced through
 * the state object and structured logs.
 */

import { mkdir, realpath } from 'node:fs/promises'
import { homedir as osHomedir } from 'node:os'
import { join } from 'node:path'

import { ensureAssistantInstructions } from './assistant-instructions.js'
import { log as defaultLog } from './log.js'

const DEFAULT_TITLE = '谷地助理'
const EMOJI_TITLE = '🌳 谷地助理'
const INITIALIZE_TIMEOUT_MS = 15000
// Public state contract. `sessions` is deliberately absent: mounting is an
// internal step and must never leak into `state.stage` or failed states.
const CONTRACT_STAGES = ['directory', 'registry', 'create', 'title', 'instructions']
// Internal steps used only for resume logging; `sessions` may appear here.
const RESUME_STEPS = ['directory', 'registry', 'create', 'title', 'sessions', 'instructions']

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error)
}

function isFunction(value) {
  return typeof value === 'function'
}

function classifyTitle(title) {
  if (title === DEFAULT_TITLE) return 'default'
  if (title === EMOJI_TITLE) return 'emoji'
  return 'custom'
}

function titleClassOrMissing(title) {
  if (typeof title !== 'string' || title.length === 0) return 'missing'
  return classifyTitle(title)
}

function titleOf(record) {
  return record && typeof record.title === 'string' ? record.title : ''
}

function contractStageOf(stage, fallback = 'registry') {
  if (CONTRACT_STAGES.includes(stage)) return stage
  // There is no public `sessions` stage; map mount-chain failures to the
  // post-title maintenance stage the retry continues from.
  if (stage === 'sessions') return 'instructions'
  return CONTRACT_STAGES.includes(fallback) ? fallback : 'registry'
}

/**
 * Resolve the assistant workspace directory: `$DSH_HOME` when non-blank,
 * otherwise `~/.dsh`, then `planet_assistant`.
 *
 * @param {{ env?: Record<string, string | undefined>, homedir?: string }} [options]
 * @returns {string}
 */
export function resolveAssistantWorkspacePath({ env = process.env, homedir = osHomedir() } = {}) {
  const configured = typeof env?.DSH_HOME === 'string' ? env.DSH_HOME.trim() : ''
  const base = configured.length > 0 ? configured : join(homedir, '.dsh')
  return join(base, 'planet_assistant')
}

function homeSourceOf(env) {
  return typeof env?.DSH_HOME === 'string' && env.DSH_HOME.trim().length > 0 ? 'DSH_HOME' : 'default'
}

function createBoundedSignal() {
  if (typeof AbortSignal !== 'undefined' && isFunction(AbortSignal.timeout)) {
    try {
      return AbortSignal.timeout(INITIALIZE_TIMEOUT_MS)
    } catch {
      // Fall through to a manual controller below.
    }
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(new Error('workspace initialization timed out')), INITIALIZE_TIMEOUT_MS)
  if (isFunction(timer?.unref)) timer.unref()
  return controller.signal
}

async function toArray(value) {
  if (value === null || value === undefined) return []
  if (Array.isArray(value)) return value
  if (typeof value !== 'string' && isFunction(value[Symbol.iterator])) return Array.from(value)
  if (typeof value !== 'string' && isFunction(value[Symbol.asyncIterator])) {
    const items = []
    for await (const item of value) items.push(item)
    return items
  }
  return null
}

async function listOf(listFunction) {
  const value = await listFunction()
  const items = await toArray(value)
  if (items === null) throw new Error('workspace registry list returned an unsupported value')
  return items
}

async function lookupWorkspace(registry, id) {
  if (!registry || typeof registry !== 'object') return undefined
  if (isFunction(registry.get)) {
    try {
      const found = await registry.get(id)
      if (found) return found
    } catch {
      // Fall back to a bounded list scan.
    }
  }
  if (isFunction(registry.list)) {
    try {
      const items = await listOf(() => registry.list())
      return items.find((item) => item && item.id === id)
    } catch {
      return undefined
    }
  }
  return undefined
}

function sessionHeaderOf(item) {
  if (!item || typeof item !== 'object') return null
  if (item.header && typeof item.header === 'object') return item.header
  return item
}

async function readSessionSource(source, label, log) {
  if (!source || !isFunction(source.list)) return []
  try {
    const value = await source.list()
    const items = await toArray(value)
    if (items === null) return []
    return items.map((item) => {
      const header = sessionHeaderOf(item)
      if (!header || typeof header !== 'object') return null
      return {
        id: header.id,
        cwd: header.cwd,
        createdAt: header.createdAt,
        archived: Boolean(item?.archived ?? header.archived),
      }
    }).filter(Boolean)
  } catch (error) {
    log.warn('assistant.sessions.source.failed', { source: label, message: errorMessage(error) })
    return []
  }
}

async function collectCtxSessions(persistence, live, log) {
  const snapshots = await readSessionSource(persistence, 'sessionPersistence', log)
  const sessions = await readSessionSource(live, 'sessions', log)
  return [...snapshots, ...sessions]
}

/**
 * Normalize injected services and the real DSH services once per operation.
 * Injected functions always win; real services are optional and may be absent.
 */
function buildServices(ctx, injected, log) {
  const provided = injected && typeof injected === 'object' ? injected : {}
  const safeGet = (name) => {
    if (!isFunction(ctx?.get)) return undefined
    try {
      return ctx.get(name)
    } catch {
      return undefined
    }
  }
  const registry = safeGet('workspaceRegistry')
  const controller = safeGet('workspaceController')
  const persistence = safeGet('sessionPersistence')
  const liveSessions = safeGet('sessions')

  const listWorkspaces = isFunction(provided.listWorkspaces)
    ? provided.listWorkspaces
    : registry && isFunction(registry.list)
      ? () => registry.list()
      : null

  const createWorkspace = isFunction(provided.createWorkspace)
    ? provided.createWorkspace
    : registry && isFunction(registry.create)
      ? (input) => registry.create(input.path, input.title)
      : null

  const setWorkspaceTitle = isFunction(provided.setWorkspaceTitle)
    ? provided.setWorkspaceTitle
    : registry
      ? async (id, title) => {
          const workspace = await lookupWorkspace(registry, id)
          if (!workspace || !isFunction(workspace.setTitle)) {
            throw new Error('workspace record unavailable for title update')
          }
          await workspace.setTitle(title)
        }
      : null

  const initializeDefaultWorkspace = isFunction(provided.initializeDefaultWorkspace)
    ? provided.initializeDefaultWorkspace
    : controller && isFunction(controller.initializeDefault)
      ? (signal) => controller.initializeDefault(signal)
      : null

  const listSessions = isFunction(provided.listSessions)
    ? provided.listSessions
    : persistence || liveSessions
      ? () => collectCtxSessions(persistence, liveSessions, log)
      : null

  const attachSession = isFunction(provided.attachSession)
    ? provided.attachSession
    : registry
      ? async (workspaceId, sessionId) => {
          const workspace = await lookupWorkspace(registry, workspaceId)
          if (!workspace || !isFunction(workspace.attachSession)) {
            throw new Error('workspace record unavailable for session attach')
          }
          await workspace.attachSession(sessionId)
        }
      : null

  return {
    listWorkspaces,
    createWorkspace,
    setWorkspaceTitle,
    initializeDefaultWorkspace,
    listSessions,
    attachSession,
  }
}

function timeValue(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (value instanceof Date) return value.getTime()
  if (typeof value === 'string') {
    const parsed = Date.parse(value)
    return Number.isNaN(parsed) ? 0 : parsed
  }
  return 0
}

async function attachMatchingSessions({ svc, workspaceId, canonicalPath, log }) {
  let raw = []
  if (isFunction(svc.listSessions)) {
    try {
      const value = await svc.listSessions()
      raw = (await toArray(value)) ?? []
    } catch (error) {
      log.warn('assistant.sessions.list.failed', { message: errorMessage(error) })
      raw = []
    }
  }

  const seen = new Set()
  const candidates = []
  for (const item of raw) {
    const header = sessionHeaderOf(item)
    if (!header || typeof header !== 'object') continue
    if (header.id === undefined || header.id === null || header.id === '') continue
    const id = String(header.id)
    if (seen.has(id)) continue
    seen.add(id)
    candidates.push({
      id,
      cwd: header.cwd,
      createdAt: header.createdAt,
      archived: Boolean(header.archived ?? item?.archived),
    })
  }

  const matched = []
  for (const candidate of candidates) {
    if (typeof candidate.cwd !== 'string' || candidate.cwd.length === 0) continue
    let sessionPath
    try {
      sessionPath = await realpath(candidate.cwd)
    } catch {
      continue
    }
    if (sessionPath === canonicalPath) matched.push(candidate)
  }

  matched.sort((left, right) => timeValue(left.createdAt) - timeValue(right.createdAt))
  log.info('assistant.sessions.scan', {
    total: candidates.length,
    matched: matched.length,
    archivedIncluded: true,
  })

  let attached = 0
  let failed = 0
  for (const session of matched) {
    if (!isFunction(svc.attachSession)) {
      failed += 1
      log.warn('assistant.session.attach.failed', {
        workspaceId,
        sessionId: session.id,
        message: 'session attach service unavailable',
      })
      continue
    }
    try {
      await svc.attachSession(workspaceId, session.id)
      attached += 1
    } catch (error) {
      failed += 1
      log.warn('assistant.session.attach.failed', {
        workspaceId,
        sessionId: session.id,
        message: errorMessage(error),
      })
    }
  }

  log.info('assistant.sessions.attached', {
    workspaceId,
    matched: matched.length,
    attached,
    failed,
  })
  return { attached, failed, matched: matched.length, total: candidates.length }
}

/**
 * Create the assistant workspace state machine.
 *
 * @param {{
 *   ctx?: { get?: (name: string) => unknown },
 *   log?: { info: Function, warn: Function, error: Function },
 *   env?: Record<string, string | undefined>,
 *   homedir?: string,
 *   services?: Record<string, Function | undefined>,
 * }} [options]
 * @returns {{ getState: () => object, ensure: () => Promise<object>, setIconMode: (mode: 'css' | 'emoji') => Promise<object> }}
 */
export function createAssistantWorkspace({ ctx, log = defaultLog, env, homedir, services } = {}) {
  const runtimeLog = log ?? defaultLog
  const runtimeEnv = env ?? process.env
  const runtimeHomedir = homedir ?? osHomedir()

  const state = {
    status: 'pending',
    workspaceId: null,
    path: resolveAssistantWorkspacePath({ env: runtimeEnv, homedir: runtimeHomedir }),
    title: '',
    stage: null,
    message: null,
    iconMode: null,
  }

  // Per-instance progress that survives retries.
  let createdWorkspaceId = null
  let titleMeta = null // { observedTitle: string, settled: boolean }
  let mountDone = false
  let phase = null

  let tail = Promise.resolve()
  let ensureInFlight = null

  function getState() {
    return { ...state }
  }

  function enqueue(task) {
    const run = tail.then(task, task)
    tail = run.then(
      () => undefined,
      () => undefined,
    )
    return run
  }

  function resumeSteps(fromStage) {
    if (fromStage === 'instructions') {
      const steps = []
      if (createdWorkspaceId !== null && !mountDone) steps.push('sessions')
      steps.push('instructions')
      return steps
    }
    const index = RESUME_STEPS.indexOf(fromStage)
    const remaining = index === -1 ? [...RESUME_STEPS] : RESUME_STEPS.slice(index)
    return remaining.filter(
      (step) => step !== 'sessions' || (createdWorkspaceId !== null && !mountDone),
    )
  }

  function fail(stage, message) {
    const safeStage = contractStageOf(stage, CONTRACT_STAGES.includes(state.stage) ? state.stage : 'registry')
    state.status = 'failed'
    state.stage = safeStage
    state.message = message
    runtimeLog.error('assistant.ensure.failed', {
      stage: safeStage,
      workspaceId: state.workspaceId,
      path: state.path,
      message,
    })
    return getState()
  }

  async function runEnsureInner() {
    // 1. Directory
    phase = 'directory'
    const homeSource = homeSourceOf(runtimeEnv)
    const resolvedPath = resolveAssistantWorkspacePath({ env: runtimeEnv, homedir: runtimeHomedir })
    state.path = resolvedPath
    state.stage = 'directory'
    runtimeLog.info('assistant.dir.resolve', { homeSource, path: resolvedPath, stage: 'directory' })

    let canonicalPath
    try {
      await mkdir(resolvedPath, { recursive: true })
      canonicalPath = await realpath(resolvedPath)
    } catch (error) {
      return fail('directory', errorMessage(error))
    }
    state.path = canonicalPath
    runtimeLog.info('assistant.dir.ready', { path: canonicalPath, stage: 'directory' })

    // 2. Registry availability
    const svc = buildServices(ctx, services, runtimeLog)
    phase = 'registry'
    state.stage = 'registry'
    if (!isFunction(svc.listWorkspaces)) {
      const message = 'workspace registry unavailable'
      runtimeLog.warn('assistant.registry.unavailable', {
        available: false,
        count: 0,
        stage: 'registry',
        message,
      })
      return fail('registry', message)
    }

    let records
    try {
      records = await listOf(svc.listWorkspaces)
    } catch (error) {
      const message = errorMessage(error)
      runtimeLog.warn('assistant.registry.unavailable', {
        available: false,
        count: 0,
        stage: 'registry',
        message,
      })
      return fail('registry', message)
    }
    runtimeLog.info('assistant.registry.ready', {
      available: true,
      count: records.length,
      stage: 'registry',
    })

    // 3. Optionally initialize the default DSH workspace when the registry is empty
    if (records.length === 0) {
      if (isFunction(svc.initializeDefaultWorkspace)) {
        let outcome = 'created'
        let message = 'initialized'
        try {
          const result = await svc.initializeDefaultWorkspace(createBoundedSignal())
          if (!result) {
            outcome = 'failed'
            message = 'initializer-returned-no-workspace'
          }
        } catch (error) {
          outcome = 'failed'
          message = errorMessage(error)
        }
        const level = outcome === 'failed' ? 'warn' : 'info'
        runtimeLog[level]('assistant.default-workspace', { attempted: true, outcome, message })
      } else {
        runtimeLog.info('assistant.default-workspace', {
          attempted: false,
          outcome: 'unavailable',
          message: 'default workspace initializer unavailable',
        })
      }
      try {
        records = await listOf(svc.listWorkspaces)
      } catch (error) {
        const message = errorMessage(error)
        runtimeLog.warn('assistant.registry.unavailable', {
          available: false,
          count: 0,
          stage: 'registry',
          message,
        })
        return fail('registry', message)
      }
    } else {
      runtimeLog.info('assistant.default-workspace', {
        attempted: false,
        outcome: 'skipped-not-empty',
        message: 'registry-not-empty',
      })
    }

    // 4. Reuse an existing record at the canonical path, or create a new one
    let record = null
    for (const item of records) {
      if (!item || typeof item !== 'object' || typeof item.path !== 'string') continue
      if (item.path === canonicalPath) {
        record = item
        break
      }
      try {
        if ((await realpath(item.path)) === canonicalPath) {
          record = item
          break
        }
      } catch {
        // A record whose directory vanished is not a match.
      }
    }

    let reused = false
    let owned = false
    let attachedCount = 0

    if (record) {
      reused = true
      state.workspaceId = record.id
      state.title = titleOf(record)
      owned = createdWorkspaceId !== null && createdWorkspaceId === record.id
      if (!owned) {
        createdWorkspaceId = null
        titleMeta = null
      }
      runtimeLog.info('assistant.workspace.reused', {
        workspaceId: record.id,
        titleClass: classifyTitle(titleOf(record)),
      })
    } else {
      if (!isFunction(svc.createWorkspace)) {
        return fail('create', 'workspace create service unavailable')
      }
      phase = 'create'
      state.stage = 'create'
      let created
      try {
        created = await svc.createWorkspace({ path: canonicalPath, title: DEFAULT_TITLE })
      } catch (error) {
        return fail('create', errorMessage(error))
      }

      let readback = null
      try {
        const latest = await listOf(svc.listWorkspaces)
        const createdId = created?.id
        const byId = createdId === undefined || createdId === null || createdId === ''
          ? null
          : latest.find((item) => item && item.id === createdId) ?? null
        readback = byId ?? latest.find((item) => item && item.path === canonicalPath) ?? null
      } catch {
        readback = null
      }
      const recordId = readback?.id ?? created?.id
      if (recordId === undefined || recordId === null || recordId === '') {
        return fail('create', 'workspace record unavailable after create')
      }
      let title = ''
      if (readback) title = typeof readback.title === 'string' ? readback.title : ''
      else if (created && typeof created.title === 'string') title = created.title

      record = readback ?? { id: recordId, path: canonicalPath, title }
      createdWorkspaceId = recordId
      titleMeta = { observedTitle: title, settled: false }
      mountDone = false
      owned = true
      state.workspaceId = recordId
      state.title = title
      runtimeLog.info('assistant.workspace.created', {
        workspaceId: recordId,
        titleAdopted: title === DEFAULT_TITLE,
      })
    }

    // 5. Title fallback for a record created by this ensure flow
    if (owned && titleMeta && !titleMeta.settled) {
      phase = 'title'
      state.stage = 'title'
      let currentTitle
      if (reused) {
        try {
          const latest = await listOf(svc.listWorkspaces)
          const found = latest.find((item) => item && item.id === record.id)
          if (!found) {
            const message = 'workspace record unavailable while reading title'
            runtimeLog.warn('assistant.title.fallback', {
              workspaceId: record.id,
              outcome: 'failed',
              message,
            })
            return fail('title', message)
          }
          currentTitle = titleOf(found)
        } catch (error) {
          const message = errorMessage(error)
          runtimeLog.warn('assistant.title.fallback', {
            workspaceId: record.id,
            outcome: 'failed',
            message,
          })
          return fail('title', message)
        }
      } else {
        currentTitle = state.title
      }

      if (currentTitle === DEFAULT_TITLE) {
        titleMeta.settled = true
        state.title = currentTitle
        runtimeLog.info('assistant.title.fallback', {
          workspaceId: record.id,
          outcome: 'unchanged',
          message: 'title-already-default',
        })
      } else if (currentTitle === titleMeta.observedTitle) {
        if (!isFunction(svc.setWorkspaceTitle)) {
          const message = 'workspace title service unavailable'
          runtimeLog.warn('assistant.title.fallback', {
            workspaceId: record.id,
            outcome: 'failed',
            message,
          })
          return fail('title', message)
        }
        try {
          await svc.setWorkspaceTitle(record.id, DEFAULT_TITLE)
        } catch (error) {
          const message = errorMessage(error)
          runtimeLog.warn('assistant.title.fallback', {
            workspaceId: record.id,
            outcome: 'failed',
            message,
          })
          return fail('title', message)
        }
        titleMeta.settled = true
        state.title = DEFAULT_TITLE
        runtimeLog.info('assistant.title.fallback', {
          workspaceId: record.id,
          outcome: 'written',
          message: 'title-restored',
        })
      } else {
        titleMeta.settled = true
        state.title = currentTitle
        runtimeLog.info('assistant.title.fallback', {
          workspaceId: record.id,
          outcome: 'skipped-custom',
          message: 'title-changed-by-user',
        })
      }
    }

    // 6. Mount matching sessions, only for a record created by this flow
    if (owned && !mountDone) {
      phase = 'sessions'
      let mountError = null
      try {
        const mounted = await attachMatchingSessions({
          svc,
          workspaceId: record.id,
          canonicalPath,
          log: runtimeLog,
        })
        attachedCount = mounted.attached
      } catch (error) {
        mountError = error
        runtimeLog.warn('assistant.sessions.failed', {
          workspaceId: record.id,
          message: errorMessage(error),
        })
      } finally {
        // Completed once the attempt ends: a retry must never enumerate or
        // attach sessions again, even when individual attaches failed.
        mountDone = true
      }
      if (mountError) {
        return fail(contractStageOf('sessions', state.stage), errorMessage(mountError))
      }
    }

    // 7. Always maintain the managed AGENTS.md block
    phase = 'instructions'
    state.stage = 'instructions'
    try {
      await ensureAssistantInstructions({ dir: canonicalPath, log: runtimeLog })
    } catch (error) {
      return fail('instructions', errorMessage(error))
    }

    // 8. Ready
    state.status = 'ready'
    state.stage = null
    state.message = null
    state.iconMode = null
    createdWorkspaceId = null
    titleMeta = null
    runtimeLog.info('assistant.ensure.ready', {
      workspaceId: state.workspaceId,
      path: canonicalPath,
      reused,
      titleClass: classifyTitle(state.title),
      attached: attachedCount,
    })
    return getState()
  }

  async function runEnsure() {
    try {
      return await runEnsureInner()
    } catch (error) {
      return fail(contractStageOf(phase, state.stage), errorMessage(error))
    }
  }

  function ensure() {
    if (ensureInFlight) {
      runtimeLog.info('assistant.ensure.coalesced', { inFlight: true })
      return ensureInFlight
    }

    const previousStatus = state.status
    const previousStage = state.stage
    const previousWorkspaceId = state.workspaceId
    runtimeLog.info('assistant.ensure.start', { status: previousStatus })
    state.status = 'pending'
    state.stage = null
    state.message = null

    const work = enqueue(async () => {
      phase = null
      if (previousStatus === 'failed') {
        runtimeLog.info('assistant.ensure.resume', {
          workspaceId: previousWorkspaceId,
          fromStage: previousStage,
          steps: resumeSteps(previousStage),
        })
      }
      return runEnsure()
    })

    const promise = work
      .then(
        () => getState(),
        (error) => {
          return fail(contractStageOf(phase, state.stage), errorMessage(error))
        },
      )
      .then((result) => {
        if (ensureInFlight === promise) ensureInFlight = null
        return result
      })

    ensureInFlight = promise
    return promise
  }

  async function runIconMode(requestedMode) {
    const workspaceId = state.workspaceId
    if (!workspaceId) {
      runtimeLog.info('assistant.icon.mode', {
        workspaceId: null,
        requestedMode,
        currentTitleClass: 'missing',
        action: 'skipped-no-workspace',
        newTitleClass: 'missing',
        reason: 'no-workspace',
      })
      return
    }

    const svc = buildServices(ctx, services, runtimeLog)
    if (!isFunction(svc.listWorkspaces)) {
      runtimeLog.info('assistant.icon.mode', {
        workspaceId,
        requestedMode,
        currentTitleClass: 'missing',
        action: 'skipped-no-workspace',
        newTitleClass: 'missing',
        reason: 'registry-unavailable',
      })
      return
    }

    let records
    try {
      records = await listOf(svc.listWorkspaces)
    } catch (error) {
      const message = errorMessage(error)
      runtimeLog.info('assistant.icon.mode', {
        workspaceId,
        requestedMode,
        currentTitleClass: 'missing',
        action: 'noop',
        newTitleClass: 'missing',
        reason: 'read-failed',
      })
      runtimeLog.error('assistant.icon.failed', { workspaceId, requestedMode, message })
      return
    }

    const record = records.find((item) => item && item.id === workspaceId)
    if (!record) {
      runtimeLog.info('assistant.icon.mode', {
        workspaceId,
        requestedMode,
        currentTitleClass: 'missing',
        action: 'noop',
        newTitleClass: 'missing',
        reason: 'workspace-missing',
      })
      return
    }

    const currentClass = titleClassOrMissing(record.title)
    if (currentClass === 'missing') {
      runtimeLog.info('assistant.icon.mode', {
        workspaceId,
        requestedMode,
        currentTitleClass: 'missing',
        action: 'noop',
        newTitleClass: 'missing',
        reason: 'title-missing',
      })
      return
    }
    if (currentClass === 'custom') {
      runtimeLog.info('assistant.icon.mode', {
        workspaceId,
        requestedMode,
        currentTitleClass: 'custom',
        action: 'skipped-custom',
        newTitleClass: 'custom',
        reason: 'custom-title',
      })
      return
    }

    const currentTitle = record.title
    const targetTitle = requestedMode === 'css' ? DEFAULT_TITLE : EMOJI_TITLE
    const targetClass = requestedMode === 'css' ? 'default' : 'emoji'

    if (currentTitle === targetTitle) {
      state.title = currentTitle
      state.iconMode = requestedMode
      runtimeLog.info('assistant.icon.mode', {
        workspaceId,
        requestedMode,
        currentTitleClass: currentClass,
        action: 'noop',
        newTitleClass: targetClass,
        reason: requestedMode === 'css' ? 'already-default' : 'already-emoji',
      })
      return
    }

    if (!isFunction(svc.setWorkspaceTitle)) {
      const message = 'workspace title service unavailable'
      runtimeLog.info('assistant.icon.mode', {
        workspaceId,
        requestedMode,
        currentTitleClass: currentClass,
        action: 'noop',
        newTitleClass: currentClass,
        reason: 'write-unavailable',
      })
      runtimeLog.error('assistant.icon.failed', { workspaceId, requestedMode, message })
      return
    }

    try {
      await svc.setWorkspaceTitle(workspaceId, targetTitle)
    } catch (error) {
      const message = errorMessage(error)
      runtimeLog.info('assistant.icon.mode', {
        workspaceId,
        requestedMode,
        currentTitleClass: currentClass,
        action: 'noop',
        newTitleClass: currentClass,
        reason: 'write-failed',
      })
      runtimeLog.error('assistant.icon.failed', { workspaceId, requestedMode, message })
      return
    }

    state.title = targetTitle
    state.iconMode = requestedMode
    runtimeLog.info('assistant.icon.mode', {
      workspaceId,
      requestedMode,
      currentTitleClass: currentClass,
      action: 'written',
      newTitleClass: targetClass,
      reason: requestedMode === 'css' ? 'restore-default' : 'apply-emoji',
    })
  }

  function setIconMode(mode) {
    if (mode !== 'css' && mode !== 'emoji') {
      return Promise.resolve(getState())
    }
    const run = enqueue(() => runIconMode(mode))
    return run.then(
      () => getState(),
      (error) => {
        runtimeLog.error('assistant.icon.failed', {
          workspaceId: state.workspaceId,
          requestedMode: mode,
          message: errorMessage(error),
        })
        return getState()
      },
    )
  }

  return { getState, ensure, setIconMode }
}
