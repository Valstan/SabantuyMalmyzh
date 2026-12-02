import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Гейт синхронизации линзы проекта (`docs/PROJECT_LENS.md`, промт КАРМАНА #202).
 *
 * Линза — живой документ: правило «изменился проект — изменилась карта» записано в
 * `AGENTS.md` (§ «Система мозга проекта»), но правило в файле — это обещание, а не
 * проверка. Класс дефекта, который ловит этот гейт, ровно тот, ради которого правило
 * и писалось:
 *
 * 1. **Путь из линзы не существует.** Модуль переименован или удалён, а карта осталась
 *    прежней: читатель линзы идёт по несуществующему пути и решает, что модуля нет.
 * 2. **Модуль появился, а в карте его нет.** Новая коллекция или новый хук не описаны —
 *    карта молча устарела, и это самый частый исход: код меняют чаще, чем документ.
 * 3. **Роль выпала из реестра.** Реестр экспертов заводится один раз и обновляется; если
 *    роль вычеркнули, совет перестаёт быть советом, и это тоже должно быть видно
 *    гейтом, а не заметкой в переписке.
 * 4. **Правило обновления выпало из канона.** Линза без правила в `AGENTS.md` — документ,
 *    который однажды просто перестанут править.
 *
 * Намеренно НЕ проверяем, что описание модуля верное по смыслу, — это читается глазами.
 * Здесь ловится только расхождение формы: путь ↔ код, роль ↔ реестр, правило ↔ канон.
 *
 * Гейт живёт в `pnpm test` → job `gates` в CI (`.github/workflows/gates.yml`).
 * Красный гейт означает «правь линзу», а не «отключи гейт».
 */
const ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const LENS_PATH = join(ROOT, 'docs', 'PROJECT_LENS.md')
const REGISTRY_PATH = join(ROOT, 'docs', 'EXPERT_COUNCIL.md')
const CANON_PATH = join(ROOT, 'AGENTS.md')

/**
 * Префиксы, которые считаются путями этого репозитория. Остальное (команды, имена
 * файлов без каталога, соседние репозитории) — не путь и не проверяется на существование.
 */
const PATH_PREFIXES = ['web/', 'docs/', 'mailbox/', '.claude/', '.github/']
const PATH_FILES = ['AGENTS.md', 'README.md', 'CLAUDE.md', 'GEMINI.md', '.gitleaks.toml']

/**
 * Роли, которые обязаны быть в реестре. Список — здесь, а не в самом реестре: иначе
 * проверка «в реестре есть все роли» проверяла бы саму себя.
 */
const REQUIRED_ROLES = [
  'Координатор',
  'Программист',
  'Разведчик',
  'Критик',
  'Тестер',
  'Эксперт по антропогенезу',
  'Шут',
  'Эксперт по эффективности',
  'Эксперт по нужности',
] as const

/**
 * Каталоги кода, каждый файл которых обязан быть назван в линзе. Это «поверхность
 * модулей» проекта: коллекции, права, глобалы, хуки, доменная логика, поля, сиды.
 * Фронтенд (`web/src/app/(frontend)/components/`) в этот список не входит намеренно:
 * компоненты — это деталь вёрстки, а не модуль проекта; карта описывает их каталогами.
 */
const MODULE_DIRS = [
  'web/src/collections',
  'web/src/globals',
  'web/src/access',
  'web/src/hooks',
  'web/src/lib',
  'web/src/fields',
  'web/src/seed',
  'web/src/seed/lib',
] as const

/**
 * Каталоги, которые обязаны быть названы в линзе целиком (без перечисления файлов):
 * разделы публичного фронта, группы машинного контура, админка Payload, миграции.
 */
const DIR_ENTRIES = [
  'web/src',
  'web/src/access',
  'web/src/app',
  'web/src/app/(frontend)',
  'web/src/app/(payload)',
  'web/src/app/api',
  'web/src/collections',
  'web/src/fields',
  'web/src/globals',
  'web/src/hooks',
  'web/src/lib',
  'web/src/migrations',
  'web/src/seed',
] as const

/** Файлы верхнего уровня `web/src/`, без которых карта неполна. */
const FILE_ENTRIES = [
  'web/src/payload.config.ts',
  'web/src/middleware.ts',
  'web/src/instrumentation.ts',
] as const

/**
 * Пути, лежащие в ДРУГИХ репозиториях: их нет в этом дереве, и требовать их
 * существования бессмысленно. Каждый — с записанной причиной, иначе исключение
 * превращается в тихую дыру.
 *
 * Пути, начинающиеся с `../`, — соседние репозитории (мозг, референс-проект): они
 * read-only, и мы их не копируем. Проверка ниже ловит именно это: если такой путь
 * появился **внутри** нашего дерева — значит, чужое скопировали к себе.
 */
const FOREIGN_PATHS: Record<string, string> = {
  '../brain_matrica': 'meta-репо мозга (стратегия, реестр проектов, память корпуса) — read-only для нас',
  '../GONBA': 'референс-проект на том же стеке (деплой, конфиги, паттерны Payload) — read-only',
}

/**
 * Пути репозитория, упомянутые в документе. Извлекаются из обратных кавычек: автор
 * пишет путь в тексте, и гейт проверяет именно его — иначе проверять нечего.
 *
 * Шаблонные пути (`<YYYY-MM-DD>-<слаг>`) и wildcards пропускаются: это не существующие
 * пути, а способы их назвать.
 */
function pathTokens(markdown: string): string[] {
  const out: string[] = []
  for (const match of markdown.matchAll(/`([^`\n]+)`/g)) {
    const raw = match[1]!.trim()
    if (/[<>{}*?$|]/.test(raw)) continue
    if (raw.startsWith('../')) continue
    const normalized = raw.replace(/\/+$/, '')
    if (!normalized) continue
    if (PATH_PREFIXES.some((prefix) => normalized.startsWith(prefix)) || PATH_FILES.includes(normalized)) {
      out.push(normalized)
    }
  }
  return [...new Set(out)]
}

/**
 * Имена, которыми модуль может быть назван в линзе: полный путь либо имя файла.
 * Линза описывает каталог один раз, а файлы — по именам, поэтому проверяем и то,
 * и другое.
 */
function describedNames(markdown: string): Set<string> {
  const names = new Set<string>()
  for (const match of markdown.matchAll(/`([^`\n]+)`/g)) {
    const raw = match[1]!.trim()
    if (/[<>{}*?$|]/.test(raw)) continue
    const segments = raw.replace(/\/+$/, '').split('/')
    const last = segments[segments.length - 1]
    if (last) names.add(last)
    names.add(raw.replace(/\/+$/, ''))
  }
  return names
}

/** Файлы модулей, которые обязаны быть видны в линзе. */
function moduleFiles(): string[] {
  const files: string[] = []
  for (const dir of MODULE_DIRS) {
    for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.ts')) files.push(`${dir}/${entry.name}`)
    }
  }
  return files
}

/** Каталоги разделов фронта и машинного контура, которые обязаны быть видны в линзе. */
function routeDirs(): string[] {
  const dirs: string[] = []
  for (const parent of ['web/src/app/(frontend)', 'web/src/app/(payload)', 'web/src/app/api']) {
    for (const entry of readdirSync(join(ROOT, parent), { withFileTypes: true })) {
      if (entry.isDirectory()) dirs.push(`${parent}/${entry.name}`)
    }
  }
  return dirs
}

describe('линза проекта совпадает с кодом (промт КАРМАНА #202)', () => {
  const lens = readFileSync(LENS_PATH, 'utf8')
  const registry = readFileSync(REGISTRY_PATH, 'utf8')
  const canon = readFileSync(CANON_PATH, 'utf8')

  it('документы мозга проекта на месте', () => {
    expect(existsSync(LENS_PATH)).toBe(true)
    expect(existsSync(REGISTRY_PATH)).toBe(true)
  })

  it('каждый путь, упомянутый в линзе и реестре, существует', () => {
    const missing: string[] = []
    for (const doc of [lens, registry]) {
      for (const path of pathTokens(doc)) {
        if (path in FOREIGN_PATHS) continue
        if (!existsSync(join(ROOT, path))) missing.push(path)
      }
    }
    expect(
      missing,
      'Путь из линзы или реестра не существует. Правило «изменился проект — изменилась ' +
        'карта»: правь docs/PROJECT_LENS.md (и docs/EXPERT_COUNCIL.md) тем же заданием, ' +
        'что меняет код.',
    ).toEqual([])
  })

  it('чужие репозитории не скопированы в наше дерево, исключения не протухли', () => {
    const stale: string[] = []
    for (const [path, reason] of Object.entries(FOREIGN_PATHS)) {
      const local = path.startsWith('../') ? path.replace(/^\.\.\//, '') : path
      if (existsSync(join(ROOT, local))) stale.push(`${path} — ${reason}`)
    }
    expect(
      stale,
      'Путь, помеченный как чужой, появился в нашем дереве: исключение протухло — ' +
        'убери его из FOREIGN_PATHS, пусть проверяет обычное правило.',
    ).toEqual([])
  })

  it('каждый модуль кода описан в линзе', () => {
    const described = describedNames(lens)
    const missing = moduleFiles().filter((file) => !described.has(file.split('/').pop()!))
    expect(
      missing,
      'Новый модуль не попал в линзу. Карта обязана расти вместе с кодом — иначе линза ' +
        'устаревает тихо (правило в AGENTS.md → «Система мозга проекта»).',
    ).toEqual([])
  })

  it('в линзе названы все разделы и точки входа', () => {
    const described = describedNames(lens)
    const missing = [...DIR_ENTRIES, ...FILE_ENTRIES, ...routeDirs()].filter(
      (entry) => !described.has(entry) && !described.has(entry.split('/').pop()!),
    )
    expect(
      missing,
      'Раздел или точка входа не попали в линзу. Карта обязана расти вместе с кодом — ' +
        'иначе линза устаревает тихо (правило в AGENTS.md → «Система мозга проекта»).',
    ).toEqual([])
  })

  it('в реестре на месте все роли совета', () => {
    const headings = [...registry.matchAll(/^#{2,4}\s+(?:3\.\d+\.\s+)?(.+)$/gm)].map((m) =>
      m[1]!.trim(),
    )
    const missing = REQUIRED_ROLES.filter((role) => !headings.some((heading) => heading.includes(role)))
    expect(
      missing,
      'Роль выпала из реестра экспертов. Реестр заводится один раз и обновляется, а не ' +
        'пересоздаётся под каждое задание.',
    ).toEqual([])
  })

  it('правило обновления линзы и реестра записано в каноне', () => {
    expect(
      canon.includes('изменился проект — изменилась карта'),
      'В AGENTS.md нет правила «изменился проект — изменилась карта». Без него линза ' +
        'устареет тихо: правило обязано быть в правилах проекта, а не только в линзе.',
    ).toBe(true)
    expect(canon).toContain('docs/PROJECT_LENS.md')
    expect(canon).toContain('docs/EXPERT_COUNCIL.md')
  })
})
