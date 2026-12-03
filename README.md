# AdfoxKit — GIF to HTML5 Banner Studio

Standalone-приложение для автоматической конвертации GIF (а также PNG/JPG/WebP) в облегчённые HTML5-баннеры для **Яндекс Adfox** и других рекламных площадок с валидацией, интерактивной песочницей и экспортом готовых ZIP-архивов.

## Возможности

- **Высокий FPS в лимите 150 КБ**: встроенный WebCodecs-энкодер (`mp4-muxer` / `webm-muxer`) перекодирует тяжёлые многокадровые GIF (5–10 МБ) в локальное HTML5-видео **MP4 (H.264)** или **WebM (VP9/VP8)** с частотой **20–25 FPS** прямо в браузере, без сервера.
- **Автоподбор под лимит площадки**: автоматический расчёт битрейта (для видео) или сетки кадров/качества (для спрайт-листов), чтобы итоговый ZIP укладывался в 150 / 300 / 512 КБ.
- **Поддержка 7 рекламных платформ**:
  - **Adfox (HTML5 API)** — `yandexHTML5BannerApi.getClickURLNum(1)` + `%banner.reference_mrc_user1%`, MP4/WebM, `fallback.jpg`
  - **Adfox (Классический clickTag)** — `window.clickTag` / `%banner.reference_user1%`
  - **Яндекс Директ (HTML5)** — лимит 150 КБ, автостоп 30 сек, спрайт-лист JPEG/WebP, рамка 1px
  - **Google Ads / DV360** — `var clickTag`, `ad.size`, автостоп 30 сек, `backup.jpg`
  - **VK Реклама / myTarget** — параметр `link1` + `clickTag`
  - **AdRiver** — `ar_callLink` + `clickTag`
  - **Standalone HTML5** — прямой URL, экспорт в ZIP или единый автономный `.html`
- **Песочница и технический аудит**: живое превью собранного HTML5 в изолированном `<iframe>`, перехват и логирование кликов (`clickTag` / `yandexHTML5BannerApi`), сравнение с исходным GIF, просмотр `fallback.jpg` и инспектор кода `index.html`.
- **Маркировка рекламы (ФЗ-38 / ЕРИР)**: встроенная плашка «Реклама», токен `erid`, сведения о рекламодателе, опциональная рамка 1px и кнопка CTA.
- **Пакетная сборка и автоматизация**:
  - Массовая загрузка GIF и применение настроек ко всей очереди.
  - Выгрузка общего архива: индивидуальные ZIP для каждого баннера + `adfox-manifest.json` + `trafficking-report.csv`.
  - Генератор кода вставки Adfox (`Ya.adfoxCode.create` / `createAdaptive`).
  - Генератор Node.js CLI-скрипта `adfox-upload.mjs` для автоматической загрузки баннеров в Adfox Management API v1.

## Локальный запуск

Требуется Node.js 18+.

```bash
# Установка зависимостей
npm install

# Запуск в режиме разработки (http://localhost:3000)
npm run dev

# Проверка типов TypeScript
npm run lint

# Сборка production-версии (папка dist/)
npm run build

# Локальный предпросмотр production-сборки
npm run preview
```

Приложение работает полностью на стороне клиента (static SPA) — после `npm run build` содержимое `dist/` можно разместить на любом статическом хостинге (Cloud Run, Nginx, S3, GitHub Pages, Cloudflare Pages) или открывать локально.

## Автоматическая загрузка в Adfox API

Во вкладке **«Интеграция Adfox»** скачайте сгенерированный скрипт `adfox-upload.mjs` и передайте токен через переменную окружения:

```bash
ADFOX_API_TOKEN="ваш_api_ключ_adfox" node adfox-upload.mjs ./banner_adfox_api_600x100.zip
```

## Структура проекта

```text
src/
├── components/
│   ├── BannerPreview.tsx      # Песочница iframe, сравнение с GIF, аудит и состав ZIP
│   ├── BatchQueueView.tsx     # Пакетная очередь и экспорт общего архива
│   ├── CompilerInspector.tsx  # Панель настроек площадки, FPS, кодека, таймлайна и ЕРИР
│   ├── CreativeRail.tsx       # Левая панель загрузки креативов и пресетов
│   ├── IntegrationHubView.tsx # Код вставки Adfox, скрипт API-загрузки и pipeline JSON
│   └── PlatformSpecsView.tsx  # Матрица требований рекламных площадок
├── lib/
│   ├── gifDecoder.ts          # Декодер GIF (omggif) с поддержкой всех disposal-методов
│   ├── html5Compiler.ts       # Компилятор HTML5, автооптимизатор веса и сборщик ZIP
│   ├── platforms.ts           # Профили рекламных систем и форматы баннеров
│   └── videoEncoder.ts        # WebCodecs-энкодер MP4 (H.264) и WebM (VP9/VP8)
├── types/
│   └── banner.ts              # Типы конфигурации, результатов сборки и аудита
└── App.tsx                    # Основной интерфейс и управление очередью
```
