# Balance Forge

**A Game About Game Balance** — образовательная puzzle/simulation игра о балансировке игровых систем.
Игрок изучает отчёты, формулирует гипотезу, меняет характеристики персонажей и противников, запускает
детерминированные серии боёв и получает до трёх звёзд за попадание в целевые показатели баланса.

[**Играть в браузере**](https://tiractor.github.io/balance-forge-game/) ·
[GitHub](https://github.com/Tiractor/balance-forge-game) ·
[Документация](#документация)

[![CI](https://github.com/Tiractor/balance-forge-game/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Tiractor/balance-forge-game/actions/workflows/ci.yml)
[![Deploy GitHub Pages](https://github.com/Tiractor/balance-forge-game/actions/workflows/pages.yml/badge.svg?branch=main)](https://github.com/Tiractor/balance-forge-game/actions/workflows/pages.yml)

![Главный экран Balance Forge](docs/screenshots/home.png)

## О проекте

Balance Forge — single-player игра для начинающих геймдизайнеров, разработчиков и студентов технических
специальностей. Вместо абстрактных формул она даёт практический цикл:

**задание → диагностика → план изменений → симуляция → анализ результата → звёзды и прогресс**.

В кампании **10 уровней в 3 главах**. Сложность растёт от изменения одного параметра до многокритериальной
балансировки PvP-матрицы, работы с шумом случайности, генетического алгоритма и финального релиза.

### Возможности

- **10 уровней** в трёх главах: от простого подбора ATK до комплексной настройки трёх классов и трёх типов
  противников.
- **Три игровых класса** — Guardian (Fortify), Duelist (Combo) и Arcanist (пробитие брони PEN).
- **Тренировочные стенды** — Training Dummy и Damage Turret для замеров TTK и урона.
- **Детерминированное боевое ядро**: seeded PRNG, общие случайные числа (CRN) и воспроизводимые серии
  симуляций.
- **Статистика**: Win Rate, Draw Rate, Loss Rate, средняя длительность боя, средний урон, стандартное
  отклонение, TTK и 95% интервал Уилсона.
- **Диагностика и гипотезы**: Combat Report, Combat Log, TTK Report, Armor Profile, Patch Budget,
  Matchup Report и другие отчёты; после выбора гипотезы открывается план изменений.
- **Patch Plan и Patch Slots**: стоимость правок, визуализация Δ, ограничение числа изменяемых
  характеристик на уровнях 4 и 5.
- **Test Plan и QA Credits** на уровне 7: игрок распределяет бюджет симуляций до запуска испытания.
- **Генетический алгоритм** на уровне 9: ручное и автоматическое решения, отдельные Training/Validation
  seed и финальная проверка на 1000 симуляциях.
- **Локальный прогресс**: IndexedDB (Dexie), история экспериментов, достижения, экспорт и импорт
  прогресса, экспорт статистики в CSV/JSON.
- **PWA**: манифест, service worker, офлайн-кэш после первой загрузки.
- **Android-сборка** через Capacitor 9 (отдельный режим сборки без service worker).
- **Без серверной части и аккаунтов**: игровые данные и локальная аналитика не покидают устройство.

### Скриншоты

| Кампания | Рабочая область уровня |
|---|---|
| ![Карта кампании](docs/screenshots/campaign.png) | ![Задание, параметры и аналитика](docs/screenshots/level-1.png) |

## Быстрый старт

Требования: **Node.js 20+** (в CI используется Node.js 22) и **pnpm 9.12.0**. Версия pnpm закреплена
в `packageManager`.

```bash
pnpm install
pnpm dev
```

Откройте `http://localhost:5173`. На уровне 1 измените ATK противника на `17`, нажмите «Проверить»,
затем «Сдать решение» — ожидается 3 звезды.

На Windows также можно запустить `start-game.bat`: скрипт установит зависимости при необходимости,
поднимет dev-сервер и откроет игру в браузере.

## Команды

| Команда | Назначение |
|---|---|
| `pnpm dev` | Vite dev-server |
| `pnpm build` | Проверка типов и production-сборка PWA в `dist/` |
| `pnpm preview` | Локальный предпросмотр production-сборки |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm lint` | Biome: форматирование и линтер |
| `pnpm lint:fix` | Biome с автоисправлением |
| `pnpm test` | Vitest: unit, property и golden-тесты |
| `pnpm test:golden` | Только golden-векторы симулятора |
| `pnpm validate:levels` | Zod-валидация всех JSON уровней и ссылок на метрики |
| `pnpm test:e2e` | Playwright E2E-тесты (нужен Chromium) |
| `pnpm calibrate` | Офлайн-калибровка эталонов (Python 3 + NumPy) |
| `pnpm build:capacitor` | Сборка для Capacitor в `dist-capacitor/` |
| `pnpm cap:sync` | Синхронизация web-сборки с Android-проектом |
| `pnpm cap:open:android` | Открыть Android-проект в Android Studio |

Перед коммитом рекомендуется выполнить:

```bash
pnpm typecheck && pnpm lint && pnpm test && pnpm validate:levels
```

Для E2E один раз установите браузер:

```bash
pnpm exec playwright install chromium
pnpm test:e2e
```

## Сборка для GitHub Pages

Базовый путь веб-сборки задаётся переменной `VITE_BASE_PATH`. По умолчанию используется `/`; для
project site на GitHub Pages нужен путь `/<имя-репозитория>/`.

Linux/macOS:

```bash
VITE_BASE_PATH=/balance-forge-game/ pnpm build
```

Windows PowerShell:

```powershell
$env:VITE_BASE_PATH = "/balance-forge-game/"
pnpm build
```

Локальный предпросмотр такой сборки:

```powershell
$env:VITE_BASE_PATH = "/balance-forge-game/"
pnpm preview
# http://localhost:4173/balance-forge-game/
```

`VITE_BASE_PATH` влияет на HTML, ассеты, manifest (`start_url`, `scope`, `id`, иконку) и регистрацию
service worker. Поэтому PWA и офлайн-режим работают и по вложенному адресу GitHub Pages.

### Автоматический деплой

Workflow [`.github/workflows/pages.yml`](.github/workflows/pages.yml) запускается при push в `main`
и вручную через **Actions → Deploy GitHub Pages → Run workflow**. Он:

1. получает базовый путь проекта через `actions/configure-pages`;
2. устанавливает зависимости и собирает PWA с нужным `VITE_BASE_PATH`;
3. загружает `dist/` как artifact GitHub Pages;
4. публикует сайт через `actions/deploy-pages`.

В настройках репозитория должен быть выбран источник **Settings → Pages → Build and deployment →
GitHub Actions**. Для форка с другим именем репозитория ничего менять не нужно: `base_path`
определяется автоматически.

Актуальная публичная сборка: <https://tiractor.github.io/balance-forge-game/>.

## Архитектура

```text
.github/workflows/   CI и деплой GitHub Pages
android/             нативный проект Capacitor 9
docs/                GDD, LDD, LDD01, DECISIONS, ТЗ и скриншоты
public/              иконка PWA
resources/           иконка и заставки для Android
scripts/             калибровка, валидация уровней, генерация ассетов
src/
  domain/            чистое игровое ядро: бой, статистика, GA, оценка звёзд, PRNG, типы
  schemas/           Zod-схемы JSON уровней и прогресса
  data/              JSON 10 уровней, репозитории Dexie, экспорт данных
  workers/           Web Worker-симулятор и GA, типизированные клиенты
  ui/                React-экраны, компоненты, Zustand-состояние, стили
tests/
  unit/              боевая формула, пассивы, статистика, оценка звёзд, калибровка
  property/          fast-check-инварианты
  golden/            эталонные векторы и отчёт калибровки
  e2e/               Playwright-сценарии
```

Ключевые инженерные правила:

- `domain` не импортирует `ui`, `data` и `workers`;
- `ui` не обращается к воркерам напрямую — только через типизированный клиент;
- симуляции и GA не выполняются на главном потоке;
- в `domain` и `workers` нет `Math.random()`, только seeded PRNG;
- `winRate` внутри кода — доля `Fraction` (`0..1`), в проценты переводится только на границе
  отображения;
- параметры и условия звёзд уровней задаются JSON и проверяются Zod, а не хардкодятся в React.

Боевая формула:

```text
DEF_eff = DEF × (1 − PEN)
Damage  = max(1, floor(ATK × 100 / (100 + DEF_eff) × R))
```

Для уровней 1–6, 8–10 используется `R ~ U(0.9, 1.1)`, для уровня 7 — `R ~ U(0.75, 1.25)`.
Случайные числа воспроизводятся по ключу
`(seed, levelId, scenarioId, simIndex, unitId, attackIndex)`: FNV-1a 32-bit → `mulberry32`.
Одинаковые параметры и seed дают побитово одинаковый результат.

## Калибровка и golden-тесты

`scripts/calibrate.py` — офлайн-инструмент, не входящий в рантайм. Он:

1. повторяет боевое ядро на Python/NumPy для сверки с TypeScript;
2. проверяет достижимость 1/2/3 звёзд и пересчитывает эталоны `minCost`, `jReference`,
   `costReference`;
3. обновляет `tests/golden/level-*.json`, `tests/golden/passives.json`,
   `tests/golden/calibration-report.json` и поле `references` в JSON уровней.

```bash
python -m pip install numpy
pnpm calibrate
pnpm test:golden
```

Запускайте калибровку только при осознанном изменении симулятора или чисел уровней и ревьюйте
получившийся diff.

## Android и Capacitor

В репозитории есть исходники Android-проекта и отдельный web-режим для Capacitor:

```bash
pnpm build:capacitor
pnpm cap:sync
pnpm cap:open:android
```

В режиме `capacitor` используется относительный `base: "./"`, результат пишется в `dist-capacitor/`,
service worker и PWA-регистрация отключены. Для сборки APK/AAB нужны Android Studio и установленный
Android SDK; CI проверяет только веб-часть.

Иконки и заставки для Android можно перегенерировать из `public/icon.svg`:

```bash
node scripts/generate-android-assets.mjs
pnpm exec capacitor-assets generate --android
```

## Приватность и офлайн-режим

- Сервера, аккаунтов, рекламы и реальных платежей нет.
- Прогресс, история экспериментов и аналитика хранятся локально в IndexedDB; настройки — в
  `localStorage`.
- Аналитика локальная (FIFO до 5000 событий), не отправляется по сети.
- В production-сборке PWA service worker кэширует ресурсы приложения; после первой загрузки игра
  доступна офлайн.
- Очистка данных сайта в браузере удаляет локальный прогресс; для переноса используйте экспорт/импорт
  в настройках.

## Документация

- [`docs/GDD.md`](docs/GDD.md) — концепция игры, аудитория, механики, интерфейс и монетизация.
- [`docs/LDD.md`](docs/LDD.md) — актуальные правила симуляции, уровни и критерии v0.3.
- [`docs/LDD01.md`](docs/LDD01.md) — исходная спецификация уровней v0.1 (архив).
- [`docs/DECISIONS.md`](docs/DECISIONS.md) — принятые решения, калибровка и отступления от LDD.
- [`docs/Update.md`](docs/Update.md) — техническое задание на развитие v0.3.
- [`AGENTS.md`](AGENTS.md) — инженерные соглашения и правила для участников и AI-агентов.

## Известные ограничения

- Интерфейс игры локализован только на русский язык.
- Реальных платежей нет: уровни 4–10 открываются демо-кнопкой, а Reviewer mode в настройках открывает
  всю кампанию.
- Отмена расчёта в воркере не прерывает текущую синхронную задачу: результат отбрасывается после её
  завершения и не засчитывается.
- E2E-тесты требуют установленного Chromium; без него браузерные сценарии не выполняются.
- Калибровка требует Python 3 и NumPy; Android-сборка — Android Studio/SDK.
- Иконка PWA поставляется в SVG; для некоторых платформ может потребоваться растровая иконка
  большего размера.

## Лицензия

Явная лицензия не добавлена; код опубликован в открытом доступе для ознакомления. Если вы планируете
переиспользовать проект, сначала согласуйте условия с автором.
