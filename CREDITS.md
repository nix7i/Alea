# Credits and licence notes

The same list is shown in the game under Settings > Credits.

| Used for | Source | Licence status |
|---|---|---|
| Music | Balatro Mod OST by **Cardsauce** (Main, Shop, Celestial, Arcana, Boss) | **Unclear.** Likely needs the creator's permission to redistribute. |
| Sound effects | **Kenney**: Casino Audio, Interface Sounds, Impact Sounds (kenney.nl) | CC0, free to use and redistribute. |
| Sound effects | **JDSherbert**: Pixel Explosions SFX Pack (free version) | Credit required. A licence file was missing when it was downloaded, so check the pack's page. |
| Sound effects | **Sound Effects Pack 2**: coins, power-ups, teleports, blips, 1-ups | **No licence stated** in the download. |
| Icons | **Kenney**: Board Game Icons and UI Pack | CC0. |
| Backdrop pictures | **Eder Muniz**: Free Trippy Animated Backgrounds | **Unclear**, check the page you got it from. |
| Effects | **PVFX Foundry** (CC0) and **Brackeys** VFX Bundle | CC0 / free to use. |
| Profile pictures | **Craftpix**: Free Pixel Art Monster Portrait Icons, Free Fantasy Character Avatar Icons | Craftpix free licence (not verified here). Generally fine to use in a game, not to resell the art on its own. |
| Profile pictures | **Loregret**: Pixel-Art Portrait Pack (loregret.itch.io) | CC0. |

## Before you make this repository public

Putting files in a **public** repo redistributes them to everyone. The rows marked *Unclear* or *No licence stated* (the Balatro mod music, Sound Effects Pack 2, the Eder Muniz backdrops, and JDSherbert's missing licence file) may not allow that. Safer options:

1. Keep the repository **private** (GitHub Pages can still serve a private repo on paid plans, or use Render), or
2. Ask the creators for permission, or swap those files for CC0 ones, or
3. Add those folders to `.gitignore` and keep them only on your machine / server.

## Dice skins and chests (Shop)
Source packs the user supplied; check each licence before making the repo public. Anything marked "no licence file" should be confirmed with the author.
- Pixel Dice Pack by Outer Cloud Studio (CC0): Pixel Red/Blue/Ink/Bone/Sun/Moss/Plum, Honeycomb.
- Cute Dice by DANI MACCARI (free incl. commercial with attribution; assets may NOT be redistributed standalone, so keep the repo private or ship only inside the game): Cloud, Blossom and their Numerals skins.
- Snoblin Pixel Dice FREE (Slate), Dice_1 top dice (Frostbite), "dice" folder sheets (Snowdrift, Suits, Porcelain, Candy, Jelly, Prism), DiceSprites1 (glossy sets, Chrome, Obsidian, Orbs, Starlight, Bonecaller, Lens, Numerals), Animated Chests (all chest art): no licence file was included.
- BW Die Set by ODDBLOT was supplied but is not used.
Regenerate the skin strips with `python3 tools/make_skins.py <folder with the unzipped packs>`.
