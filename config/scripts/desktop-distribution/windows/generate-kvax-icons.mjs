#!/usr/bin/env node

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PNG } from 'pngjs'
import { buildWindowsIcoFromPng, resizeImage } from './trim-windows-icon-source.mjs'

const resources = fileURLToPath(new URL('../../../../resources/', import.meta.url))
const viewBoxSize = 256
const center = viewBoxSize / 2
const supersampling = 2
const tileHalfSize = 122
const macTileHalfSize = 103
const gradientMidpoint = 0.55

const standard = {
  top: 0x0d131d,
  bottom: 0x172234,
  rim: 0x324766,
  mark: [0xf8fafc, 0x38bdf8, 0x818cf8]
}
const development = { ...standard, rim: 0xa76d2a }
const cobalt = {
  top: 0x0a1637,
  bottom: 0x193a7a,
  rim: 0x3764a7,
  mark: [0xeff8ff, 0x40d5ff, 0x5695ff]
}
const watercolor = {
  top: 0x211634,
  bottom: 0x16363f,
  rim: 0x585184,
  mark: [0xf9eeff, 0xbc9bff, 0x29d9c5]
}

function readMark() {
  const svg = readFileSync(join(resources, 'logo.svg'), 'utf8')
  const paths = [...svg.matchAll(/<path\b[^>]*\sd="([^"]+)"/g)]
  if (paths.length === 0) {
    throw new Error('resources/logo.svg contains no paths')
  }

  return paths.map(([, path]) => {
    const polygon = /^M((?:\d+ \d+ ){2,}\d+ \d+)Z$/.exec(path)
    if (!polygon) {
      throw new Error('resources/logo.svg paths must be closed polygons with integer coordinates')
    }
    return polygon[1].match(/\d+ \d+/g).map((point) => point.split(' ').map(Number))
  })
}

const mark = readMark()
const markYCoordinates = mark.flatMap((polygon) => polygon.map(([, y]) => y))
const markTop = Math.min(...markYCoordinates)
const markBottom = Math.max(...markYCoordinates)

function rgba(rgb) {
  return Buffer.from([rgb >>> 16, (rgb >>> 8) & 255, rgb & 255, 255])
}

function blend(from, to, progress) {
  const color = Buffer.allocUnsafe(4)
  for (let channel = 0; channel < 3; channel++) {
    color[channel] = Math.round(from[channel] + (to[channel] - from[channel]) * progress)
  }
  color[3] = 255
  return color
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
  const width = size * supersampling
  const data = Buffer.alloc(width * width * 4)
  const pixelsPerUnit = width / viewBoxSize
  const markScale = radius / 140
  const markInset = center * (1 - markScale)
  const rim = rgba(palette.rim)
  const top = rgba(palette.top)
  const bottom = rgba(palette.bottom)
  const [markLight, markMid, markDark] = palette.mark.map(rgba)
  const rimWidth = 2.25

  function paintSpan(row, left, right, color) {
    const start = Math.ceil(left * pixelsPerUnit - 0.5)
    const end = Math.ceil(right * pixelsPerUnit - 0.5)
    data.fill(color, (row + start) * 4, (row + end) * 4)
  }

  for (let row = 0; row < width; row++) {
    const y = (row + 0.5) / pixelsPerUnit
    const outer = squircleHalfWidth(y, radius)
    if (outer === 0) {
      continue
    }
    const rowOffset = row * width
    const inner = squircleHalfWidth(y, radius - rimWidth)
    const tileProgress = (y - (center - radius)) / (2 * radius)
    paintSpan(rowOffset, center - outer, center + outer, rim)
    paintSpan(rowOffset, center - inner, center + inner, blend(top, bottom, tileProgress))

    const markY = (y - markInset) / markScale
    if (markY < markTop || markY >= markBottom) {
      continue
    }
    const progress = (markY - markTop) / (markBottom - markTop)
    const color =
      progress <= gradientMidpoint
        ? blend(markLight, markMid, progress / gradientMidpoint)
        : blend(markMid, markDark, (progress - gradientMidpoint) / (1 - gradientMidpoint))
    for (const polygon of mark) {
      const crossings = intersectPolygon(polygon, markY)
      for (let index = 0; index < crossings.length; index += 2) {
        const left = markInset + crossings[index] * markScale
        const right = markInset + crossings[index + 1] * markScale
        paintSpan(rowOffset, left, right, color)
      }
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
writeIcon('icon.png', resizeImage(buildIcon, 256, 256))
writeIcon('icon-dev.png', renderIcon(256, development))
writeIcon('icon-dev-mac.png', renderIcon(256, development, macTileHalfSize))
writeIcon('app-icons/orca-blue.png', renderIcon(512, cobalt))
writeIcon('app-icons/orca-watercolor.png', renderIcon(512, watercolor))
writeIcon('app-icons/orca-watercolor-mac.png', renderIcon(512, watercolor, macTileHalfSize))
