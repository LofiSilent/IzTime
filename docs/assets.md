# Сторонние материалы и их лицензии

Конкурс требует указывать сторонние материалы и источники. Этот файл обновляется при каждом новом ресурсе.

| Ресурс | Автор | Источник | Лицензия | Где используется |
|---|---|---|---|---|
| Universal Base Characters [Standard] | Quaternius | https://quaternius.com/packs/universalbasecharacters.html (скачано с https://quaternius.itch.io/universal-base-characters) | CC0 1.0 (файл `License_Standard.txt` внутри архива) | Тела, глаза, причёски персонажей (`public/models/characters/*.glb`) |
| Universal Animation Library [Standard] | Quaternius | https://quaternius.com/packs/universalanimationlibrary.html (скачано с https://quaternius.itch.io/universal-animation-library) | CC0 1.0 (файл `License.txt` внутри архива) | Анимации ходьбы, бега, ожидания (`public/models/anim/UAL1_Standard.glb`) |
| Текстуры города | созданы в проекте (скрипт на numpy) | `tools/blender/build_otrar_city.py` | собственные | Материалы города |

Скачано 14 ноября 2026. Исходные архивы лежат в `assets-src/` (в git не добавляются).

## Что сделано в проекте поверх чужих материалов
- Одежда, шлемы, щиты, головные уборы персонажей созданы скриптом `tools/blender/build_characters.py`. Это художественная реконструкция, не исторически точный костюм.
- Город Отрара создан скриптом `tools/blender/build_otrar_city.py`. Облик не сверен с археологическими работами и помечается в интерфейсе как «Реконструкция».

## Правило
Новый ресурс добавляем только после проверки лицензии на странице автора. Если лицензия неясна, ресурс не используем.
| Фототекстуры (кирпич-сырец, штукатурка, сухая земля, булыжник, дерево) | Poly Haven: clay_block_wall, clay_plaster, damaged_plaster, dry_ground_01, raked_dirt, cobblestone_floor_01, medieval_wood, dark_wooden_planks | `public/textures/` | CC0 | Материалы города и степи (`src/pbr.js`) |
| Конь с анимациями (галоп, шаг, стойка) | Quaternius «White Horse» через poly.pizza | `public/models/animals/horse.glb` | CC0 | Всадники и кони (`src/cast.js`) |
| Небо для освещения (HDRI) | Poly Haven: kloofendal_48d_partly_cloudy_puresky (1k) | `public/env/` | CC0 | Отражённый свет сцены (`src/world.js`) |
