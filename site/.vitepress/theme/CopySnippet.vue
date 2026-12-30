<script setup>
import { ref } from 'vue'

const props = defineProps({
  value: { type: String, required: true },
  display: { type: String, default: '' },
  buttonLabel: { type: String, default: '一键复制' },
  copiedLabel: { type: String, default: '已复制' },
  failedLabel: { type: String, default: '复制失败' },
  multiline: { type: Boolean, default: false }
})

const copied = ref(false)
const failed = ref(false)
const statusText = ref('')
let timer = null

async function copy() {
  if (timer) clearTimeout(timer)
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
      const ok = document.execCommand('copy')
      area.remove()
      if (!ok) throw new Error('execCommand copy returned false')
    }
    copied.value = true
    failed.value = false
    statusText.value = props.copiedLabel
    timer = setTimeout(() => {
      copied.value = false
      statusText.value = ''
    }, 2400)
  } catch {
    copied.value = false
    failed.value = true
    statusText.value = '自动复制失败，请手动选中上方内容复制'
  }
}
</script>

<template>
  <div class="copy-snippet-wrap">
    <div class="copy-snippet" :class="{ 'is-multiline': multiline }">
      <pre v-if="multiline" class="copy-snippet-pre"><code>{{ display || value }}</code></pre>
      <code v-else class="copy-snippet-inline">{{ display || value }}</code>
      <button
        type="button"
        class="copy-snippet-btn"
        :class="{ 'is-copied': copied, 'is-failed': failed }"
        @click="copy"
      >
        {{ copied ? copiedLabel : failed ? failedLabel : buttonLabel }}
      </button>
      <span class="copy-snippet-status" role="status" aria-live="polite">{{ statusText }}</span>
    </div>
    <p v-if="failed" class="copy-snippet-fallback" role="alert">
      自动复制不可用，请手动选中上方内容复制。
    </p>
  </div>
</template>
