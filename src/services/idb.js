// Тот же индекс: AnimeScorerDB v2, хранилище animes (keyPath: id).
// Старая и новая версии используют одну базу, поэтому данные не нужно переносить.
//
// Локальный билд открывается как file://. Chrome в этом случае запускает IndexedDB
// как «приватное» хранилище, которое живёт до закрытия вкладки. Такие адреса
// подхватываются модулем persistence.js — там перенос в постоянное хранилище.
const DB_NAME = 'AnimeScorerDB'
const DB_VERSION = 2
const STORE = 'animes'

let dbPromise = null

export function openDb() {
  if (!('indexedDB' in window)) {
    return Promise.reject(new Error('IndexedDB недоступен в этом браузере.'))
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION)
      request.onupgradeneeded = () => {
        const db = request.result
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'id' })
        }
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
      request.onblocked = () => reject(new Error('Закройте старую версию приложения в других вкладках.'))
    }).catch((error) => {
      dbPromise = null
      throw error
    })
  }
  return dbPromise
}

export async function loadAnimes() {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const request = tx.objectStore(STORE).getAll()
    request.onsuccess = () => resolve(request.result || [])
    request.onerror = () => reject(request.error)
  })
}

export async function saveAnimes(list) {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    const store = tx.objectStore(STORE)
    store.clear()
    for (const anime of list) store.put(anime)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

export async function clearAnimes() {
  return saveAnimes([])
}

// То же самое, но в заданную базу (используется для копирования при миграции).
export async function readFrom(db, store = STORE) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly')
    const request = tx.objectStore(store).getAll()
    request.onsuccess = () => resolve(request.result || [])
    request.onerror = () => reject(request.error)
  })
}

export async function writeTo(db, list, store = STORE) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite')
    const target = tx.objectStore(store)
    target.clear()
    for (const anime of list) target.put(anime)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

export { DB_NAME, DB_VERSION, STORE }
