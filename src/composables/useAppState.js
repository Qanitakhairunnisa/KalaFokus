// src/composables/useAppState.js
// State global aplikasi (tugas, ide, sesi, BrainFall, evaluasi AI, timer).
// - Data utama disinkronkan ke Cloud Firestore per akun (users/{uid}).
// - State timer yang sedang berjalan tetap disimpan di localStorage agar tidak boros kuota write.
// - Diekspos juga sebagai window.__kalafokus supaya komponen lain tetap bisa membacanya.
import { computed, reactive, ref, watch } from 'vue'
import { auth } from '../firebase/firebase'
import {
  deleteBrainfallLogDoc,
  deleteIdeaDoc,
  deleteTaskDoc,
  migrateLocalStorageToFirestore,
  promoteIdeaToTaskBatch,
  saveAiEvaluation,
  saveAiEvaluationMessages,
  saveBrainfallLog,
  saveIdea,
  saveSession,
  saveTask,
  saveUserProfile,
  subscribeUserData,
  syncIdeasTaskTitleBatch,
  updateBrainfallLogFields,
  updateTaskFields
} from '../services/firestoreService'

const LEGACY_STORAGE_PREFIX = 'kalafokus:v2:'
const TIMER_STORAGE_PREFIX = 'kalafokus:timer:v2:'
const BRAINFALL_TIMER_STORAGE_PREFIX = 'kalafokus:brainfall-timer:v1:'
const POMODORO_SECONDS = 25 * 60

// ---------- Helper tanggal ----------
const pad = (n) => String(n).padStart(2, '0')

/** 'YYYY-MM-DD' waktu lokal */
export const toDateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const nowTime = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`

export const currentDateKey = ref(toDateKey())

function refreshCurrentDateKey() {
  const next = toDateKey()
  if (currentDateKey.value !== next) currentDateKey.value = next
}

if (typeof window !== 'undefined') {
  setInterval(refreshCurrentDateKey, 60_000)
  window.addEventListener('focus', refreshCurrentDateKey)
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) refreshCurrentDateKey()
    })
  }
}

export const isToday = (item) => item?.date === currentDateKey.value

/** Nilai untuk <input type="datetime-local">: besok jam 09:00 */
export const defaultDeadline = () => {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  return `${toDateKey(d)}T09:00`
}

/** "Hari ini 09:30" / "Kemarin 09:30" / "23 Nov 09:30" */
export const formatWhen = (item) => {
  if (!item?.date) return item?.time || '-'
  const [ty, tm, td] = currentDateKey.value.split('-').map(Number)
  const today = new Date(ty, tm - 1, td)
  const yesterday = new Date(ty, tm - 1, td - 1)
  let label
  if (item.date === toDateKey(today)) label = 'Hari ini'
  else if (item.date === toDateKey(yesterday)) label = 'Kemarin'
  else {
    const [y, m, d] = item.date.split('-').map(Number)
    label = new Date(y, m - 1, d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })
  }
  return `${label} ${item.time || ''}`.trim()
}

export const formatDeadline = (deadline) => (deadline ? deadline.replace('T', ' ') : '-')

// ---------- State ----------
const freshTimer = () => ({
  isRunning: false,
  endsAt: null,
  mode: '25',
  duration: POMODORO_SECONDS,
  remaining: POMODORO_SECONDS,
  distractions: 0,
  selectedTaskId: null,
  mood: 'calm',
  note: '',
  intervalId: null
})

const freshBrainfallTimer = () => ({
  isRunning: false,
  isPaused: false,
  endsAt: null,
  duration: 0,
  remaining: 0,
  platform: 'Instagram Reels',
  intervalId: null
})

// Data awal untuk akun baru: kosong (tanpa data contoh)
const freshData = () => ({
  activeTaskId: null,
  settings: { focusTarget: 120, reelsLimit: 30 },
  tasks: [],
  ideas: [],
  sessions: [],
  brainfallLogs: [],
  aiEvaluations: []
})

const DATA_KEYS = Object.keys(freshData())

export const appState = reactive({
  uid: null,
  syncStatus: 'idle', // 'idle' | 'loading' | 'synced' | 'error'
  syncError: '',
  isIdeaDrawerOpen: false,
  isDetoxModalOpen: false,
  isNextTaskModalOpen: false,
  lastSession: null,
  lastBrainfallTimerResult: null,
  ...freshData(),
  timer: freshTimer(),
  brainfallTimer: freshBrainfallTimer()
})

window.__kalafokus = appState

let unsubscribeFirestore = null
let activeSessionToken = 0
let settingsDebounceId = null

function readJsonStorage(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || '{}')
  } catch {
    return {}
  }
}

function readLegacySaved(uid) {
  return uid ? readJsonStorage(LEGACY_STORAGE_PREFIX + uid) : {}
}

function readSavedTimer(uid) {
  if (!uid) return {}
  const timerRaw = localStorage.getItem(TIMER_STORAGE_PREFIX + uid)
  if (timerRaw) return readJsonStorage(TIMER_STORAGE_PREFIX + uid)
  return readLegacySaved(uid).timer || {}
}

function persistTimer() {
  if (!appState.uid) return
  const t = appState.timer
  const timerData = {
    isRunning: t.isRunning,
    endsAt: t.endsAt,
    distractions: t.distractions,
    selectedTaskId: t.selectedTaskId,
    mood: t.mood,
    note: t.note
  }
  try {
    localStorage.setItem(TIMER_STORAGE_PREFIX + appState.uid, JSON.stringify(timerData))
  } catch {
    // Abaikan jika storage penuh
  }
}

// `remaining` berubah tiap detik dan tidak perlu disimpan, jadi tidak ikut dipantau
watch(
  () => [
    appState.timer.isRunning,
    appState.timer.endsAt,
    appState.timer.distractions,
    appState.timer.selectedTaskId,
    appState.timer.mood,
    appState.timer.note
  ],
  persistTimer
)

function readSavedBrainfallTimer(uid) {
  if (!uid) return {}
  return readJsonStorage(BRAINFALL_TIMER_STORAGE_PREFIX + uid)
}

function persistBrainfallTimer() {
  if (!appState.uid) return
  const bt = appState.brainfallTimer
  const timerData = {
    isRunning: bt.isRunning,
    isPaused: bt.isPaused,
    endsAt: bt.endsAt,
    duration: bt.duration,
    remaining: bt.remaining,
    platform: bt.platform
  }
  try {
    localStorage.setItem(BRAINFALL_TIMER_STORAGE_PREFIX + appState.uid, JSON.stringify(timerData))
  } catch {
    // Abaikan jika storage penuh
  }
}

watch(
  () => [
    appState.brainfallTimer.isRunning,
    appState.brainfallTimer.isPaused,
    appState.brainfallTimer.endsAt,
    appState.brainfallTimer.duration,
    appState.brainfallTimer.platform
  ],
  persistBrainfallTimer
)

function formatSyncError(error) {
  const code = error?.code || ''
  if (code === 'permission-denied') {
    return 'Akses Firestore ditolak. Pastikan Firestore Rules sudah dipublish dan email akun Anda terverifikasi.'
  }
  if (code === 'failed-precondition') {
    return 'Database Cloud Firestore belum siap atau index sedang diproses di Firebase Console.'
  }
  if (code === 'unavailable') {
    return 'Koneksi ke Cloud Firestore terganggu. Perubahan akan disinkronkan saat koneksi kembali.'
  }
  return 'Gagal menyinkronkan data dengan Cloud Firestore.'
}

function runSyncWrite(uid, promiseFactory) {
  if (!uid) return Promise.resolve()
  return Promise.resolve()
    .then(promiseFactory)
    .then(() => {
      if (appState.uid === uid && appState.syncStatus === 'error') {
        appState.syncStatus = 'synced'
        appState.syncError = ''
      }
    })
    .catch((err) => {
      console.warn('[firestore]', err)
      if (appState.uid === uid) {
        appState.syncStatus = 'error'
        appState.syncError = formatSyncError(err)
      }
    })
}

export function cleanupUserSync() {
  if (unsubscribeFirestore) {
    unsubscribeFirestore()
    unsubscribeFirestore = null
  }
  if (settingsDebounceId) {
    clearTimeout(settingsDebounceId)
    settingsDebounceId = null
  }
}

/** Ganti seluruh data dengan milik user `uid` dari Firestore (atau kosongkan kalau null). */
export function loadForUser(uid) {
  activeSessionToken += 1
  const sessionToken = activeSessionToken

  cleanupUserSync()
  clearInterval(appState.timer.intervalId)
  clearInterval(appState.brainfallTimer.intervalId)

  const base = freshData()
  appState.uid = uid
  appState.isIdeaDrawerOpen = false
  appState.isDetoxModalOpen = false
  appState.isNextTaskModalOpen = false
  appState.lastSession = null
  appState.lastBrainfallTimerResult = null

  for (const key of DATA_KEYS) {
    appState[key] = base[key]
  }
  appState.settings = { ...base.settings }
  // Timer disimpan di localStorage supaya Pomodoro tidak hilang saat refresh & hemat kuota write
  appState.timer = { ...freshTimer(), ...readSavedTimer(uid), intervalId: null }
  appState.brainfallTimer = { ...freshBrainfallTimer(), ...readSavedBrainfallTimer(uid), intervalId: null }

  if (!uid) {
    appState.syncStatus = 'idle'
    appState.syncError = ''
    return
  }

  appState.syncStatus = 'loading'
  appState.syncError = ''

  let migrationChecked = false
  const isCurrentSession = () => sessionToken === activeSessionToken && appState.uid === uid

  const startSubscription = (hasRefreshedToken = false) => {
    if (!isCurrentSession()) return
    unsubscribeFirestore = subscribeUserData(uid, {
      onProfile(data, exists) {
        if (!isCurrentSession()) return
        if (data) {
          appState.activeTaskId = data.activeTaskId ?? null
          appState.settings = { ...freshData().settings, ...(data.settings || {}) }
        }
        if (!migrationChecked) {
          migrationChecked = true
          if (!exists || !data?.migratedFromLocal) {
            const legacyData = readLegacySaved(uid)
            migrateLocalStorageToFirestore(uid, legacyData).catch((err) => {
              console.warn('[firestore-migration]', err)
              if (isCurrentSession()) {
                appState.syncStatus = 'error'
                appState.syncError = formatSyncError(err)
              }
            })
          }
        }
      },
      onCollection(name, items) {
        if (!isCurrentSession()) return
        appState[name] = items
      },
      onReady() {
        if (!isCurrentSession()) return
        appState.syncStatus = 'synced'
        appState.syncError = ''
      },
      onError(err) {
        if (!isCurrentSession()) return
        if (err?.code === 'permission-denied' && !hasRefreshedToken && auth.currentUser) {
          if (unsubscribeFirestore) {
            unsubscribeFirestore()
            unsubscribeFirestore = null
          }
          auth.currentUser
            .getIdToken(true)
            .then(() => {
              if (isCurrentSession()) startSubscription(true)
            })
            .catch((refreshErr) => {
              console.warn('[firestore-sync]', {
                code: err?.code,
                message: err?.message,
                uid,
                emailVerified: auth.currentUser?.emailVerified,
                refreshError: refreshErr?.message
              })
              if (isCurrentSession()) {
                appState.syncStatus = 'error'
                appState.syncError = formatSyncError(err)
              }
            })
          return
        }
        console.warn('[firestore-sync]', {
          code: err?.code,
          message: err?.message,
          uid,
          emailVerified: auth.currentUser?.emailVerified
        })
        appState.syncStatus = 'error'
        appState.syncError = formatSyncError(err)
      }
    })
  }

  startSubscription(false)
}

export async function retryUserSync() {
  const targetUid = appState.uid
  if (!targetUid) return
  try {
    await auth.currentUser?.getIdToken(true)
  } catch {
    // Abaikan jika refresh token gagal, lanjutkan percobaan ulang sinkronisasi
  }
  if (appState.uid === targetUid) {
    loadForUser(targetUid)
  }
}

// ---------- Actions CRUD Firestore + State ----------
export function addTask(payload) {
  const now = Date.now()
  const item = {
    id: now,
    ...payload,
    completed: false,
    createdAt: now
  }
  appState.tasks.push(item)
  const uid = appState.uid
  return runSyncWrite(uid, () => saveTask(uid, item))
}

export function updateTask(id, payload) {
  const idx = appState.tasks.findIndex((t) => t.id === id)
  const prevTitle = idx !== -1 ? appState.tasks[idx].title : ''
  if (idx !== -1) Object.assign(appState.tasks[idx], { ...payload })
  const uid = appState.uid
  const ops = [runSyncWrite(uid, () => updateTaskFields(uid, id, payload))]

  const nextTitle = typeof payload?.title === 'string' ? payload.title.trim() : ''
  if (nextTitle && nextTitle !== prevTitle) {
    const matchedIds = []
    for (const idea of appState.ideas) {
      if (idea?.taskId != null && String(idea.taskId) === String(id)) {
        idea.taskTitle = nextTitle
        matchedIds.push(idea.id)
      }
    }
    if (matchedIds.length > 0) {
      ops.push(runSyncWrite(uid, () => syncIdeasTaskTitleBatch(uid, matchedIds, nextTitle)))
    }
  }

  return Promise.all(ops)
}

export function toggleTask(id, completed) {
  const nextCompleted = Boolean(completed)
  const task = appState.tasks.find((t) => t.id === id)
  if (task) task.completed = nextCompleted
  const uid = appState.uid
  return runSyncWrite(uid, () => updateTaskFields(uid, id, { completed: nextCompleted }))
}

export function deleteTask(id) {
  appState.tasks = appState.tasks.filter((t) => t.id !== id)
  const uid = appState.uid
  const ops = [runSyncWrite(uid, () => deleteTaskDoc(uid, id))]
  if (appState.activeTaskId === id) {
    ops.push(setActiveTaskId(null))
  }
  return Promise.all(ops)
}

export const DEFAULT_IDEA_CATEGORY = 'Umum'
export const GENERAL_IDEA_KEY = 'umum'
export const GENERAL_IDEA_LABEL = 'Umum'

export const IDEA_TAG_LABEL = {
  ide_kreatif: 'Ide Kreatif',
  urusan_mendadak: 'Urusan Mendadak',
  riset_nanti: 'Riset Nanti',
  refleksi: 'Refleksi Diri'
}

export const ideaGroupKey = (idea) => (idea?.taskId != null ? String(idea.taskId) : GENERAL_IDEA_KEY)

export const ideaTaskLabel = (idea) => {
  if (idea?.taskId == null) return GENERAL_IDEA_LABEL
  const task = appState.tasks.find((t) => String(t.id) === String(idea.taskId))
  return task?.title || idea.taskTitle || GENERAL_IDEA_LABEL
}

export function addIdea({ text, tag = 'ide_kreatif', taskId = null }) {
  const now = Date.now()
  const task = taskId != null ? appState.tasks.find((t) => String(t.id) === String(taskId)) : null
  const item = {
    id: now,
    text,
    tag: tag || 'ide_kreatif',
    taskId: task ? task.id : null,
    taskTitle: task ? task.title : GENERAL_IDEA_LABEL,
    date: toDateKey(),
    time: nowTime(),
    createdAt: now
  }
  appState.ideas.unshift(item)
  const uid = appState.uid
  return runSyncWrite(uid, () => saveIdea(uid, item))
}

export function removeIdea(id) {
  appState.ideas = appState.ideas.filter((i) => i.id !== id)
  const uid = appState.uid
  return runSyncWrite(uid, () => deleteIdeaDoc(uid, id))
}

export function promoteIdeaToTask(idea) {
  const now = Date.now()
  const parentTask =
    idea?.taskId != null ? appState.tasks.find((t) => String(t.id) === String(idea.taskId)) : null
  const parentCategory = (parentTask?.category || '').trim()
  const task = {
    id: now,
    title: idea.text,
    deadline: defaultDeadline(),
    load: 'medium',
    pomodoros: 1,
    category: parentCategory || 'Hasil Parkir Ide',
    completed: false,
    createdAt: now
  }
  appState.tasks.push(task)
  appState.ideas = appState.ideas.filter((i) => i.id !== idea.id)
  const uid = appState.uid
  return runSyncWrite(uid, () => promoteIdeaToTaskBatch(uid, idea.id, task))
}

export function recordSession(session) {
  const item = {
    ...session,
    createdAt: session.createdAt ?? (Number(session.id) || Date.now())
  }
  appState.sessions.unshift(item)
  const uid = appState.uid
  return runSyncWrite(uid, () => saveSession(uid, item))
}

export const BRAINFALL_TRIGGER_LABEL = {
  istirahat_kebablasan: 'Niat istirahat 5 menit tapi kebablasan',
  prokrastinasi_tugas: 'Menghindari tugas yang terasa berat',
  kebosanan: 'Refleks membuka HP saat bosan',
  sebelum_tidur: 'Scrolling pasif sebelum tidur'
}

export const BRAINFALL_AFTEREFFECT_LABEL = {
  biasa_saja: 'Biasa saja / Netral',
  kabut_otak: 'Kabut otak (Sulit kembali fokus)',
  cemas_menyesal: 'Menyesal waktu terbuang',
  segar: 'Terhibur & siap kembali kerja'
}

export const brainfallTriggerLabel = (key) => (key ? BRAINFALL_TRIGGER_LABEL[key] || key : '')
export const brainfallAftereffectLabel = (key) => (key ? BRAINFALL_AFTEREFFECT_LABEL[key] || key : '')

export function addBrainfallLog(entry) {
  const duration = Math.round(Number(entry?.duration))
  if (!Number.isFinite(duration) || duration < 1 || duration > 240) return null

  let now = Date.now()
  while (appState.brainfallLogs.some((l) => String(l.id) === String(now))) {
    now += 1
  }

  const createdAt = Number.isFinite(entry?.createdAt) ? entry.createdAt : now
  const item = {
    id: now,
    platform: String(entry?.platform || '').trim() || 'Instagram Reels',
    trigger: String(entry?.trigger || '').trim(),
    aftereffect: String(entry?.aftereffect || '').trim(),
    duration,
    date: entry?.date || toDateKey(),
    time: entry?.time || nowTime(),
    createdAt
  }
  appState.brainfallLogs.unshift(item)
  const uid = appState.uid
  runSyncWrite(uid, () => saveBrainfallLog(uid, item))
  return item
}

export function updateBrainfallLog(id, entry) {
  const duration = Math.round(Number(entry?.duration))
  if (!Number.isFinite(duration) || duration < 1 || duration > 240) return null

  const existing = appState.brainfallLogs.find((l) => String(l.id) === String(id))
  if (!existing) return null

  const patch = {
    platform: String(entry?.platform || '').trim() || 'Instagram Reels',
    trigger: String(entry?.trigger || '').trim(),
    aftereffect: String(entry?.aftereffect || '').trim(),
    duration
  }
  Object.assign(existing, patch)
  const uid = appState.uid
  runSyncWrite(uid, () => updateBrainfallLogFields(uid, existing.id, patch))
  return existing
}

export function removeBrainfallLog(id) {
  const exists = appState.brainfallLogs.some((l) => String(l.id) === String(id))
  if (!exists) return Promise.resolve()
  appState.brainfallLogs = appState.brainfallLogs.filter((l) => String(l.id) !== String(id))
  const uid = appState.uid
  return runSyncWrite(uid, () => deleteBrainfallLogDoc(uid, id))
}

export function updateSettings(partial, { debounce = false } = {}) {
  Object.assign(appState.settings, partial)
  const uid = appState.uid
  if (!uid) return Promise.resolve()

  const flush = () => {
    if (appState.uid !== uid) return Promise.resolve()
    const settingsSnapshot = { ...appState.settings }
    return runSyncWrite(uid, () => saveUserProfile(uid, { settings: settingsSnapshot }))
  }

  if (settingsDebounceId) {
    clearTimeout(settingsDebounceId)
    settingsDebounceId = null
  }

  if (debounce) {
    settingsDebounceId = setTimeout(() => {
      settingsDebounceId = null
      flush()
    }, 400)
    return Promise.resolve()
  }

  return flush()
}

export function setActiveTaskId(taskId) {
  appState.activeTaskId = taskId ?? null
  const uid = appState.uid
  const nextActive = appState.activeTaskId
  return runSyncWrite(uid, () => saveUserProfile(uid, { activeTaskId: nextActive }))
}

export function addAiEvaluation(evaluation) {
  const item = {
    ...evaluation,
    messages: Array.isArray(evaluation.messages) ? evaluation.messages : [],
    createdAt: evaluation.createdAt ?? (Number(evaluation.id) || Date.now())
  }
  appState.aiEvaluations.unshift(item)
  const uid = appState.uid
  return runSyncWrite(uid, () => saveAiEvaluation(uid, item))
}

export function appendAiMessage(evalId, message) {
  const ev = appState.aiEvaluations.find((item) => String(item.id) === String(evalId))
  if (!ev) return Promise.resolve()
  if (!Array.isArray(ev.messages)) ev.messages = []
  ev.messages.push(message)
  const uid = appState.uid
  const messagesSnapshot = [...ev.messages]
  return runSyncWrite(uid, () => saveAiEvaluationMessages(uid, ev.id, messagesSnapshot))
}

// ---------- Turunan (computed) ----------
const pendingTasks = computed(() => appState.tasks.filter((t) => !t.completed))
const focusMinutesToday = computed(() =>
  appState.sessions.filter(isToday).reduce((acc, s) => acc + Number(s.duration || 0), 0)
)
const brainfallMinutesToday = computed(() =>
  appState.brainfallLogs.filter(isToday).reduce((acc, l) => acc + Number(l.duration || 0), 0)
)
const ideasToday = computed(() => appState.ideas.filter(isToday))

const ideaTaskOptions = computed(() => {
  const pending = []
  const completed = []
  for (const t of appState.tasks) {
    const entry = { id: t.id, title: t.title, completed: Boolean(t.completed) }
    if (entry.completed) completed.push(entry)
    else pending.push(entry)
  }
  return [...pending, ...completed]
})

const taskCategories = computed(() => {
  const set = new Set()
  for (const t of appState.tasks) {
    const c = (t?.category || '').trim()
    if (c && c !== DEFAULT_IDEA_CATEGORY) set.add(c)
  }
  const sorted = [...set].sort((a, b) => a.localeCompare(b, 'id'))
  return [...sorted, DEFAULT_IDEA_CATEGORY]
})

/** Judul tugas terbaru berdasarkan id (fallback ke judul yang tersimpan di sesi) */
const taskTitle = (taskId, fallback = 'Sesi Fokus Mandiri') =>
  appState.tasks.find((t) => t.id === taskId)?.title || fallback

/** Status tugas dari sebuah sesi: 'done' | 'pending' | 'none' (tanpa tugas) | 'deleted' */
const sessionTaskStatus = (session) => {
  if (!session?.taskId) return 'none'
  const task = appState.tasks.find((t) => t.id === session.taskId)
  if (!task) return 'deleted'
  return task.completed ? 'done' : 'pending'
}

export const TASK_STATUS_LABEL = {
  done: 'Selesai',
  pending: 'Belum selesai',
  none: 'Tanpa tugas',
  deleted: 'Tugas dihapus'
}

export const formatMinutes = (m) => (Number(m) >= 1 ? `${m} mnt` : '<1 mnt')

export function useAppState() {
  return {
    state: appState,
    pendingTasks,
    focusMinutesToday,
    brainfallMinutesToday,
    ideasToday,
    taskCategories,
    ideaTaskOptions,
    ideaGroupKey,
    ideaTaskLabel,
    taskTitle,
    sessionTaskStatus,
    addTask,
    updateTask,
    toggleTask,
    deleteTask,
    addIdea,
    removeIdea,
    promoteIdeaToTask,
    recordSession,
    addBrainfallLog,
    updateBrainfallLog,
    removeBrainfallLog,
    updateSettings,
    setActiveTaskId,
    addAiEvaluation,
    appendAiMessage,
    retryUserSync
  }
}
