import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// 回归背景：api-shim.ts 曾暴露 getRobotConfigByName -> invoke('get_robot_config_by_name')，
// 但 Rust 端从未注册该 command（继承自上游的死 API）。
// 本测试静态校验：api-shim.ts 中每一个 invoke('...') 的命令都必须在
// src-tauri/src/lib.rs 的 generate_handler![...] 中注册。
// api-shim.ts 是全前端唯一的 invoke 使用点（见审计），因此覆盖即完整。

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')

function readApiShim(): string {
  return readFileSync(resolve(repoRoot, 'src', 'api-shim.ts'), 'utf-8')
}

function readLibRs(): string {
  return readFileSync(resolve(repoRoot, 'src-tauri', 'src', 'lib.rs'), 'utf-8')
}

/** 提取 api-shim.ts 中全部静态 invoke('command') 命令名 */
function extractInvokedCommands(source: string): Set<string> {
  const commands = new Set<string>()
  for (const match of source.matchAll(/invoke\(\s*['"]([a-z_]+)['"]/g)) {
    commands.add(match[1])
  }
  return commands
}

/** 提取 lib.rs generate_handler![...] 注册的全部命令名（module::fn 取末段） */
function extractRegisteredCommands(source: string): Set<string> {
  const start = source.indexOf('generate_handler![')
  expect(start, 'lib.rs 中未找到 generate_handler![ 注册列表').toBeGreaterThanOrEqual(0)
  const end = source.indexOf('])', start)
  const block = source.slice(start + 'generate_handler!['.length, end)
  const commands = new Set<string>()
  for (const token of block.split(/[\s,]+/)) {
    if (!token) continue
    const name = token.split('::').pop()
    if (name) commands.add(name)
  }
  return commands
}

describe('tauri command contract (api-shim vs lib.rs)', () => {
  it('every invoked command is registered in generate_handler', () => {
    const invoked = extractInvokedCommands(readApiShim())
    const registered = extractRegisteredCommands(readLibRs())

    // 健全性守卫：防止正则失效导致测试静默失真
    expect(invoked.size).toBeGreaterThan(30)
    expect(registered.size).toBeGreaterThan(30)

    const unregistered = [...invoked].filter((cmd) => !registered.has(cmd))
    expect(
      unregistered,
      `前端 invoke 了 Rust 未注册的 tauri command: ${unregistered.join(', ')}`
    ).toEqual([])
  })

  it('does not reintroduce the removed get_robot_config_by_name shim', () => {
    // 具体回归锚点：该死 API 已删除，不得重新引入
    expect(readApiShim()).not.toContain('get_robot_config_by_name')
    expect(readApiShim()).not.toContain('getRobotConfigByName')
  })
})
