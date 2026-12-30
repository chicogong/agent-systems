<script setup>
import { ref } from 'vue'

const props = defineProps({
  value: { type: String, required: true },
  display: { type: String, default: '' },
  buttonLabel: { type: String, default: '一键复制' },
  copiedLabel: { type: String, default: '已复制' },
  multiline: { type: Boolean, default: false }
})

const copied = ref(false)
const statusText = ref('')
let timer = null

async function copy() {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(props.value)
    } else {
      const area = document.createElement('textarea')
      area.value = props.value
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.append(area)
      area.select()
      document.execCommand('copy')
      area.remove()
    }
    copied.value = true
    statusText.value = props.copiedLabel
  } catch {
    copied.value = false
    statusText.value = '自动复制不可用，请手动选中复制'
  }
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    copied.value = false
    statusText.value = ''
  }, 2400)
}
</script>

<template>
  <div class="copy-snippet" :class="{ 'is-multiline': multiline }">
    <pre v-if="multiline" class="copy-snippet-pre"><code>{{ display || value }}</code></pre>
    <code v-else class="copy-snippet-inline">{{ display || value }}</code>
    <button type="button" class="copy-snippet-btn" :class="{ 'is-copied': copied }" @click="copy">
      {{ copied ? copiedLabel : buttonLabel }}
    </button>
    <span class="copy-snippet-status" role="status" aria-live="polite">{{ statusText }}</span>
  </div>
</template>
