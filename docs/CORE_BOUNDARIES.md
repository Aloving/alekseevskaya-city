# Границы ядра (`@city-map-core`) и план разделения v1 / v2

Документ фиксирует архитектурные границы внутри `alekseevskaya-city`, чтобы:
1. Спокойно довести **v1 (`alekseevskaya-city` — справочник для жителей станицы)** без преждевременного переусложнения.
2. Запустить **v2 (отдельный репозиторий песочницы `lemon-heroes` на карте)** с максимальным переиспользованием карты и UI-примитивов.
3. Позже безболезненно вынести общее ядро и карту станицы Алексеевской в переиспользуемые пакеты, когда оба продукта подтвердят «общее дно».

---

## 1. Трёхслойная структура и правило зависимостей

```text
  v1: alekseevskaya-city (дроверы, магазины, храм, маршрутки, травы)
  v2: lemon-heroes-map   (герои, гибридные пины, дневные маршруты, сессии + итоги)
                    │                         │
                    ▼                         ▼
        @map-pack-alekseevskaya       @city-map-core
      (география ст. Алексеевской)   (контракты, DI, примитивы)
                    │                         │
                    └────────────┬────────────┘
                                 ▼
              @lemon/globus-contracts / core / angular
```

### Жёсткое правило импортов
- **`src/app/core/` (`@city-map-core`)**:
  - **НИКОГДА** не импортирует ничего из `src/app/alexeyevskaya/`, `src/app/map-packs/` или `lemon-heroes`.
  - Может зависеть только от стандартного TypeScript, `@angular/core` (для DI-токена) и `@lemon/globus-contracts`.
- **`src/app/map-packs/alekseevskaya/` (`@map-pack-alekseevskaya`)**:
  - Поставляет `ALEXEYEVSKAYA_MAP_PACK: CityMapPack` и `provideAlexeyevskayaMapPack()`.
  - Инкапсулирует координаты центра, границы камеры (`maxBounds`, `initialZoom`), полигоны 3 228 зданий, ключевые ориентиры и зоны станицы.
- **`src/app/alexeyevskaya/` (`v1` приложение)**:
  - Импортирует общие примитивы и контракты через `@city-map-core`, а географию карты — через `CITY_MAP_PACK` (DI).

---

## 2. Что уже вынесено в границы ядра

| Слой | Путь | Назначение |
| --- | --- | --- |
| **Core Contracts** | `src/app/core/contracts/map-pack.contracts.ts` | `CityMapPack`, `CityMapCameraPreset`, `CoreBuildingFootprint`, `CoreLandmark`, `CoreZone` |
| **Core Contracts** | `src/app/core/contracts/callout.contracts.ts` | `CalloutTarget` (со строгим `entityKey`), `CalloutCardAnchor`, `ModalNavEntry` |
| **v2 Chronicle Contracts** | `src/app/core/contracts/story-chronicle.contracts.ts` | `ChroniclePin`, `DailyRouteStory`, `DailyRouteWaypoint`, `ActivitySession`, `SessionResultSummary`, `HeroSimulationProfile`, `AgentStoryCommand` |
| **Core Primitives** | `src/app/core/primitives/` | `fanOutMarkers`, `measureCachedTextWidth`, `sampleGeoPolyline`, `drawCalloutLeaderLine`, `resolveDetailCardAnchor`, `drawCartographicHaloLabel` |
| **Core DI** | `src/app/core/tokens/map-pack.token.ts` | `CITY_MAP_PACK`, `provideCityMapPack(...)` |
| **Map Pack Module** | `src/app/map-packs/alekseevskaya/index.ts` | `ALEXEYEVSKAYA_MAP_PACK`, `provideAlexeyevskayaMapPack()` |

---

## 3. Классификация существующих файлов `src/app/alexeyevskaya/`

### Кандидаты на перенос в `@city-map-core` при выделении отдельного репозитория
- `map/village-maplibre.component.ts` + `.html` (после вынесения v1-источников в плагин-слои)
- `map/village-maplibre-style.ts` (базовый стиль CARTO + 3D-экструзия из `CityMapPack.buildings`)
- `map/osm-tile-layer.ts` (LRU-кэш растровых тайлов для Canvas fallback)
- `weather/village-weather.service.ts` (уже читает координаты из `CITY_MAP_PACK`)
- `map/village-thread-panel.component.*` (универсальная вкладка треда: чат с аватарками, точки/карусель, фото, компактные статьи + будущий блок итогов)
- Базовый shell стилей из `src/styles-village.css` (сайдбар, модалка, тумблеры, компас, карточки)

### Остаётся в модуле географии `@map-pack-alekseevskaya`
- `data/alexeyevskaya-buildings.generated.ts` (3 228 OSM-зданий станицы)
- `data/alexeyevskaya-geometry.ts`
- `data/alexeyevskaya-data.ts` (центр, базовые зоны и ориентиры)
- `map/architectural-landmarks.ts` (СОШ и архитектурные силуэты)

### Остаётся строго в `alekseevskaya-city` (`v1`)
- `data/shops-catalog.ts` (30 магазинов и витрины)
- `data/building-directory.ts` (ЦРБ, суд, отдел образования, Храм Михаила Архангела + отрывной календарь)
- `data/minibus-schedule.ts` + `map/minibus-canvas-draw.ts`
- `data/fishing-spots.ts`, `data/archetypes-layers.ts`, `data/archetype-reactions.ts`, `data/archetype-threads.data.ts`
- `data/village-places.catalog.ts`, `data/village-bus.service.ts`, `map/village-newyear-card.component.*`

---

## 4. Ключевые сущности для v2 (`lemon-heroes` + AI-агенты)

Описаны в `src/app/core/contracts/story-chronicle.contracts.ts`:
1. **Гибридные пины (`ChroniclePin`)** — можно оставить в любой точке карты (`coords`), прикрепить заметку «Я здесь был», хештеги, входные данные для будущего визита (`revisitInputs`) и галерею (`gallery`), одновременно привязав к общему треду зоны/занятия (`threadId`).
2. **Свёртка дневных маршрутов (`DailyRouteStory`)** — вместо хранения дорогого сырого трека всех перемещений, пройденные за день пути сворачиваются в одну историю-маршрут (`path`), а на ключевых остановках (`waypoints`) прикрепляются мини-истории, галереи или движ.
3. **Сессия активности + результирующая часть (`ActivitySession` + `SessionResultSummary`)** — жизненный цикл `planned → gathering → active → completed`, роли участников, живой чат и структурированный итог (садок/метрики, выводы, изменение ресурсов героев вроде `inspiration`/`creativity`).
4. **Команды для соавторства человека и AI-агентов (`AgentStoryCommand`)** — готовый JSON-контракт под REST/MCP.
