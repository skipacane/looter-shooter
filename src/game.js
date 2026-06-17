function rarityIndex(key) { return RARITIES.findIndex(r => r.key === key); }

function rollWeaponForEnemy(enemy, powerLevel) {
  let minIdx = 0;
  if (enemy.type === 'brute') minIdx = rarityIndex('uncommon');
  if (enemy.type === 'warden') minIdx = rarityIndex('rare');
  let rarity = rarityRoll();
  if (rarityIndex(rarity.key) < minIdx) {
    const subset = RARITIES.slice(minIdx).map(r => ({ weight: r.dropWeight, rarity: r }));
    rarity = weightedChoice(subset).rarity;
  }
  return generateWeapon(powerLevel, { rarity: rarity.key });
}

function pushOutOfRect(e, rect) {
  const closestX = clamp(e.x, rect.x, rect.x + rect.w);
  const closestY = clamp(e.y, rect.y, rect.y + rect.h);
  const dx = e.x - closestX, dy = e.y - closestY;
  const d = Math.hypot(dx, dy);
  if (d > 0 && d < e.radius) {
    const pen = e.radius - d;
    e.x += (dx / d) * pen;
    e.y += (dy / d) * pen;
  }
}

function raycastNearestEnemy(x, y, angle, maxRange, enemies) {
  const dirX = Math.cos(angle), dirY = Math.sin(angle);
  let best = null, bestT = Infinity;
  for (const en of enemies) {
    if (!en.alive) continue;
    const toX = en.x - x, toY = en.y - y;
    const t = toX * dirX + toY * dirY;
    if (t < 0 || t > maxRange) continue;
    const closeX = x + dirX * t, closeY = y + dirY * t;
    const perpDist = dist(closeX, closeY, en.x, en.y);
    if (perpDist <= en.radius && t < bestT) {
      bestT = t;
      best = { enemy: en, hitX: closeX, hitY: closeY, dist: t };
    }
  }
  return best;
}

function computePowerMult(attackerPower, defenderPower) {
  return 1 + clamp((attackerPower - defenderPower) * 0.025, -0.6, 0.6);
}

class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.input = new Input(canvas);
    this.ui = new UI(this);

    this.world = { minX: 0, minY: 0, maxX: 2400, maxY: 1600 };
    this.obstacles = [];

    this.running = false;
    this.paused = false;

    this.player = null;
    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.damageNumbers = [];
    this.tracers = [];
    this.explosions = [];

    this.waves = new WaveDirector(this.world);
    this.camera = { x: 0, y: 0, shake: 0 };
  }

  generateObstacles() {
    this.obstacles = [];
    const w = this.world;
    const cx = (w.minX + w.maxX) / 2, cy = (w.minY + w.maxY) / 2;
    for (let i = 0; i < 14; i++) {
      const rw = rand(60, 160), rh = rand(60, 160);
      const x = rand(w.minX + 80, w.maxX - 80 - rw);
      const y = rand(w.minY + 80, w.maxY - 80 - rh);
      if (dist(x + rw / 2, y + rh / 2, cx, cy) < 260) continue;
      this.obstacles.push({ x, y, w: rw, h: rh });
    }
  }

  start() {
    this.ui.hideStart();
    this.ui.hideGameOver();
    this.ui.el.hud.classList.remove('hidden');
    this.ui.closeInventory();
    this.paused = false;

    const w = this.world;
    this.player = new Player((w.minX + w.maxX) / 2, (w.minY + w.maxY) / 2);
    const starter = generateWeapon(2, { archetype: ARCHETYPES[0], rarity: 'common' });
    this.player.equipped.kinetic = starter;

    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.damageNumbers = [];
    this.tracers = [];
    this.explosions = [];
    this.generateObstacles();

    this.waves = new WaveDirector(this.world);
    this.waves.timer = 2.2;

    this.running = true;
    this._lastWaveShown = 0;
  }

  toggleInventory(open) {
    this.paused = open;
    if (open) this.ui.openInventory();
    else this.ui.closeInventory();
  }

  equipFromVault(item) {
    const p = this.player;
    const prev = p.equipped[item.slot];
    p.equipped[item.slot] = item;
    p.vault = p.vault.filter(i => i.id !== item.id);
    if (prev) p.vault.push(prev);
    if (!p.equipped[p.activeSlot]) p.activeSlot = item.slot;
  }

  addPickupToInventory(item) {
    const p = this.player;
    if (!p.equipped[item.slot]) {
      p.equipped[item.slot] = item;
      if (!p.weapon) p.activeSlot = item.slot;
    } else {
      p.vault.push(item);
      if (p.vault.length > 16) p.vault.shift();
    }
  }

  onEnemyKilled(enemy, weapon) {
    const p = this.player;
    p.kills++;
    const leveled = p.addXp(enemy.def.xp);
    if (leveled.length) this.ui.toast(`LEVEL UP — ${leveled[leveled.length - 1]}`, '#f0c419');

    if (weapon && weapon.perk === 'lifesteal') p.heal(p.maxHealth * 0.08);

    this.spawnDropsForEnemy(enemy);
  }

  spawnDropsForEnemy(enemy) {
    const p = this.player;
    const def = enemy.def;
    const chanceTable = { stalker: 0.12, skirmisher: 0.18, brute: 0.35, warden: 1.0 };
    let rolls = [chanceTable[enemy.type] || 0.15];
    if (enemy.type === 'warden') rolls.push(0.6);

    for (const chance of rolls) {
      if (Math.random() < chance) {
        const weapon = rollWeaponForEnemy(enemy, this.waves.powerLevel);
        const ox = enemy.x + rand(-20, 20), oy = enemy.y + rand(-20, 20);
        this.pickups.push(new Pickup(ox, oy, 'weapon', weapon));
      }
    }
    if (Math.random() < 0.8) {
      const amount = Math.round(def.scrip * rand(0.8, 1.3));
      this.pickups.push(new Pickup(enemy.x + rand(-15, 15), enemy.y + rand(-15, 15), 'scrip', { amount }));
    }
  }

  resolveEnemyHit(enemy, weapon, baseDamage, isCrit, atX, atY) {
    const mult = computePowerMult(weapon ? (weapon.power) : this.waves.powerLevel, enemy.power);
    let dmg = baseDamage * mult;
    if (weapon && weapon.perk === 'execute' && enemy.health / enemy.maxHealth <= 0.2) isCrit = true;
    enemy.takeDamage(dmg);
    this.damageNumbers.push(new DamageNumber(atX, atY, Math.round(dmg).toString(), isCrit ? '#f0c419' : '#fff'));

    if (weapon && weapon.perk === 'knockback') {
      const a = angleTo(this.player.x, this.player.y, enemy.x, enemy.y);
      enemy.knockX += Math.cos(a) * 900;
      enemy.knockY += Math.sin(a) * 900;
    }
    if (weapon && weapon.perk === 'chain_volt' && Math.random() < 0.25) {
      const other = this.enemies.find(e => e.alive && e.id !== enemy.id && dist(e.x, e.y, enemy.x, enemy.y) < 150);
      if (other) {
        const chainDmg = baseDamage * mult * 0.4;
        other.takeDamage(chainDmg);
        this.damageNumbers.push(new DamageNumber(other.x, other.y - 10, Math.round(chainDmg).toString(), '#d9a4ff'));
        if (!other.alive) this.onEnemyKilled(other, weapon);
      }
    }
    if (!enemy.alive) {
      if (weapon && weapon.perk === 'ammo_return' && isCrit) weapon.ammo = Math.min(weapon.stats.magazine, weapon.ammo + 1);
      this.onEnemyKilled(enemy, weapon);
    }
  }

  fireWeapon(weapon) {
    if (!weapon || weapon.reloading) return;
    if (weapon.cooldown > 0) return;
    if (weapon.ammo <= 0) {
      if (weapon.reserve > 0) this.startReload(weapon);
      return;
    }
    weapon.ammo--;
    weapon.cooldown = weapon.stats.fireInterval;

    const p = this.player;
    const pellets = weapon.stats.pellets || 1;
    const critChance = 0.16;
    const critMult = weapon.stats.crit || 1.5;

    if (weapon.hitscan) {
      for (let i = 0; i < pellets; i++) {
        const a = p.angle + rand(-weapon.stats.spread, weapon.stats.spread);
        const hit = raycastNearestEnemy(p.x, p.y, a, weapon.stats.range, this.enemies);
        const endX = hit ? hit.hitX : p.x + Math.cos(a) * weapon.stats.range;
        const endY = hit ? hit.hitY : p.y + Math.sin(a) * weapon.stats.range;
        this.tracers.push({ x1: p.x, y1: p.y, x2: endX, y2: endY, t: 0, life: 0.06, color: weapon.elementColor });
        if (hit) {
          const isCrit = Math.random() < critChance;
          const dmg = weapon.stats.damage * (isCrit ? critMult : 1);
          this.resolveEnemyHit(hit.enemy, weapon, dmg, isCrit, hit.hitX, hit.hitY);
        }
      }
    } else {
      const a = p.angle + rand(-weapon.stats.spread, weapon.stats.spread);
      this.projectiles.push(new Projectile(p.x, p.y, a, weapon.stats.projectileSpeed, weapon.stats.damage, 'player', weapon.stats.range, {
        aoeRadius: weapon.stats.aoeRadius, color: '#ffb23b', weapon,
      }));
      this.camera.shake = Math.max(this.camera.shake, 6);
    }
  }

  startReload(weapon) {
    if (weapon.reloading || weapon.ammo >= weapon.stats.magazine || weapon.reserve <= 0) return;
    weapon.reloading = true;
    weapon.reloadT = weapon.stats.reloadTime;
  }

  explodeProjectile(proj) {
    this.explosions.push({ x: proj.x, y: proj.y, r: 6, maxR: proj.opts.aoeRadius, t: 0, life: 0.35 });
    const weapon = proj.opts.weapon;
    for (const en of this.enemies) {
      if (!en.alive) continue;
      const d = dist(proj.x, proj.y, en.x, en.y);
      if (d <= proj.opts.aoeRadius) {
        const falloff = 1 - d / proj.opts.aoeRadius * 0.6;
        const dmg = proj.damage * falloff;
        this.resolveEnemyHit(en, weapon, dmg, false, en.x, en.y - 14);
      }
    }
    if (weapon && weapon.perk === 'cluster') {
      for (let i = 0; i < 3; i++) {
        const ox = proj.x + rand(-70, 70), oy = proj.y + rand(-70, 70);
        this.explosions.push({ x: ox, y: oy, r: 4, maxR: proj.opts.aoeRadius * 0.55, t: 0, life: 0.3 });
        for (const en of this.enemies) {
          if (!en.alive) continue;
          const d = dist(ox, oy, en.x, en.y);
          if (d <= proj.opts.aoeRadius * 0.55) {
            this.resolveEnemyHit(en, weapon, proj.damage * 0.35, false, en.x, en.y - 14);
          }
        }
      }
    }
  }

  update(dt) {
    if (!this.running) return;

    if (this.input.wasPressed('KeyI')) this.toggleInventory(!this.paused);
    if (this.input.wasPressed('Escape') && this.paused) this.toggleInventory(false);

    if (this.paused) { this.input.endFrame(); return; }

    const p = this.player;
    if (!p.alive) { this.gameOver(); this.input.endFrame(); return; }

    const worldMouseX = this.input.mouse.x + this.camera.x - this.canvas.width / 2;
    const worldMouseY = this.input.mouse.y + this.camera.y - this.canvas.height / 2;
    p.angle = angleTo(p.x, p.y, worldMouseX, worldMouseY);

    p.update(dt, this.input, this.world);
    for (const ob of this.obstacles) pushOutOfRect(p, ob);

    if (this.input.wasPressed('Digit1')) p.setSlot(0);
    if (this.input.wasPressed('Digit2')) p.setSlot(1);
    if (this.input.wasPressed('Digit3')) p.setSlot(2);

    const w = p.weapon;
    if (w) {
      if (w.cooldown > 0) w.cooldown -= dt;
      if (w.reloading) {
        w.reloadT -= dt;
        if (w.reloadT <= 0) {
          w.reloading = false;
          const need = w.stats.magazine - w.ammo;
          const take = Math.min(need, w.reserve);
          w.ammo += take; w.reserve -= take;
        }
      } else if (w.ammo <= 0 && w.reserve > 0) {
        this.startReload(w);
      }
      if (this.input.wasPressed('KeyR')) this.startReload(w);

      const wantsFire = w.automatic ? this.input.mouse.down : this.input.mouse.justDown;
      if (wantsFire) this.fireWeapon(w);
    }

    // enemies
    for (const en of this.enemies) {
      if (!en.alive) continue;
      en.update(dt, p, this.projectiles, this.world);
      for (const ob of this.obstacles) pushOutOfRect(en, ob);
      const d = dist(en.x, en.y, p.x, p.y);
      if (d < en.radius + p.radius && en.def.behavior !== 'ranged') {
        p.takeDamage(en.contactDamage * computePowerMult(en.power, p.powerLevel) * dt * 2.2);
      }
    }
    this.enemies = this.enemies.filter(e => e.alive);

    // projectiles
    for (const proj of this.projectiles) {
      proj.update(dt);
      if (proj.faction === 'enemy') {
        if (dist(proj.x, proj.y, p.x, p.y) < p.radius + proj.radius) {
          const srcPower = (proj.opts && proj.opts.sourcePower) || this.waves.powerLevel;
          p.takeDamage(proj.damage * computePowerMult(srcPower, p.powerLevel));
          proj.alive = false;
        }
      } else if (proj.faction === 'player' && !proj.opts.exploded) {
        for (const en of this.enemies) {
          if (!en.alive) continue;
          if (dist(proj.x, proj.y, en.x, en.y) < en.radius + proj.radius) {
            proj.opts.exploded = true;
            this.explodeProjectile(proj);
            proj.alive = false;
            break;
          }
        }
        if (proj.alive && proj.traveled >= proj.maxRange) {
          proj.opts.exploded = true;
          this.explodeProjectile(proj);
        }
      }
    }
    this.projectiles = this.projectiles.filter(pr => pr.alive);

    // pickups: magnet + collect
    for (const pu of this.pickups) {
      if (pu.collected) continue;
      const d = dist(pu.x, pu.y, p.x, p.y);
      if (d < 160) {
        const pull = 320 * (1 - d / 160);
        const a = angleTo(pu.x, pu.y, p.x, p.y);
        pu.vx += Math.cos(a) * pull * dt;
        pu.vy += Math.sin(a) * pull * dt;
      }
      pu.update(dt);
      if (d < 30) {
        pu.collected = true;
        if (pu.kind === 'weapon') {
          this.addPickupToInventory(pu.payload);
          this.ui.toast(`${pu.payload.rarityLabel} ${pu.payload.archetypeName} — ${pu.payload.name}`, pu.payload.rarityColor);
        } else {
          p.scrip += pu.payload.amount;
        }
      }
    }
    this.pickups = this.pickups.filter(pu => !pu.collected);

    for (const dn of this.damageNumbers) dn.update(dt);
    this.damageNumbers = this.damageNumbers.filter(dn => dn.alive);

    for (const tr of this.tracers) tr.t += dt;
    this.tracers = this.tracers.filter(tr => tr.t < tr.life);

    for (const ex of this.explosions) ex.t += dt;
    this.explosions = this.explosions.filter(ex => ex.t < ex.life);

    if (this.camera.shake > 0) this.camera.shake = Math.max(0, this.camera.shake - dt * 30);

    this.waves.update(dt, this.enemies, null);
    if (this.waves.wave !== this._lastWaveShown && this.waves.state === 'active') {
      this._lastWaveShown = this.waves.wave;
      const isBoss = this.waves.wave % 5 === 0;
      this.ui.flashWaveBanner(isBoss ? `WAVE ${this.waves.wave} — WARDEN INCOMING` : `WAVE ${this.waves.wave}`);
      if (this.waves.wave > 1) {
        p.health = p.maxHealth; p.shield = p.maxShield;
        for (const slot of Object.values(p.equipped)) if (slot) slot.reserve = slot.stats.reserveMax;
      }
    }

    this.camera.x = clamp(p.x, this.world.minX, this.world.maxX);
    this.camera.y = clamp(p.y, this.world.minY, this.world.maxY);

    this.ui.update(dt);
    this.input.endFrame();
  }

  gameOver() {
    this.running = false;
    this.ui.el.hud.classList.add('hidden');
    this.ui.showGameOver({ power: this.player.powerLevel, wave: this.waves.wave, kills: this.player.kills, scrip: this.player.scrip });
  }

  render() {
    const ctx = this.ctx;
    const cw = this.canvas.width, ch = this.canvas.height;
    ctx.fillStyle = '#0a0d14';
    ctx.fillRect(0, 0, cw, ch);
    if (!this.player) return;

    const shakeX = (Math.random() - 0.5) * this.camera.shake;
    const shakeY = (Math.random() - 0.5) * this.camera.shake;
    ctx.save();
    ctx.translate(Math.round(cw / 2 - this.camera.x + shakeX), Math.round(ch / 2 - this.camera.y + shakeY));

    this.drawGrid(ctx);

    ctx.strokeStyle = 'rgba(122,240,255,0.25)';
    ctx.lineWidth = 3;
    ctx.strokeRect(this.world.minX, this.world.minY, this.world.maxX - this.world.minX, this.world.maxY - this.world.minY);

    ctx.fillStyle = '#1a2030';
    for (const ob of this.obstacles) {
      ctx.fillRect(ob.x, ob.y, ob.w, ob.h);
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.strokeRect(ob.x, ob.y, ob.w, ob.h);
    }

    for (const pu of this.pickups) pu.draw(ctx);
    for (const en of this.enemies) en.draw(ctx);

    for (const tr of this.tracers) {
      ctx.save();
      ctx.globalAlpha = clamp(1 - tr.t / tr.life, 0, 1);
      ctx.strokeStyle = tr.color || '#fff7c2';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tr.x1, tr.y1);
      ctx.lineTo(tr.x2, tr.y2);
      ctx.stroke();
      ctx.restore();
    }

    for (const proj of this.projectiles) proj.draw(ctx);

    for (const ex of this.explosions) {
      const pct = ex.t / ex.life;
      ctx.save();
      ctx.globalAlpha = clamp(1 - pct, 0, 1);
      ctx.strokeStyle = '#ffb23b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(ex.x, ex.y, lerp(ex.r, ex.maxR, pct), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    this.player.draw(ctx);
    for (const dn of this.damageNumbers) dn.draw(ctx);

    ctx.restore();
  }

  drawGrid(ctx) {
    const spacing = 80;
    const cw = this.canvas.width, ch = this.canvas.height;
    const startX = Math.floor((this.camera.x - cw / 2) / spacing) * spacing;
    const startY = Math.floor((this.camera.y - ch / 2) / spacing) * spacing;
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = startX; x < this.camera.x + cw / 2 + spacing; x += spacing) {
      ctx.moveTo(x, this.camera.y - ch / 2 - spacing);
      ctx.lineTo(x, this.camera.y + ch / 2 + spacing);
    }
    for (let y = startY; y < this.camera.y + ch / 2 + spacing; y += spacing) {
      ctx.moveTo(this.camera.x - cw / 2 - spacing, y);
      ctx.lineTo(this.camera.x + cw / 2 + spacing, y);
    }
    ctx.stroke();
  }
}
