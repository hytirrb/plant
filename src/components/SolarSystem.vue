<template>
  <div ref="containerRef" class="solar-system">
    <div class="controls">
      <div class="speed-control">
        <span>速度</span>
        <input type="range" min="0" max="5" step="0.1" v-model.number="speed" />
        <span>{{ speed.toFixed(1) }}x</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, inject } from 'vue'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { PLANETS } from '../data/planets.js'
import { generatePlanetTexture, generateRingTexture } from '../textures/planetTextures.js'

const containerRef = ref(null)
const selectedPlanet = inject('selectedPlanet')
const speed = ref(1.0)

let scene, camera, renderer, controls, composer
let planetObjects = []
let sunMesh, sunMaterial
let coronaParticles
let animationId
let raycaster, mouse
let clock

// ========== 星空 ==========
function createStarField() {
  const layers = [
    { count: 6000, size: 0.4, opacity: 0.6 },
    { count: 2000, size: 0.8, opacity: 0.9 },
    { count: 500, size: 1.5, opacity: 1.0 },
  ]
  layers.forEach(layer => {
    const geo = new THREE.BufferGeometry()
    const pos = new Float32Array(layer.count * 3)
    const cols = new Float32Array(layer.count * 3)
    for (let i = 0; i < layer.count; i++) {
      const r = 300 + Math.random() * 500
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(2 * Math.random() - 1)
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta)
      pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta)
      pos[i * 3 + 2] = r * Math.cos(phi)
      const temp = Math.random()
      if (temp < 0.3) { cols[i*3]=0.8; cols[i*3+1]=0.85; cols[i*3+2]=1.0; }
      else if (temp < 0.6) { cols[i*3]=1.0; cols[i*3+1]=0.95; cols[i*3+2]=0.8; }
      else { cols[i*3]=1.0; cols[i*3+1]=1.0; cols[i*3+2]=1.0; }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3))
    const mat = new THREE.PointsMaterial({
      size: layer.size, vertexColors: true,
      transparent: true, opacity: layer.opacity, sizeAttenuation: true,
    })
    scene.add(new THREE.Points(geo, mat))
  })
}

// ========== 太阳（动态着色器） ==========
function createSun() {
  // 太阳主体 — 用自定义着色器实现动态翻滚表面
  const sunGeo = new THREE.SphereGeometry(3.5, 64, 64)
  sunMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vPosition;
      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        vPosition = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vPosition;

      // simplex-style noise
      vec3 mod289(vec3 x) { return x - floor(x * (1.0/289.0)) * 289.0; }
      vec4 mod289(vec4 x) { return x - floor(x * (1.0/289.0)) * 289.0; }
      vec4 permute(vec4 x) { return mod289(((x*34.0)+1.0)*x); }
      vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
      float snoise(vec3 v) {
        const vec2 C = vec2(1.0/6.0, 1.0/3.0);
        const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
        vec3 i = floor(v + dot(v, C.yyy));
        vec3 x0 = v - i + dot(i, C.xxx);
        vec3 g = step(x0.yzx, x0.xyz);
        vec3 l = 1.0 - g;
        vec3 i1 = min(g.xyz, l.zxy);
        vec3 i2 = max(g.xyz, l.zxy);
        vec3 x1 = x0 - i1 + C.xxx;
        vec3 x2 = x0 - i2 + C.yyy;
        vec3 x3 = x0 - D.yyy;
        i = mod289(i);
        vec4 p = permute(permute(permute(
            i.z + vec4(0.0, i1.z, i2.z, 1.0))
          + i.y + vec4(0.0, i1.y, i2.y, 1.0))
          + i.x + vec4(0.0, i1.x, i2.x, 1.0));
        float n_ = 0.142857142857;
        vec3 ns = n_ * D.wyz - D.xzx;
        vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
        vec4 x_ = floor(j * ns.z);
        vec4 y_ = floor(j - 7.0 * x_);
        vec4 x2_ = x_ * ns.x + ns.yyyy;
        vec4 y2_ = y_ * ns.x + ns.yyyy;
        vec4 h = 1.0 - abs(x2_) - abs(y2_);
        vec4 b0 = vec4(x2_.xy, y2_.xy);
        vec4 b1 = vec4(x2_.zw, y2_.zw);
        vec4 s0 = floor(b0)*2.0 + 1.0;
        vec4 s1 = floor(b1)*2.0 + 1.0;
        vec4 sh = -step(h, vec4(0.0));
        vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy;
        vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
        vec3 p0 = vec3(a0.xy, h.x);
        vec3 p1 = vec3(a0.zw, h.y);
        vec3 p2 = vec3(a1.xy, h.z);
        vec3 p3 = vec3(a1.zw, h.w);
        vec4 norm = taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
        p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
        vec4 m = max(0.6 - vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)), 0.0);
        m = m * m;
        return 42.0 * dot(m*m, vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
      }

      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 6; i++) {
          v += a * snoise(p);
          p *= 2.0;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 pos = vPosition * 0.8;
        float t = uTime * 0.15;

        // 多层噪声叠加 — 模拟太阳表面的翻滚对流
        float n1 = fbm(pos + vec3(t * 0.3, t * 0.2, t * 0.1));
        float n2 = fbm(pos * 2.0 + vec3(-t * 0.5, t * 0.3, t * 0.4)) * 0.5;
        float n3 = fbm(pos * 4.0 + vec3(t * 0.7, -t * 0.6, t * 0.2)) * 0.25;
        float n = n1 + n2 + n3;

        // 颜色渐变：参考NASA SDO太阳照片的真实色调
        // 太阳实际上是接近白色的，但大气散射让我们看到金黄色
        vec3 darkColor = vec3(0.78, 0.45, 0.08);   // 暗区 — 太阳黑子周围
        vec3 midColor = vec3(1.0, 0.78, 0.32);      // 中间 — 光球对流胞
        vec3 brightColor = vec3(1.0, 0.95, 0.7);    // 亮区 — 光球亮斑
        vec3 hotColor = vec3(1.0, 1.0, 0.92);       // 最亮 — 近白色热点

        float brightness = clamp(n * 0.5 + 0.5, 0.0, 1.0);
        vec3 color;
        if (brightness < 0.3) {
          color = mix(darkColor, midColor, brightness / 0.3);
        } else if (brightness < 0.7) {
          color = mix(midColor, brightColor, (brightness - 0.3) / 0.4);
        } else {
          color = mix(brightColor, hotColor, (brightness - 0.7) / 0.3);
        }

        // 米粒组织 — 太阳表面的小尺度对流格子
        float granule = snoise(pos * 6.0 + vec3(t * 0.5, t * 0.3, 0.0));
        granule = granule * 0.5 + 0.5;
        color = mix(color * 0.92, color, granule);

        // 临边暗化 — 太阳边缘变红变暗（真实物理效果）
        vec3 viewDir = normalize(-vPosition);
        float cosTheta = abs(dot(vNormal, viewDir));
        float limb = pow(cosTheta, 0.45);
        color *= (0.5 + 0.5 * limb);
        // 边缘偏红（临边红化）
        color.g *= (0.85 + 0.15 * limb);
        color.b *= (0.7 + 0.3 * limb);

        color *= 1.15;

        gl_FragColor = vec4(color, 1.0);
      }
    `,
  })
  sunMesh = new THREE.Mesh(sunGeo, sunMaterial)
  scene.add(sunMesh)

  // 多层光晕 — 收敛、柔和
  const glowLayers = [
    { size: 4.2, opacity: 0.12, power: 2.5 },
    { size: 5.0, opacity: 0.06, power: 3.0 },
    { size: 6.5, opacity: 0.025, power: 3.5 },
  ]
  glowLayers.forEach(layer => {
    const geo = new THREE.SphereGeometry(layer.size, 32, 32)
    const mat = new THREE.ShaderMaterial({
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize((modelViewMatrix * vec4(position, 1.0)).xyz);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        uniform float uOpacity;
        uniform float uPower;
        void main() {
          float intensity = pow(0.72 - dot(vNormal, -normalize(vViewDir)), uPower);
          intensity = clamp(intensity, 0.0, 1.0);
          vec3 innerColor = vec3(1.0, 0.9, 0.5);
          vec3 outerColor = vec3(1.0, 0.55, 0.15);
          vec3 color = mix(innerColor, outerColor, intensity * 0.7);
          gl_FragColor = vec4(color, intensity * uOpacity);
        }
      `,
      uniforms: {
        uOpacity: { value: layer.opacity },
        uPower: { value: layer.power },
      },
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    })
    scene.add(new THREE.Mesh(geo, mat))
  })

  // 日冕粒子
  const coronaGeo = new THREE.BufferGeometry()
  const coronaCount = 1200
  const coronaPos = new Float32Array(coronaCount * 3)
  const coronaSizes = new Float32Array(coronaCount)
  for (let i = 0; i < coronaCount; i++) {
    const r = 3.8 + Math.random() * 4.5
    const theta = Math.random() * Math.PI * 2
    const phi = Math.acos(2 * Math.random() - 1)
    coronaPos[i * 3] = r * Math.sin(phi) * Math.cos(theta)
    coronaPos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta)
    coronaPos[i * 3 + 2] = r * Math.cos(phi)
    coronaSizes[i] = 0.05 + Math.random() * 0.2
  }
  coronaGeo.setAttribute('position', new THREE.BufferAttribute(coronaPos, 3))
  coronaGeo.setAttribute('size', new THREE.BufferAttribute(coronaSizes, 1))
  const coronaMat = new THREE.PointsMaterial({
    color: 0xffbb44,
    size: 0.18,
    transparent: true,
    opacity: 0.35,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  })
  coronaParticles = new THREE.Points(coronaGeo, coronaMat)
  scene.add(coronaParticles)

  // 光源
  const sunLight = new THREE.PointLight(0xfff5e0, 2.5, 500, 0.5)
  scene.add(sunLight)
  scene.add(new THREE.AmbientLight(0x334466, 0.5))
}

// ========== 轨道线（渐变光晕） ==========
function createOrbit(radius, index) {
  const segments = 512
  const points = []
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2
    points.push(new THREE.Vector3(Math.cos(theta) * radius, 0, Math.sin(theta) * radius))
  }

  // 颜色渐变：内圈暖色 → 外圈冷色
  const innerColor = new THREE.Color(0x886644)  // 暖棕
  const outerColor = new THREE.Color(0x334466)  // 冷蓝
  const t = index / 8
  const color = innerColor.clone().lerp(outerColor, t)

  // 主轨道线
  const geo = new THREE.BufferGeometry().setFromPoints(points)
  const mat = new THREE.LineBasicMaterial({
    color: color,
    transparent: true,
    opacity: 0.22,
  })
  const line = new THREE.Line(geo, mat)
  scene.add(line)

  // 外发光层 — 用稍粗的半透明点阵模拟光晕
  const glowGeo = new THREE.BufferGeometry()
  const glowCount = 360
  const glowPos = new Float32Array(glowCount * 3)
  for (let i = 0; i < glowCount; i++) {
    const theta = (i / glowCount) * Math.PI * 2
    glowPos[i * 3] = Math.cos(theta) * radius
    glowPos[i * 3 + 1] = 0
    glowPos[i * 3 + 2] = Math.sin(theta) * radius
  }
  glowGeo.setAttribute('position', new THREE.BufferAttribute(glowPos, 3))
  const glowColor = color.clone().multiplyScalar(1.3)
  const glowMat = new THREE.PointsMaterial({
    color: glowColor,
    size: 0.25,
    transparent: true,
    opacity: 0.08,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  })
  const glow = new THREE.Points(glowGeo, glowMat)
  scene.add(glow)

  return { line, glow, mat, glowMat }
}

// ========== 行星 ==========
function createPlanet(data, index) {
  const group = new THREE.Group()

  const texture = generatePlanetTexture(data)
  const geo = new THREE.SphereGeometry(data.radius, 64, 64)
  // 使用 MeshPhongMaterial — 颜色更直接、更鲜亮
  const mat = new THREE.MeshPhongMaterial({
    map: texture,
    shininess: data.textureType === 'gasGiant' || data.textureType === 'iceGiant' ? 20 : 8,
    specular: new THREE.Color(0x222222),
    bumpMap: data.textureType === 'rocky' ? texture : null,
    bumpScale: 0.02,
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.rotation.z = data.tilt || 0
  group.add(mesh)

  // 大气层
  if (data.atmosphere) {
    const atmosGeo = new THREE.SphereGeometry(data.radius * data.atmosphere.size, 64, 64)
    const atmosMat = new THREE.ShaderMaterial({
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vPosition;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vPosition = (modelViewMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vNormal;
        varying vec3 vPosition;
        uniform vec3 atmosColor;
        uniform float atmosOpacity;
        void main() {
          float intensity = pow(0.65 - dot(vNormal, normalize(-vPosition)), 3.0);
          intensity = clamp(intensity, 0.0, 1.0);
          gl_FragColor = vec4(atmosColor, intensity * atmosOpacity);
        }
      `,
      uniforms: {
        atmosColor: { value: new THREE.Color(data.atmosphere.color) },
        atmosOpacity: { value: data.atmosphere.opacity },
      },
      side: THREE.FrontSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    })
    const atmos = new THREE.Mesh(atmosGeo, atmosMat)
    atmos.rotation.z = data.tilt || 0
    group.add(atmos)
  }

  // 地球云层
  if (data.nameEn === 'Earth') {
    const cloudGeo = new THREE.SphereGeometry(data.radius * 1.02, 64, 64)
    const cloudTexture = generateCloudTexture()
    const cloudMat = new THREE.MeshPhongMaterial({
      map: cloudTexture,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    })
    const clouds = new THREE.Mesh(cloudGeo, cloudMat)
    clouds.rotation.z = data.tilt || 0
    clouds.userData.isClouds = true
    group.add(clouds)
  }

  // 月球
  if (data.hasMoon) {
    const moonGroup = new THREE.Group()
    const moonGeo = new THREE.SphereGeometry(0.22, 32, 32)
    const moonTexture = generateMoonTexture()
    const moonMat = new THREE.MeshPhongMaterial({ map: moonTexture, shininess: 2 })
    const moonMesh = new THREE.Mesh(moonGeo, moonMat)
    moonMesh.position.x = 2.0
    moonGroup.add(moonMesh)
    moonGroup.userData.isMoonGroup = true
    group.add(moonGroup)
  }

  // 光环
  if (data.ring) {
    const ringGeo = new THREE.RingGeometry(
      data.radius * data.ring.innerRadius,
      data.radius * data.ring.outerRadius, 128
    )
    const uvs = ringGeo.attributes.uv
    const pos = ringGeo.attributes.position
    const innerR = data.radius * data.ring.innerRadius
    const outerR = data.radius * data.ring.outerRadius
    for (let i = 0; i < uvs.count; i++) {
      const x = pos.getX(i), y = pos.getY(i)
      const r = Math.sqrt(x * x + y * y)
      uvs.setXY(i, (r - innerR) / (outerR - innerR), 0.5)
    }
    const ringTexture = generateRingTexture(data.nameEn)
    const ringMat = new THREE.MeshBasicMaterial({
      map: ringTexture, side: THREE.DoubleSide,
      transparent: true, opacity: data.ring.opacity || 0.7, depthWrite: false,
    })
    const ring = new THREE.Mesh(ringGeo, ringMat)
    ring.rotation.x = data.nameEn === 'Uranus' ? -Math.PI / 2 * 0.2 : -Math.PI / 2.3
    group.add(ring)
  }

  // 标签
  const label = createLabel(data.name)
  label.position.y = data.radius + 1.0
  group.add(label)

  // 轨道位置
  const angle = Math.random() * Math.PI * 2
  group.position.x = Math.cos(angle) * data.distanceFromSun
  group.position.z = Math.sin(angle) * data.distanceFromSun

  scene.add(group)
  const orbit = createOrbit(data.distanceFromSun, index)

  return { group, mesh, data, angle, orbit }
}

function createLabel(text) {
  const canvas = document.createElement('canvas')
  canvas.width = 512; canvas.height = 128
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, 512, 128)
  ctx.shadowColor = 'rgba(0,0,0,0.8)'
  ctx.shadowBlur = 8
  ctx.font = 'bold 48px "Microsoft YaHei", "PingFang SC", Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = 'rgba(255,255,255,0.95)'
  ctx.fillText(text, 256, 64)
  const texture = new THREE.CanvasTexture(canvas)
  const mat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false })
  const sprite = new THREE.Sprite(mat)
  sprite.scale.set(4, 1, 1)
  return sprite
}

function generateCloudTexture() {
  const size = 1024
  const canvas = document.createElement('canvas')
  canvas.width = size; canvas.height = size / 2
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'rgba(0,0,0,0)'
  ctx.fillRect(0, 0, size, size / 2)
  for (let i = 0; i < 3000; i++) {
    const x = Math.random() * size, y = Math.random() * size / 2
    const r = 2 + Math.random() * 15
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.25})`
    ctx.fill()
  }
  for (let i = 0; i < 8; i++) {
    const baseY = Math.random() * size / 2
    ctx.beginPath()
    ctx.moveTo(0, baseY)
    for (let x = 0; x < size; x += 10) {
      ctx.lineTo(x, baseY + Math.sin(x * 0.02 + i) * 15 + Math.sin(x * 0.005) * 30)
    }
    ctx.strokeStyle = `rgba(255,255,255,${0.05 + Math.random() * 0.1})`
    ctx.lineWidth = 8 + Math.random() * 20
    ctx.stroke()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  return texture
}

function generateMoonTexture() {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size; canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#aaa'
  ctx.fillRect(0, 0, size, size)
  for (let i = 0; i < 200; i++) {
    const x = Math.random() * size, y = Math.random() * size
    const r = 1 + Math.random() * 8
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(${80+Math.random()*60},${80+Math.random()*60},${80+Math.random()*60},0.5)`
    ctx.fill()
  }
  for (let i = 0; i < 5; i++) {
    const x = Math.random() * size, y = Math.random() * size
    const r = 15 + Math.random() * 30
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r)
    grad.addColorStop(0, 'rgba(80,80,90,0.5)')
    grad.addColorStop(1, 'rgba(80,80,90,0)')
    ctx.fillStyle = grad
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  return new THREE.CanvasTexture(canvas)
}

// ========== 初始化 ==========
function init() {
  const container = containerRef.value
  scene = new THREE.Scene()

  camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 2000)
  camera.position.set(30, 40, 65)
  camera.lookAt(0, 0, 0)

  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setSize(window.innerWidth, window.innerHeight)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  // 使用线性色调映射，不压暗颜色
  renderer.toneMapping = THREE.LinearToneMapping
  renderer.toneMappingExposure = 1.2
  container.appendChild(renderer.domElement)

  // Bloom — 只让太阳发光，不影响行星颜色
  composer = new EffectComposer(renderer)
  composer.addPass(new RenderPass(scene, camera))
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.25, // strength — 柔和
    0.2,  // radius — 收窄
    0.95  // threshold — 只有最亮的太阳核心触发
  )
  composer.addPass(bloomPass)
  composer.addPass(new OutputPass())

  controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.06
  controls.minDistance = 8
  controls.maxDistance = 200
  controls.maxPolarAngle = Math.PI * 0.88

  raycaster = new THREE.Raycaster()
  mouse = new THREE.Vector2()
  clock = new THREE.Clock()

  createStarField()
  createSun()

  PLANETS.forEach((data, i) => {
    planetObjects.push(createPlanet(data, i))
  })

  window.addEventListener('resize', onResize)
  renderer.domElement.addEventListener('click', onClick)
  animate()
}

// ========== 动画循环 ==========
function animate() {
  animationId = requestAnimationFrame(animate)
  const delta = clock.getDelta()
  const elapsed = clock.getElapsedTime()

  // 太阳动态纹理
  if (sunMaterial) {
    sunMaterial.uniforms.uTime.value = elapsed
  }
  if (sunMesh) sunMesh.rotation.y += delta * 0.05
  // 日冕粒子缓慢旋转
  if (coronaParticles) coronaParticles.rotation.y += delta * 0.02

  planetObjects.forEach(planet => {
    planet.angle += planet.data.orbitalSpeed * delta * 0.25 * speed.value
    planet.group.position.x = Math.cos(planet.angle) * planet.data.distanceFromSun
    planet.group.position.z = Math.sin(planet.angle) * planet.data.distanceFromSun
    planet.mesh.rotation.y += planet.data.rotationSpeed * speed.value

    planet.group.children.forEach(child => {
      if (child.userData.isClouds) child.rotation.y += 0.003 * speed.value
      if (child.userData.isMoonGroup) child.rotation.y += delta * 0.8 * speed.value
    })
  })

  controls.update()
  composer.render()
}

// ========== 交互 ==========
function onClick(event) {
  mouse.x = (event.clientX / window.innerWidth) * 2 - 1
  mouse.y = -(event.clientY / window.innerHeight) * 2 + 1
  raycaster.setFromCamera(mouse, camera)
  const meshes = planetObjects.map(p => p.mesh)
  const intersects = raycaster.intersectObjects(meshes)
  if (intersects.length > 0) {
    const planet = planetObjects.find(p => p.mesh === intersects[0].object)
    if (planet) {
      selectedPlanet.value = planet.data
      planetObjects.forEach(p => {
        const selected = p === planet
        p.orbit.mat.opacity = selected ? 0.5 : 0.15
        p.orbit.mat.color.set(selected ? 0x6699ff : p.orbit.mat.userData.baseColor || 0x445577)
        p.orbit.glowMat.opacity = selected ? 0.2 : 0.06
      })
    }
  } else {
    selectedPlanet.value = null
    planetObjects.forEach(p => {
      p.orbit.mat.opacity = 0.22
      p.orbit.glowMat.opacity = 0.08
    })
  }
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
  composer.setSize(window.innerWidth, window.innerHeight)
}

onMounted(() => init())

onBeforeUnmount(() => {
  cancelAnimationFrame(animationId)
  window.removeEventListener('resize', onResize)
  renderer?.domElement?.removeEventListener('click', onClick)
  renderer?.dispose()
  controls?.dispose()
})
</script>

<style scoped>
.solar-system {
  width: 100%;
  height: 100vh;
  cursor: grab;
}
.solar-system:active {
  cursor: grabbing;
}
.controls {
  position: fixed;
  bottom: 24px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 100;
}
.speed-control {
  display: flex;
  align-items: center;
  gap: 10px;
  background: rgba(10, 15, 30, 0.7);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(100, 140, 255, 0.15);
  border-radius: 24px;
  padding: 8px 20px;
  color: #aabbdd;
  font-size: 13px;
}
.speed-control input[type="range"] {
  width: 120px;
  accent-color: #5588cc;
}
</style>
