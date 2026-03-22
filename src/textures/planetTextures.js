import * as THREE from 'three'

// ============================================================
// Noise functions
// ============================================================
function hash(x, y) {
  let h = x * 374761393 + y * 668265263 + 1013904223
  h = (h ^ (h >> 13)) * 1274126177
  return ((h ^ (h >> 16)) & 0x7fffffff) / 0x7fffffff
}

function smoothNoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y)
  const fx = x - ix, fy = y - iy
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
  const n00 = hash(ix, iy), n10 = hash(ix + 1, iy)
  const n01 = hash(ix, iy + 1), n11 = hash(ix + 1, iy + 1)
  return n00 * (1 - sx) * (1 - sy) + n10 * sx * (1 - sy) + n01 * (1 - sx) * sy + n11 * sx * sy
}

function fbm(x, y, octaves = 6) {
  let value = 0, amp = 0.5, freq = 1
  for (let i = 0; i < octaves; i++) {
    value += amp * smoothNoise(x * freq, y * freq)
    amp *= 0.5
    freq *= 2.0
  }
  return value
}

function turbulence(x, y, octaves = 6) {
  let value = 0, amp = 0.5, freq = 1
  for (let i = 0; i < octaves; i++) {
    value += amp * Math.abs(smoothNoise(x * freq, y * freq) * 2 - 1)
    amp *= 0.5
    freq *= 2.0
  }
  return value
}

function clamp(v, min = 0, max = 1) { return Math.max(min, Math.min(max, v)) }
function lerp(a, b, t) { return a + (b - a) * t }

const W = 1024, H = 512

function createCanvas() {
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  return c
}

// 用ImageData批量写像素，比逐像素fillRect快100倍
function withImageData(ctx, fn) {
  const imageData = ctx.createImageData(W, H)
  const data = imageData.data
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const [r, g, b] = fn(x, y)
      const i = (y * W + x) * 4
      data[i] = clamp(r, 0, 255) | 0
      data[i + 1] = clamp(g, 0, 255) | 0
      data[i + 2] = clamp(b, 0, 255) | 0
      data[i + 3] = 255
    }
  }
  ctx.putImageData(imageData, 0, 0)
}

// ============================================================
// Mercury - 深灰岩石 + 密集环形山, 参考信使号照片
// ============================================================
function textureMercury(ctx) {
  withImageData(ctx, (x, y) => {
    const nx = x / W * 8, ny = y / H * 8
    let v = fbm(nx + 3.7, ny + 1.2, 7)
    let crater = 0
    for (let c = 0; c < 40; c++) {
      const cx = hash(c, 100) * 8, cy = hash(c, 200) * 8
      const cr = 0.08 + hash(c, 300) * 0.45
      const dist = Math.sqrt((nx - cx) ** 2 + (ny - cy) ** 2)
      if (dist < cr) {
        const rim = 1 - dist / cr
        crater += rim * rim * 0.2
        if (dist < cr * 0.65) v -= 0.06
      }
    }
    v = clamp(v + crater)
    // 水星：暖灰色，微微偏棕
    const base = 135 + v * 75
    return [base + 8, base + 2, base - 5]
  })
}

// ============================================================
// Venus - 浓厚黄橙色云层, 参考金星快车探测器
// ============================================================
function textureVenus(ctx) {
  withImageData(ctx, (x, y) => {
    const nx = x / W * 6, ny = y / H * 6
    const cloud1 = fbm(nx + 0.5, ny + 2.3, 6)
    const cloud2 = fbm(nx * 1.5 + 5, ny * 1.5 + 3, 5)
    const swirl = fbm(nx + cloud1 * 2, ny + cloud2 * 1.2, 5)
    const v = clamp(swirl * 0.6 + cloud1 * 0.4)
    // 金星：橘黄色调，比之前更饱和
    return [220 + v * 35, 180 + v * 40, 90 + v * 50]
  })
}

// ============================================================
// Earth - 用真实大陆坐标近似 + 噪声细节
// ============================================================

// 大陆区块定义：每块用 (经度中心, 纬度中心, 横向半径, 纵向半径, 旋转角度)
// 经度 0~360 映射到 x: 0~W, 纬度 -90~90 映射到 y: 0~H
// 多个椭圆叠加近似真实大陆轮廓
function _earthLandmass() {
  // [lonCenter(0-360), latCenter(-90~90), lonRadius, latRadius, type]
  // type: 'land' | 'desert' | 'ice'
  return [
    // ---- 亚欧大陆 ----
    { lon: 60, lat: 55, rLon: 55, rLat: 18, type: 'land' },    // 俄罗斯/中亚
    { lon: 100, lat: 45, rLon: 30, rLat: 20, type: 'land' },    // 东亚
    { lon: 120, lat: 32, rLon: 15, rLat: 12, type: 'land' },    // 中国东部
    { lon: 80, lat: 25, rLon: 18, rLat: 12, type: 'land' },     // 印度
    { lon: 15, lat: 48, rLon: 18, rLat: 10, type: 'land' },     // 西欧
    { lon: 30, lat: 55, rLon: 15, rLat: 10, type: 'land' },     // 东欧
    { lon: 10, lat: 60, rLon: 10, rLat: 8, type: 'land' },      // 斯堪的纳维亚
    { lon: 105, lat: 12, rLon: 18, rLat: 10, type: 'land' },    // 东南亚
    { lon: 55, lat: 25, rLon: 15, rLat: 10, type: 'land' },     // 中东
    { lon: 140, lat: 38, rLon: 6, rLat: 10, type: 'land' },     // 日本
    { lon: 130, lat: 50, rLon: 15, rLat: 8, type: 'land' },     // 西伯利亚东部

    // ---- 非洲 ----
    { lon: 20, lat: 5, rLon: 18, rLat: 25, type: 'land' },      // 非洲中西部
    { lon: 35, lat: 0, rLon: 12, rLat: 20, type: 'land' },      // 非洲东部
    { lon: 25, lat: -20, rLon: 12, rLat: 12, type: 'land' },    // 南部非洲
    { lon: 48, lat: -18, rLon: 5, rLat: 8, type: 'land' },      // 马达加斯加

    // ---- 北美洲 ----
    { lon: 260, lat: 50, rLon: 25, rLat: 18, type: 'land' },    // 加拿大
    { lon: 265, lat: 38, rLon: 18, rLat: 12, type: 'land' },    // 美国
    { lon: 258, lat: 25, rLon: 8, rLat: 8, type: 'land' },      // 墨西哥
    { lon: 280, lat: 65, rLon: 20, rLat: 10, type: 'land' },    // 加拿大北部
    { lon: 310, lat: 70, rLon: 15, rLat: 8, type: 'land' },     // 格陵兰

    // ---- 南美洲 ----
    { lon: 300, lat: -5, rLon: 15, rLat: 15, type: 'land' },    // 巴西北部
    { lon: 305, lat: -18, rLon: 12, rLat: 14, type: 'land' },   // 巴西南部
    { lon: 295, lat: -35, rLon: 8, rLat: 15, type: 'land' },    // 阿根廷
    { lon: 288, lat: -10, rLon: 6, rLat: 18, type: 'land' },    // 安第斯

    // ---- 大洋洲 ----
    { lon: 135, lat: -25, rLon: 18, rLat: 14, type: 'land' },   // 澳大利亚
    { lon: 173, lat: -42, rLon: 5, rLat: 6, type: 'land' },     // 新西兰

    // ---- 南极洲 ----
    { lon: 0, lat: -85, rLon: 180, rLat: 8, type: 'ice' },
    { lon: 180, lat: -85, rLon: 180, rLat: 8, type: 'ice' },

    // ---- 沙漠区域 ----
    { lon: 25, lat: 25, rLon: 25, rLat: 8, type: 'desert' },    // 撒哈拉
    { lon: 50, lat: 24, rLon: 10, rLat: 6, type: 'desert' },    // 阿拉伯
    { lon: 135, lat: -25, rLon: 12, rLat: 8, type: 'desert' },  // 澳大利亚内陆
    { lon: 70, lat: 40, rLon: 10, rLat: 5, type: 'desert' },    // 中亚沙漠
  ]
}

function textureEarth(ctx) {
  const continents = _earthLandmass()

  // 预计算：对每个像素计算大陆权重
  function getLandValue(px, py) {
    // px: 0~W → lon: 0~360, py: 0~H → lat: 90~-90
    const lon = (px / W) * 360
    const lat = 90 - (py / H) * 180

    let landWeight = 0
    let isDesert = false
    let isIce = false

    for (const c of continents) {
      // 经度差处理环绕
      let dLon = Math.abs(lon - c.lon)
      if (dLon > 180) dLon = 360 - dLon
      const dLat = Math.abs(lat - c.lat)
      const dist = Math.sqrt((dLon / c.rLon) ** 2 + (dLat / c.rLat) ** 2)

      if (dist < 1.0) {
        const w = 1.0 - dist
        if (c.type === 'desert') { isDesert = true }
        else if (c.type === 'ice') { isIce = true }
        landWeight = Math.max(landWeight, w)
      }
    }
    return { landWeight, isDesert, isIce }
  }

  withImageData(ctx, (x, y) => {
    const nx = x / W * 12, ny = y / H * 12
    const lat = 90 - (y / H) * 180
    const absLat = Math.abs(lat)

    // 大陆检测 + 噪声扰动边缘
    const { landWeight, isDesert, isIce } = getLandValue(x, y)
    const edgeNoise = fbm(nx * 2 + 3.1, ny * 2 + 7.4, 5) * 0.3
    const isLand = (landWeight + edgeNoise) > 0.35

    // 北极冰盖
    if (absLat > 82) {
      const ice = fbm(nx * 2, ny * 2, 4) * 0.12
      return [232 + ice * 22, 238 + ice * 16, 246 + ice * 8]
    }

    // 南极冰盖
    if (isIce && landWeight > 0.2) {
      const ice = fbm(nx * 2 + 5, ny * 2, 4) * 0.1
      return [228 + ice * 25, 235 + ice * 18, 244 + ice * 10]
    }

    if (isLand) {
      const detail = fbm(nx * 3 + 5, ny * 3 + 2, 5)
      const elev = landWeight + detail * 0.3
      let r, g, b

      // 沙漠
      if (isDesert && landWeight > 0.15) {
        const d = fbm(nx * 4 + 20, ny * 4 + 15, 4)
        r = 200 + d * 30; g = 175 + d * 22; b = 115 + d * 18
        return [r, g, b]
      }

      // 高山/高原
      if (elev > 0.85) {
        const m = fbm(nx * 5, ny * 5, 4)
        r = 150 + m * 35; g = 130 + m * 30; b = 100 + m * 22
        // 雪线
        if (absLat > 45 && elev > 0.92) {
          const snow = (elev - 0.92) * 12
          r = lerp(r, 235, clamp(snow)); g = lerp(g, 238, clamp(snow)); b = lerp(b, 242, clamp(snow))
        }
        return [r, g, b]
      }

      // 苔原（高纬度）
      if (absLat > 65) {
        const tundra = fbm(nx * 4, ny * 4, 4)
        r = 100 + tundra * 30; g = 110 + tundra * 25; b = 80 + tundra * 18
        return [r, g, b]
      }

      // 针叶林带
      if (absLat > 50) {
        const f = fbm(nx * 6 + 10, ny * 5, 5)
        r = 25 + f * 28; g = 60 + f * 35; b = 22 + f * 18
        return [r, g, b]
      }

      // 温带森林/草原
      if (absLat > 25) {
        const g2 = fbm(nx * 5 + 7, ny * 4 + 3, 5)
        r = 40 + g2 * 35; g = 95 + g2 * 50; b = 28 + g2 * 18
        return [r, g, b]
      }

      // 热带雨林
      if (absLat < 25) {
        const j = fbm(nx * 6 + 2, ny * 6 + 5, 5)
        r = 18 + j * 22; g = 85 + j * 48; b = 12 + j * 15
        return [r, g, b]
      }

      // fallback 温带绿
      const gf = fbm(nx * 4, ny * 4, 4)
      return [45 + gf * 30, 100 + gf * 45, 30 + gf * 18]
    }

    // ---- 海洋 ----
    const depth = fbm(nx * 1.5 + 30, ny * 1.5 + 25, 6)
    // 浅海（大陆架，靠近陆地边缘）
    const shallowFactor = clamp((landWeight + edgeNoise - 0.1) * 3)
    // 深海 vs 浅海颜色
    const deepR = 8 + depth * 15, deepG = 25 + depth * 35, deepB = 105 + depth * 65
    const shallowR = 20 + depth * 25, shallowG = 55 + depth * 55, shallowB = 135 + depth * 45
    return [
      lerp(deepR, shallowR, shallowFactor),
      lerp(deepG, shallowG, shallowFactor),
      lerp(deepB, shallowB, shallowFactor),
    ]
  })
}

// ============================================================
// Mars - 铁锈红/橙, 参考好奇号/MRO照片
// ============================================================
function textureMars(ctx) {
  withImageData(ctx, (x, y) => {
    const nx = x / W * 8, ny = y / H * 8
    const lat = Math.abs(y / H - 0.5) * 2
    const base = fbm(nx + 2, ny + 5, 7)
    const detail = turbulence(nx * 3, ny * 3, 5) * 0.25

    if (lat > 0.9) {
      const ice = fbm(nx * 2, ny * 4, 4)
      return [218 + ice * 35, 210 + ice * 35, 205 + ice * 35]
    }

    const v = base + detail
    let r, g, b
    // 火星：饱和的铁锈红橙
    if (v > 0.55) {
      // 亮区 - 铁锈橙
      r = 210 + v * 30; g = 130 + v * 25; b = 70 + v * 15
    } else {
      // 暗区 - 深红棕
      r = 170 + v * 35; g = 85 + v * 30; b = 40 + v * 20
    }

    // 环形山
    for (let c = 0; c < 25; c++) {
      const cx = hash(c, 500) * 8, cy = hash(c, 600) * 8
      const cr = 0.06 + hash(c, 700) * 0.25
      const dist = Math.sqrt((nx - cx) ** 2 + (ny - cy) ** 2)
      if (dist < cr) {
        const rim = 1 - dist / cr
        if (dist > cr * 0.55) { r += rim * 18; g += rim * 8; }
        else { r -= 12; g -= 8; b -= 4; }
      }
    }

    // 奥林帕斯山
    const olympus = 1 - Math.sqrt((nx - 3) ** 2 + (ny - 3.5) ** 2) / 1.2
    if (olympus > 0) { r += olympus * 20; g += olympus * 10; b += olympus * 5; }

    // 水手峡谷
    const valles = Math.exp(-((ny - 3.8) ** 2) / 0.06) * Math.max(0, Math.sin(nx * 1.2) * 0.5 + 0.5)
    if (valles > 0.1) { r -= valles * 25; g -= valles * 18; b -= valles * 8; }

    return [r, g, b]
  })
}

// ============================================================
// Jupiter - 鲜明的橙棕/白条纹 + 大红斑, 参考朱诺号照片
// ============================================================
function textureJupiter(ctx) {
  // 交替的暖色带（暗）和白色带（亮），颜色更饱和
  const bandColors = [
    [235, 215, 185],  // zone (白带)
    [195, 145, 85],   // belt (棕带)
    [240, 225, 195],
    [180, 125, 70],
    [245, 230, 200],  // 赤道亮带
    [200, 150, 85],
    [235, 215, 185],
    [175, 120, 65],
    [230, 210, 180],
    [185, 130, 75],
    [240, 222, 190],
    [190, 140, 80],
  ]

  withImageData(ctx, (x, y) => {
    const nx = x / W * 12, ny = y / H * 12

    const bandWarp = fbm(nx * 0.5 + 10, ny * 0.3, 4) * 0.7
    const bandIdx = (y / H * bandColors.length + bandWarp) % bandColors.length
    const bi = Math.floor(bandIdx)
    const bf = bandIdx - bi
    const c1 = bandColors[bi % bandColors.length]
    const c2 = bandColors[(bi + 1) % bandColors.length]

    let r = lerp(c1[0], c2[0], bf)
    let g = lerp(c1[1], c2[1], bf)
    let b = lerp(c1[2], c2[2], bf)

    // 涡流细节
    const turb = turbulence(nx * 2, ny * 0.8, 5)
    const swirl = fbm(nx + turb * 1.5, ny * 0.5, 6)
    r += (swirl - 0.5) * 30
    g += (swirl - 0.5) * 25
    b += (swirl - 0.5) * 18

    // 大红斑 — 更饱和的橙红色
    const grsX = 7, grsY = 4.2
    const grsDx = (nx - grsX), grsDy = (ny - grsY)
    const grsDist = Math.sqrt(grsDx * grsDx / 2.5 + grsDy * grsDy / 0.8)
    if (grsDist < 1.0) {
      const grsI = 1 - grsDist
      const grsS = fbm(
        nx + Math.sin(grsDist * 5 + Math.atan2(grsDy, grsDx) * 3) * 0.3,
        ny + Math.cos(grsDist * 5) * 0.3, 4
      )
      r = lerp(r, 210 + grsS * 30, grsI * 0.85)
      g = lerp(g, 100 + grsS * 20, grsI * 0.85)
      b = lerp(b, 60 + grsS * 15, grsI * 0.85)
    }

    return [r, g, b]
  })
}

// ============================================================
// Saturn - 柔和金黄色条纹, 参考卡西尼号照片
// ============================================================
function textureSaturn(ctx) {
  const bandColors = [
    [240, 220, 175],
    [220, 195, 145],
    [245, 230, 185],
    [215, 190, 140],
    [248, 235, 195],
    [225, 200, 150],
    [242, 225, 180],
    [218, 192, 142],
  ]
  withImageData(ctx, (x, y) => {
    const nx = x / W * 10, ny = y / H * 10
    const bandWarp = fbm(nx * 0.3 + 5, ny * 0.2, 4) * 0.5
    const bandIdx = (y / H * bandColors.length + bandWarp) % bandColors.length
    const bi = Math.floor(bandIdx)
    const bf = bandIdx - bi
    const c1 = bandColors[bi % bandColors.length]
    const c2 = bandColors[(bi + 1) % bandColors.length]

    let r = lerp(c1[0], c2[0], bf)
    let g = lerp(c1[1], c2[1], bf)
    let b = lerp(c1[2], c2[2], bf)

    const turb = fbm(nx * 1.5, ny * 0.5 + 3, 5)
    r += (turb - 0.5) * 18
    g += (turb - 0.5) * 15
    b += (turb - 0.5) * 10

    return [r, g, b]
  })
}

// ============================================================
// Uranus - 均匀的浅青蓝色, 参考旅行者2号照片
// ============================================================
function textureUranus(ctx) {
  withImageData(ctx, (x, y) => {
    const nx = x / W * 8, ny = y / H * 8
    const lat = Math.abs(y / H - 0.5) * 2

    const base = fbm(nx * 0.8 + 3, ny * 0.5, 5)
    const detail = fbm(nx * 2, ny * 1.5 + 7, 4) * 0.15

    // 天王星：明亮的浅蓝青色 - 参照真实照片更淡更均匀
    let r = 150 + base * 20 + detail * 15
    let g = 210 + base * 18 + detail * 12
    let b = 230 + base * 15 + detail * 10

    // 极区明亮
    if (lat > 0.7) {
      const polar = (lat - 0.7) * 3.3
      r += polar * 25; g += polar * 15; b += polar * 8
    }

    // 非常微弱的条纹
    const band = Math.sin(y / H * Math.PI * 16 + base * 2) * 3
    g += band; b += band * 0.5

    return [r, g, b]
  })
}

// ============================================================
// Neptune - 鲜明的宝蓝色, 参考旅行者2号照片
// ============================================================
function textureNeptune(ctx) {
  withImageData(ctx, (x, y) => {
    const nx = x / W * 8, ny = y / H * 8
    const lat = Math.abs(y / H - 0.5) * 2

    const base = fbm(nx * 0.7 + 1, ny * 0.5 + 3, 6)
    const storm = turbulence(nx * 2 + 5, ny * 1.5, 5) * 0.12

    // 海王星：鲜艳宝蓝色
    let r = 50 + base * 25 + storm * 15
    let g = 85 + base * 35 + storm * 20
    let b = 200 + base * 45 + storm * 15

    // 大暗斑
    const dsDist = Math.sqrt(((nx - 5) / 1.8) ** 2 + ((ny - 3.5) / 0.6) ** 2)
    if (dsDist < 1) {
      const dsI = (1 - dsDist) * 0.45
      r -= dsI * 15; g -= dsI * 20; b -= dsI * 10
    }

    // 条纹
    const band = Math.sin(y / H * Math.PI * 20 + base * 3) * 3.5
    g += band * 1.0; b += band * 0.7

    // 高空白云
    const cloud = fbm(nx * 3, ny * 0.3 + 10, 3)
    if (cloud > 0.62) {
      const ci = (cloud - 0.62) * 2.6
      r += ci * 40; g += ci * 45; b += ci * 35
    }

    return [r, g, b]
  })
}

// ============================================================
// Pluto - 浅棕/米色 + 心形汤博区, 参考新视野号照片
// ============================================================
function texturePluto(ctx) {
  withImageData(ctx, (x, y) => {
    const nx = x / W * 8, ny = y / H * 8

    const base = fbm(nx + 7, ny + 3, 6)
    const detail = fbm(nx * 3 + 2, ny * 3, 5) * 0.3

    // 冥王星：偏暖的浅米棕色
    let r = 190 + base * 35
    let g = 170 + base * 32
    let b = 150 + base * 28

    // 心形汤博区 — 明亮淡黄白
    const heartDist = Math.sqrt(((nx - 4) / 2) ** 2 + ((ny - 4) / 1.5) ** 2)
    if (heartDist < 1) {
      const hi = (1 - heartDist)
      r = lerp(r, 235 + base * 15, hi * 0.75)
      g = lerp(g, 225 + base * 12, hi * 0.75)
      b = lerp(b, 210 + base * 10, hi * 0.75)
    }

    // 暗色区域
    if (base + detail < 0.42) {
      r -= 35; g -= 30; b -= 25
    }

    // 小环形山
    for (let c = 0; c < 15; c++) {
      const cx = hash(c + 80, 100) * 8, cy = hash(c + 80, 200) * 8
      const cr = 0.05 + hash(c + 80, 300) * 0.12
      const dist = Math.sqrt((nx - cx) ** 2 + (ny - cy) ** 2)
      if (dist < cr) {
        const rim = 1 - dist / cr
        if (dist > cr * 0.6) { r += rim * 8; g += rim * 6; }
        else { r -= 6; g -= 5; b -= 4; }
      }
    }

    return [r, g, b]
  })
}

// ============================================================
// Exports
// ============================================================
const textureGenerators = {
  Mercury: textureMercury,
  Venus: textureVenus,
  Earth: textureEarth,
  Mars: textureMars,
  Jupiter: textureJupiter,
  Saturn: textureSaturn,
  Uranus: textureUranus,
  Neptune: textureNeptune,
  Pluto: texturePluto,
}

export function generatePlanetTexture(data) {
  const canvas = createCanvas()
  const ctx = canvas.getContext('2d')
  const generator = textureGenerators[data.nameEn]
  if (generator) generator(ctx)
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  texture.anisotropy = 8
  return texture
}

export function generateRingTexture(planetName) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  const imageData = ctx.createImageData(1024, 64)
  const data = imageData.data

  if (planetName === 'Saturn') {
    const ringBands = [
      { start: 0, end: 0.08, r: 155, g: 138, b: 105, a: 0.2 },
      { start: 0.08, end: 0.22, r: 190, g: 172, b: 138, a: 0.6 },
      { start: 0.22, end: 0.25, r: 30, g: 25, b: 20, a: 0.05 },
      { start: 0.25, end: 0.55, r: 230, g: 215, b: 180, a: 0.88 },
      { start: 0.55, end: 0.60, r: 50, g: 45, b: 35, a: 0.12 },
      { start: 0.60, end: 0.85, r: 205, g: 188, b: 152, a: 0.72 },
      { start: 0.85, end: 0.88, r: 80, g: 72, b: 58, a: 0.08 },
      { start: 0.88, end: 1.0, r: 175, g: 158, b: 128, a: 0.35 },
    ]
    for (let x = 0; x < 1024; x++) {
      const u = x / 1024
      let band = ringBands.find(b => u >= b.start && u < b.end) || ringBands[ringBands.length - 1]
      const noise = (hash(x, 42) - 0.5) * 12
      for (let y = 0; y < 64; y++) {
        const i = (y * 1024 + x) * 4
        data[i] = clamp(band.r + noise, 0, 255) | 0
        data[i + 1] = clamp(band.g + noise, 0, 255) | 0
        data[i + 2] = clamp(band.b + noise * 0.8, 0, 255) | 0
        data[i + 3] = (clamp(band.a + (hash(x, y) - 0.5) * 0.08, 0, 1) * 255) | 0
      }
    }
  } else {
    for (let x = 0; x < 1024; x++) {
      const u = x / 1024
      const isRing = Math.sin(u * Math.PI * 22) > 0.7
      const alpha = isRing ? 0.15 + hash(x, 99) * 0.08 : 0.02
      for (let y = 0; y < 64; y++) {
        const i = (y * 1024 + x) * 4
        data[i] = 155; data[i + 1] = 175; data[i + 2] = 195
        data[i + 3] = (alpha * 255) | 0
      }
    }
  }

  ctx.putImageData(imageData, 0, 0)
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.RepeatWrapping
  return texture
}

export function generateSunTexture() {
  const size = 1024
  const canvas = document.createElement('canvas')
  canvas.width = size; canvas.height = size / 2
  const ctx = canvas.getContext('2d')
  const imageData = ctx.createImageData(size, size / 2)
  const data = imageData.data

  for (let y = 0; y < size / 2; y++) {
    for (let x = 0; x < size; x++) {
      const nx = x / size * 10, ny = y / (size / 2) * 10
      const n1 = fbm(nx + 1, ny + 2, 6)
      const n2 = turbulence(nx * 2, ny * 2, 4) * 0.3
      const v = clamp(n1 + n2)
      const i = (y * size + x) * 4
      data[i] = clamp(220 + v * 35, 0, 255) | 0
      data[i + 1] = clamp(160 + v * 70, 0, 255) | 0
      data[i + 2] = clamp(30 + v * 50, 0, 255) | 0
      data[i + 3] = 255
    }
  }

  ctx.putImageData(imageData, 0, 0)
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  return texture
}
