import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { applyUpdate } from '../tools/update.mjs'

async function put(root, file, data) {
  const dest = path.join(root, file)
  await mkdir(path.dirname(dest), { recursive: true })
  await writeFile(dest, data)
}
async function setup(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'anime-update-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const source = path.join(dir, 'source'), target = path.join(dir, 'target')
  await mkdir(source); await mkdir(target)
  for (const f of ['package.json', 'package-lock.json', 'tools/menu.mjs', 'src/App.jsx']) await put(source, f, `new ${f}`)
  return { source, target }
}

test('обновляет код и сохраняет прежние файлы, не затрагивая личные данные', async (t) => {
  const { source, target } = await setup(t)
  await put(target, 'src/App.jsx', 'my old app')
  await put(target, 'src/data/seed-backup.json', 'my personal data')
  await put(source, 'src/data/seed-backup.json', '[]')
  await put(target, '.env', 'my secret')
  await put(source, '.env', 'other')
  await put(target, 'backups/my.json', 'my backup')
  const result = await applyUpdate(source, target)
  assert.equal(result.count, 4)
  assert.equal(await readFile(path.join(target, 'src/App.jsx'), 'utf8'), 'new src/App.jsx')
  assert.equal(await readFile(path.join(result.backup, 'src/App.jsx'), 'utf8'), 'my old app')
  assert.equal(await readFile(path.join(target, 'src/data/seed-backup.json'), 'utf8'), 'my personal data')
  assert.equal(await readFile(path.join(target, '.env'), 'utf8'), 'my secret')
  assert.equal(await readFile(path.join(target, 'backups/my.json'), 'utf8'), 'my backup')
  assert.equal(result.dependenciesChanged, true)
  assert.equal((await applyUpdate(source, target)).count, 0)
})

test('неполный архив не меняет проект', async (t) => {
  const { source, target } = await setup(t)
  await rm(path.join(source, 'src/App.jsx'))
  await put(target, 'package.json', 'old')
  await assert.rejects(applyUpdate(source, target), /архив неполный/i)
  assert.equal(await readFile(path.join(target, 'package.json'), 'utf8'), 'old')
})

test('не следует локальным символическим ссылкам', { skip: process.platform === 'win32' }, async (t) => {
  const { source, target } = await setup(t)
  await symlink(path.join(source, 'src'), path.join(target, 'src'), 'dir')
  await assert.rejects(applyUpdate(source, target), /ссылка/i)
})
