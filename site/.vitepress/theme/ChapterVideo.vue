<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  slug: { type: String, required: true },
  version: { type: String, default: 'v1' },
  title: { type: String, default: '视频导读' },
  duration: { type: String, default: '' },
  summary: { type: String, default: '' }
})

const mediaOrigin = (import.meta.env.VITE_MEDIA_ORIGIN || ('https://' + ['media', 'aimake', 'cc'].join('.'))).replace(/\/$/, '')
const basePath = computed(() => `${mediaOrigin}/videos/${props.slug}/${props.version}`)
const videoSrc = computed(() => `${basePath.value}/promo.mp4`)
const posterSrc = computed(() => `${basePath.value}/poster.jpg`)
const subtitlesSrc = computed(() => `${basePath.value}/subtitles.vtt`)

const playing = ref(false)
const failed = ref(false)
const videoEl = ref(null)
const rate = ref(1)
const rates = [1, 1.25, 1.5]

function startPlay() {
  failed.value = false
  playing.value = true
}

function setRate(nextRate) {
  rate.value = nextRate
  if (videoEl.value) {
    videoEl.value.playbackRate = nextRate
  }
}

function onLoadedMetadata() {
  failed.value = false
  if (videoEl.value) {
    videoEl.value.playbackRate = rate.value
  }
}

function onError() {
  failed.value = true
}
</script>

<template>
  <aside class="chapter-video" :aria-label="props.title">
    <div class="chapter-video-head">
      <div class="chapter-video-meta">
        <span class="chapter-video-badge">视频导读</span>
        <strong class="chapter-video-title">{{ props.title }}</strong>
        <span v-if="props.duration" class="chapter-video-duration">{{ props.duration }}</span>
      </div>
      <div v-if="playing && !failed" class="chapter-video-rates" role="group" aria-label="视频倍速">
        <button
          v-for="item in rates"
          :key="item"
          type="button"
          class="chapter-video-rate"
          :aria-pressed="rate === item ? 'true' : 'false'"
          @click="setRate(item)"
        >
          {{ item }}x
        </button>
      </div>
    </div>
    <p v-if="props.summary" class="chapter-video-summary">{{ props.summary }}</p>

    <div class="chapter-video-stage">
      <button
        v-if="!playing"
        type="button"
        class="chapter-video-poster-btn"
        :aria-label="`播放视频：${props.title}`"
        @click="startPlay"
      >
        <img
          :src="posterSrc"
          :alt="`${props.title} 封面`"
          class="chapter-video-poster"
          loading="lazy"
          decoding="async"
        >
        <span class="chapter-video-play" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor">
            <path d="M8 5v14l11-7z" />
          </svg>
        </span>
        <span class="chapter-video-hint">点击播放（1080p · 中文字幕）</span>
      </button>

      <video
        v-else-if="!failed"
        ref="videoEl"
        class="chapter-video-player"
        controls
        autoplay
        playsinline
        preload="metadata"
        crossorigin="anonymous"
        :poster="posterSrc"
        :src="videoSrc"
        @loadedmetadata="onLoadedMetadata"
        @error="onError"
      >
        <track
          kind="subtitles"
          srclang="zh"
          label="中文"
          :src="subtitlesSrc"
          default
        >
        当前浏览器不支持内嵌视频播放，可<a :href="videoSrc" target="_blank" rel="noopener">新窗口打开视频</a>。
      </video>

      <p v-else class="chapter-video-fallback">
        视频暂不可用，可直接阅读下方图文，或<a :href="videoSrc" target="_blank" rel="noopener">尝试直接打开视频链接</a>。
      </p>
    </div>
  </aside>
</template>
