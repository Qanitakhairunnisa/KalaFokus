// src/services/firestoreService.js
// Layanan sinkronisasi real-time & CRUD Cloud Firestore per akun (users/{uid}).
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch
} from 'firebase/firestore'
import { db } from '../firebase/firebase'

const SUBCOLLECTIONS = [
  { name: 'tasks', direction: 'asc' },
  { name: 'ideas', direction: 'desc' },
  { name: 'sessions', direction: 'desc' },
  { name: 'brainfallLogs', direction: 'desc' },
  { name: 'aiEvaluations', direction: 'desc' }
]

const MAX_BATCH_OPS = 400

function isPlainObject(value) {
  if (Object.prototype.toString.call(value) !== '[object Object]') return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

/** Hapus field bernilai `undefined` secara rekursif karena Firestore menolaknya. */
export function stripUndefined(value) {
  if (Array.isArray(value)) {
    return value.filter((item) => item !== undefined).map(stripUndefined)
  }
  if (isPlainObject(value)) {
    const out = {}
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) out[k] = stripUndefined(v)
    }
    return out
  }
  return value
}

const userDocRef = (uid) => doc(db, 'users', uid)
const subColRef = (uid, name) => collection(db, 'users', uid, name)
const subDocRef = (uid, name, id) => doc(db, 'users', uid, name, String(id))

const resolveCreatedAt = (item, fallback = Date.now()) => {
  if (Number.isFinite(item?.createdAt)) return item.createdAt
  const parsed = Number(item?.id)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

/**
 * Pasang listener real-time untuk dokumen profil user dan 5 subkoleksinya.
 * Mengembalikan fungsi `unsubscribe()`.
 */
export function subscribeUserData(uid, callbacks) {
  const { onProfile, onCollection, onReady, onError } = callbacks
  const totalSources = 1 + SUBCOLLECTIONS.length
  const readySources = new Set()
  let readyFired = false
  let active = true

  const markReady = (sourceName) => {
    if (!active || readyFired) return
    readySources.add(sourceName)
    if (readySources.size >= totalSources) {
      readyFired = true
      onReady?.()
    }
  }

  const handleError = (err) => {
    if (!active) return
    onError?.(err)
  }

  const unsubscribers = []

  unsubscribers.push(
    onSnapshot(
      userDocRef(uid),
      (snap) => {
        if (!active) return
        onProfile?.(snap.exists() ? snap.data() : null, snap.exists())
        markReady('profile')
      },
      handleError
    )
  )

  for (const { name, direction } of SUBCOLLECTIONS) {
    const q = query(subColRef(uid, name), orderBy('createdAt', direction))
    unsubscribers.push(
      onSnapshot(
        q,
        (snap) => {
          if (!active) return
          const items = snap.docs.map((d) => {
            const data = d.data()
            return data.id !== undefined ? data : { id: d.id, ...data }
          })
          onCollection?.(name, items)
          markReady(name)
        },
        handleError
      )
    )
  }

  return () => {
    active = false
    for (const unsub of unsubscribers) {
      unsub()
    }
  }
}

export function saveUserProfile(uid, partial) {
  return setDoc(
    userDocRef(uid),
    stripUndefined({ ...partial, updatedAt: serverTimestamp() }),
    { merge: true }
  )
}

export function saveTask(uid, task) {
  return setDoc(
    subDocRef(uid, 'tasks', task.id),
    stripUndefined({
      ...task,
      createdAt: resolveCreatedAt(task),
      updatedAt: serverTimestamp()
    }),
    { merge: true }
  )
}

export function updateTaskFields(uid, taskId, fields) {
  return setDoc(
    subDocRef(uid, 'tasks', taskId),
    stripUndefined({ ...fields, updatedAt: serverTimestamp() }),
    { merge: true }
  )
}

export function deleteTaskDoc(uid, taskId) {
  return deleteDoc(subDocRef(uid, 'tasks', taskId))
}

export function saveIdea(uid, idea) {
  const taskId = idea.taskId ?? null
  return setDoc(
    subDocRef(uid, 'ideas', idea.id),
    stripUndefined({
      ...idea,
      taskId,
      taskTitle: idea.taskTitle || (taskId != null ? '' : 'Umum'),
      createdAt: resolveCreatedAt(idea)
    }),
    { merge: true }
  )
}

export async function syncIdeasTaskTitleBatch(uid, ideaIds, taskTitle) {
  if (!Array.isArray(ideaIds) || ideaIds.length === 0) return
  for (let i = 0; i < ideaIds.length; i += MAX_BATCH_OPS) {
    const chunk = ideaIds.slice(i, i + MAX_BATCH_OPS)
    const batch = writeBatch(db)
    for (const ideaId of chunk) {
      batch.set(
        subDocRef(uid, 'ideas', ideaId),
        stripUndefined({ taskTitle }),
        { merge: true }
      )
    }
    await batch.commit()
  }
}

export function deleteIdeaDoc(uid, ideaId) {
  return deleteDoc(subDocRef(uid, 'ideas', ideaId))
}

export async function promoteIdeaToTaskBatch(uid, ideaId, task) {
  const batch = writeBatch(db)
  batch.set(
    subDocRef(uid, 'tasks', task.id),
    stripUndefined({
      ...task,
      createdAt: resolveCreatedAt(task),
      updatedAt: serverTimestamp()
    }),
    { merge: true }
  )
  batch.delete(subDocRef(uid, 'ideas', ideaId))
  await batch.commit()
}

export function saveSession(uid, session) {
  return setDoc(
    subDocRef(uid, 'sessions', session.id),
    stripUndefined({
      ...session,
      createdAt: resolveCreatedAt(session)
    }),
    { merge: true }
  )
}

export function saveBrainfallLog(uid, log) {
  return setDoc(
    subDocRef(uid, 'brainfallLogs', log.id),
    stripUndefined({
      ...log,
      createdAt: resolveCreatedAt(log)
    }),
    { merge: true }
  )
}

export function updateBrainfallLogFields(uid, logId, fields) {
  return setDoc(
    subDocRef(uid, 'brainfallLogs', logId),
    stripUndefined({ ...fields, updatedAt: serverTimestamp() }),
    { merge: true }
  )
}

export function deleteBrainfallLogDoc(uid, logId) {
  return deleteDoc(subDocRef(uid, 'brainfallLogs', logId))
}

export function saveAiEvaluation(uid, evaluation) {
  return setDoc(
    subDocRef(uid, 'aiEvaluations', evaluation.id),
    stripUndefined({
      ...evaluation,
      createdAt: resolveCreatedAt(evaluation),
      updatedAt: serverTimestamp()
    }),
    { merge: true }
  )
}

export function saveAiEvaluationMessages(uid, evalId, messages) {
  return setDoc(
    subDocRef(uid, 'aiEvaluations', evalId),
    stripUndefined({
      messages,
      updatedAt: serverTimestamp()
    }),
    { merge: true }
  )
}

/**
 * Migrasi satu kali data lama dari localStorage ke Firestore.
 * Dipecah per batch maksimal 400 operasi agar aman terhadap batas 500 write Firestore.
 */
export async function migrateLocalStorageToFirestore(uid, localData = {}) {
  const ops = []
  const baseNow = Date.now()

  const collectionOrder = [
    { name: 'tasks', asc: true },
    { name: 'ideas', asc: false },
    { name: 'sessions', asc: false },
    { name: 'brainfallLogs', asc: false },
    { name: 'aiEvaluations', asc: false }
  ]

  for (const { name, asc } of collectionOrder) {
    const list = Array.isArray(localData?.[name]) ? localData[name] : []
    list.forEach((item, idx) => {
      if (!item || item.id === undefined || item.id === null) return
      const fallbackCreatedAt = asc ? baseNow + idx : baseNow - idx
      const createdAt = resolveCreatedAt(item, fallbackCreatedAt)
      ops.push({
        ref: subDocRef(uid, name, item.id),
        data: stripUndefined({
          ...item,
          ...(name === 'ideas'
            ? {
                taskId: item.taskId ?? null,
                taskTitle: item.taskTitle || 'Umum'
              }
            : {}),
          createdAt,
          ...(name === 'tasks' || name === 'aiEvaluations' ? { updatedAt: serverTimestamp() } : {})
        })
      })
    })
  }

  const profilePayload = stripUndefined({
    activeTaskId: localData?.activeTaskId ?? null,
    settings: {
      focusTarget: 120,
      reelsLimit: 30,
      ...(localData?.settings || {})
    },
    migratedFromLocal: true,
    updatedAt: serverTimestamp()
  })

  if (ops.length === 0) {
    await setDoc(userDocRef(uid), profilePayload, { merge: true })
    return
  }

  for (let i = 0; i < ops.length; i += MAX_BATCH_OPS) {
    const chunk = ops.slice(i, i + MAX_BATCH_OPS)
    const isLast = i + MAX_BATCH_OPS >= ops.length
    const batch = writeBatch(db)
    for (const op of chunk) {
      batch.set(op.ref, op.data, { merge: true })
    }
    if (isLast) {
      batch.set(userDocRef(uid), profilePayload, { merge: true })
    }
    await batch.commit()
  }
}
