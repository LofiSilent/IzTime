# Сторонние материалы и их лицензии

Конкурс требует указывать сторонние материалы и источники. Этот файл обновляется при каждом новом ресурсе.

| Ресурс | Автор | Источник | Лицензия | Где используется |
|---|---|---|---|---|
| Universal Base Characters [Standard] | Quaternius | https://quaternius.com/packs/universalbasecharacters.html (скачано с https://quaternius.itch.io/universal-base-characters) | CC0 1.0 (файл `License_Standard.txt` внутри архива) | Прежние модели персонажей; одна оставлена как источник анимаций (`public/models/anim/ual_source.glb`) |
| Universal Animation Library [Standard] | Quaternius | https://quaternius.com/packs/universalanimationlibrary.html (скачано с https://quaternius.itch.io/universal-animation-library) | CC0 1.0 (файл `License.txt` внутри архива) | Анимации ходьбы, бега, ожидания (`public/models/anim/UAL1_Standard.glb`) |
| Текстуры города | созданы в проекте (скрипт на numpy) | `tools/blender/build_otrar_city.py` | собственные | Материалы города |

Скачано 14 ноября 2026. Исходные архивы лежат в `assets-src/` (в git не добавляются).

## Что сделано в проекте поверх чужих материалов
- Одежда, шлемы, щиты, головные уборы персонажей созданы скриптом `tools/blender/build_characters.py`. Это художественная реконструкция, не исторически точный костюм.
- Город Отрара создан скриптом `tools/blender/build_otrar_city.py`. Облик не сверен с археологическими работами и помечается в интерфейсе как «Реконструкция».

## Правило
Новый ресурс добавляем только после проверки лицензии на странице автора. Если лицензия неясна, ресурс не используем.
| Фототекстуры (кирпич-сырец, штукатурка, сухая земля, булыжник, дерево) | Poly Haven: clay_block_wall, clay_plaster, damaged_plaster, dry_ground_01, raked_dirt, cobblestone_floor_01, medieval_wood, dark_wooden_planks | `public/textures/` | CC0 | Материалы города и степи (`src/pbr.js`) |
| Конь с анимациями (галоп, шаг, стойка) | Quaternius «White Horse» через poly.pizza | `public/models/animals/horse.glb` | CC0 | Запасная модель (сейчас не используется) |
| Реалистичный конь (28 анимаций: шаг, рысь, галоп, стойки) | «Horse» — Henry S, Sketchfab: https://sketchfab.com/3d-models/horse-a6f860e43e364619bccb174a1ac7d0c9 | `public/models/animals/horse_real.glb` | CC BY 4.0 (автор указан в панели «Что означают метки» плеера) | Всадники и кони (`src/cast.js`). Убраны современное седло и подковы, текстуры уменьшены до 2K (`tools/glb_slim.py`) |
| Реалистичный верблюд в попоне (шаг, две стойки) | «Camel» — eb78, Sketchfab: https://sketchfab.com/3d-models/camel-99af7daa5baf450ea7b809937937e6d5 | `public/models/animals/camel.glb` | CC BY 4.0 (автор указан в панели «Что означают метки» плеера) | Караван (`src/cast.js`). Одногорбый — допущение: в караванах Хорезма и Мавераннахра ходили и одногорбые верблюды, и их гибриды с двугорбыми (нары); в степях чаще встречались двугорбые. Свободной анимированной модели двугорбого не нашлось (проверено 19.11.2026). Текстуры уменьшены до 2K |
| Фототекстуры кирпича, сырца, штукатурки, дерева | Poly Haven: yellow_brick, slumped_mortar_brick, patterned_clay_plaster, wood_planks_grey, rough_wood | `public/textures/` | CC0 | Ворота, стены, дома, мост (`src/pbr.js`) |
| Фототекстуры глиняной обмазки и пыльной глины | ambientCG: Clay009, Ground026 (https://ambientcg.com, скачано 20.11.2026, 2K, уменьшено до 1K) | `public/textures/clay_saman`, `dusty_clay_ground` | CC0 | Стены и дома из сырца, плато холма и дворы (`src/pbr.js`) |
| Боевые анимации: блок, серии ударов саблей, щит, отбрасывание, подъём на метр, бросок | Quaternius, Universal Animation Library 2 [Standard] (https://quaternius.itch.io/universal-animation-library-2, скачано 20.11.2026) | `public/models/anim/UAL2_Standard.glb` (без модели манекена) | CC0 1.0 (файл `License.txt` внутри архива) | Схватки и штурм (`src/cast.js`) |
| Небо для освещения (HDRI) | Poly Haven: kloofendal_48d_partly_cloudy_puresky (1k) | `public/env/` | CC0 | Отражённый свет сцены (`src/world.js`) |
| Тела людей, кожа, глаза, брови, причёски (система MakeHuman) | MakeHuman (makehuman_system), дополнение MPFB 2.0 для Blender | http://www.makehumancommunity.org (пакеты `makehuman_system_assets_cc0`, `skins01_cc0`) | CC0 | Гайр-хан, горожане и воины (`tools/blender/build_gayir.py`, `tools/blender/build_folk.py` → `public/models/characters/*.glb`) |
| Халат «Kimono» (основа кафтанов и халатов), бороды и усы | Mindfront; RehmanPolanski; WDG — сообщество MakeHuman | http://www.makehumancommunity.org (пакеты `dress01`, `bodyparts05`) | CC0 (по описанию пакетов) | Крой и ткань переделаны в проекте: узкие рукава, длина, своя текстура (`tools/textures/kaftan_tex.py`, `tools/textures/folk_tex.py`) |
| Звуки сцены: рынок, толпа, сабли, удары, крик, лук и стрелы, кони, шаги, костёр, барабан (24 нарезки из 21 записи, номера — в `tools/audio/cut_sfx.py`) | BigSoundBank (Joseph Sardin и др.), https://bigsoundbank.com, скачано 20.11.2026 | `public/audio/sfx/*.m4a` | CC0 1.0 (указано на странице каждой записи) | Звук по месту и событиям (`src/sfx.js`); гул рынка и толпы — без разборчивых слов (наложение и фильтр) |
| Голоса боя: гул схватки, два боевых клича, тревога на стенах (4 звука) | Сгенерированы ElevenLabs Sound Effects 21.11.2026 (бесплатный тариф — некоммерческое использование, как и озвучка рассказчика); запросы «без разборчивых слов, без музыки» | `public/audio/sfx/battle.m4a`, `warcry1.m4a`, `warcry2.m4a`, `alarm.m4a` | Условия ElevenLabs | Гул — пока рядом идёт схватка; кличи — у несущихся в атаку монголов; тревога — у защитников на стенах, когда монголы рядом (`src/cast.js`, soundGroups) |
