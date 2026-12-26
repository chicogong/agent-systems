<script setup>
import { onMounted, onUnmounted, ref } from 'vue'

const STORAGE_KEY = 'agent-systems-theme'
const THEMES = [
  { id: 'paper', label: '暖纸', title: '暖纸亮色（默认 · Alt+1）', swatch: '#FAF8F4', ring: '#145874' },
  { id: 'sepia', label: '羊皮', title: '羊皮纸护眼（Alt+2）', swatch: '#EFE2C6', ring: '#8C4A27' },
  { id: 'sage', label: '护眼', title: '豆沙护眼绿（Alt+3）', swatch: '#DCEAD7', ring: '#1F634D' },
  { id: 'dark', label: '暗色', title: '暖墨暗色（Alt+4）', swatch: '#151D25', ring: '#63BCE0' }
]

const current = ref('paper')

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

onMounted(() => {
  applyTheme(readInitialTheme(), false)
  window.addEventListener('reader-theme-change', onExternalChange)
})

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('reader-theme-change', onExternalChange)
  }
})
</script>

<template>
  <div class="reader-theme-picker" role="group" aria-label="阅读配色模式">
    <button
      v-for="theme in THEMES"
      :key="theme.id"
      type="button"
      class="reader-theme-swatch"
      :class="{ 'is-active': current === theme.id }"
      :data-theme-id="theme.id"
      :aria-label="`切换到${theme.label}模式`"
      :aria-pressed="current === theme.id ? 'true' : 'false'"
      :title="theme.title"
      :style="{ '--swatch-bg': theme.swatch, '--swatch-ring': theme.ring }"
      @click="applyTheme(theme.id, true)"
    >
      <span class="reader-theme-dot" aria-hidden="true"></span>
      <span class="reader-theme-text">{{ theme.label }}</span>
    </button>
  </div>
</template>
