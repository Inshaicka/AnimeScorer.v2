#!/usr/bin/env node
// Меню AnimeScorer без терминала. Запускается из AnimeScorer.bat двойным кликом.
// Вся логика здесь, в .bat остаются только ASCII-команды — так русский текст
// в консоли Windows отображается одинаково на любой кодовой странице.
import { spawn } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import readline from 'node:readline/promises'
import { stdin, stdout } from 'node:process'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const isWin = process.platform === 'win32'
const PORT = 5199
const APP_URL = `http://localhost:${PORT}/#/list`
const LOCAL_FILE = path.join(root, 'dist-local', 'index.html')
const BACKUPS = path.join(root, 'backups')

const rl = readline.createInterface({ input: stdin, output: stdout })

const line = '  ' + '─'.repeat(58)
const say = (text = '') => console.log(text)

function open(target) {
  const cmd = isWin ? 'cmd' : process.platform === 'darwin' ? 'open' : 'xdg-open'
  const args = isWin ? ['/c', 'start', '', target] : [target]
  spawn(cmd, args, { detached: true, stdio: 'ignore' }).unref()
}

function run(command, args) {
  return new Promise((resolve) => {
    // На Windows npm — это npm.cmd, и его нужно звать через cmd.exe.
    // Раньше сюда приклеивалось ".cmd" к любой команде, и когда node искали
    // по полному пути, получалось "node.exe.cmd" — cmd такого файла не знает.
    const isNpm = command === 'npm'
    const child = isWin
      ? isNpm
        ? spawn('cmd.exe', ['/d', '/s', '/c', 'npm', ...args], { cwd: root, stdio: 'inherit', env: process.env, windowsVerbatimArguments: true })
        : spawn(command, args, { cwd: root, stdio: 'inherit', env: process.env })
      : spawn(command, args, { cwd: root, stdio: 'inherit', env: process.env })
    child.on('exit', (code) => resolve(code ?? 1))
    child.on('error', (error) => {
      say(`  Не удалось запустить ${command}: ${error.message}`)
      resolve(1)
    })
  })
}

function hasDeps() {
  return existsSync(path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'))
}

// vite запускаем тем же node.exe, которым запущено это меню:
// node.exe может лежать где угодно (fnm, Volta), PATH Проводника об этом не знает.
function viteBin() {
  return path.join(root, 'node_modules', 'vite', 'bin', 'vite.js')
}

function portBusy() {
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port: PORT })
    socket.setTimeout(700)
    socket.on('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.on('timeout', () => {
      socket.destroy()
      resolve(false)
    })
    socket.on('error', () => resolve(false))
  })
}

async function waitPort(ms = 40000) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    if (await portBusy()) return true
    await new Promise((r) => setTimeout(r, 400))
  }
  return false
}

async function ensureDeps() {
  if (hasDeps()) return true
  say('')
  say('  Зависимости ставятся впервые — это однажды и занимает пару минут.')
  const code = await run('npm', ['install', '--no-audit', '--no-fund'])
  if (code !== 0 || !hasDeps()) {
    say('  Установка не удалась. Пункт [K] покажет версию Node и подробности.')
    return false
  }
  return true
}

async function ensureLocalFile() {
  if (existsSync(LOCAL_FILE)) return true
  if (!(await ensureDeps())) return false
  say('')
  say('  Собираю однофайловую версию (index.html)…')
  const code = await run('npm', ['run', 'build:local'])
  if (code !== 0 || !existsSync(LOCAL_FILE)) {
    say('  Сборка не удалась. Пункт [K] покажет лог.')
    return false
  }
  return true
}

async function pause(text = '  Enter — в меню…') {
  await rl.question(`\n${text}\n`)
}

async function openLocal() {
  if (!(await ensureLocalFile())) return
  say('')
  say('  Открываю dist-local\\index.html в браузере…')
  open(LOCAL_FILE)
  say('')
  say('  Это резервный режим: работает без интернета, данные страхуются')
  say('  снимком и встроенной копией бэкапа. Shikimori и Google Drive')
  say('  доступны только в режиме [2] — из file:// браузер их не пускает.')
  say('  Chrome может считать файл «приватной сессией»: важное сохраняйте')
  say('  кнопкой «Экспорт» или ведите базу в режиме [2].')
  await pause()
}

async function openServer() {
  if (!(await ensureDeps())) return
  if (await portBusy()) {
    say('')
    say(`  Сервер уже запущен: ${APP_URL}`)
    open(APP_URL)
    await pause()
    return
  }
  say('')
  say(`  Запускаю сервер: ${APP_URL}`)
  say('  Здесь работают Shikimori, постеры и постоянное хранилище.')
  say('  Ctrl+C или закрытие окна — остановить сервер.')
  say('')
  const child = spawn(process.execPath, [viteBin(), '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], {
    cwd: root,
    stdio: 'inherit',
    env: process.env,
  })
  let stopRequested = false
  const stop = () => {
    if (stopRequested) return
    stopRequested = true
    child.kill('SIGINT')
  }
  if (await waitPort()) open(APP_URL)
  else say('  Сервер не ответил за 40 секунд — загляните в лог выше.')
  await new Promise((resolve) => {
    child.on('exit', resolve)
    process.once('SIGINT', () => {
      stop()
      resolve()
    })
  })
  process.removeAllListeners('SIGINT')
  say('')
  say('  Сервер остановлен. Данные остались в браузере.')
  await pause()
}

async function checkUpdate() {
  say('')
  if (await portBusy()) {
    say('  Порт 5199 занят. Сначала закройте сервер приложения и повторите.')
    await pause()
    return
  }
  say('  Проверяю обновления на GitHub. Изменённые файлы сохраняются в backups.')
  await run(process.execPath, [path.join(root, 'tools', 'update.mjs')])
  await pause()
}

async function whereData() {
  say('')
  say('  Где лежат ваши данные')
  say(line)
  say('  file:// и http://localhost — два разных хранилища, они не смешиваются.')
  say('')
  say('  • Локальный файл (пункт 1)')
  say('      Chrome: F12 → Application → Storage → IndexedDB → AnimeScorerDB')
  say('      Снимок:  F12 → Application → Local Storage → animescorer_snapshot_v1')
  say('')
  say(`  • Сервер (пункт 2): ${APP_URL}`)
  say('      Chrome: F12 → Application → Storage → IndexedDB → AnimeScorerDB')
  say('')
  say('  Перенос из файла в сервер:')
  say('      1) в файле: «Мой топ» → «Экспорт»')
  say('      2) на localhost: «Мой топ» → «Импорт» → выбрать файл → Заменить')
  say('  Перенос обратно — так же, только наоборот.')
  await pause()
}

async function openBackups() {
  mkdirSync(BACKUPS, { recursive: true })
  open(BACKUPS)
  say('')
  say('  Открыл папку backups. Сюда обновление кладёт старые index.html,')
  say('  и сюда удобно сохранять JSON из кнопки «Экспорт».')
  await pause()
}

// Ярлык на рабочем столе. Два файла, чтобы сработал хоть один путь:
//   AnimeScorer.lnk — обычный ярлык на AnimeScorer.bat;
//   AnimeScorer.bat — копия лаунчера, который сам находит папку проекта.
// Папка проекта запоминается в %LOCALAPPDATA%\AnimeScorer\project.txt.
function psQuote(text) {
  return `'${String(text).replace(/'/g, "''")}'`
}

async function desktopShortcut() {
  say('')
  say('  Ярлык на рабочем столе')
  say(line)
  if (!isWin && !process.env.ANIMESCORER_DESKTOP) {
    say('  Пункт рассчитан на Windows: на других системах запускайте AnimeScorer.bat')
    say('  или npm run dev из папки проекта.')
    await pause()
    return
  }
  const home = process.env.USERPROFILE || ''
  const candidates = [
    process.env.OneDrive ? path.join(process.env.OneDrive, 'Desktop') : '',
    path.join(home, 'Desktop'),
    path.join(home, 'Рабочий стол'),
  ].filter(Boolean)
  // В песочнице (Linux) и при тестах можно подставить конкретную папку.
  const forced = process.env.ANIMESCORER_DESKTOP || ''
  const desktop = forced ? forced : candidates.find((dir) => existsSync(dir))
  if (!desktop) {
    say('  Не нашёл папку рабочего стола. Проверьте путь вручную:')
    say(`  ${candidates.join(', ')}`)
    await pause()
    return
  }

  const bat = path.join(root, 'AnimeScorer.bat')
  if (!existsSync(bat)) {
    say('  AnimeScorer.bat не найден рядом с меню — обновите папку проекта.')
    await pause()
    return
  }

  // 1. запомнить путь к проекту
  const storeDir = path.join(process.env.LOCALAPPDATA || root, 'AnimeScorer')
  try {
    mkdirSync(storeDir, { recursive: true })
    writeFileSync(path.join(storeDir, 'project.txt'), root, 'utf8')
  } catch {}

  // 2. копия .bat рядом с ярлыком (работает, даже если .lnk потерялся)
  let batCopy = ''
  try {
    batCopy = path.join(desktop, 'AnimeScorer.bat')
    copyFileSync(bat, batCopy)
  } catch (error) {
    say(`  Копию .bat положить не удалось: ${error?.message || error}`)
    batCopy = ''
  }

  // 3. сам ярлык через PowerShell (WScript.Shell умеет .lnk без установки чего-либо)
  const lnk = path.join(desktop, 'AnimeScorer.lnk')
  const script = [
    '$shell = New-Object -ComObject WScript.Shell',
    `$sc = $shell.CreateShortcut(${psQuote(lnk)})`,
    `$sc.TargetPath = ${psQuote(bat)}`,
    `$sc.WorkingDirectory = ${psQuote(root)}`,
    `$sc.IconLocation = ${psQuote(bat)}`,
    `$sc.Description = 'AnimeScorer — личный трекер'`,
    '$sc.WindowStyle = 1',
    '$sc.Save()',
  ].join('; ')
  const code = await new Promise((resolve) => {
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { stdio: 'ignore' })
    child.on('exit', (c) => resolve(c ?? 1))
    child.on('error', () => resolve(1))
  })

  say('')
  const hasLnk = code === 0 && existsSync(lnk)
  if (hasLnk) say(`  Ярлык: ${lnk}`)
  if (batCopy && existsSync(batCopy)) say(`  Копия лаунчера: ${batCopy}`)
  if (!hasLnk && !batCopy) {
    say('  Создать ярлык не удалось. Проще всего: правый клик по AnimeScorer.bat →')
    say('  «Отправить» → «Рабочий стол (создать ярлык)».')
  } else {
    say('')
    say('  Двойной клик по любому из них открывает это меню из папки проекта,')
    say('  даже если папку перенесли в другое место.')
  }
  await pause()
}

async function diagnostics() {
  say('')
  say('  Диагностика')
  say(line)
  say(`  Node.js: ${process.version}`)
  say(`  Папка:   ${root}`)
  say(`  node.exe: ${process.execPath}`)
  say(`  vite: ${hasDeps() ? 'есть' : 'НЕТ — пункт 2 поставит зависимости'}`)
  say(`  dist-local/index.html: ${existsSync(LOCAL_FILE) ? 'есть' : 'НЕТ'}`)
  const busy = await portBusy()
  say(`  Сервер :${PORT}: ${busy ? 'запущен' : 'не запущен'}`)
  if (busy) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/shiki/health`, { cache: 'no-store' })
      const body = await res.json()
      say(`  Shikimori: HTTP ${res.status}, ok=${body?.ok}${body?.upstream ? `, upstream ${body.upstream.status ?? ''}` : ''}`)
    } catch (error) {
      say(`  Shikimori: проверка не удалась — ${error.message}`)
    }
  } else {
    say('  Shikimori: проверяется только при запущенном сервере (пункт 2)')
  }
  say('')
  say('  Если что-то не работает: запустите [2] и посмотрите последние строки')
  say('  лога — там видно ошибку установки, сборки или запросов к Shikimori.')
  await pause()
}

function header(state) {
  console.clear?.()
  say('')
  say('  ╔══════════════════════════════════════════════════════════╗')
  say('  ║  AnimeScorer — личный трекер                             ║')
  say('  ╚══════════════════════════════════════════════════════════╝')
  say('')
  say('   [1]  Открыть локальный файл   Enter = тоже [1]')
  say('   [2]  Сервер: Shikimori + постоянное хранение')
  say('   [3]  Проверить обновления')
  say('   [4]  Где мои данные')
  say('   [5]  Папка с бэкапами')
  say('   [6]  Ярлык на рабочем столе')
  say('   [K]  Диагностика')
  say('   [0]  Выход')
  say('')
  say(`   Локальный файл: ${state.file ? 'есть (dist-local/index.html)' : 'соберу при первом запуске'}`)
  if (state.server) say(`   Сервер :${PORT} уже запущен — можно просто открыть [2].`)
  say('')
}

async function main() {
  for (;;) {
    header({ file: existsSync(LOCAL_FILE), server: await portBusy() })
    let answer
    try {
      answer = (await rl.question('  Выбор: ')).trim().toLowerCase()
    } catch {
      break // stdin закрыт (запуск не из консоли) — выходим молча
    }
    if (answer === '' || answer === '1') await openLocal()
    else if (answer === '2') await openServer()
    else if (answer === '3') await checkUpdate()
    else if (answer === '4') await whereData()
    else if (answer === '5') await openBackups()
    else if (answer === '6') await desktopShortcut()
    else if (answer === 'k' || answer === 'к' || answer === 'л') await diagnostics()
    else if (answer === '0' || answer === 'q') break
  }
  rl.close()
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(`\n  Ошибка меню: ${error?.message || error}`)
    process.exit(1)
  })
