<!-- src/App.vue -->
<template>
  <SvgSprite />

  <AuthView v-if="!isAuthenticated || route.name === 'auth'" />

  <div v-else class="app-shell">
    <AppSidebar />

    <div class="app-main">
      <AppHeader />
      <main class="app-content">
        <div
          v-if="appState.syncError"
          role="alert"
          class="mb-4 px-4 py-3 rounded-2xl bg-terracotta-50 border border-terracotta-500/40 text-terracotta-700 text-xs font-medium flex flex-wrap items-center justify-between gap-3"
        >
          <span>{{ appState.syncError }}</span>
          <button
            type="button"
            class="px-3 py-1 rounded-lg bg-terracotta-600 hover:bg-terracotta-700 text-softwhite text-[11px] font-semibold shrink-0 cursor-pointer transition"
            @click="retryUserSync"
          >
            Coba Lagi
          </button>
        </div>
        <RouterView />
      </main>
    </div>

    <MobileBottomNav />
    <IdeaDrawer />
    <DetoxModal />
    <NextTaskModal />
  </div>
</template>

<script setup>
import { onBeforeUnmount, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuth } from './composables/useAuth'
import { appState, cleanupUserSync, loadForUser, retryUserSync } from './composables/useAppState'
import { useBrainfallTimer } from './composables/useBrainfallTimer'
import { useFocusTimer } from './composables/useFocusTimer'

import SvgSprite from './components/ui/SvgSprite.vue'
import AppSidebar from './components/layout/AppSidebar.vue'
import AppHeader from './components/layout/AppHeader.vue'
import MobileBottomNav from './components/layout/MobileBottomNav.vue'
import IdeaDrawer from './components/layout/IdeaDrawer.vue'
import DetoxModal from './components/modals/DetoxModal.vue'
import NextTaskModal from './components/modals/NextTaskModal.vue'
import AuthView from './views/AuthView.vue'

const route = useRoute()
const { state: authState, isAuthenticated } = useAuth()
const { resume } = useFocusTimer()
const { resume: resumeBrainfallTimer } = useBrainfallTimer()

// Muat data milik akun yang sedang login (dan kosongkan saat logout)
watch(
  () => (isAuthenticated.value ? authState.user?.uid : null),
  (uid) => {
    loadForUser(uid)
    if (uid) {
      resume()
      resumeBrainfallTimer()
    }
  },
  { immediate: true }
)

onBeforeUnmount(cleanupUserSync)
</script>
