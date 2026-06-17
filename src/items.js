// Loot / weapon generation. Original sci-fi flavor, not Destiny IP — but the
// shape of the system (rarity tiers, power level, elemental matchups, one
// exotic perk per slot) is deliberately the same loop.

const RARITIES = [
  { key: 'common',    label: 'Common',    color: '#9aa3ad', weight: 100, statMult: 0.82, dropWeight: 100 },
  { key: 'uncommon',  label: 'Uncommon',   color: '#3ecf6b', weight: 60,  statMult: 0.93, dropWeight: 55 },
  { key: 'rare',      label: 'Rare',       color: '#3e9cff', weight: 30,  statMult: 1.05, dropWeight: 22 },
  { key: 'legendary', label: 'Legendary',  color: '#b259ff', weight: 10,  statMult: 1.22, dropWeight: 6 },
  { key: 'exotic',    label: 'Exotic',     color: '#f0c419', weight: 2,   statMult: 1.4,  dropWeight: 0.9 },
];

const ELEMENTS = [
  { key: 'kinetic', label: 'Kinetic', color: '#dfe8f5' },
  { key: 'fire',    label: 'Fire',    color: '#ff7a3b' },
  { key: 'frost',   label: 'Frost',   color: '#7af0ff' },
  { key: 'volt',    label: 'Volt',    color: '#d9a4ff' },
];

// archetype defines slot + base stats at rarity 'rare' (the 1.0 baseline)
const ARCHETYPES = [
  {
    key: 'auto_rifle', name: 'Auto Rifle', slot: 'kinetic', automatic: true, hitscan: true,
    base: { damage: 9, rpm: 360, magazine: 30, reserveMax: 210, reloadTime: 1.7, spread: 0.045, range: 520 },
  },
  {
    key: 'hand_cannon', name: 'Hand Cannon', slot: 'kinetic', automatic: false, hitscan: true,
    base: { damage: 38, rpm: 140, magazine: 8, reserveMax: 72, reloadTime: 1.3, spread: 0.012, range: 620 },
  },
  {
    key: 'smg', name: 'SMG', slot: 'energy', automatic: true, hitscan: true,
    base: { damage: 6, rpm: 620, magazine: 42, reserveMax: 280, reloadTime: 1.4, spread: 0.07, range: 360 },
  },
  {
    key: 'shotgun', name: 'Shotgun', slot: 'energy', automatic: false, hitscan: true,
    base: { damage: 14, pellets: 7, rpm: 80, magazine: 5, reserveMax: 40, reloadTime: 2.1, spread: 0.16, range: 220 },
  },
  {
    key: 'sniper', name: 'Sniper Rifle', slot: 'power', automatic: false, hitscan: true,
    base: { damage: 95, rpm: 48, magazine: 4, reserveMax: 24, reloadTime: 2.6, spread: 0.004, range: 1400, crit: 2.0 },
  },
  {
    key: 'rocket', name: 'Rocket Launcher', slot: 'power', automatic: false, hitscan: false,
    base: { damage: 130, rpm: 40, magazine: 1, reserveMax: 8, reloadTime: 2.4, spread: 0.02, range: 900, projectileSpeed: 620, aoeRadius: 95 },
  },
];

const PREFIXES = ['Howling', 'Silent', 'Iron', 'Ember', 'Frozen', 'Last', 'Broken', 'Crimson',
  'Hollow', 'Static', 'Forgotten', 'Bleak', 'Gilded', 'Wandering', 'Quiet', 'Burning'];
const NOUNS = ['Oath', 'Vow', 'Verdict', 'Echo', 'Reckoning', 'Cinder', 'Wraith', 'Tempest',
  'Requiem', 'Omen', 'Vigil', 'Litany', 'Cipher', 'Maw', 'Dirge', 'Halo'];

// fixed exotics: one per archetype, with a unique perk description used as a gameplay flag
const EXOTICS = {
  auto_rifle: { name: 'Last Word of Reentry', perk: 'lifesteal', perkDesc: 'Kills heal you for 8% max health.' },
  hand_cannon: { name: 'Coinflip', perk: 'execute', perkDesc: 'Precision kills on low-health targets always crit.' },
  smg: { name: 'Static Chorus', perk: 'chain_volt', perkDesc: 'Hits have a chance to arc to a nearby enemy.' },
  shotgun: { name: 'Doorbell', perk: 'knockback', perkDesc: 'Massively knocks back anything it hits.' },
  sniper: { name: 'Long Goodbye', perk: 'ammo_return', perkDesc: 'Precision kills return a round to the magazine.' },
  rocket: { name: 'Last Resort', perk: 'cluster', perkDesc: 'Explosions spawn 3 smaller cluster blasts.' },
};

function rarityRoll(forceRarity) {
  if (forceRarity) return RARITIES.find(r => r.key === forceRarity);
  return weightedChoice(RARITIES.map(r => ({ weight: r.dropWeight, rarity: r }))).rarity;
}

function rollItemName(archetype, rarity) {
  if (rarity.key === 'exotic') return EXOTICS[archetype.key].name;
  return `${choice(PREFIXES)} ${choice(NOUNS)}`;
}

let _itemSeq = 1;

function generateWeapon(powerLevel, opts = {}) {
  const archetype = opts.archetype || choice(ARCHETYPES);
  const rarity = opts.rarity ? RARITIES.find(r => r.key === opts.rarity) : rarityRoll();
  const element = archetype.slot === 'kinetic' ? ELEMENTS[0] : choice(ELEMENTS.slice(1));
  const mult = rarity.statMult;
  const b = archetype.base;

  const power = Math.max(1, Math.round(powerLevel + rand(-2, 2)));

  const stats = {
    damage: b.damage * mult,
    rpm: b.rpm * (1 + (mult - 1) * 0.3),
    magazine: Math.max(1, Math.round(b.magazine * (1 + (mult - 1) * 0.5))),
    reserveMax: Math.round(b.reserveMax * (1 + (mult - 1) * 0.4)),
    reloadTime: b.reloadTime / (1 + (mult - 1) * 0.4),
    spread: b.spread / (1 + (mult - 1) * 0.3),
    range: b.range,
    pellets: b.pellets || 1,
    crit: b.crit || 1.5,
    projectileSpeed: b.projectileSpeed,
    aoeRadius: b.aoeRadius,
  };
  stats.fireInterval = 60 / stats.rpm;

  const isExotic = rarity.key === 'exotic';
  const perk = isExotic ? EXOTICS[archetype.key].perk : null;
  const perkDesc = isExotic ? EXOTICS[archetype.key].perkDesc : null;

  return {
    id: _itemSeq++,
    kind: 'weapon',
    archetypeKey: archetype.key,
    archetypeName: archetype.name,
    slot: archetype.slot,
    automatic: archetype.automatic,
    hitscan: archetype.hitscan,
    name: rollItemName(archetype, rarity),
    rarity: rarity.key,
    rarityLabel: rarity.label,
    rarityColor: rarity.color,
    element: element.key,
    elementLabel: element.label,
    elementColor: element.color,
    power,
    stats,
    ammo: stats.magazine,
    reserve: stats.reserveMax,
    cooldown: 0,
    reloading: false,
    reloadT: 0,
    perk,
    perkDesc,
  };
}

function weaponDps(item) {
  const pellets = item.stats.pellets || 1;
  return item.stats.damage * pellets * item.stats.rpm / 60;
}
