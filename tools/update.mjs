#!/usr/bin/env node
// Обновление ZIP-установки из публичной ветки main. Личные данные не входят в обновление.
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtemp, mkdir, readFile, readdir, rm, lstat, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const archiveUrl = 'https://codeload.github.com/Inshaicka/AnimeScorer.v2/zip/refs/heads/main'
const allowedDirs = new Set(['src', 'public', 'tools', 'worker', 'docs', 'tests'])
const allowedRoot = new Set(['AnimeScorer.bat', 'README.md', 'UPDATE.md', 'GITHUB-HANDOFF.md', 'index.html', 'package.json', 'package-lock.json', 'vite.config.js', 'vite-env.d.ts', '.env.example', '.gitignore'])
const protectedFiles = new Set(['src/data/seed-backup.json'])
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
const log = (msg) => console.log(`  ${msg}`)

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit', ...options })
    child.on('error', reject)
    child.on('exit', (code) => code === 0 ? resolve() : reject(new Error(`${command}: код ${code}`)))
  })
}

async function listFiles(dir, prefix = '') {
  const result = []
  for (const entry of await readdir(path.join(dir, prefix), { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name
    if (!prefix && !allowedRoot.has(rel) && !allowedDirs.has(rel)) continue
    if (protectedFiles.has(rel)) continue
    // Не переносим ссылки, скрытые файлы, настройки и пользовательские JSON-экспорты.
    if (entry.name.startsWith('.') && rel !== '.env.example' && rel !== '.gitignore') continue
    if (entry.name.endsWith('.local') || entry.name.startsWith('anime-scorer_')) continue
    if (entry.isSymbolicLink()) throw new Error(`Символическая ссылка в архиве: ${rel}`)
    if (entry.isDirectory()) result.push(...await listFiles(dir, rel))
    else if (entry.isFile()) result.push(rel)
  }
  return result
}

// Экспортировано для проверки на временных папках; ничего вне разрешённого набора не меняем.
export async function applyUpdate(source, target) {
  const files = await listFiles(source)
  for (const required of ['package.json', 'package-lock.json', 'tools/menu.mjs', 'src/App.jsx']) {
    if (!files.includes(required)) throw new Error(`Архив неполный: отсутствует ${required}`)
  }
  const changes = []
  for (const rel of files) {
    const dest = path.join(target, rel)
    // Не следуем через локальные ссылки: они могут указывать на личные файлы вне проекта.
    let component = target
    for (const part of rel.split('/')) {
      component = path.join(component, part)
      try {
        if ((await lstat(component)).isSymbolicLink()) throw new Error(`Локальная ссылка, обновление остановлено: ${rel}`)
      } catch (error) { if (error.code !== 'ENOENT') throw error }
    }
    const incoming = await readFile(path.join(source, rel))
    const old = existsSync(dest) ? await readFile(dest) : null
    if (!old || digest(incoming) !== digest(old)) changes.push({ rel, incoming, old })
  }
  if (!changes.length) return { count: 0, backup: null, dependenciesChanged: false }

  const backup = path.join(target, 'backups', `update_${new Date().toISOString().replace(/[:.]/g, '-')}`)
  await mkdir(backup, { recursive: true })
  // Сначала сохраняем ВСЕ заменяемые файлы, только затем начинаем запись.
  for (const change of changes) {
    if (change.old) {
      const dest = path.join(backup, change.rel)
      await mkdir(path.dirname(dest), { recursive: true })
      await writeFile(dest, change.old)
    }
  }
  await writeFile(path.join(backup, 'update-manifest.json'), JSON.stringify({ createdAt: new Date().toISOString(), files: changes.map(({ rel, old }) => ({ path: rel, existed: !!old })) }, null, 2))
  try {
    for (const change of changes) {
      const dest = path.join(target, change.rel)
      await mkdir(path.dirname(dest), { recursive: true })
      await writeFile(dest, change.incoming)
    }
  } catch (error) {
    for (const change of changes) {
      const dest = path.join(target, change.rel)
      if (change.old) await writeFile(dest, change.old)
      else await rm(dest, { force: true })
    }
    throw error
  }
  return { count: changes.length, backup, dependenciesChanged: changes.some(({ rel }) => rel === 'package.json' || rel === 'package-lock.json') }
}

export async function main() {
  log('Скачиваю последнюю версию из GitHub (ветка main)…')
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'animescorer-update-'))
  try {
    const response = await fetch(archiveUrl, { signal: AbortSignal.timeout(60000) })
    if (!response.ok) throw new Error(`GitHub ответил HTTP ${response.status}`)
    const declared = Number(response.headers.get('content-length'))
    if (declared > 100 * 1024 * 1024) throw new Error('Архив слишком большой')
    const bytes = Buffer.from(await response.arrayBuffer())
    if (bytes.length > 100 * 1024 * 1024 || bytes.length < 100) throw new Error('Некорректный размер архива')
    const zip = path.join(tmp, 'update.zip')
    const extracted = path.join(tmp, 'extracted')
    await writeFile(zip, bytes)
    await mkdir(extracted)
    if (process.platform === 'win32') {
      await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Expand-Archive -LiteralPath $env:ANIMESCORER_ZIP -DestinationPath $env:ANIMESCORER_EXTRACT -Force'], { env: { ...process.env, ANIMESCORER_ZIP: zip, ANIMESCORER_EXTRACT: extracted } })
    } else {
      await run('unzip', ['-q', zip, '-d', extracted])
    }
    const entries = await readdir(extracted, { withFileTypes: true })
    if (entries.length !== 1 || !entries[0].isDirectory()) throw new Error('Неожиданное содержимое архива')
    const result = await applyUpdate(path.join(extracted, entries[0].name), root)
    if (!result.count) log('Файлы проекта уже соответствуют версии на GitHub.')
    else {
      log(`Обновлено файлов: ${result.count}. Старая версия: ${result.backup}`)
      log('Личные настройки, резервные копии и встроенный seed не заменялись.')
    }
    const pendingDeps = path.join(root, 'backups', '.update-dependencies-pending')
    if (result.dependenciesChanged || existsSync(pendingDeps) || !existsSync(path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'))) {
      await mkdir(path.dirname(pendingDeps), { recursive: true })
      await writeFile(pendingDeps, 'Retry dependency installation on the next update.\n')
      log('Устанавливаю зависимости — это может занять несколько минут…')
      try {
        if (process.platform === 'win32') await run('cmd.exe', ['/d', '/s', '/c', 'npm install --no-audit --no-fund'], { cwd: root })
        else await run('npm', ['install', '--no-audit', '--no-fund'], { cwd: root })
        await rm(pendingDeps, { force: true })
      } catch (error) {
        throw new Error(`Файлы обновлены, но установка зависимостей не удалась: ${error.message}. Повторите пункт [3] или установите зависимости вручную.`)
      }
    }
    log('Готово. Запустите приложение через пункт [2].')
    log('Пункт [1] использует отдельную сборку и автоматически не обновляется.')
  } finally {
    await rm(tmp, { recursive: true, force: true })
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    log(`Ошибка обновления: ${error.message}`)
    log('Проверьте соединение; личные данные в браузере не удаляются.')
    process.exitCode = 1
  })
}
