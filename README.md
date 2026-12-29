# Songs and Chords Sion (Demo)

Кроссплатформенный сборник песен и аккордов в минималистичном чёрно-белом стиле (вдохновлённом мобильным интерфейсом OpenCode) — с воркспейсами, авторизацией, импортом через Telegram-бота, живой транспозицией и умной вёрсткой сет-листов под печать A4 / PDF.

![Version](https://img.shields.io/badge/version-0.8.1--demo-111111)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Auth%20%2B%20RLS-3FCF8E?logo=supabase&logoColor=white)
![Vitest](https://img.shields.io/badge/tests-Vitest-6E9F18?logo=vitest&logoColor=white)

> **Текущая версия:** `v0.8.1-demo` · Демо-ветка с Google Auth, личными и групповыми пространствами (RLS) и выдвижным сайдбаром.

---

## Возможности

### Авторизация и пространства (`v0.7-demo` – `v0.8.1-demo`)
- **Google Auth + Email fallback** через Supabase Auth (`AuthGate.tsx`).
- **Личные и групповые / семейные воркспейсы** с инвайт-кодами и изоляцией данных на уровне PostgreSQL **Row Level Security (RLS)**.
- **Выдвижной сайдбар** (в стиле OpenCode) для переключения между пространствами на десктопе и мобильных (закрытие по `Esc`, клику по фону или кнопке).
- **Папки и вкладки событий** (синхронизация с Supabase) + сортировка песен.

### Музыкальный движок (`src/lib/chords.ts`)
- **3 режима просмотра:** `Аккорды + слова`, `Только слова`, `Только аккорды`.
- **Транспозиция на лету (`−½ / +½` или выбор ключа)** с учётом диезных/бемольных тональностей и нотации `H`/`B`.
- **Слэш-аккорды** (`C/E`, `Em/G`) и подсказки по **каподастру (`Capo`)** с подбором удобных аппликатур.
- **Распознавание секций** на русском, английском и румынском языках (`Куплет`, `Припев`, `Предприпев`, `Бридж`, `Verse`, `Chorus`, `Refren` и др.).

### Импорт и Telegram-бот
- **Импорт по ссылке + выбор тональности:** вставьте ссылку (`holychords.pro`, `resursecrestine.ro`, `share.google`) и сразу выберите целевую тональность.
- **Telegram-бот (`/api/telegram-webhook`):**
  - отправка ссылки вида `https://holychords.pro/47474 A` автоматически добавляет песню в нужной тональности;
  - поддержка вставки сырых аккордов (в приоритете над ссылкой в подвале) и команды `/copy`.
- **Редактирование и удаление песен**, поиск по названию, тексту, исполнителю (`Ctrl+K`) и фильтры по тональности.

### Сет-лист и печать A4 / PDF
- **Живое превью A4** с реальной многостраничной пагинацией без обрезания строк.
- **Умная упаковка блоков (bin-packing)** для экономии бумаги.
- Цветные акценты секций при печати, 1 или 2 колонки, сохранение PDF (`Songs-and-Chords-Sion_<дата>.pdf`) и экспорт `.txt`.

### Безопасность (`v0.5`)
- Защита от **SSRF** в парсере URL.
- Проверка **Telegram Webhook Secret**.
- Экранирование HTML при рендере, защитные HTTP-заголовки (`vercel.json`) и проверки в схеме БД (`supabase/schema.sql`).

### PWA и UX
- Тёмная (сцена) и светлая (день/печать) темы.
- Адаптивная вёрстка под Android и ПК, manifest и иконка для установки на главный экран.

---

## Стек технологий

| Слой | Технологии |
| :--- | :--- |
| Frontend | React 18, TypeScript, Vite 6, CSS, PWA Manifest |
| Backend / API | Vercel Serverless Functions (`api/parse-song.js`, `api/telegram-webhook.js`) |
| БД и Auth | Supabase (PostgreSQL, Auth, Row Level Security) |
| Тестирование | Vitest (unit-тесты для музыкальной логики и парсинга тональностей) |

---

## Как это работает (архитектура)

```mermaid
flowchart LR
    U["Пользователь (Android / ПК / PWA)"] -->|"HTTPS + HSTS / CSP"| V["Vercel Hosting\n(React + Vite SPA)"]
    U -->|"JWT Bearer"| API["Vercel Serverless\n/api/parse-song"]
    TG["Telegram Bot"] -->|"Secret Header"| WH["Vercel Serverless\n/api/telegram-webhook"]

    V -->|"Supabase Auth\n(Google / Email / Reset)"| SA["Supabase Auth"]
    V -->|"RLS-запросы\n(authenticated)"| DB[("Supabase PostgreSQL\nworkspaces · songs · setlists")]
    API -->|"Rate limit + SSRF check\n(redirect: manual)"| EXT["HolyChords /\nResurseCrestine"]
    WH -->|"Allowlist + Service Role"| DB
```

### Поток авторизации, импорта и печати

```mermaid
sequenceDiagram
    actor User as Пользователь
    participant App as React SPA (AuthGate / App)
    participant Auth as Supabase Auth
    participant API as /api/parse-song
    participant DB as Supabase DB (RLS)

    User->>App: Вход (Google или Email/пароль)
    App->>Auth: Аутентификация / PASSWORD_RECOVERY
    Auth-->>App: JWT session (access_token)
    App->>DB: RPC ensure_personal_workspace()
    App->>DB: SELECT songs / setlists (RLS по workspace_members)
    User->>App: Вставляет ссылку на песню + тональность
    App->>API: POST /api/parse-song (Authorization: Bearer JWT)
    API->>Auth: Проверка токена getUser()
    API-->>App: Нормализованные слова + аккорды
    App->>DB: INSERT songs (только в свой воркспейс)
    User->>App: Печать / PDF (bin-packing A4)
```

---

## Скриншоты интерфейса

> Снято с локальной продакшен-сборки (`vite preview`) на демо-данных.

| Главный экран (список и просмотр песни) | Тёмная / светлая тема и транспозиция |
| :---: | :---: |
| ![Главный экран](docs/screenshots/desktop-main.png) | ![Экран песни и превью](docs/screenshots/desktop-alt.png) |

---

## Структура проекта

```text
Songs_and_Chords_Sion_Demo/
├── api/
│   ├── _songParser.js        # Парсер песен (HolyChords, ResurseCrestine и др.) + SSRF-защита
│   ├── parse-song.js         # Serverless endpoint импорта по URL
│   └── telegram-webhook.js   # Webhook Telegram-бота (/copy, импорт, сырые аккорды)
├── src/
│   ├── lib/
│   │   ├── chords.ts         # Транспозиция, нотация, секции, каподастр, извлечение ключей
│   │   ├── chords.test.ts    # Unit-тесты музыкального движка (Vitest)
│   │   ├── supabase.ts       # Клиент Supabase
│   │   └── seedSongs.ts      # Демо-данные
│   ├── AuthGate.tsx          # Google Auth / Email вход и управление воркспейсами
│   ├── App.tsx               # Основной интерфейс, сет-листы, A4-превью
│   └── styles.css            # Минималистичная ч/б тема + @media print стили
├── supabase/schema.sql       # Схема БД и RLS-политики
├── scripts/                  # PowerShell-скрипт привязки Telegram webhook
├── SPEC.md                   # Спецификация и план версий
└── vercel.json               # Конфигурация роутов и security headers
```

---

## Локальный запуск

1. Установите зависимости:
   ```powershell
   npm install
   ```
2. Скопируйте `.env.example` в `.env` и заполните ключи Supabase / Telegram (для локального просмотра фронта достаточно `VITE_SUPABASE_URL` и `VITE_SUPABASE_ANON_KEY`).
3. Запустите dev-сервер:
   ```powershell
   npm run dev
   ```

### Скрипты
```powershell
npm run dev         # Запуск Vite dev-сервера
npm run build       # Продакшен-сборка
npm run preview     # Локальный предпросмотр сборки
npm run test        # Прогон unit-тестов (Vitest)
npm run test:watch  # Режим наблюдения для тестов
```

---

## История ключевых версий
- **`v0.8.1-demo`** — выдвижной сворачиваемый сайдбар для десктопа и мобильных (`Esc` / фон / кнопка).
- **`v0.8-demo`** — левый сайдбар в стиле OpenCode для личных/групповых пространств и фикс RLS.
- **`v0.7-demo`** — Google Auth, Email fallback, воркспейсы с invite-кодами.
- **`v0.6` / `v0.6.1`** — папки/события в Supabase, сортировка, `/copy` и приоритет вставленных аккордов в TG-боте.
- **`v0.5`** — security hardening (SSRF, TG webhook secret, HTML escape, headers, DB checks).
- **`v0.4` – `v0.4.3`** — живое превью A4, многостраничная пагинация, умный bin-packing.
- **`v0.1` – `v0.3.1`** — базовый ч/б UI, парсер HolyChords, Telegram webhook, PWA-манифест.
