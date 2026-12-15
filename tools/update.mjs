#!/usr/bin/env node
// Обновление без PowerShell: скачивает свежий index.html, старую версию
// сохраняет в backups/. Запускается из AnimeScorer.bat (пункт 3).
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const cfgPath = path.join(root, 'update.json')
const current = path.join(root, 'dist-local', 'index.html')
const backupsDir = path.join(root, 'backups')
const stamp = new Date().toISOString().slice(0, 10)

const log = (msg) => console.log(`  ${msg}`)

const hashOf = (buf) => createHash('sha256').update(buf).digest('hex')

async function main() {
  console.log('')
  console.log('  Проверка обновлений')
  console.log('  ------------------------------------------------')

  if (!existsSync(cfgPath)) {
    log('update.json не найден — автообновление не настроено.')
    log('Либо положите файл update.json рядом с AnimeScorer.bat,')
    log('либо просто замените index.html новым файлом вручную.')
    return
  }

  const cfg = JSON.parse(await readFile(cfgPath, 'utf8'))
  if (!cfg.url) {
    log('В update.json пустое поле "url".')
    log('Впишите прямую ссылку на свежий index.html — например,')
    log('raw-ссылку GitHub или адрес файла на вашем сервере.')
    log(`Ваша сборка сейчас: ${existsSync(current) ? (await readFile(current)).length.toLocaleString('ru-RU') + ' байт' : 'index.html отсутствует'}.`)
    return
  }

  log(`Источник: ${cfg.url}`)
  let response
  try {
    response = await fetch(cfg.url, { cache: 'no-store' })
  } catch (error) {
    log(`Нет связи: ${error?.message || error}. Проверьте интернет и ссылку.`)
    return
  }
  if (!response.ok) {
    log(`Сервер ответил HTTP ${response.status}. Проверьте ссылку в update.json.`)
    return
  }

  const bytes = Buffer.from(await response.arrayBuffer())
  if (bytes.length < 1000) {
    log('Полученный файл подозрительно мал — похоже, ссылка ведёт не на сборку.')
    return
  }
  const remoteHash = hashOf(bytes)
  const localHash = existsSync(current) ? hashOf(await readFile(current)) : ''

  if (remoteHash === localHash) {
    log('У вас уже самая свежая версия. Ничего не меняю.')
    return
  }

  const incoming = path.join(root, 'dist-local', 'index.new.html')
  await writeFile(incoming, bytes)

  await mkdir(path.dirname(current), { recursive: true })
  await mkdir(backupsDir, { recursive: true })
  if (existsSync(current)) {
    const backup = path.join(backupsDir, `index_${stamp}_${Date.now()}.html`)
    await copyFile(current, backup)
    log(`Старая версия сохранена: backups\\${path.basename(backup)}`)
  }
  await copyFile(incoming, current)
  await unlink(incoming).catch(() => {})

  log(`Готово: index.html обновлён (${bytes.length.toLocaleString('ru-RU')} байт).`)
  if (cfg.version) log(`Версия: ${cfg.version}`)
  log('Ваши оценки не тронуты — они в браузере. Откройте пункт [1].')
}

main().catch((error) => {
  log(`Ошибка обновления: ${error?.message || error}`)
  log('Данные не пострадали: они хранятся в браузере, а не в файле.')
})
