#!/usr/bin/env node

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PNG } from 'pngjs'
import { buildWindowsIcoFromPng, resizeImage } from './trim-windows-icon-source.mjs'

const resources = fileURLToPath(new URL('../../../../resources/', import.meta.url))
const viewBoxSize = 256
const center = viewBoxSize / 2
const tileHalfSize = 122
const macTileHalfSize = 103
const bezelWidth = 2.2
const recessWidth = 1
const gradientMidpoint = 0.55

const standard = {
  tile: [0x070a10, 0x111827],
  ambient: 0x1e2e4a,
  bezel: [0x2e405e, 0x1b2538],
  blades: [0xffffff, 0xe2e8f0, 0x93c5fd],
  keystone: [0xe0f2fe, 0x38bdf8, 0x818cf8]
}
const development = { ...standard, bezel: [0xb48a4e, 0x594432] }
const cobalt = {
  ...standard,
  tile: [0x091328, 0x132b51],
  ambient: 0x234d7a,
  bezel: [0x385e93, 0x1c355b],
  keystone: [0xe6f4ff, 0x4ac6ff, 0x638bfa]
}
const watercolor = {
  tile: [0x201a31, 0x173138],
  ambient: 0x463756,
  bezel: [0x5d5279, 0x314d58],
  blades: [0xfffaff, 0xe8e0f2, 0xb1d4db],
  keystone: [0xf4edff, 0xb4a1f4, 0x6bc8ca]
}

function readMark() {
  const svg = readFileSync(join(resources, 'logo.svg'), 'utf8')
  const paths = [...svg.matchAll(/<path\b[^>]*\sd="([^"]+)"/g)]
  if (paths.length < 2) {
    throw new Error('resources/logo.svg must contain blade paths followed by a keystone path')
  }

  return paths.map(([, path]) => {
    const polygon = /^M((?:\d+ \d+ ){2,}\d+ \d+)Z$/.exec(path)
    if (!polygon) {
      throw new Error('resources/logo.svg paths must be closed polygons with integer coordinates')
    }
    return polygon[1].match(/\d+ \d+/g).map((point) => point.split(' ').map(Number))
  })
}

const polygons = readMark()
const keystone = polygons.pop()
const blades = polygons
const bladeYs = blades.flatMap((polygon) => polygon.map(([, y]) => y))
const bladeTop = Math.min(...bladeYs)
const bladeBottom = Math.max(...bladeYs)
const keystoneXs = keystone.map(([x]) => x)
const keystoneYs = keystone.map(([, y]) => y)
const keystoneLeft = Math.min(...keystoneXs)
const keystoneRight = Math.max(...keystoneXs)
const keystoneTop = Math.min(...keystoneYs)
const keystoneBottom = Math.max(...keystoneYs)

function rgba(rgb) {
  return Buffer.from([rgb >>> 16, (rgb >>> 8) & 255, rgb & 255, 255])
}

function blend(from, to, progress, brightness = 0) {
  const color = Buffer.allocUnsafe(4)
  for (let channel = 0; channel < 3; channel++) {
    const value = from[channel] + (to[channel] - from[channel]) * progress + brightness
    color[channel] = Math.max(0, Math.min(255, Math.round(value)))
  }
  color[3] = 255
  return color
}

function sampleGradient([light, middle, dark], progress, brightness = 0) {
  return progress <= gradientMidpoint
    ? blend(light, middle, progress / gradientMidpoint, brightness)
    : blend(middle, dark, (progress - gradientMidpoint) / (1 - gradientMidpoint), brightness)
}

function radialFalloff(distanceSquared) {
  return Math.max(0, 1 - distanceSquared) ** 2
}

function squircleHalfWidth(y, radius) {
  return radius * Math.max(0, 1 - (Math.abs(y - center) / radius) ** 4) ** 0.25
}

function intersectPolygon(polygon, y) {
  const crossings = []
  let [previousX, previousY] = polygon.at(-1)
  for (const [x, currentY] of polygon) {
    if (previousY > y !== currentY > y) {
      crossings.push(previousX + ((y - previousY) * (x - previousX)) / (currentY - previousY))
    }
    previousX = x
    previousY = currentY
  }
  return crossings.sort((a, b) => a - b)
}

function renderIcon(size, palette, radius = tileHalfSize) {
  const supersampling = size === 1024 ? 2 : 4
  const width = size * supersampling
  const data = Buffer.alloc(width * width * 4)
  const pixelsPerUnit = width / viewBoxSize
  const markScale = radius / 140
  const markInset = center * (1 - markScale)
  const [tileTop, tileBottom] = palette.tile.map(rgba)
  const [bezelTop, bezelBottom] = palette.bezel.map(rgba)
  const recess = rgba(0x070b12)
  const ambient = rgba(palette.ambient)
  const bladeColors = palette.blades.map(rgba)
  const keystoneColors = palette.keystone.map(rgba)
  const haloColor = keystoneColors[1]
  const haloX = markInset + ((keystoneLeft + keystoneRight) / 2) * markScale
  const haloY = markInset + ((keystoneTop + keystoneBottom) / 2) * markScale
  const haloRadiusX = (keystoneRight - keystoneLeft) * markScale
  const haloRadiusY = (keystoneBottom - keystoneTop) * markScale
  const studioX = center - radius * 0.53
  const studioY = center - radius * 0.6
  const studioRadius = radius * 1.45

  function pixelAt(coordinate) {
    return Math.ceil(coordinate * pixelsPerUnit - 0.5)
  }

  function paintSpan(row, left, right, color) {
    data.fill(color, (row + pixelAt(left)) * 4, (row + pixelAt(right)) * 4)
  }

  function paintPolygon(row, polygon, y, color) {
    const crossings = intersectPolygon(polygon, y)
    for (let index = 0; index < crossings.length; index += 2) {
      const left = markInset + crossings[index] * markScale
      const right = markInset + crossings[index + 1] * markScale
      paintSpan(row, left, right, color)
    }
  }

  for (let row = 0; row < width; row++) {
    const y = (row + 0.5) / pixelsPerUnit
    const outer = squircleHalfWidth(y, radius)
    if (outer === 0) {
      continue
    }

    const rowOffset = row * width
    const inset = squircleHalfWidth(y, radius - bezelWidth)
    const inner = squircleHalfWidth(y, radius - bezelWidth - recessWidth)
    const tileProgress = (y - (center - radius)) / (2 * radius)
    paintSpan(rowOffset, center - outer, center + outer, blend(bezelTop, bezelBottom, tileProgress))
    paintSpan(rowOffset, center - inset, center + inset, recess)

    const base = blend(tileTop, tileBottom, tileProgress)
    const studioDY = ((y - studioY) / studioRadius) ** 2
    const haloDY = ((y - haloY) / haloRadiusY) ** 2
    const right = pixelAt(center + inner)
    for (let column = pixelAt(center - inner); column < right; column++) {
      const x = (column + 0.5) / pixelsPerUnit
      const studioLight = 0.48 * radialFalloff(studioDY + ((x - studioX) / studioRadius) ** 2)
      const haloLight = 0.14 * radialFalloff(haloDY + ((x - haloX) / haloRadiusX) ** 2)
      const pixel = (rowOffset + column) * 4
      for (let channel = 0; channel < 3; channel++) {
        const lit = base[channel] + (ambient[channel] - base[channel]) * studioLight
        data[pixel + channel] = Math.round(lit + (haloColor[channel] - lit) * haloLight)
      }
      data[pixel + 3] = 255
    }

    const markY = (y - markInset) / markScale
    if (markY >= bladeTop && markY < bladeBottom) {
      const progress = (markY - bladeTop) / (bladeBottom - bladeTop)
      const brushing = 0.8 * Math.sin(markY * 2.4) * Math.sin(markY * 0.67)
      const color = sampleGradient(bladeColors, progress, brushing)
      for (const polygon of blades) {
        paintPolygon(rowOffset, polygon, markY, color)
      }
    }
    if (markY >= keystoneTop && markY < keystoneBottom) {
      const progress = (markY - keystoneTop) / (keystoneBottom - keystoneTop)
      paintPolygon(rowOffset, keystone, markY, sampleGradient(keystoneColors, progress))
    }
  }

  return resizeImage({ width, height: width, data }, size, size)
}

function writeIcon(relativePath, image) {
  const output = join(resources, relativePath)
  const png = PNG.sync.write(image, { deflateLevel: 6 })
  mkdirSync(dirname(output), { recursive: true })
  writeFileSync(output, png)
  return png
}

const buildIcon = renderIcon(1024, standard)
const buildPng = writeIcon('build/icon.png', buildIcon)
writeFileSync(join(resources, 'build', 'icon.ico'), buildWindowsIcoFromPng(buildPng))
writeIcon('icon.png', renderIcon(256, standard))
writeIcon('icon-dev.png', renderIcon(256, development))
writeIcon('icon-dev-mac.png', renderIcon(256, development, macTileHalfSize))
writeIcon('app-icons/orca-blue.png', renderIcon(512, cobalt))
writeIcon('app-icons/orca-watercolor.png', renderIcon(512, watercolor))
writeIcon('app-icons/orca-watercolor-mac.png', renderIcon(512, watercolor, macTileHalfSize))
