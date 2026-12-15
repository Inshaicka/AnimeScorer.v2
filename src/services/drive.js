const FOLDER_NAME = 'AnimeScorerBackup'
const API = 'https://www.googleapis.com/drive/v3'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3'
const FOLDER_MIME = 'application/vnd.google-apps.folder'

async function driveFetch(url, options, token) {
  const response = await fetch(url, {
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: `Bearer ${token}`,
    },
  })
  return response
}

export async function findOrCreateFolder(token) {
  const query = `name='${FOLDER_NAME}' and mimeType='${FOLDER_MIME}' and trashed=false`
  const url = `${API}/files?q=${encodeURIComponent(query)}&fields=files(id,name)&spaces=drive`
  const response = await driveFetch(url, { method: 'GET' }, token)
  if (!response.ok) throw new Error(await describeDriveError(response))
  const data = await response.json()
  if (data.files?.length) return data.files[0].id
  const create = await driveFetch(`${API}/files?fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: FOLDER_NAME, mimeType: FOLDER_MIME }),
  }, token)
  if (!create.ok) throw new Error(await describeDriveError(create))
  const folder = await create.json()
  return folder.id
}

async function describeDriveError(response) {
  const payload = await response.json().catch(() => null)
  const message = payload?.error?.message || `Google Drive ответил HTTP ${response.status}`
  if (response.status === 401) return 'Токен недействителен или истёк. Получите новый в OAuth 2.0 Playground.'
  if (response.status === 403) return `Доступ запрещён: ${message}`
  return message
}

export async function uploadBackup({ token, filename, json }) {
  const folderId = await findOrCreateFolder(token)
  const boundary = `animescorer_${Date.now()}`
  const metadata = { name: filename, mimeType: 'application/json', parents: [folderId] }
  const body =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    'Content-Type: application/json\r\n\r\n' +
    `${json.replace(/\r?\n/g, '\n')}\r\n` +
    `--${boundary}--`
  const response = await driveFetch(
    `${UPLOAD}/files?uploadType=multipart&fields=id,name,webViewLink`,
    {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    },
    token,
  )
  if (!response.ok) throw new Error(await describeDriveError(response))
  return response.json()
}
