<template>
  <transition name="slide">
    <div v-if="planet" class="info-panel">
      <div class="panel-header">
        <div class="planet-icon" :style="{ background: planetColor }"></div>
        <div>
          <h2>{{ planet.name }}</h2>
          <span class="name-en">{{ planet.nameEn }}</span>
        </div>
      </div>
      <p class="description">{{ planet.description }}</p>
      <div class="stats">
        <div class="stat">
          <span class="label">轨道半径</span>
          <span class="value">{{ planet.distanceFromSun }} AU</span>
        </div>
        <div class="stat">
          <span class="label">相对大小</span>
          <span class="value">{{ planet.radius }}</span>
        </div>
        <div class="stat">
          <span class="label">公转速度</span>
          <span class="value">{{ planet.orbitalSpeed.toFixed(3) }}</span>
        </div>
      </div>
      <p class="hint">点击空白处关闭</p>
    </div>
  </transition>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  planet: Object,
})

const planetColor = computed(() => {
  if (!props.planet) return '#fff'
  const c = props.planet.color
  return `#${c.toString(16).padStart(6, '0')}`
})
</script>

<style scoped>
.info-panel {
  position: fixed;
  top: 20px;
  right: 20px;
  width: 280px;
  background: rgba(10, 15, 30, 0.85);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(100, 140, 255, 0.2);
  border-radius: 16px;
  padding: 24px;
  color: #e0e6f0;
  z-index: 100;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
}

.panel-header {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 16px;
}

.planet-icon {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  box-shadow: 0 0 12px rgba(255, 255, 255, 0.2);
}

h2 {
  font-size: 22px;
  font-weight: 700;
  margin: 0;
}

.name-en {
  font-size: 13px;
  color: #8899bb;
}

.description {
  font-size: 14px;
  line-height: 1.6;
  color: #aabbcc;
  margin-bottom: 18px;
}

.stats {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.stat {
  display: flex;
  justify-content: space-between;
  font-size: 13px;
  padding: 6px 0;
  border-bottom: 1px solid rgba(100, 140, 255, 0.1);
}

.label {
  color: #7788aa;
}

.value {
  color: #aaccff;
  font-weight: 600;
}

.hint {
  margin-top: 16px;
  font-size: 12px;
  color: #556677;
  text-align: center;
}

/* 动画 */
.slide-enter-active,
.slide-leave-active {
  transition: all 0.3s ease;
}
.slide-enter-from,
.slide-leave-to {
  opacity: 0;
  transform: translateX(30px);
}
</style>
