<template>
  <div class="app">
    <SolarSystem />
    <InfoPanel :planet="selectedPlanet" />
  </div>
</template>

<script setup>
import { ref, provide } from 'vue'
import SolarSystem from './components/SolarSystem.vue'
import InfoPanel from './components/InfoPanel.vue'

const selectedPlanet = ref(null)
provide('selectedPlanet', selectedPlanet)
</script>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}
body {
  overflow: hidden;
  background: #000;
  font-family: 'Segoe UI', Arial, sans-serif;
  color: #fff;
}
.app {
  width: 100vw;
  height: 100vh;
  position: relative;
}
</style>
