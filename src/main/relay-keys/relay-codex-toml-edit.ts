import { parse as parseToml } from 'smol-toml'
import {
  createTomlLineScanState,
  getTomlTableHeader,
  isTomlStructuralLine,
  updateTomlLineScanState
} from '../codex/configuration/toml/config-toml-line-scan'
import {
  parseTomlKeyPath,
  parseTomlTableHeaderPath
} from '../codex/configuration/toml/config-toml-key-path'

type Setting = { path: readonly string[]; value: string | null }

function isPrefix(prefix: readonly string[], path: readonly string[]): boolean {
  return prefix.length <= path.length && prefix.every((part, index) => part === path[index])
}

function keyText(path: readonly string[]): string {
  return path.map((part) => (/^[\w-]+$/.test(part) ? part : JSON.stringify(part))).join('.')
}

function valueEnd(source: string, start: number, inline = false): number {
  let quote = ''
  let depth = 0
  for (let index = start; index < source.length; index += 1) {
    const char = source[index]
    if (quote) {
      if (quote.startsWith('"') && char === '\\') {
        index += 1
      } else if (source.startsWith(quote, index)) {
        let length = quote.length
        if (length === 3) {
          while (length < 5 && source[index + length] === quote[0]) {
            length += 1
          }
        }
        index += length - 1
        quote = ''
      }
      continue
    }
    if (char === '"' || char === "'") {
      quote = source.startsWith(char.repeat(3), index) ? char.repeat(3) : char
      index += quote.length - 1
    } else if (char === '[' || char === '{') {
      depth += 1
    } else if (char === ']' || char === '}') {
      if (depth === 0) {
        return index
      }
      depth -= 1
    } else if (char === '#') {
      if (depth === 0) {
        return index
      }
      const newline = source.indexOf('\n', index)
      index = newline === -1 ? source.length : newline
    } else if (depth === 0 && (char === '\n' || (inline && char === ','))) {
      return index
    }
  }
  return source.length
}

function replaceValue(source: string, start: number, value: string, inline = false): string {
  const end = valueEnd(source, start, inline)
  const oldValue = source.slice(start, end)
  const whitespace = /\s*$/.exec(oldValue)?.[0] ?? ''
  return source.slice(0, start) + value + whitespace + source.slice(end)
}

function updateInlineTable(source: string, path: readonly string[], value: string | null): string {
  let index = source.indexOf('{') + 1
  while (index < source.length) {
    while (/\s|,/.test(source[index] ?? '') && index < source.length) {
      index += 1
    }
    if (source[index] === '}') {
      break
    }
    const keyStart = index
    const key = parseTomlKeyPath(source, index)
    if (!key || source[key.end] !== '=') {
      throw new Error('Could not update the inline Codex provider configuration')
    }
    const start = key.end + 1 + (/^\s*/.exec(source.slice(key.end + 1))?.[0].length ?? 0)
    const end = valueEnd(source, start, true)
    if (isPrefix(key.segments, path)) {
      if (key.segments.length < path.length) {
        if (source[start] !== '{') {
          throw new Error('Codex provider configuration contains a conflicting value')
        }
        const nested = updateInlineTable(
          source.slice(start, end).trimEnd(),
          path.slice(key.segments.length),
          value
        )
        return replaceValue(source, start, nested, true)
      }
      if (value !== null) {
        return replaceValue(source, start, value, true)
      }
      if (source[end] === ',') {
        return source.slice(0, keyStart) + source.slice(end + 1)
      }
      const previous = source.slice(0, keyStart).replace(/,\s*$/, '')
      return previous + source.slice(end)
    }
    index = end + (source[end] === ',' ? 1 : 0)
  }
  if (value === null) {
    return source
  }
  const close = source.lastIndexOf('}')
  const body = source.slice(source.indexOf('{') + 1, close).trim()
  return `${source.slice(0, close).trimEnd()}${body ? ', ' : ' '}${keyText(path)} = ${value} }${source.slice(close + 1)}`
}

function updateSetting(content: string, { path, value }: Setting): string {
  let state = createTomlLineScanState()
  let table: string[] = []
  let tableIsArray = false
  let offset = 0
  let insertion: { path: string[]; offset: number } = { path: [], offset: content.length }
  const lines = content.split('\n')
  for (const line of lines) {
    if (isTomlStructuralLine(state)) {
      const header = getTomlTableHeader(line)
      if (header) {
        if (isPrefix(table, path.slice(0, -1)) && !tableIsArray) {
          if (table.length >= insertion.path.length) {
            insertion = { path: table, offset }
          }
        }
        const parsed = parseTomlTableHeaderPath(header)
        table = parsed?.segments ?? []
        tableIsArray = parsed?.isArray ?? false
      } else if (!tableIsArray) {
        const key = parseTomlKeyPath(line)
        const fullPath = [...table, ...(key?.segments ?? [])]
        if (key && line[key.end] === '=' && isPrefix(fullPath, path)) {
          const start =
            offset + key.end + 1 + (/^\s*/.exec(line.slice(key.end + 1))?.[0].length ?? 0)
          if (fullPath.length < path.length) {
            if (content[start] !== '{') {
              throw new Error('Codex provider configuration contains a conflicting value')
            }
            const end = valueEnd(content, start)
            const updated = updateInlineTable(
              content.slice(start, end).trimEnd(),
              path.slice(fullPath.length),
              value
            )
            return replaceValue(content, start, updated)
          }
          if (value !== null) {
            return replaceValue(content, start, value)
          }
          const end = valueEnd(content, start)
          const suffix = content.slice(end)
          const comment = suffix.match(/^[ \t]*(#[^\r\n]*)/)?.[1]
          const nextLine = content.indexOf('\n', end)
          return (
            content.slice(0, offset) +
            (comment ? `${comment}${content.includes('\r\n') ? '\r\n' : '\n'}` : '') +
            (nextLine === -1 ? '' : content.slice(nextLine + 1))
          )
        }
      }
    }
    state = updateTomlLineScanState(state, line)
    offset += line.length + 1
  }
  if (value === null) {
    return content
  }
  if (
    !tableIsArray &&
    isPrefix(table, path.slice(0, -1)) &&
    table.length >= insertion.path.length
  ) {
    insertion = { path: table, offset: content.length }
  }
  const newline = content.includes('\r\n') ? '\r\n' : '\n'
  const before = content.slice(0, insertion.offset)
  const separator = before && !before.endsWith('\n') ? newline : ''
  return `${before}${separator}${keyText(path.slice(insertion.path.length))} = ${value}${newline}${content.slice(insertion.offset)}`
}

export function updateCodexTomlSettings(content: string, settings: readonly Setting[]): string {
  const bom = content.startsWith('\uFEFF') ? '\uFEFF' : ''
  let result = content.slice(bom.length)
  parseToml(result)
  for (const setting of settings) {
    result = updateSetting(result, setting)
  }
  parseToml(result)
  return bom + result
}
