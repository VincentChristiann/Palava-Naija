# Recovered game source

`game.deobfuscated.js` is the main game script from `index.html` (the ~2 MB obfuscated `<script>`), run through [webcrack](https://github.com/j4k0xb/webcrack). The `_0x…` string-table lookups are resolved, so strings and data are readable. The original comments, file layout and most local variable names (`_0x…`) are gone and can't be recovered.

Not included: the Three.js bundle (a library) and the HTML/CSS, which are not obfuscated.

## Where things are (line numbers in `game.deobfuscated.js`)

| What | Lines |
|---|---|
| Tuning constants (lanes, gravity, speed, spawn) | 40+ |
| Runners (code, home state, stats, perk, ult, look) | 124–5209 |
| Journey routes per runner / journey reasons | 5212–5585 |
| Districts (zones) per state | 5587+ |
| States (Lagos, PH, Abuja, Kano, Enugu: transport, signage, police) | 9049–12056 |
| Obstacle types / spawn patterns | 15330, 16833 |
| Firebase / save / sync state | 13083+ |
| Screens and UI controller | 18992+ |
| Achievements (badges) | 28080+ |
| Money: ads, Paystack, shop | 39053+ |
| State Wars | 43650+ |

Regenerate: extract the largest `<script>` from `index.html`, then `npx webcrack game.js -o out`.
