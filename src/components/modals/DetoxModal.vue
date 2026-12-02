<!-- src/components/modals/DetoxModal.vue -->
<template>
  <div
    v-if="state.isDetoxModalOpen"
    class="fixed inset-0 z-50 flex items-center justify-center p-4"
    role="dialog"
    aria-modal="true"
    aria-labelledby="detox-modal-title"
  >
    <div class="absolute inset-0 bg-mocha-900/50 backdrop-blur-xs" @click="closeModal"></div>
    <div class="relative bg-softwhite border border-warmcream-300 rounded-3xl max-w-lg w-full p-6 sm:p-8 text-center shadow-2xl">
      <button
        type="button"
        class="absolute top-4 right-4 w-8 h-8 rounded-lg bg-warmcream-100 hover:bg-warmcream-200 text-mocha-800 flex items-center justify-center text-sm cursor-pointer transition"
        aria-label="Tutup modal detox"
        @click="closeModal"
      >
        <BaseIcon name="x" />
      </button>

      <div
        class="w-16 h-16 rounded-full flex items-center justify-center mx-auto text-2xl"
        :class="isOverlimit ? 'bg-terracotta-100 text-terracotta-700' : 'bg-sage-100 text-sage-700'"
      >
        <BaseIcon name="leaf" />
      </div>

      <span
        class="text-[11px] uppercase tracking-widest font-bold block mt-3"
        :class="isOverlimit ? 'text-terracotta-600' : 'text-sage-700'"
      >
        {{ isOverlimit ? 'Intervensi Psikologi Kognitif' : 'Mode Digital Detox' }}
      </span>

      <h3 id="detox-modal-title" class="font-serif text-2xl font-semibold text-mocha-900 mt-1">
        {{ isOverlimit ? 'Batas Aman Tontonan Reels Terlampaui' : 'Jeda Dekompresi Dopamin 60 Detik' }}
      </h3>

      <p class="text-xs sm:text-sm text-mocha-600 mt-2.5 leading-relaxed">
        <template v-if="isOverlimit">
          Otak Anda baru saja menerima ratusan stimulus visual berganti cepat. Sebelum kembali ke tugas utama, lakukan
          <strong>Jeda Dekompresi Dopamin</strong> selama 60 detik agar rentang atensi pulih.
        </template>
        <template v-else>
          Istirahatkan mata dan sistem atensi Anda sejenak dari layar dengan ritme napas teratur 4–4–6 selama 60 detik.
        </template>
      </p>

      <!-- Timer 60 detik + Progress -->
      <div class="mt-5 p-4 rounded-2xl bg-warmcream-50 border border-warmcream-200 space-y-3">
        <div class="flex items-baseline justify-between">
          <span class="text-[11px] font-semibold uppercase tracking-wider text-mocha-500">
            Hitung Mundur Reset Atensi
          </span>
          <span class="font-serif text-2xl font-semibold text-mocha-900 tabular-nums">
            {{ formattedTime }}
          </span>
        </div>

        <ProgressBar
          :percentage="progressPercentage"
          :color-class="remaining === 0 ? 'bg-sage-600' : (isOverlimit ? 'bg-terracotta-500' : 'bg-sage-600')"
          track-class="w-full h-2.5 rounded-full bg-softwhite border border-warmcream-300 overflow-hidden p-0.5"
        />

        <div class="flex items-center justify-center gap-2 pt-1">
          <button
            v-if="remaining > 0"
            type="button"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-softwhite border border-warmcream-300 hover:bg-warmcream-100 text-xs font-semibold text-mocha-800 cursor-pointer transition"
            @click="isRunning ? pauseTimer() : startTimer()"
          >
            <BaseIcon :name="isRunning ? 'pause' : 'play'" />
            {{ isRunning ? 'Jeda' : 'Lanjut' }}
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-softwhite border border-warmcream-300 hover:bg-warmcream-100 text-xs font-semibold text-mocha-800 cursor-pointer transition"
            @click="resetTimer"
          >
            <BaseIcon name="rotate-ccw" />
            Ulangi 60 dtk
          </button>
        </div>
      </div>

      <!-- Panduan Napas Interaktif 4-4-6 -->
      <div class="my-5 p-5 rounded-2xl bg-warmcream-100 border border-warmcream-300">
        <template v-if="remaining > 0">
          <p class="text-xs font-bold uppercase tracking-wider text-mocha-700">
            {{ breathPhase.label }} · {{ breathPhase.secondsLeft }} dtk
          </p>
          <p class="font-serif italic text-mocha-800 text-sm mt-1.5">
            "Alihkan pandangan ke objek sejauh 6 meter dari layar dan ikuti ritme napas 4–4–6."
          </p>
        </template>
        <template v-else>
          <p class="inline-flex items-center gap-1.5 text-sm font-semibold text-sage-700">
            <BaseIcon name="check" />
            Jeda 60 detik selesai! Atensi Anda siap kembali fokus.
          </p>
        </template>
      </div>

      <div class="flex items-center justify-center gap-3">
        <button
          type="button"
          class="px-5 py-2.5 rounded-xl bg-mocha-800 hover:bg-mocha-900 text-softwhite text-xs font-semibold cursor-pointer transition"
          @click="closeModal"
        >
          Saya Sudah Menjauhkan Ponsel &amp; Siap Fokus
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import BaseIcon from '../ui/BaseIcon.vue'
import ProgressBar from '../ui/ProgressBar.vue'
import { useAppState } from '../../composables/useAppState'

const DETOX_SECONDS = 60

const { state, brainfallMinutesToday } = useAppState()

const remaining = ref(DETOX_SECONDS)
const isRunning = ref(false)
let intervalId = null

const reelsLimit = computed(() => Number(state.settings?.reelsLimit) || 30)
const isOverlimit = computed(() => brainfallMinutesToday.value >= reelsLimit.value)

const progressPercentage = computed(() =>
  Math.min(100, Math.round(((DETOX_SECONDS - remaining.value) / DETOX_SECONDS) * 100))
)

const formattedTime = computed(() => `00:${String(remaining.value).padStart(2, '0')}`)

const breathPhase = computed(() => {
  const elapsed = DETOX_SECONDS - remaining.value
  const pos = elapsed % 14
  if (pos < 4) return { label: 'Tarik napas perlahan', secondsLeft: 4 - pos }
  if (pos < 8) return { label: 'Tahan napas sejenak', secondsLeft: 8 - pos }
  return { label: 'Embuskan perlahan', secondsLeft: 14 - pos }
})

function clearTimer() {
  if (intervalId !== null) {
    clearInterval(intervalId)
    intervalId = null
  }
}

function pauseTimer() {
  isRunning.value = false
  clearTimer()
}

function startTimer() {
  if (remaining.value <= 0) remaining.value = DETOX_SECONDS
  clearTimer()
  isRunning.value = true
  intervalId = setInterval(() => {
    if (remaining.value <= 1) {
      remaining.value = 0
      pauseTimer()
      return
    }
    remaining.value -= 1
  }, 1000)
}

function resetTimer() {
  remaining.value = DETOX_SECONDS
  startTimer()
}

function closeModal() {
  pauseTimer()
  state.isDetoxModalOpen = false
}

watch(
  () => state.isDetoxModalOpen,
  (open) => {
    if (open) {
      remaining.value = DETOX_SECONDS
      startTimer()
    } else {
      pauseTimer()
    }
  },
  { immediate: true }
)

function onKeydown(e) {
  if (e.key === 'Escape' && state.isDetoxModalOpen) {
    closeModal()
  }
}

onMounted(() => document.addEventListener('keydown', onKeydown))

onBeforeUnmount(() => {
  clearTimer()
  document.removeEventListener('keydown', onKeydown)
})
</script>
