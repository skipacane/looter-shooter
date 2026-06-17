class WaveDirector {
  constructor(world) {
    this.world = world;
    this.wave = 0;
    this.state = 'intermission'; // 'intermission' | 'active'
    this.timer = 3;
    this.pendingSpawns = [];
    this.spawnTimer = 0;
  }

  composition(wave) {
    const isBoss = wave % 5 === 0;
    const n = Math.min(4 + Math.floor(wave * 0.8), 16);
    const list = [];
    for (let i = 0; i < n; i++) {
      const r = Math.random();
      if (wave < 3) list.push(r < 0.7 ? 'stalker' : 'skirmisher');
      else if (wave < 6) list.push(r < 0.45 ? 'stalker' : r < 0.8 ? 'skirmisher' : 'brute');
      else list.push(r < 0.35 ? 'stalker' : r < 0.7 ? 'skirmisher' : 'brute');
    }
    if (isBoss) list.push('warden');
    return list;
  }

  spawnPoint() {
    const w = this.world;
    const side = randInt(0, 3);
    const margin = 40;
    if (side === 0) return { x: rand(w.minX + margin, w.maxX - margin), y: w.minY + margin };
    if (side === 1) return { x: rand(w.minX + margin, w.maxX - margin), y: w.maxY - margin };
    if (side === 2) return { x: w.minX + margin, y: rand(w.minY + margin, w.maxY - margin) };
    return { x: w.maxX - margin, y: rand(w.minY + margin, w.maxY - margin) };
  }

  startWave() {
    this.wave++;
    this.state = 'active';
    this.pendingSpawns = this.composition(this.wave).map(type => ({ type }));
    this.spawnTimer = 0;
  }

  get powerLevel() { return Math.max(1, Math.round(2 + this.wave * 1.4)); }

  update(dt, enemies, onSpawn) {
    if (this.state === 'intermission') {
      this.timer -= dt;
      if (this.timer <= 0) this.startWave();
      return;
    }
    if (this.pendingSpawns.length) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = rand(0.35, 0.75);
        const spawn = this.pendingSpawns.shift();
        const p = this.spawnPoint();
        const e = new Enemy(spawn.type, p.x, p.y, this.powerLevel);
        enemies.push(e);
        if (onSpawn) onSpawn(e);
      }
    } else if (enemies.every(e => !e.alive)) {
      this.state = 'intermission';
      this.timer = 5;
    }
  }
}
