# Линза проекта «Сабантуй в Малмыже» — карта модулей, связей и порядка работы

> **Живой документ.** Правило жизни линзы: **изменился проект — изменилась карта**. Правку
> вносит **то же задание, которое меняет проект** (новый модуль, новая связь, новое
> правило) — иначе карта врёт тихо. Правило записано в `AGENTS.md` (§ «Система мозга
> проекта»), проверяется гейтом `web/src/lib/lensSync.test.ts`.
>
> **Карта модулей живёт здесь и только здесь.** Короткая таблица `web/` в `AGENTS.md` — это
> указатель на этот документ, а не вторая копия карты (копия расходится с оригиналом
> молча — класс #087).
>
> **Конституция проекта** (не дублируется здесь): правила и границы — [`AGENTS.md`](../AGENTS.md),
> постулаты — раздел «Правила, которые НЕ менять» там же, решения — [`docs/adr/`](adr/).
> **Порядок приёма нового промта и реестр экспертов** — [`docs/EXPERT_COUNCIL.md`](EXPERT_COUNCIL.md).

**Владелец карты:** координатор дежурной смены (роль и границы — в [`docs/EXPERT_COUNCIL.md`](EXPERT_COUNCIL.md)).
**Синхронизировано с кодом:** 2026-11-30.

## 1. Что это за проект

**Сайт фестиваля «Сабантуй в Малмыже»** — пересборка с WordPress на свой стек. Живёт в проде:
публичный сайт, фотостена, UGC-лента, викторина, розыгрыш, программа, карта, новости.

Единое приложение: **Next.js 15.5.28 (App Router) + Payload CMS 3.90.1 + PostgreSQL**,
TypeScript, pnpm 10 через corepack. Приложение живёт в `web/`, команды — из `web/`
(`corepack pnpm -C web <script>`). Деплой — systemd + nginx + GitHub Actions на Ubuntu 24.04.

**Кто здесь главный.** Владелец — решения. Агент — исполнение: код, прод-операции,
письма в мозг. Прод несёт **живые пользовательские данные и ПДн** → операции, мутирующие
прод-данные и прод-env, и накат миграций — ярус `ask` (см. `AGENTS.md` § «PR-only flow»).

**Где проект реально работает.** Сайт смотрят **с телефона** (фестиваль, улица, мобильный
интернет) и с компьютера (админка, разбор контента). Значит: интерфейс проектируется под
телефон **первым**, админка — под компьютер, а лента и лайтбук — под оба.

## 2. Слои проекта

| Слой | Где лежит | Что решает |
|---|---|---|
| **Канон** | [`AGENTS.md`](../AGENTS.md) · [`docs/adr/`](adr/) | правила, границы, постулаты, решения |
| **Система мозга** | этот файл (линза) · [`docs/EXPERT_COUNCIL.md`](EXPERT_COUNCIL.md) · [`docs/notes/`](notes/) | как принимается и разбирается задание, кто какую роль играет |
| **Код приложения** | [`web/src/`](../../web/src/) | сайт, админка, API, контент |
| **Эксплуатация** | [`.github/workflows/`](../.github/workflows/) · [`docs/ops/`](ops/) | деплой, сиды, зонды, модерация, секреты |
| **Знание проекта** | [`docs/GOTCHAS.md`](GOTCHAS.md) · [`docs/PENDING_FOLLOWUPS.md`](PENDING_FOLLOWUPS.md) · [`docs/COMPLETED.md`](COMPLETED.md) · [`docs/SESSION_HANDOFF.md`](SESSION_HANDOFF.md) · [`mailbox/to-brain/`](../mailbox/to-brain/) | грабли, отложенное, сделанное, нитка, переписка с мозгом |
| **Инструменты сессии** | [`.claude/commands/`](../.claude/commands/) · [`.claude/settings.json`](../.claude/settings.json) | открытие/закрытие сессии, ярусы автономии |

## 3. Карта модулей

### 3.1. Каркас и конфиг — `web/src/`

- `web/src/payload.config.ts` — конфиг Payload: postgres-адаптер (`push:true` в dev), 22 коллекции, 5 глобалов, lexical, локализация ru/tt, плагин `storage-s3` (включается только при заданных S3-ключах), SMTP-адаптер (только при `SMTP_HOST`), тикер push-уведомлений, `cookiePrefix: '__Host-sabantuy'`.
- `web/src/middleware.ts` — SEO-переезд: постраничный 301 со старого домена на основной (по punycode), 308 для не-GET.
- `web/src/instrumentation.ts` — инициализация рантайма (S3-клиент, env).
- `web/src/payload-types.ts` — **генерируется** (`generate:types`), в репозитории лежит как эталон типов; правок руками не требует.
- `web/src/migrations/` — миграции схемы (`.ts` + `.sql` + `.json`-снапшот, G192), [`README.md`](../../web/src/migrations/README.md) — про правило «три файла» и про то, что initial-миграции нет.
- `web/src/fields/` — общие поля: `slug.ts` — единое поле слага для контентных коллекций (`Pages`, `Events`, `Gallery`, `News`).

### 3.2. Коллекции — `web/src/collections/`

Контент и пользовательские данные; у каждой — свой access и свои хуки.

- `Pages.ts` — контентные страницы (слаг, тело, обложка, дата публикации).
- `Events.ts` — программа: название, время, место, площадка, категория, вместимость, флаг открытой регистрации.
- `Gallery.ts` — альбомы; `photos` — **массив блоков `{ image, caption }`**, не hasMany (грабля в `docs/GOTCHAS.md`).
- `Media.ts` — файлы: alt, подпись, размеры; при S3-ключах — внешний бакет (ADR-0001).
- `News.ts` — новости и анонсы; поле `source` — вход VK-конвейера (`POST /api/ingest/posts`).
- `Registrations.ts` — заявки на события и состязания: ФИО/телефон/email, **обязательное согласие 152-ФЗ**, дисциплина, статус. `read` закрыт на персонал.
- `Submissions.ts` — UGC-публикации (фото/видео посетителей), модерация, скрытие, отчётность.
- `SubmissionReactions.ts` — лайки UGC.
- `SubmissionViews.ts` — просмотры UGC.
- `SubmissionComments.ts` — комментарии UGC, модерация, владелец (хеш токена браузера / VK-аккаунт).
- `ContentReports.ts` — жалобы на контент (тип цели, причина, IP-хеш).
- `PhotoBattles.ts` — фотобитва: победитель/проигравший кадр.
- `PollVotes.ts` — голоса опроса (анонимно, серверный агрегат).
- `QuizQuestions.ts` — вопросы викторины.
- `QuizResults.ts` — результаты игр.
- `Raffle.ts` — розыгрыш: приз, приём открыт, галочка «провести сейчас», победитель (поле закрыто на запись).
- `RaffleEntry.ts` — заявки на розыгрыш: ФИО/телефон/согласие 152-ФЗ.
- `PushSubscriptions.ts` — подписки браузера на push.
- `Subscribers.ts` — подписчики на рассылку новостей.
- `Users.ts` — персонал: логин, роли, cookie-сессия `__Host-`-префикса.
- `Visitors.ts` — посетители сайта (сессии, хеши IP).
- `VkCandidates.ts` — кандидаты в VK-фотостену (модерация, атрибуция автору).

### 3.3. Глобалы — `web/src/globals/`

- `HomeContent.ts` — содержимое главной (тексты, ссылки).
- `SiteHeader.ts` — шапка (меню, имя, логотип).
- `SiteFooter.ts` — подвал (ссылки, копирайт).
- `FestivalMap.ts` — «Карта фестиваля» (точки на карте).
- `LiveStream.ts` — блок трансляции.

> ⚠️ Видимое имя/шапка/подвал/герой **рендерятся из БД-глобалов**, а не из кода: правка кода их не меняет, нужен точечный апдейт БД (`apply-brand.yml`, ярус `ask`).

### 3.4. Права доступа — `web/src/access/`

Серверный write-authz — персонал, а не «любой авторизованный» (правило #015, G194):

- `anyone.ts` — публичное чтение/создание там, где так задумано (заявка, голос).
- `adminOnly.ts` — только администратор.
- `adminOrEditor.ts` — персонал (админ + редактор).
- `adminOrEditorField.ts` — то же, но на уровне поля (служебные поля закрыты от клиентской записи).
- `adminOrSelf.ts` — админ **или** сам владелец записи.
- `authenticatedOrPublished.ts` — авторизованный видит всё, аноним — только опубликованное.
- `publicVisibleOrStaff.ts` — видимая посетителю часть + полный доступ персоналу.

### 3.5. Хуки — `web/src/hooks/`

Поведение коллекций: валидация, счётчики, уведомления, ISR-ревалидация.

- Лимиты запросов: `rateLimitSubmission.ts`, `rateLimitComment.ts`, `rateLimitReaction.ts`, `rateLimitRegistration.ts`, `rateLimitPoll.ts`, `rateLimitQuizResult.ts`, `rateLimitRaffleEntry.ts`, `rateLimitReport.ts`, `rateLimitSubscribe.ts`, `rateLimitView.ts`, `rateLimitBattle.ts` — общий механизм в `web/src/lib/rateLimit.ts`.
- Пересчёт счётчиков: `recountViews.ts`, `recountReactionLikes.ts`, `recountComments.ts`, `recountBattle.ts`.
- Модерация и валидация: `applyContentReport.ts`, `approveVkCandidate.ts`, `validateQuizQuestion.ts`, `confirmSubscription.ts`, `enforceRegistrationOpen.ts`, `enforceRaffleOpen.ts`, `drawRaffleWinner.ts`, `populatePublishedAt.ts`.
- Служебные метки: `stampIpHash.ts`, `stampSubmissionMeta.ts`, `ugcHelpers.ts`.
- Защита привилегированных полей: `stripPrivilegedFields.ts` (G194) — стрижёт служебные
  поля UGC **по источнику запроса** (`local` — наш код, не трогаем; `REST`/`GraphQL` от
  не-персонала — стрижём), плюс тест `stripPrivilegedFields.test.ts` на 7 кейсов.
- Уведомления: `notifyOrganizer.ts` (письмо организатору о заявке), `notifyPush.ts`.
- ISR-ревалидация: `revalidateEvent.ts`, `revalidateGallery.ts`, `revalidateFotostena.ts`, `revalidateNews.ts`, `revalidateQuiz.ts`, `revalidatePageDoc.ts`, `revalidateFestivalMap.ts`, `revalidateLiveStream.ts`, `revalidateSiteContent.ts` — общий безопасный вызов в `web/src/lib/safeRevalidate.ts`.

### 3.6. Доменная логика — `web/src/lib/`

- Сайт и контент: `site.ts`, `festival.ts`, `categories.ts`, `competitions.ts`, `cultureSections.tsx`, `sabantuyFeatures.tsx`, `pageDecor.ts`, `eventReports.ts`, `eventMedia.ts`, `imageCredits.ts`, `mapTypes.ts`, `pollOptions.ts`.
- Локализация и SEO: `i18n.ts`, `localeAlternates.ts`, `localeHref.ts`, `jsonLd.ts`, `lexical-lite.ts`, `lexicalExcerpt.ts`, `videoEmbed.ts`, `vkEmbed.ts`.
- Игры: `quiz.ts`, `quizGames.ts`.
- UGC и посетители: `ugc.ts`, `ugcClient.ts`, `ugcOwner.ts`, `visitorSession.ts`, `me.ts`, `profanity.ts`.
- VK: `vk.ts` — шлюз Сарафана (fail-closed, привязка ключа к сообществу).
- Приёмник конвейера: `ingest.ts` (+ тест `ingest.test.ts`) — публикация новостей по ключу доставки; **право публиковать отделено от права присылать**.
- Push: `push.ts`, `pushTick.ts` (тикер «скоро начнётся событие»).
- Инфраструктура: `s3.ts` (Object Storage), `secretsBootstrap.ts` (секреты из комнаты vault), `safeRevalidate.ts`, `withRetry.ts`, `rateLimit.ts`.

### 3.7. Публичный фронт — `web/src/app/(frontend)/`

- `page.tsx` + `_views/HomeView.tsx` — главная (программа, фото, CTA).
- Разделы: `events/` (расписание) + `events/[slug]/`, `fotostena/` (фотостена), `lenta/` (UGC-лента) + `lenta/fotobitva/`, `gallery/` + `gallery/[slug]/`, `igra/` + `igra/[game]/`, `map/`, `mediateka/`, `novosti/` + `novosti/[slug]/`, `efir/`, `otschet/`, `istochniki-foto/`, `offline/`, `[slug]/` (страницы из `Pages`).
- `tt/` — татарские зеркала разделов.
- `_views/` — экраны: `HomeView.tsx`, `EventView.tsx`, `LentaView.tsx`, `GalleryView.tsx`, `AlbumView.tsx`, `FotostenaView.tsx`, `FotobitvaStatsView.tsx`, `MapView.tsx`, `MediatekaView.tsx`, `NewsView.tsx`, `NewsPostView.tsx`, `EfirView.tsx`, `OtschetView.tsx`, `PageView.tsx`, `QuizView.tsx`, `GamesHubView.tsx`, `CreditsView.tsx`.
- `components/` — клиентские компоненты (лента, лайтбуки, опросы, подписка, VK-вход, шапка/подвал, аналитика). Точечный состав — в каталоге `web/src/app/(frontend)/components/`.
- `components/edit/` — онсайт-редактирование содержимого.
- Стили и каркас: `layout.tsx`, `globals.css`, `tokens.css` (палитра), `patterns.css` (SVG-узоры), `festive.css`, `fonts.css` (шрифты самохостятся: `next/font/google` убран, `.woff2` лежат в `web/public/fonts/`), `ScheduleList.tsx`, `not-found.tsx`.

### 3.8. Машинный контур — `web/src/app/`

- `web/src/app/` — корень маршрутов App Router: `(frontend)/` — публичный сайт, `(payload)/` — админка и API Payload, `api/` — собственные роуты проекта, `llms.txt` — служебный файл.
- `auth/` — общие обработчики авторизации.
- `auth/vk/` — вход через VK (login, callback, logout, me).
- `ingest/` — приёмник конвейера публикаций (`ingest/posts/`): ключ доставки ≠ ключ публикации.
- `ugc/` — `sign-upload/` (presigned-загрузка в S3), `mine/`, `edit-comment/`, `delete-comment/`, `delete-submission/`, `unlike/`.
- `push/` — `subscribe/`, `unsubscribe/`, `vapid/`.
- `revalidate/` — ревалидация по вебхуку.
- `web/src/app/(payload)/` — сгенерированная админка (`/admin`) и API Payload (`/api`, GraphQL), `importMap.js` регенерируется `generate:importmap`.
- `web/src/app/llms.txt` — служебный файл для машинного чтения.

### 3.9. Наполнение данными — `web/src/seed/`

Сиды гоняются через `payload run` (см. грабли в `docs/GOTCHAS.md` — top-level `await`, `NODE_ENV=production`).

- Перенос с WordPress: `seedFromWp.ts`.
- Программа и анонсы: `seedProgram2026.ts`, `seedDemoProgram.ts`, `seedAnnouncement.ts`, `seedBusPost.ts`, `seedPrepPosts.ts`, `seedCulture.ts`, `seedTatar.ts`, `seedSiteContent.ts`, `seedNews.ts`, `seedQuiz.ts`, `seedQuizImages.ts`, `seedVkObzor2026.ts`, `seedVkObzor2.ts`, `seedDemoGallery.ts`, `updateBrand.ts`.
- VK-контур: `collectVkCandidates.ts`, `moderateVkCandidates.ts`.
- Медиа: `attachOrphanPhotos.ts`, `rehomeOrphanPhotos.ts`, `genOgImage.ts`, `genPwaIcons.ts`, `web/src/seed/lib/orphanScan.ts` (скан ссылок по БД), `web/src/seed/assets/` (графика).

### 3.10. Эксплуатация — `.github/workflows/`

- **Гейты на PR:** `gates.yml` — сканер секретов (gitleaks по истории) → сканер recon-литералов (`web` → `.github/scripts/recon-scan.mjs`) → typecheck → lint → test → приёмка клиента vault. `deps-audit.yml` — `pnpm audit --prod` (не required).
- **Деплой:** `deploy-prod.yml` (systemd + nginx, smoke-check `/`, `/map`, `/admin`), `apply-migration.yml` (накат миграций), `apply-brand.yml` (брендинг в БД), `apply-domain-env.yml`, `apply-vk-secrets.yml`, `apply-smtp-secrets.yml`, `apply-push-secrets.yml`, `apply-s3-keys.yml`, `apply-ingest-secrets.yml`, `setup-subdomain.yml`, `recover-fotostena-media.yml`.
- **Зонды (read-only):** `probe-app.yml`, `probe-prod.yml`, `probe-schema.yml`, `probe-media-orphans.yml`, `probe-nginx-xff.yml`, `vault-passport-check.yml`.
- **Данные и модерация:** `seed-prod.yml`, `seed-program.yml`, `seed-program-2026.yml`, `seed-culture.yml`, `seed-news.yml`, `seed-announcement.yml`, `seed-bus-post.yml`, `seed-prep-posts.yml`, `seed-quiz.yml`, `seed-quiz-images.yml`, `seed-site-content.yml`, `seed-tatar.yml`, `seed-vk-obzor.yml`, `seed-vk-obzor2.yml`, `moderate-vk.yml`, `collect-vk.yml`, `attach-orphan-photos.yml`, `rehome-orphan-photos.yml`, `sync-media-to-s3.yml`.
- **Обслуживание бокса:** `cleanup-box.yml`, `d100-authorized-keys.yml`.

## 4. Связи — как это связано

- **Запрос:** браузер → edge (TLS) → nginx бокса (:80) → Next.js → middleware (переезд со старого домена) → страница Next или API.
- **Чтение контента:** страница → Payload Local API → PostgreSQL. ISR: страницы пересобираются по TTL и по хукам ревалидации.
- **Запись из админки:** `/admin` → Payload → хуки (`beforeChange`/`afterChange`) → БД → ревалидация затронутых путей.
- **Заявка посетителя:** форма → `Registrations` (create публичный, read закрыт на персонал) → `stampIpHash` → письмо организатору (`notifyOrganizer`).
- **UGC-фото:** клиент → `POST /api/ugc/sign-upload` (presigned в Object Storage) → прямая загрузка в S3 → `Submissions` → модерация → лента `/lenta`.
- **Новости из VK:** Сарафан (шлюз) → `POST /api/ingest/posts` → проверка ключа доставки → `News` (черновик) → публикация в `/admin`.
- **Фотостена:** `collect-vk.yml` → `vk-candidates` → модерация (`approveVkCandidate`) → кадр в `Media` → `/fotostena`.
- **Push:** подписка в браузере → `push-subscriptions` → тикер `pushTick` → `notifyPush` в браузер.
- **Медиа:** при S3-ключах файлы лежат в Object Storage (бакет, `storage-s3` без `prefix`), бокс байта не хранит; локально — `staticDir`.
- **Схема:** конфиг Payload → миграции `web/src/migrations/` (три файла: `.ts` + `.sql` + `.json`) → накат на прод через `apply-migration.yml` **до** мержа.
- **Секреты:** прод-env в `/etc` (mode `root:0640`, читает systemd) + комната КАРМАНА (OIDC-паспорт прогона); в репозитории — только `web/.env.example`.

## 5. Как принимается новое задание

Коротко (подробный порядок, роли и границы — в [`docs/EXPERT_COUNCIL.md`](EXPERT_COUNCIL.md)):

1. **Координатор** принимает промт и **поднимает накопленный опыт проекта**: `docs/SESSION_HANDOFF.md`, `docs/PENDING_FOLLOWUPS.md`, `docs/GOTCHAS.md`, разборы в `docs/notes/`, письма в `mailbox/to-brain/`, память Мозга (`brain_find.py`).
2. **Классификация:** простая задача → сразу к программисту; сложная или спорная → совет экспертов.
3. **Совет** обсуждает по ролям (разведчик → шут → эффективность → нужность → антропогенез), решение собирается в один вывод.
4. **Программист** пишет код (после совета или сразу): стек проекта и скиллы проекта, не общие советы; правит линзу, если изменился проект.
5. **Критик** сверяет код **и** план: что не так, что сделать иначе, что не дописано.
6. **Тестер** гоняет стенд: модули запущены, пользовательские ситуации воссозданы, зафиксировано «решает задачу или уходит в тупик».
7. **Приёмка** — обычным порядком проекта: ветка + PR + гейты, решение за человеком.
8. **Опыт** пишется туда же, где проект уже хранит знания: разбор — в `docs/notes/`, отложенное — в `docs/PENDING_FOLLOWUPS.md`, грабли — в `docs/GOTCHAS.md`, нитка — в `docs/SESSION_HANDOFF.md`, переносимая находка — письмом в `mailbox/to-brain/`.

## 6. Правило жизни линзы

- **Триггер:** задание добавило, удалило или переименовало модуль, коллекцию, глобал, раздел, маршрут, связь или правило проекта.
- **Что делается в том же PR:** правится `docs/PROJECT_LENS.md` (карта) и, если изменились роли или порядок работы, — `docs/EXPERT_COUNCIL.md` (реестр). Правку вносит программист в том же PR; правило описания — в [`docs/EXPERT_COUNCIL.md`](EXPERT_COUNCIL.md).
- **Чем проверяется:** гейт `web/src/lib/lensSync.test.ts` (карта ↔ код: каждый путь из линзы существует; каждый модуль кода назван в линзе; все роли на месте в реестре; правило обновления есть в `AGENTS.md`). Гейт красный → правится линза, а не отключается гейт.
- **Кто следит:** координатор дежурной смены; изменение самого правила — за владельцем.

## 7. Где лежит знание проекта

- `AGENTS.md` — конституция: правила, границы, постулаты, порядок работы, гейты.
- `docs/PROJECT_LENS.md` — эта карта.
- `docs/EXPERT_COUNCIL.md` — реестр экспертов и порядок приёма нового промта.
- `docs/notes/` — разборы заданий (в т.ч. разборы экспертов); индекс — `docs/notes/INDEX.md`.
- `docs/GOTCHAS.md` — грабли: симптом, класс, обход; `docs/PENDING_FOLLOWUPS.md` — отложенное; `docs/COMPLETED.md` — что из идей уже стоит; `docs/SESSION_HANDOFF.md` — нитка последней сессии.
- `docs/adr/` — решения (почему так); `docs/ops/` — эксплуатация; `docs/design/` — конвейер изображений; `docs/ideas/site-enhancements.md` — бэклог идей.
- `mailbox/to-brain/` — исходящая почта мозгу (находки, отчёты, вопросы).
- Память Мозга — читается по индексу, ищется `brain_find.py`; у себя — только указатель.

## 8. Пять минут новой сессии

1. `AGENTS.md` — правила и границы (канон).
2. Этот файл — что за проект и из чего он состоит.
3. `docs/EXPERT_COUNCIL.md` — кто разбирает новое задание и в каком порядке.
4. `docs/SESSION_HANDOFF.md` — где остановились; `docs/PENDING_FOLLOWUPS.md` — что всплыло.

После этих четырёх файлов новый человек или новая сессия понимает, что за проект и как в нём
работают, не перечитывая весь код.
