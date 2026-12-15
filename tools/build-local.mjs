#!/usr/bin/env node
// Однофайловая сборка: dist-local/index.html. Без cross-env — работает в Windows.
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, rmSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(root, 'dist-local')

console.log('  Собираю однофайловую версию (index.html)...')
const result = spawnSync(
  process.platform === 'win32' ? 'npx.cmd' : 'npx',
  ['vite', 'build', '--outDir', 'dist-local'],
  { cwd: root, stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, VITE_LOCAL_FILE: '1' } },
)

if (result.status !== 0) {
  console.error('  Сборка не удалась. Запустите npm run dev и посмотрите ошибку.')
  process.exit(result.status || 1)
}

const built = path.join(outDir, 'index.html')
if (!existsSync(built)) {
  console.error('  index.html не появился в dist-local.')
  process.exit(1)
}
// Корневой index.html — это шаблон Vite, его трогать нельзя.
// Готовый однофайловый билд лежит здесь:
// арт рядом с index.html нужен доменному билду, локальному файлу — нет
const art = path.join(outDir, 'art')
if (existsSync(art)) rmSync(art, { recursive: true, force: true })
console.log(`  Готово: ${built}`)
