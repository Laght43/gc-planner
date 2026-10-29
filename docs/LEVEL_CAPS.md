# Максимальні рівні

Перевірено 2026-10-27. У каталозі записаний остаточний можливий максимум, а не рання межа до відкриття Old Statue.

| Максимум | Базові юніти |
| --- | --- |
| 10 000 | White Mage (Pure Wizard), Necromancer, Military Band F/M, Priest, Smith, Orc Band, Defender, Alchemist, Chrono, Stone |
| 99 | Mirror, Shield Castle, Gold Castle, Stone Castle Base, Fire Castle Base, Lightning Castle Base, Frozen Castle Base |
| 21 | Tree, Trophy |

Старі межі support heroes 21 (Defender — 99) підвищуються через Old Statue. У каталозі для цих 11 героїв `currencyId: crystals` позначає пізню прокачку; початкова купівля та ранні рівні за золото не є окремими валютними етапами моделі. Умови відкриття Old Statue автоматично не перевіряються.

**Не всі частини замку мають cap 99.** Cannon, Minigun, Poison, Lightning, Ballista та Frozen Castle (верхні атакувальні частини), а також Poison Castle Base можуть прокачуватися вище. Для них немає вигаданого обмеження 99.

## Поведінка інтерфейсу

«Оновити прогрес» не показує юніта після досягнення його налаштованого максимуму, включно з рядком promotion. Рівень 9 999 героя з cap 10 000 залишається видимим. Приховування не видаляє фактичні рівні, гілки, спорядження чи історію. Для коригування рівня/гілки використовуйте редагування через картку юніта.

Стара локальна конфігурація отримує відсутні caps при запуску, відновленні JSON та синхронізації вкладок. Старі caps support heroes 21/99 підвищуються до 10 000. Інші власні caps адміністратора не змінюються. Значення вище налаштованої межі відхиляються валідатором; некоректні дані не обрізаються мовчки. Каталоги історичних snapshots залишаються історичними.

## Джерела

- [Grow Castle Wiki — Heroes](https://grow-castle.fandom.com/wiki/Heroes): перелік 11 героїв із 10k with Old Statue; решта героїв не отримують цей cap.
- [Обговорення кристальної прокачки, жовтень 2026](https://www.reddit.com/r/GrowCastle/comments/1x5nqyd/max_10k_level_how_to_level_up_using_gems_thor/): перелік героїв, які прокачуються кристалами після Old Statue.
- [Old Statue та кінцевий максимум 10 000, серпень 2026](https://www.reddit.com/r/GrowCastle/comments/1vnq25m/does_this_level_up_the_hero/).
- [Grow Castle Wiki — Castle](https://grow-castle.fandom.com/wiki/Castle) та [RU таблиця частин/основ](https://grow-castle.fandom.com/ru/wiki/Части_замка): Shield/Gold Castle, чотири основи з cap 99, відмінність Poison Castle Base.
- [Mirror cap 99, грудень 2025](https://www.reddit.com/r/GrowCastle/comments/1pmmnqp/about_mirror/).
- [Перелік caps Tree/Trophy 21 та Mirror/захистів 99](https://www.reddit.com/r/GrowCastle/comments/1b0njiz): використано лише для Tree/Trophy та підтвердження 99; старі hero caps у цій публікації замінено новішими даними Old Statue.
