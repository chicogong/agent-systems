<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'

const STORAGE_KEY = 'agent-systems-theme'
const THEMES = [
  { id: 'paper', label: '暖纸', fullLabel: '暖纸亮色', hint: 'Alt+1', title: '暖纸亮色（默认 · Alt+1）', swatch: '#FAF8F4', ring: '#145874' },
  { id: 'sepia', label: '羊皮', fullLabel: '羊皮纸', hint: 'Alt+2', title: '羊皮纸护眼（Alt+2）', swatch: '#EFE2C6', ring: '#8C4A27' },
  { id: 'sage', label: '护眼', fullLabel: '豆沙护眼绿', hint: 'Alt+3', title: '豆沙护眼绿（Alt+3）', swatch: '#DCEAD7', ring: '#1F634D' },
  { id: 'dark', label: '暗色', fullLabel: '暖墨暗色', hint: 'Alt+4', title: '暖墨暗色（Alt+4）', swatch: '#151D25', ring: '#63BCE0' }
]

const current = ref('paper')
const open = ref(false)
const rootRef = ref(null)

const activeTheme = computed(() => THEMES.find((t) => t.id === current.value) || THEMES[0])

function applyTheme(id, persist = true) {
  const valid = THEMES.some((t) => t.id === id) ? id : 'paper'
  current.value = valid
  if (typeof document !== 'undefined') {
    const html = document.documentElement
    html.dataset.readerTheme = valid
    html.classList.toggle('dark', valid === 'dark')
    html.style.colorScheme = valid === 'dark' ? 'dark' : 'light'
  }
  if (persist && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, valid)
    } catch {}
    window.dispatchEvent(new CustomEvent('reader-theme-change', { detail: valid }))
  }
}

function selectTheme(id) {
  applyTheme(id, true)
  open.value = false
}

function toggleMenu() {
  open.value = !open.value
}

function readInitialTheme() {
  if (typeof window === 'undefined') return 'paper'
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (saved && THEMES.some((t) => t.id === saved)) return saved
  } catch {}
  if (document.documentElement.dataset.readerTheme) {
    return document.documentElement.dataset.readerTheme
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'paper'
}

const onExternalChange = (event) => {
  if (event?.detail && event.detail !== current.value) {
    applyTheme(event.detail, false)
  }
}

const onOutsidePointer = (event) => {
  if (!open.value || !rootRef.value) return
  if (!rootRef.value.contains(event.target)) {
    open.value = false
  }
}

const onKeydown = (event) => {
  if (event.key === 'Escape' && open.value) {
    open.value = false
  }
}

onMounted(() => {
  applyTheme(readInitialTheme(), false)
  window.addEventListener('reader-theme-change', onExternalChange)
  document.addEventListener('pointerdown', onOutsidePointer)
  document.addEventListener('keydown', onKeydown)
})

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('reader-theme-change', onExternalChange)
  }
  if (typeof document !== 'undefined') {
    document.removeEventListener('pointerdown', onOutsidePointer)
    document.removeEventListener('keydown', onKeydown)
  }
})
</script>

<template>
  <div ref="rootRef" class="reader-theme-picker" :class="{ 'is-open': open }">
    <button
      type="button"
      class="reader-theme-trigger"
      :aria-expanded="open ? 'true' : 'false'"
      aria-haspopup="menu"
      :aria-label="`阅读模式：${activeTheme.fullLabel}`"
      title="切换阅读配色模式（Alt+1~4）"
      :style="{ '--swatch-bg': activeTheme.swatch, '--swatch-ring': activeTheme.ring }"
      @click="toggleMenu"
    >
      <span class="reader-theme-dot" aria-hidden="true"></span>
      <span class="reader-theme-text">{{ activeTheme.label }}</span>
      <svg class="reader-theme-chevron" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
        <path d="M2.5 4.25L6 7.75L9.5 4.25" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>

    <div v-if="open" class="reader-theme-menu" role="menu" aria-label="阅读配色模式">
      <div class="reader-theme-menu-header">
        <span>阅读模式</span>
        <kbd>Alt+1~4</kbd>
      </div>
      <button
        v-for="theme in THEMES"
        :key="theme.id"
        type="button"
        role="menuitemradio"
        class="reader-theme-swatch"
        :class="{ 'is-active': current === theme.id }"
        :data-theme-id="theme.id"
        :aria-checked="current === theme.id ? 'true' : 'false'"
        :title="theme.title"
        :style="{ '--swatch-bg': theme.swatch, '--swatch-ring': theme.ring }"
        @click="selectTheme(theme.id)"
      >
        <span class="reader-theme-dot" aria-hidden="true"></span>
        <span class="reader-theme-option-label">{{ theme.fullLabel }}</span>
        <span v-if="current === theme.id" class="reader-theme-check" aria-hidden="true">✓</span>
      </button>
    </div>
  </div>
</template>
