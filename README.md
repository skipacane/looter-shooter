# VOIDREACH

A browser looter shooter inspired by Destiny — top-down twin-stick combat, rarity-tiered weapon drops, Power Level progression, exotic perks, and wave-based survival.

## Run it

No build step. Either:

- Double-click `index.html` to open it directly in your browser, or
- Serve it locally: `powershell -ExecutionPolicy Bypass -File serve.ps1` then open `http://127.0.0.1:8731/`

## Controls

- `WASD` — move
- Mouse — aim / hold left click to fire
- `R` — reload
- `1` / `2` / `3` — swap Kinetic / Energy / Power weapon
- `Space` — dash (brief invulnerability)
- `I` — open inventory (equip loot from your vault)

## Systems

- **Rarity tiers**: Common → Uncommon → Rare → Legendary → Exotic, each with stat multipliers and drop weights (`src/items.js`)
- **Weapon archetypes**: Auto Rifle, Hand Cannon, SMG, Shotgun, Sniper Rifle, Rocket Launcher, each with an elemental type and a unique Exotic perk
- **Power Level**: your equipped gear's average Power vs. enemy Power scales damage dealt/taken in both directions
- **Enemies**: Stalker (melee rusher), Skirmisher (ranged), Brute (tanky burst), Warden (boss, every 5th wave)
- **Loot loop**: kills drop weapons and Scrip; pickups auto-magnet to the player; vault holds spares for the inventory screen

## Project structure

```
index.html       entry markup + HUD/inventory/screens
style.css
src/
  utils.js       math/random helpers
  input.js       keyboard + mouse state
  items.js       rarity/archetype/loot generation
  entities.js    Player, Enemy, Projectile, Pickup, damage numbers
  waves.js       spawn director / wave progression
  ui.js          HUD + inventory DOM rendering
  game.js        core update/render loop, collisions, combat resolution
  main.js        bootstraps the game and the animation loop
```
