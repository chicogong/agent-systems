<script setup>
import { ref } from 'vue'

const props = defineProps({
  src: { type: String, required: true },
  title: { type: String, default: '本篇音频导读' },
  duration: { type: String, default: '' },
  summary: { type: String, default: 'AI 语音导读 · 通勤与速览核心脉络' }
})

const audioEl = ref(null)
const rate = ref(1)
const failed = ref(false)
const rates = [1, 1.25, 1.5]

function setRate(nextRate) {
  rate.value = nextRate
  if (audioEl.value) {
    audioEl.value.playbackRate = nextRate
  }
}

function onLoadedMetadata() {
  failed.value = false
  if (audioEl.value) {
    audioEl.value.playbackRate = rate.value
  }
}

function onError() {
  failed.value = true
}
</script>

<template>
  <aside class="column-audio" :aria-label="props.title">
    <div class="column-audio-head">
      <div class="column-audio-meta">
        <span class="column-audio-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
            <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
          </svg>
        </span>
        <div class="column-audio-titles">
          <div class="column-audio-title-row">
            <strong class="column-audio-title">{{ props.title }}</strong>
            <span v-if="props.duration" class="column-audio-duration">{{ props.duration }}</span>
          </div>
          <span v-if="props.summary" class="column-audio-summary">{{ props.summary }}</span>
        </div>
      </div>
      <div v-if="!failed" class="column-audio-rates" role="group" aria-label="播放倍速">
        <button
          v-for="item in rates"
          :key="item"
          type="button"
          class="column-audio-rate"
          :aria-pressed="rate === item ? 'true' : 'false'"
          @click="setRate(item)"
        >
          {{ item }}x
        </button>
      </div>
    </div>
    <audio
      v-if="!failed"
      ref="audioEl"
      class="column-audio-player"
      controls
      preload="metadata"
      :src="props.src"
      @loadedmetadata="onLoadedMetadata"
      @error="onError"
    >
      当前浏览器不支持音频播放，可<a :href="props.src">下载音频收听</a>。
    </audio>
    <p v-else class="column-audio-fallback">音频文件暂不可用，可直接阅读下方正文。</p>
  </aside>
</template>
