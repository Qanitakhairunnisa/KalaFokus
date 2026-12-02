// src/composables/useBrainfallTimer.js
// Timer jatah harian BrainFall berjalan global (berbasis timestamp endsAt)
// sehingga tetap akurat saat pengguna berpindah halaman atau me-refresh browser.
import { appState, addBrainfallLog, nowTime, toDateKey, useAppState } from './useAppState'

const { brainfallMinutesToday } = useAppState()

function clearTick(bt) {
  if (bt.intervalId !== null) {
    clearInterval(bt.intervalId)
    bt.intervalId = null
  }
}

function resetTimer(bt) {
  clearTick(bt)
  bt.isRunning = false
  bt.isPaused = false
  bt.endsAt = null
  bt.duration = 0
  bt.remaining = 0
}

/** Mainkan 2 nada lembut singkat saat jatah harian habis (aman bila AudioContext diblokir). */
function playCompletionTone() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const now = ctx.currentTime
    const notes = [523.25, 659.25] // C5 -> E5
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + idx * 0.16)
      gain.gain.setValueAtTime(0.001, now + idx * 0.16)
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.16 + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.25)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + idx * 0.16)
      osc.stop(now + idx * 0.16 + 0.26)
    })
    setTimeout(() => ctx.close().catch(() => {}), 800)
  } catch {
    // Abaikan jika browser memblokir audio otomatis
  }
}

function finish(completed) {
  const bt = appState.brainfallTimer
  if (!bt.isRunning && !bt.isPaused) return

  const elapsed = completed ? bt.duration : Math.max(0, bt.duration - bt.remaining)
  const platform = bt.platform || 'Instagram Reels'
  const reelsLimit = Number(appState.settings?.reelsLimit) || 30
  const wasUnderLimit = brainfallMinutesToday.value < reelsLimit

  if (completed || elapsed >= 30) {
    const minutes = Math.min(240, Math.max(1, Math.round(elapsed / 60)))
    const endedAt = completed && bt.endsAt ? new Date(Math.min(bt.endsAt, Date.now())) : new Date()
    const created = addBrainfallLog({
      platform,
      duration: minutes,
      trigger: '',
      aftereffect: '',
      date: toDateKey(endedAt),
      time: nowTime(endedAt),
      createdAt: endedAt.getTime()
    })

    appState.lastBrainfallTimerResult = {
      id: created?.id ?? null,
      completed,
      minutes,
      platform,
      recorded: Boolean(created),
      at: Date.now()
    }
    resetTimer(bt)

    if (completed) {
      playCompletionTone()
      appState.isDetoxModalOpen = true
    } else if (wasUnderLimit && brainfallMinutesToday.value >= reelsLimit) {
      appState.isDetoxModalOpen = true
    }
    return
  }

  appState.lastBrainfallTimerResult = {
    id: null,
    completed: false,
    minutes: 0,
    platform,
    recorded: false,
    at: Date.now()
  }
  resetTimer(bt)
}

function runTicker(bt) {
  clearTick(bt)
  const tick = () => {
    bt.remaining = Math.max(0, Math.ceil((bt.endsAt - Date.now()) / 1000))
    if (bt.remaining === 0) finish(true)
  }
  tick()
  if (bt.isRunning) bt.intervalId = setInterval(tick, 250)
}

function resumePaused() {
  const bt = appState.brainfallTimer
  if (!bt.isPaused || bt.remaining <= 0) return
  bt.isRunning = true
  bt.isPaused = false
  bt.endsAt = Date.now() + bt.remaining * 1000
  runTicker(bt)
}

function start(quotaSeconds, platform) {
  const bt = appState.brainfallTimer
  if (bt.isPaused && bt.remaining > 0) {
    resumePaused()
    return true
  }
  if (bt.isRunning) return true

  const seconds = Math.floor(Number(quotaSeconds))
  if (!Number.isFinite(seconds) || seconds < 60) return false

  bt.duration = seconds
  bt.remaining = seconds
  bt.platform = String(platform || '').trim() || bt.platform || 'Instagram Reels'
  bt.isRunning = true
  bt.isPaused = false
  bt.endsAt = Date.now() + seconds * 1000
  runTicker(bt)
  return true
}

function pause() {
  const bt = appState.brainfallTimer
  if (!bt.isRunning) return
  bt.remaining = Math.max(0, Math.ceil((bt.endsAt - Date.now()) / 1000))
  if (bt.remaining === 0) {
    finish(true)
    return
  }
  clearTick(bt)
  bt.isRunning = false
  bt.isPaused = true
  bt.endsAt = null
}

const stop = () => finish(false)

const cancel = () => resetTimer(appState.brainfallTimer)

/** Pulihkan state timer yang tersimpan setelah refresh / login ulang. */
function resume() {
  const bt = appState.brainfallTimer
  if (bt.isRunning && bt.endsAt) {
    runTicker(bt)
    return
  }
  if (bt.isPaused && bt.remaining > 0 && bt.duration > 0) {
    return
  }
  resetTimer(bt)
}

export function useBrainfallTimer() {
  return { start, pause, resumePaused, stop, cancel, resume }
}
