<!-- src/views/BrainfallView.vue -->
<template>
  <section class="spa-view space-y-6">
    <!-- A. Kartu Status Jatah Hari Ini -->
    <div class="p-6 sm:p-8 rounded-3xl bg-warmcream-100 border border-warmcream-300 transition-all">
      <div class="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
        <div class="max-w-2xl">
          <div class="flex flex-wrap items-center gap-2">
            <span
              class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold"
              :class="statusBadgeClass"
            >
              <BaseIcon name="smartphone" />
              {{ statusLabel }}
            </span>
            <button
              type="button"
              class="px-2.5 py-1 rounded-full bg-softwhite border border-warmcream-300 text-[11px] font-semibold text-mocha-700 hover:bg-warmcream-50 cursor-pointer transition"
              @click="toggleGuide"
            >
              {{ showGuide ? 'Tutup panduan' : '? Cara pakai' }}
            </button>
          </div>

          <h3 class="font-serif text-2xl sm:text-3xl font-semibold text-mocha-900 mt-3">
            {{ headlineText }}
          </h3>
          <p class="text-xs sm:text-sm text-mocha-600 mt-1.5 leading-relaxed">
            Terpakai <strong class="text-mocha-900">{{ brainfallMinutesToday }}</strong> dari
            <strong class="text-mocha-900">{{ reelsLimit }} menit</strong> ({{ rawBrainfallPercentage }}%)
            <span class="text-mocha-500">· ~{{ Math.round(brainfallMinutesToday * 2.2) }} video</span>
          </p>
        </div>

        <!-- Pengatur Batas Harian -->
        <div class="p-4 rounded-2xl bg-softwhite border border-warmcream-300 shrink-0 w-full lg:w-72">
          <label class="block text-[11px] font-semibold uppercase tracking-wider text-mocha-500">
            Batas Harian Kamu
          </label>
          <div class="flex flex-wrap items-center gap-1.5 mt-2">
            <button
              v-for="preset in LIMIT_PRESETS"
              :key="preset"
              type="button"
              class="px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer transition"
              :class="reelsLimit === preset
                ? 'bg-mocha-800 border-mocha-800 text-softwhite'
                : 'bg-warmcream-50 border-warmcream-300 text-mocha-700 hover:bg-warmcream-100'"
              @click="setReelsLimit(preset)"
            >
              {{ preset }}m
            </button>
          </div>
          <div class="flex items-center gap-2 mt-2.5">
            <input
              :value="reelsLimit"
              type="number"
              min="5"
              max="180"
              aria-label="Batas aman harian dalam menit"
              class="w-20 px-3 py-1.5 rounded-xl bg-warmcream-50 border border-warmcream-300 font-serif text-base font-semibold text-mocha-900 text-center"
              @input="onReelsLimitInput"
              @change="onReelsLimitCommit"
            />
            <span class="text-xs text-mocha-600 font-medium">mnt/hari (bebas atur)</span>
          </div>
        </div>
      </div>

      <!-- Progress Bar -->
      <div class="mt-5">
        <ProgressBar
          :percentage="brainfallBarPercentage"
          :color-class="isBrainfallOverlimit ? 'bg-terracotta-500' : (rawBrainfallPercentage >= 80 ? 'bg-terracotta-500/80' : 'bg-sage-600')"
          track-class="w-full h-3.5 rounded-full bg-softwhite border border-warmcream-300 overflow-hidden p-0.5"
        />
      </div>

      <!-- Panel Timer Jatah Harian -->
      <div class="mt-5 pt-5 border-t border-warmcream-300/80">
        <div class="p-4 sm:p-5 rounded-2xl bg-softwhite border border-warmcream-300 space-y-4">
          <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-[11px] font-semibold uppercase tracking-wider text-mocha-500">
                  Timer Jatah Harian
                </span>
                <span
                  class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border"
                  :class="bt?.isRunning
                    ? 'bg-terracotta-50 border-terracotta-500/30 text-terracotta-700'
                    : (bt?.isPaused
                      ? 'bg-warmcream-100 border-warmcream-300 text-mocha-800'
                      : 'bg-warmcream-50 border-warmcream-200 text-mocha-600')"
                >
                  <span
                    v-if="bt?.isRunning"
                    class="w-1.5 h-1.5 rounded-full bg-terracotta-600 animate-pulse"
                  ></span>
                  {{ bt?.isRunning ? 'Sedang berjalan' : (bt?.isPaused ? 'Dijeda' : 'Siap dipakai') }}
                </span>
              </div>

              <div class="flex flex-wrap items-baseline gap-3 mt-1.5">
                <span class="font-serif text-3xl sm:text-4xl font-semibold tabular-nums text-mocha-900">
                  {{ formattedCountdown }}
                </span>
                <span class="text-xs text-mocha-600">
                  <template v-if="isTimerActive">
                    {{ bt.platform }} · terpakai {{ Math.floor(timerElapsedSeconds / 60) }} mnt {{ timerElapsedSeconds % 60 }} dtk
                  </template>
                  <template v-else-if="remainingMinutes > 0">
                    Otomatis mengikuti sisa jatah harianmu ({{ remainingMinutes }} menit).
                  </template>
                  <template v-else>
                    Jatah hari ini sudah habis. Naikkan batas harian atau ambil Jeda 60 Detik.
                  </template>
                </span>
              </div>
            </div>

            <div class="flex flex-col sm:items-end gap-2.5 shrink-0">
              <div v-if="!isTimerActive" class="flex flex-wrap gap-1.5">
                <button
                  v-for="platform in PLATFORM_OPTIONS"
                  :key="platform"
                  type="button"
                  class="px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition"
                  :class="bt?.platform === platform
                    ? 'bg-mocha-800 border-mocha-800 text-softwhite'
                    : 'bg-warmcream-50 border-warmcream-300 text-mocha-700 hover:bg-warmcream-100'"
                  @click="state.brainfallTimer.platform = platform"
                >
                  {{ platform }}
                </button>
              </div>

              <div class="flex flex-wrap items-center gap-2">
                <button
                  v-if="!isTimerActive"
                  type="button"
                  :disabled="remainingMinutes === 0"
                  class="inline-flex items-center px-4 py-2.5 rounded-xl bg-mocha-800 hover:bg-mocha-900 disabled:opacity-45 disabled:cursor-not-allowed text-softwhite text-xs font-semibold cursor-pointer transition"
                  @click="handleStartQuotaTimer"
                >
                  <BaseIcon name="play" with-margin />Mulai Timer
                </button>

                <template v-else>
                  <button
                    type="button"
                    class="inline-flex items-center px-3.5 py-2 rounded-xl bg-softwhite border border-warmcream-300 hover:bg-warmcream-100 text-xs font-semibold text-mocha-800 cursor-pointer transition"
                    @click="bt?.isRunning ? pauseBrainfallTimer() : resumeBrainfallTimerPaused()"
                  >
                    <BaseIcon :name="bt?.isRunning ? 'pause' : 'play'" with-margin />
                    {{ bt?.isRunning ? 'Jeda' : 'Lanjut' }}
                  </button>
                  <button
                    type="button"
                    class="inline-flex items-center px-3.5 py-2 rounded-xl bg-mocha-800 hover:bg-mocha-900 text-softwhite text-xs font-semibold cursor-pointer transition"
                    @click="stopBrainfallTimer"
                  >
                    <BaseIcon name="square" with-margin />Selesai &amp; Catat
                  </button>
                  <button
                    type="button"
                    class="inline-flex items-center px-3 py-2 rounded-xl bg-warmcream-50 border border-warmcream-300 hover:bg-warmcream-100 text-xs font-semibold text-mocha-700 cursor-pointer transition"
                    title="Batalkan timer tanpa mencatat"
                    @click="cancelBrainfallTimer"
                  >
                    <BaseIcon name="rotate-ccw" with-margin />Batal
                  </button>
                </template>
              </div>
            </div>
          </div>

          <ProgressBar
            v-if="isTimerActive"
            :percentage="timerProgressPercent"
            color-class="bg-mocha-800"
            track-class="w-full h-2 rounded-full bg-warmcream-100 overflow-hidden"
          />

          <div v-if="feedback && feedback.source === 'timer'" aria-live="polite">
            <div class="px-3.5 py-2.5 rounded-xl bg-warmcream-50 border border-warmcream-300 flex items-center justify-between gap-3 text-xs text-mocha-800">
              <span class="inline-flex items-center gap-1.5 font-medium">
                <BaseIcon name="check" class="text-sage-700" />
                {{ feedback.text }}
              </span>
              <button
                v-if="feedback.id"
                type="button"
                class="font-semibold text-terracotta-600 hover:underline cursor-pointer shrink-0"
                @click="undoLastLog"
              >
                Urungkan
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Panduan 3 Langkah Ringkas -->
      <div v-if="showGuide" class="mt-5 pt-5 border-t border-warmcream-300/80">
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div class="p-3.5 rounded-2xl bg-softwhite border border-warmcream-200">
            <span class="text-[11px] font-bold text-mocha-800">1. Atur batas harianmu</span>
            <p class="text-[11px] text-mocha-600 mt-1 leading-relaxed">
              Pilih target menit aman per hari di sebelah kanan atas.
            </p>
          </div>
          <div class="p-3.5 rounded-2xl bg-softwhite border border-warmcream-200">
            <span class="text-[11px] font-bold text-mocha-800">2. Nyalakan timer atau catat manual</span>
            <p class="text-[11px] text-mocha-600 mt-1 leading-relaxed">
              Nyalakan Timer Jatah sebelum scrolling, atau catat manual setelah selesai.
            </p>
          </div>
          <div class="p-3.5 rounded-2xl bg-softwhite border border-warmcream-200">
            <span class="text-[11px] font-bold text-mocha-800">3. Ambil jeda jika lewat batas</span>
            <p class="text-[11px] text-mocha-600 mt-1 leading-relaxed">
              Jika jatah habis, ikut panduan napas 60 detik sebelum kembali fokus.
            </p>
          </div>
        </div>
      </div>
    </div>

    <!-- Banner Overlimit -->
    <div v-if="isBrainfallOverlimit" class="p-5 sm:p-6 rounded-3xl bg-terracotta-50 border-2 border-terracotta-500 text-terracotta-700">
      <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div class="flex items-center gap-2 font-bold text-sm uppercase tracking-wider">
            <span><BaseIcon name="siren" with-margin />Batas Harian Tercapai</span>
          </div>
          <p class="text-xs sm:text-sm mt-1 leading-relaxed">
            Batas harian sudah tercapai. Istirahatkan mata dan atensi sejenak sebelum kembali fokus.
          </p>
        </div>
        <button
          type="button"
          class="px-4 py-2.5 rounded-xl bg-terracotta-600 hover:bg-terracotta-700 text-white text-xs font-semibold shrink-0 shadow-sm cursor-pointer transition"
          @click="state.isDetoxModalOpen = true"
        >
          <BaseIcon name="wind" with-margin />Mulai Jeda 60 Detik
        </button>
      </div>
    </div>

    <!-- B. Grid Utama: 1 Kartu Pencatatan + Riwayat Terfilter -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <!-- Kiri: Form Pencatatan Menyatu -->
      <div
        ref="formCardRef"
        class="lg:col-span-5 p-6 rounded-3xl bg-warmcream-50 border h-fit transition"
        :class="editingLog ? 'border-mocha-700 ring-1 ring-mocha-700/15' : 'border-warmcream-200'"
      >
        <h4 class="font-serif text-lg font-semibold text-mocha-900">
          {{ editingLog ? 'Edit Catatan Scrolling' : 'Lupa Nyalakan Timer? Catat Manual' }}
        </h4>
        <p class="text-xs text-mocha-600 mt-1">
          <template v-if="editingLog">
            Mengubah catatan {{ formatWhen(editingLog) }} (waktu tetap dipertahankan).
          </template>
          <template v-else>
            Pilih durasi dan aplikasinya — cukup beberapa detik.
          </template>
        </p>

        <form class="space-y-4 mt-4" @submit.prevent="submitFormLog">
          <!-- Langkah 1: Durasi -->
          <div>
            <label class="block text-xs font-semibold text-mocha-800 mb-2">1. Berapa lama tadi?</label>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="preset in DURATION_PRESETS"
                :key="preset"
                type="button"
                class="px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition"
                :class="form.duration === preset
                  ? 'bg-mocha-800 border-mocha-800 text-softwhite'
                  : 'bg-softwhite border-warmcream-300 text-mocha-800 hover:bg-warmcream-100'"
                @click="form.duration = preset"
              >
                {{ preset }} mnt
              </button>
            </div>
            <div class="flex items-center gap-2 mt-2">
              <input
                v-model.number="form.duration"
                type="number"
                min="1"
                max="240"
                required
                aria-label="Durasi scrolling dalam menit"
                class="w-24 px-3 py-2 rounded-xl bg-softwhite border border-warmcream-300 text-xs font-semibold text-mocha-900"
              />
              <span class="text-xs text-mocha-600">menit (bisa ketik manual)</span>
            </div>
          </div>

          <!-- Langkah 2: Platform -->
          <div>
            <label class="block text-xs font-semibold text-mocha-800 mb-2">2. Di aplikasi apa?</label>
            <div class="grid grid-cols-2 gap-2">
              <button
                v-for="platform in platformOptions"
                :key="platform"
                type="button"
                class="px-3 py-2 rounded-xl border text-xs font-semibold text-left cursor-pointer transition truncate"
                :class="form.platform === platform
                  ? 'bg-mocha-800 border-mocha-800 text-softwhite'
                  : 'bg-softwhite border-warmcream-300 text-mocha-800 hover:bg-warmcream-100'"
                @click="form.platform = platform"
              >
                {{ platform }}
              </button>
            </div>
          </div>

          <!-- Langkah 3: Alasan & Efek (Opsional) -->
          <div class="pt-1 border-t border-warmcream-200">
            <button
              type="button"
              class="w-full flex items-center justify-between gap-2 py-1.5 text-xs font-semibold text-mocha-700 hover:text-mocha-900 cursor-pointer text-left"
              @click="showDetails = !showDetails"
            >
              <span>
                {{ showDetails ? '− Sembunyikan alasan & efek' : '+ Tambah alasan & efek setelahnya (opsional)' }}
              </span>
              <span v-if="!showDetails && selectedDetailsCount > 0" class="dash-chip shrink-0">
                {{ selectedDetailsCount }} dipilih
              </span>
            </button>

            <div v-if="showDetails" class="mt-3 space-y-3">
              <div>
                <span class="block text-[11px] font-semibold text-mocha-700 mb-1.5">Kenapa tadi buka HP?</span>
                <div class="flex flex-wrap gap-1.5">
                  <button
                    v-for="(label, key) in BRAINFALL_TRIGGER_LABEL"
                    :key="key"
                    type="button"
                    class="px-2.5 py-1.5 rounded-xl border text-[11px] font-medium text-left cursor-pointer transition"
                    :class="form.trigger === key
                      ? 'bg-mocha-800 border-mocha-800 text-softwhite'
                      : 'bg-softwhite border-warmcream-300 text-mocha-700 hover:bg-warmcream-100'"
                    @click="toggleTrigger(key)"
                  >
                    {{ label }}
                  </button>
                </div>
              </div>

              <div>
                <span class="block text-[11px] font-semibold text-mocha-700 mb-1.5">Rasanya setelah nonton?</span>
                <div class="flex flex-wrap gap-1.5">
                  <button
                    v-for="(label, key) in BRAINFALL_AFTEREFFECT_LABEL"
                    :key="key"
                    type="button"
                    class="px-2.5 py-1.5 rounded-xl border text-[11px] font-medium text-left cursor-pointer transition"
                    :class="form.aftereffect === key
                      ? 'bg-mocha-800 border-mocha-800 text-softwhite'
                      : 'bg-softwhite border-warmcream-300 text-mocha-700 hover:bg-warmcream-100'"
                    @click="toggleAftereffect(key)"
                  >
                    {{ label }}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <p v-if="formError" class="text-xs text-terracotta-600">{{ formError }}</p>

          <div class="flex items-center gap-2">
            <button
              type="submit"
              class="flex-1 py-3 px-4 rounded-xl bg-mocha-800 hover:bg-mocha-900 text-softwhite text-xs font-semibold cursor-pointer transition"
            >
              {{ editingLog ? 'Simpan Perubahan' : `Catat +${validDurationPreview} Menit (${form.platform})` }}
            </button>
            <button
              v-if="editingLog"
              type="button"
              class="px-4 py-3 rounded-xl bg-softwhite border border-warmcream-300 hover:bg-warmcream-100 text-xs font-semibold text-mocha-800 cursor-pointer transition"
              @click="cancelEdit"
            >
              Batal
            </button>
          </div>

          <!-- Banner Konfirmasi + Urungkan -->
          <div aria-live="polite">
            <div
              v-if="feedback && feedback.source === 'form'"
              class="px-3.5 py-2.5 rounded-xl bg-softwhite border border-warmcream-300 flex items-center justify-between gap-3 text-xs text-mocha-800"
            >
              <span class="inline-flex items-center gap-1.5 font-medium">
                <BaseIcon name="check" class="text-sage-700" />
                {{ feedback.text }}
              </span>
              <button
                v-if="feedback.id"
                type="button"
                class="font-semibold text-terracotta-600 hover:underline cursor-pointer shrink-0"
                @click="undoLastLog"
              >
                Urungkan
              </button>
            </div>
          </div>
        </form>
      </div>

      <!-- Kanan: Riwayat Scrolling dengan Filter Tab -->
      <div class="lg:col-span-7 p-6 rounded-3xl bg-warmcream-50 border border-warmcream-200">
        <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h4 class="font-serif text-lg font-semibold text-mocha-900">Riwayat Scrolling</h4>
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="tab in historyTabs"
              :key="tab.value"
              type="button"
              class="px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition"
              :class="historyFilter === tab.value
                ? 'bg-mocha-800 text-softwhite border-mocha-800'
                : 'bg-softwhite text-mocha-700 border-warmcream-300 hover:bg-warmcream-100'"
              @click="historyFilter = tab.value"
            >
              {{ tab.label }} ({{ tab.count }})
            </button>
          </div>
        </div>

        <div v-if="filteredLogs.length > 0" class="space-y-3">
          <div
            v-for="item in filteredLogs.slice(0, 30)"
            :key="item.id"
            class="p-4 rounded-2xl bg-softwhite border flex items-center justify-between gap-3 transition"
            :class="String(editingLogId) === String(item.id)
              ? 'border-mocha-700 ring-1 ring-mocha-700/20'
              : 'border-warmcream-200'"
          >
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <span class="px-2 py-0.5 rounded-lg bg-warmcream-100 border border-warmcream-300 text-[11px] font-bold text-mocha-900">
                  {{ item.duration }} mnt
                </span>
                <p class="text-xs font-semibold text-mocha-900 truncate">{{ item.platform }}</p>
                <span class="text-[11px] text-mocha-500">{{ formatWhen(item) }}</span>
              </div>

              <div v-if="brainfallTriggerLabel(item.trigger) || brainfallAftereffectLabel(item.aftereffect)" class="flex flex-wrap gap-1.5 mt-2">
                <span
                  v-if="brainfallTriggerLabel(item.trigger)"
                  class="px-2 py-0.5 rounded-full bg-warmcream-50 border border-warmcream-200 text-[10px] font-medium text-mocha-700"
                >
                  {{ brainfallTriggerLabel(item.trigger) }}
                </span>
                <span
                  v-if="brainfallAftereffectLabel(item.aftereffect)"
                  class="px-2 py-0.5 rounded-full bg-warmcream-50 border border-warmcream-200 text-[10px] font-medium text-mocha-600"
                >
                  {{ brainfallAftereffectLabel(item.aftereffect) }}
                </span>
              </div>
            </div>

            <div class="flex items-center gap-1 shrink-0">
              <button
                type="button"
                class="p-1.5 text-mocha-700 hover:bg-warmcream-100 rounded-lg cursor-pointer transition"
                title="Edit catatan"
                aria-label="Edit catatan"
                @click="startEditLog(item)"
              >
                <BaseIcon name="pencil" />
              </button>
              <button
                type="button"
                class="p-1.5 text-terracotta-600 hover:bg-terracotta-50 rounded-lg cursor-pointer transition"
                title="Hapus catatan"
                aria-label="Hapus catatan"
                @click="handleDeleteLog(item.id)"
              >
                <BaseIcon name="trash" />
              </button>
            </div>
          </div>
        </div>

        <div v-else class="py-10 px-4 rounded-2xl bg-softwhite border border-warmcream-200 text-center">
          <template v-if="historyFilter === 'today' && state.brainfallLogs.length > 0">
            <p class="text-xs font-semibold text-mocha-800">Belum ada catatan scrolling hari ini — pertahankan!</p>
            <button
              type="button"
              class="mt-2.5 px-3 py-1.5 rounded-xl bg-warmcream-100 hover:bg-warmcream-200 text-xs font-semibold text-mocha-800 cursor-pointer transition"
              @click="historyFilter = 'all'"
            >
              Lihat semua riwayat ({{ state.brainfallLogs.length }})
            </button>
          </template>
          <template v-else>
            <p class="text-xs font-semibold text-mocha-800">Belum ada catatan scrolling.</p>
            <p class="text-[11px] text-mocha-500 mt-1">
              Setelah selesai nonton video pendek, catat durasinya di kartu sebelah kiri.
            </p>
          </template>
        </div>
      </div>
    </div>

    <!-- C. Ringkasan Pola 7 Hari Terakhir -->
    <div v-if="weeklyLogs.length > 0" class="p-6 rounded-3xl bg-warmcream-50 border border-warmcream-200">
      <h4 class="font-serif text-lg font-semibold text-mocha-900 mb-4">Pola 7 Hari Terakhir</h4>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div class="p-4 rounded-2xl bg-softwhite border border-warmcream-200">
          <span class="text-[11px] font-semibold uppercase tracking-wider text-mocha-500">Total 7 Hari</span>
          <p class="font-serif text-xl font-semibold text-mocha-900 mt-1">{{ weeklyPattern.totalMinutes }} menit</p>
          <span class="text-[11px] text-mocha-500">
            {{ weeklyPattern.sessionCount }} sesi · tersering {{ weeklyPattern.topPlatform.label }}
          </span>
        </div>

        <div class="p-4 rounded-2xl bg-softwhite border border-warmcream-200">
          <span class="text-[11px] font-semibold uppercase tracking-wider text-mocha-500">Pemicu Tersering</span>
          <template v-if="weeklyPattern.topTrigger.count > 0">
            <p class="text-xs font-semibold text-mocha-900 mt-1.5 leading-snug">{{ weeklyPattern.topTrigger.label }}</p>
            <span class="text-[11px] text-mocha-500">{{ weeklyPattern.topTrigger.count }}x dalam 7 hari</span>
          </template>
          <p v-else class="text-[11px] text-mocha-500 mt-1.5 leading-relaxed">
            Belum dicatat — isi alasan saat mencatat agar pola terlihat.
          </p>
        </div>

        <div class="p-4 rounded-2xl bg-softwhite border border-warmcream-200">
          <span class="text-[11px] font-semibold uppercase tracking-wider text-mocha-500">Efek Tersering</span>
          <template v-if="weeklyPattern.topAftereffect.count > 0">
            <p class="text-xs font-semibold text-mocha-900 mt-1.5 leading-snug">{{ weeklyPattern.topAftereffect.label }}</p>
            <span class="text-[11px] text-mocha-500">{{ weeklyPattern.topAftereffect.count }}x dalam 7 hari</span>
          </template>
          <p v-else class="text-[11px] text-mocha-500 mt-1.5 leading-relaxed">
            Belum dicatat — isi efek setelah menonton.
          </p>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import BaseIcon from '../components/ui/BaseIcon.vue'
import ProgressBar from '../components/ui/ProgressBar.vue'
import { useBrainfallTimer } from '../composables/useBrainfallTimer'
import {
  BRAINFALL_AFTEREFFECT_LABEL,
  BRAINFALL_TRIGGER_LABEL,
  brainfallAftereffectLabel,
  brainfallTriggerLabel,
  currentDateKey,
  formatWhen,
  isToday,
  toDateKey,
  useAppState
} from '../composables/useAppState'

const LIMIT_PRESETS = [15, 30, 45, 60]
const DURATION_PRESETS = [5, 10, 15, 20, 30]
const PLATFORM_OPTIONS = ['Instagram Reels', 'TikTok', 'YouTube Shorts', 'X / Lainnya']

const {
  state,
  brainfallMinutesToday,
  addBrainfallLog,
  updateBrainfallLog,
  removeBrainfallLog,
  updateSettings
} = useAppState()

const {
  start: startBrainfallTimer,
  pause: pauseBrainfallTimer,
  resumePaused: resumeBrainfallTimerPaused,
  stop: stopBrainfallTimer,
  cancel: cancelBrainfallTimer
} = useBrainfallTimer()

const reelsLimit = computed(() => Number(state.settings?.reelsLimit) || 30)

const rawBrainfallPercentage = computed(() =>
  Math.round((brainfallMinutesToday.value / reelsLimit.value) * 100)
)

const brainfallBarPercentage = computed(() => Math.min(100, rawBrainfallPercentage.value))

const isBrainfallOverlimit = computed(() => brainfallMinutesToday.value >= reelsLimit.value)

const remainingMinutes = computed(() => Math.max(0, reelsLimit.value - brainfallMinutesToday.value))

const bt = computed(() => state.brainfallTimer)
const isTimerActive = computed(() => Boolean(bt.value?.isRunning || bt.value?.isPaused))

const displayedSeconds = computed(() =>
  isTimerActive.value ? (Number(bt.value?.remaining) || 0) : remainingMinutes.value * 60
)

const formattedCountdown = computed(() => {
  const total = Math.max(0, displayedSeconds.value)
  const mins = String(Math.floor(total / 60)).padStart(2, '0')
  const secs = String(total % 60).padStart(2, '0')
  return `${mins}:${secs}`
})

const timerElapsedSeconds = computed(() =>
  isTimerActive.value ? Math.max(0, (Number(bt.value?.duration) || 0) - (Number(bt.value?.remaining) || 0)) : 0
)

const timerProgressPercent = computed(() => {
  if (!isTimerActive.value || !bt.value?.duration) return 0
  return Math.min(100, Math.round((timerElapsedSeconds.value / bt.value.duration) * 100))
})

function handleStartQuotaTimer() {
  if (remainingMinutes.value <= 0) return
  startBrainfallTimer(remainingMinutes.value * 60, bt.value?.platform || 'Instagram Reels')
}

const statusLabel = computed(() => {
  if (isBrainfallOverlimit.value) return 'Batas Harian Tercapai'
  if (rawBrainfallPercentage.value >= 80) return 'Hampir Mencapai Batas'
  return 'Masih Aman'
})

const statusBadgeClass = computed(() => {
  if (isBrainfallOverlimit.value) return 'bg-terracotta-50 border-terracotta-500/40 text-terracotta-700'
  if (rawBrainfallPercentage.value >= 80) return 'bg-terracotta-50 border-terracotta-500/30 text-terracotta-600'
  return 'bg-sage-50 border-sage-600/30 text-sage-700'
})

const headlineText = computed(() => {
  if (remainingMinutes.value > 0) return `Sisa ${remainingMinutes.value} menit hari ini`
  if (brainfallMinutesToday.value === reelsLimit.value) return 'Jatah harian sudah habis'
  return `Lewat ${brainfallMinutesToday.value - reelsLimit.value} menit dari batas`
})

const guidePreference = ref(null)
const showGuide = computed(() => guidePreference.value ?? state.brainfallLogs.length === 0)

function toggleGuide() {
  guidePreference.value = !showGuide.value
}

const form = reactive({
  platform: 'Instagram Reels',
  duration: 10,
  trigger: '',
  aftereffect: ''
})

const showDetails = ref(false)
const editingLogId = ref(null)
const formCardRef = ref(null)
const historyFilter = ref('today')
const feedback = ref(null)
const formError = ref('')
let feedbackTimeoutId = null

const editingLog = computed(() =>
  editingLogId.value == null
    ? null
    : state.brainfallLogs.find((l) => String(l.id) === String(editingLogId.value)) || null
)

const platformOptions = computed(() => {
  const current = form.platform
  return current && !PLATFORM_OPTIONS.includes(current)
    ? [...PLATFORM_OPTIONS, current]
    : PLATFORM_OPTIONS
})

const selectedDetailsCount = computed(() =>
  (form.trigger ? 1 : 0) + (form.aftereffect ? 1 : 0)
)

const validDurationPreview = computed(() => {
  const n = Math.round(Number(form.duration))
  return Number.isFinite(n) && n >= 1 && n <= 240 ? n : '?'
})

function clearFeedbackTimer() {
  if (feedbackTimeoutId !== null) {
    clearTimeout(feedbackTimeoutId)
    feedbackTimeoutId = null
  }
}

function showFeedback(payload) {
  clearFeedbackTimer()
  feedback.value = { source: 'form', ...payload }
  feedbackTimeoutId = setTimeout(() => {
    feedback.value = null
    feedbackTimeoutId = null
  }, 6000)
}

watch(
  () => state.lastBrainfallTimerResult?.at,
  (at) => {
    const res = state.lastBrainfallTimerResult
    if (!at || !res) return
    if (res.recorded) {
      showFeedback({
        source: 'timer',
        id: res.id,
        text: res.completed
          ? `Jatah habis! Tercatat +${res.minutes} mnt (${res.platform})`
          : `Timer selesai: tercatat +${res.minutes} mnt (${res.platform})`
      })
    } else {
      showFeedback({
        source: 'timer',
        id: null,
        text: 'Timer dihentikan (< 30 detik, belum dicatat).'
      })
    }
  }
)

onBeforeUnmount(clearFeedbackTimer)

const weeklyCutoffKey = computed(() => {
  const [y, m, d] = currentDateKey.value.split('-').map(Number)
  return toDateKey(new Date(y, m - 1, d - 6))
})

const todayLogs = computed(() => state.brainfallLogs.filter(isToday))

const weeklyLogs = computed(() =>
  state.brainfallLogs.filter((item) => item?.date && item.date >= weeklyCutoffKey.value)
)

const historyTabs = computed(() => [
  { value: 'today', label: 'Hari Ini', count: todayLogs.value.length },
  { value: 'week', label: '7 Hari', count: weeklyLogs.value.length },
  { value: 'all', label: 'Semua', count: state.brainfallLogs.length }
])

const filteredLogs = computed(() => {
  if (historyFilter.value === 'today') return todayLogs.value
  if (historyFilter.value === 'week') return weeklyLogs.value
  return state.brainfallLogs
})

function pickTopEntry(items, getLabel) {
  const counts = new Map()
  for (const item of items) {
    const label = getLabel(item)
    if (!label) continue
    counts.set(label, (counts.get(label) || 0) + 1)
  }
  let top = { label: '-', count: 0 }
  for (const [label, count] of counts.entries()) {
    if (count > top.count) top = { label, count }
  }
  return top
}

const weeklyPattern = computed(() => {
  const logs = weeklyLogs.value
  const totalMinutes = logs.reduce((sum, item) => sum + (Number(item.duration) || 0), 0)

  return {
    sessionCount: logs.length,
    totalMinutes,
    topPlatform: pickTopEntry(logs, (item) => item.platform || 'Instagram Reels'),
    topTrigger: pickTopEntry(logs, (item) => brainfallTriggerLabel(item.trigger)),
    topAftereffect: pickTopEntry(logs, (item) => brainfallAftereffectLabel(item.aftereffect))
  }
})

function setReelsLimit(value) {
  updateSettings({ reelsLimit: value })
}

function onReelsLimitInput(event) {
  const val = Number(event.target.value)
  if (Number.isFinite(val) && val >= 5 && val <= 180) {
    updateSettings({ reelsLimit: Math.round(val) }, { debounce: true })
  }
}

function onReelsLimitCommit(event) {
  const raw = Number(event.target.value)
  const clamped = Number.isFinite(raw) ? Math.min(180, Math.max(5, Math.round(raw))) : 30
  event.target.value = String(clamped)
  updateSettings({ reelsLimit: clamped })
}

function toggleTrigger(key) {
  form.trigger = form.trigger === key ? '' : key
}

function toggleAftereffect(key) {
  form.aftereffect = form.aftereffect === key ? '' : key
}

function startEditLog(item) {
  editingLogId.value = item.id
  form.platform = item.platform || 'Instagram Reels'
  form.duration = Number(item.duration) || 10
  form.trigger = item.trigger || ''
  form.aftereffect = item.aftereffect || ''
  showDetails.value = Boolean(item.trigger || item.aftereffect)
  formError.value = ''
  formCardRef.value?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
}

function cancelEdit() {
  editingLogId.value = null
  if (!PLATFORM_OPTIONS.includes(form.platform)) {
    form.platform = 'Instagram Reels'
  }
  form.duration = 10
  form.trigger = ''
  form.aftereffect = ''
  showDetails.value = false
  formError.value = ''
}

function submitFormLog() {
  if (editingLog.value) {
    const updated = updateBrainfallLog(editingLogId.value, {
      platform: form.platform,
      duration: form.duration,
      trigger: form.trigger,
      aftereffect: form.aftereffect
    })
    if (!updated) {
      formError.value = 'Masukkan durasi antara 1 hingga 240 menit.'
      return
    }
    showFeedback({ source: 'form', id: null, text: `Catatan diperbarui (${updated.duration} mnt · ${updated.platform}).` })
    cancelEdit()
    return
  }

  const wasUnderLimit = brainfallMinutesToday.value < reelsLimit.value
  const created = addBrainfallLog({
    platform: form.platform,
    duration: form.duration,
    trigger: form.trigger,
    aftereffect: form.aftereffect
  })
  if (!created) {
    formError.value = 'Masukkan durasi antara 1 hingga 240 menit.'
    return
  }
  formError.value = ''
  showFeedback({
    source: 'form',
    id: created.id,
    text: `Tercatat +${created.duration} mnt (${created.platform})`
  })
  form.duration = 10
  form.trigger = ''
  form.aftereffect = ''
  showDetails.value = false

  if (wasUnderLimit && brainfallMinutesToday.value >= reelsLimit.value) {
    state.isDetoxModalOpen = true
  }
}

function handleDeleteLog(id) {
  if (editingLogId.value != null && String(editingLogId.value) === String(id)) {
    cancelEdit()
  }
  removeBrainfallLog(id)
  if (feedback.value?.id && String(feedback.value.id) === String(id)) {
    showFeedback({ source: feedback.value.source, id: null, text: 'Catatan dihapus.' })
  }
}

function undoLastLog() {
  if (!feedback.value?.id) return
  const src = feedback.value.source || 'form'
  removeBrainfallLog(feedback.value.id)
  showFeedback({ source: src, id: null, text: 'Pencatatan terakhir dibatalkan.' })
}
</script>
