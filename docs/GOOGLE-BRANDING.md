> **Черновик, не публиковать без проверки:** инструкция и шаблоны политики требуют проверки фактического поведения приложения и актуальных требований Google. Указанный пример e-mail не подтверждён.

# Заполнение Branding для получения API-ключа (Google Drive)

Коротко: **проверку кода (scope verification) проходить не нужно** — `drive.file`
относится к *non-sensitive* скоупам. Но чтобы Google дал **Publish app** (статус
In production, refresh token без 7-дневного срока), у External-приложения должны быть
заполнены **две ссылки: home page и privacy policy** и указан домен в Authorized domains.
Terms of service — по желанию.

Есть два пути. Выбирайте первый, если подходит.

---

## Путь A (проще): Personal mode — вообще без Branding

Google разрешает приложениям «для одного себя» не проходить ни брендинг, ни верификацию
скоупов. Ограничений по сроку жизни refresh token нет, экрана «приложение не проверено» нет.

Когда подходит: приложением пользуетесь **только вы, с одного Google-аккаунта**.
Если позже понадобится вход с другого аккаунта — придётся создавать отдельный
Cloud-проект (Personal mode нельзя переключить на External).

1. Откройте <https://console.cloud.google.com/auth/overview/personal> под тем
   Google-аккаунтом, которым будете входить.
2. **Create a new project** (или выберите существующий Personal-проект).
3. Application type → **Desktop app** → примите условия → **Continue**.
4. Скопируйте **Client ID** и **Client secret** (secret показывается один раз —
   сохраните или нажмите **Download JSON**).
5. Включите API: **APIs & Services → Library → Google Drive API → Enable**.
6. Впишите ключи в `.env` (см. `UPDATE.md`, шаг 2) и перезапустите `AnimeScorer.bat → [2]`.

Всё, Branding заполнять не нужно. Учтите: другой Google-аккаунт получит ошибку
`client_user_mismatch` — это ожидаемо.

---

## Путь B: External + Publish app (когда нужен вход с разных аккаунтов/устройств)

Понадобится маленький публичный сайт с двумя страницами. Готовые страницы лежат
в папке [`docs/oauth-site/`](oauth-site): `index.html` (главная), `privacy.html`
(политика конфиденциальности), `terms.html` (условия).

### B1. Выложить страницы (5 минут, бесплатно)

**Вариант GitHub Pages** (домен вида `<ник>.github.io`):

1. Создайте **публичный** репозиторий, например `animescorer-site`.
2. Загрузите в него три файла из `docs/oauth-site/` (в корень репозитория).
3. **Settings → Pages → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**.
4. Через 1–2 минуты страницы откроются:
   - `https://<ник>.github.io/animescorer-site/` — главная
   - `https://<ник>.github.io/animescorer-site/privacy.html` — политика
   - `https://<ник>.github.io/animescorer-site/terms.html` — условия

**Вариант Cloudflare Pages / Netlify**: «drag & drop» папки `oauth-site`,
получите адрес вида `https://animescorer-site.pages.dev`.

> Важно: страницы должны открываться **без входа** и по **HTTPS**. Главная должна
> быть именно про приложение (в заготовке так и есть), а ссылка на политику
> конфиденциальности с главной — вести на тот же адрес, который вы впишете в Branding.

### B2. Заполнить Branding

В Cloud Console: **APIs & Services → OAuth consent screen** (или Google Auth
Platform → **Branding**).

| Поле | Что вписать |
| --- | --- |
| Application name | `AnimeScorer` |
| User support email | ваш e-mail |
| Developer contact email | ваш e-mail |
| **Application home page** | `https://<ник>.github.io/animescorer-site/` |
| **Application privacy policy link** | `https://<ник>.github.io/animescorer-site/privacy.html` |
| Application terms of service link | `https://<ник>.github.io/animescorer-site/terms.html` (необязательно, но с готовой страницей — заполните) |
| **Authorized domains** | `<ник>.github.io` — **только домен**, без `https://`, без пути и без имён файлов |
| App logo | **оставьте пустым** (логотип запускает ручную проверку бренда на 2–3 дня) |

Нажмите **Save**. Поле Authorized domains станет обязательным ровно после того,
как вы впишете ссылки, — это нормально.

### B3. Опубликовать

1. **Audience** (или «Publishing status») → **Publish app** → **Confirm**.
   Кнопка станет активной, только когда Branding сохранён. Если она серая —
   наведите курсор: подсказка перечислит, чего не хватает.
2. Статус должен стать **In production**.
   В статусе Testing refresh token живёт 7 дней — для ежедневной синхронизации не годится.
3. Проверка бренда (если логотипа нет) обычно проходит автоматически за минуты;
   полная проверка бренда не требуется, потому что не запрошены sensitive-скоупы.

### B4. Войти заново

Токен, выданный в статусе Testing, живёт 7 дней. После публикации:

1. В приложении: «Google Drive» → выйти (значок выхода), затем **Войти в Google**.
2. Появится предупреждение «Google не проверил это приложение» — это ожидаемо для
   non-sensitive скоупа без полной верификации: **Дополнительные настройки →
   Перейти в AnimeScorer (небезопасно)**.
3. Разрешите доступ. В шапке появится «Сохранено в облаке».

---

## Что отвечать, если Google спросит про скоуп

Формулировка на случай формы/письма от Google:

> AnimeScorer requests the non-sensitive `drive.file` scope to store a single JSON
> backup of the user's own anime collection in the user's own Google Drive, and to
> restore it on the user's other devices. The app has no backend: the file is written
> directly from the user's computer to their Drive. No other Drive data is read, no
> data is shared with third parties, and no data is used for advertising or model
> training. Narrower access is impossible because the scope already grants access only
> to files created by the app itself.

---

## Частые затыки

| Симптом | Причина и решение |
| --- | --- |
| **Publish app** серая, «complete your configuration on the Branding page» | Не заполнены home page и privacy policy. После их сохранения появится обязательное поле Authorized domains — впишите домен, сохраните, вернитесь на Audience |
| «Authorized domain must be verified» | Для non-sensitive скоупа верификация домена в Search Console не требуется. Она нужна только при полной проверке бренда/скоупов |
| `redirect_uri_mismatch` | Тип клиента должен быть **Desktop app** (loopback `http://127.0.0.1:<порт>` разрешён автоматически), а не Web application |
| `invalid_client` | Ключи в `.env` из другого проекта или с лишним пробелом; перезапустите приложение |
| Снова «Testing» | Нажмите **Publish app** ещё раз — Google иногда сбрасывает статус при правке Branding |
| `client_user_mismatch` | Проект в Personal mode, а вход выполняется другим Google-аккаунтом. Войдите аккаунтом-создателем или создайте отдельный проект в режиме External (путь B) |
| Не хочется публичного сайта вообще | Только путь A (Personal mode) даёт это без ссылок. External-приложение без home page и privacy policy опубликовать нельзя |

---

## Что уже готово в проекте

- `docs/oauth-site/index.html` — главная: что делает приложение, как работает с Google, ссылки на документы.
- `docs/oauth-site/privacy.html` — политика: какие данные, скоуп `drive.file`, где хранятся токены, Limited Use, удаление данных.
- `docs/oauth-site/terms.html` — условия использования.
- `.env.example` — куда вписать Client ID/secret.
- `UPDATE.md` → раздел «Синхронизация с Google Drive» — настройка на втором устройстве.

В политике указан контактный адрес `animescorer.app@gmail.com` — замените на свой
(в трёх местах: `privacy.html`, `terms.html`, и, если хотите, в Branding).
