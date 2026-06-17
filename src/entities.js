// ---------- Player ----------
class Player {
  constructor(x, y) {
    this.x = x; this.y = y;
    this.radius = 14;
    this.speed = 230;
    this.angle = 0;

    this.level = 1;
    this.xp = 0;
    this.xpToNext = 60;

    this.maxHealth = 100;
    this.health = 100;
    this.maxShield = 60;
    this.shield = 60;
    this.shieldRegenDelay = 2.4;
    this.shieldRegenT = 0;
    this.shieldRegenRate = 40; // per second

    this.dashCooldown = 0;
    this.dashCooldownMax = 3.2;
    this.dashing = 0;
    this.dashDir = { x: 1, y: 0 };
    this.invuln = 0;

    this.scrip = 0;
    this.kills = 0;

    this.equipped = { kinetic: null, energy: null, power: null };
    this.activeSlot = 'kinetic';
    this.vault = [];

    this.alive = true;
    this.hitFlash = 0;
  }

  get weapon() { return this.equipped[this.activeSlot]; }

  get powerLevel() {
    const items = Object.values(this.equipped).filter(Boolean);
    if (!items.length) return 0;
    return Math.round(items.reduce((s, i) => s + i.power, 0) / items.length);
  }

  cycleSlot(dir) {
    const order = ['kinetic', 'energy', 'power'];
    let i = order.indexOf(this.activeSlot);
    for (let n = 0; n < order.length; n++) {
      i = (i + dir + order.length) % order.length;
      if (this.equipped[order[i]]) { this.activeSlot = order[i]; return; }
    }
  }

  setSlot(slotIndex) {
    const order = ['kinetic', 'energy', 'power'];
    const key = order[slotIndex];
    if (key && this.equipped[key]) this.activeSlot = key;
  }

  addXp(amount) {
    this.xp += amount;
    const leveled = [];
    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level++;
      this.xpToNext = Math.round(this.xpToNext * 1.18 + 20);
      this.maxHealth += 8;
      this.health = this.maxHealth;
      leveled.push(this.level);
    }
    return leveled;
  }

  takeDamage(amount) {
    if (this.invuln > 0) return 0;
    this.hitFlash = 0.18;
    this.shieldRegenT = this.shieldRegenDelay;
    let remaining = amount;
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, remaining);
      this.shield -= absorbed;
      remaining -= absorbed;
    }
    if (remaining > 0) this.health -= remaining;
    if (this.health <= 0) { this.health = 0; this.alive = false; }
    return amount;
  }

  heal(amount) { this.health = Math.min(this.maxHealth, this.health + amount); }

  update(dt, input, world) {
    if (!this.alive) return;

    if (this.dashCooldown > 0) this.dashCooldown -= dt;
    if (this.invuln > 0) this.invuln -= dt;
    if (this.hitFlash > 0) this.hitFlash -= dt;

    let mx = 0, my = 0;
    if (input.isDown('KeyW') || input.isDown('ArrowUp')) my -= 1;
    if (input.isDown('KeyS') || input.isDown('ArrowDown')) my += 1;
    if (input.isDown('KeyA') || input.isDown('ArrowLeft')) mx -= 1;
    if (input.isDown('KeyD') || input.isDown('ArrowRight')) mx += 1;
    const moving = mx !== 0 || my !== 0;
    if (moving) {
      const len = Math.hypot(mx, my);
      mx /= len; my /= len;
    }

    if (this.dashing > 0) {
      this.dashing -= dt;
      this.x += this.dashDir.x * 620 * dt;
      this.y += this.dashDir.y * 620 * dt;
    } else {
      if (moving) {
        this.x += mx * this.speed * dt;
        this.y += my * this.speed * dt;
      }
      if (input.wasPressed('Space') && this.dashCooldown <= 0) {
        this.dashing = 0.14;
        this.dashCooldown = this.dashCooldownMax;
        this.invuln = 0.22;
        const dx = moving ? mx : Math.cos(this.angle);
        const dy = moving ? my : Math.sin(this.angle);
        this.dashDir = { x: dx, y: dy };
      }
    }

    this.x = clamp(this.x, world.minX + this.radius, world.maxX - this.radius);
    this.y = clamp(this.y, world.minY + this.radius, world.maxY - this.radius);

    // shield regen
    if (this.shieldRegenT > 0) this.shieldRegenT -= dt;
    else if (this.shield < this.maxShield) this.shield = Math.min(this.maxShield, this.shield + this.shieldRegenRate * dt);
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);
    ctx.fillStyle = this.hitFlash > 0 ? '#ff5555' : '#7af0ff';
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-12, 10);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-12, -10);
    ctx.closePath();
    ctx.fill();
    if (this.invuln > 0) {
      ctx.strokeStyle = 'rgba(122,240,255,0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// ---------- Enemy types ----------
const ENEMY_TYPES = {
  stalker: { label: 'Stalker', color: '#ff5d5d', radius: 13, speed: 175, baseHealth: 32, contactDamage: 9, behavior: 'melee', xp: 10, scrip: 4 },
  skirmisher: { label: 'Skirmisher', color: '#ffb23b', radius: 14, speed: 120, baseHealth: 46, contactDamage: 4, behavior: 'ranged', xp: 16, scrip: 7, fireInterval: 1.1, projDamage: 7, range: 420 },
  brute: { label: 'Brute', color: '#b259ff', radius: 20, speed: 80, baseHealth: 130, contactDamage: 16, behavior: 'brute', xp: 28, scrip: 14, fireInterval: 1.6, projDamage: 14, range: 200 },
  warden: { label: 'Warden', color: '#f0c419', radius: 30, speed: 95, baseHealth: 620, contactDamage: 24, behavior: 'boss', xp: 160, scrip: 90, fireInterval: 0.9, projDamage: 12, range: 460 },
};

let _enemySeq = 1;
class Enemy {
  constructor(typeKey, x, y, power) {
    const t = ENEMY_TYPES[typeKey];
    this.id = _enemySeq++;
    this.type = typeKey;
    this.def = t;
    this.x = x; this.y = y;
    this.radius = t.radius;
    this.speed = t.speed;
    this.power = power;
    const scale = 1 + power * 0.16;
    this.maxHealth = t.baseHealth * scale;
    this.health = this.maxHealth;
    this.contactDamage = t.contactDamage * (1 + power * 0.07);
    this.angle = 0;
    this.fireT = rand(0, t.fireInterval || 1);
    this.hitFlash = 0;
    this.alive = true;
    this.telegraph = 0;
    this.knockX = 0; this.knockY = 0;
  }

  takeDamage(amount) {
    this.health -= amount;
    this.hitFlash = 0.12;
    if (this.health <= 0) { this.health = 0; this.alive = false; }
  }

  update(dt, player, projectiles, world) {
    if (!this.alive) return;
    if (this.hitFlash > 0) this.hitFlash -= dt;

    const d = dist(this.x, this.y, player.x, player.y);
    this.angle = angleTo(this.x, this.y, player.x, player.y);

    const t = this.def;
    let desired = 0;
    if (t.behavior === 'melee') desired = 0;
    else if (t.behavior === 'ranged') desired = t.range * 0.55;
    else if (t.behavior === 'brute') desired = t.range * 0.5;
    else if (t.behavior === 'boss') desired = t.range * 0.45;

    let mvx = 0, mvy = 0;
    if (d > desired + 20) { mvx = Math.cos(this.angle); mvy = Math.sin(this.angle); }
    else if (d < desired - 20 && t.behavior !== 'melee') { mvx = -Math.cos(this.angle); mvy = -Math.sin(this.angle); }

    this.x += mvx * this.speed * dt + this.knockX * dt;
    this.y += mvy * this.speed * dt + this.knockY * dt;
    this.knockX *= 0.85; this.knockY *= 0.85;

    this.x = clamp(this.x, world.minX + this.radius, world.maxX - this.radius);
    this.y = clamp(this.y, world.minY + this.radius, world.maxY - this.radius);

    if (t.behavior !== 'melee' && t.fireInterval) {
      this.fireT -= dt;
      if (this.fireT <= 0 && d <= t.range) {
        this.fireT = t.fireInterval * rand(0.85, 1.2);
        const spread = rand(-0.05, 0.05);
        projectiles.push(new Projectile(
          this.x, this.y, this.angle + spread, 520, t.projDamage, 'enemy', t.range, null
        ));
      }
    }
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.fillStyle = this.hitFlash > 0 ? '#ffffff' : this.def.color;
    ctx.beginPath();
    ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // facing nub
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    ctx.arc(Math.cos(this.angle) * this.radius * 0.6, Math.sin(this.angle) * this.radius * 0.6, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // health bar
    const w = this.radius * 2.2;
    const pct = this.health / this.maxHealth;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(this.x - w / 2, this.y - this.radius - 12, w, 5);
    ctx.fillStyle = this.def.behavior === 'boss' ? '#f0c419' : (this.def.behavior === 'brute' ? '#b259ff' : '#ff5d5d');
    ctx.fillRect(this.x - w / 2, this.y - this.radius - 12, w * pct, 5);
  }
}

// ---------- Projectile ----------
let _projSeq = 1;
class Projectile {
  constructor(x, y, angle, speed, damage, faction, maxRange, opts) {
    this.id = _projSeq++;
    this.x = x; this.y = y;
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.damage = damage;
    this.faction = faction; // 'player' | 'enemy'
    this.traveled = 0;
    this.maxRange = maxRange;
    this.alive = true;
    this.radius = faction === 'player' ? 3 : 4;
    this.opts = opts || {}; // { crit, isCrit, aoeRadius, color, perk }
  }

  update(dt) {
    const step = Math.hypot(this.vx, this.vy) * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.traveled += step;
    if (this.traveled >= this.maxRange) this.alive = false;
  }

  draw(ctx) {
    ctx.save();
    ctx.fillStyle = this.opts.color || (this.faction === 'player' ? '#fff7c2' : '#ff6464');
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// ---------- Pickup ----------
let _pickupSeq = 1;
class Pickup {
  constructor(x, y, kind, payload) {
    this.id = _pickupSeq++;
    this.x = x; this.y = y;
    this.kind = kind; // 'weapon' | 'scrip'
    this.payload = payload;
    this.bornT = 0;
    this.collected = false;
    this.vx = rand(-60, 60); this.vy = rand(-60, 60);
  }

  update(dt) {
    this.bornT += dt;
    const damp = Math.max(0, 1 - dt * 6);
    this.vx *= damp; this.vy *= damp;
    this.x += this.vx * dt; this.y += this.vy * dt;
  }

  draw(ctx) {
    const bob = Math.sin(this.bornT * 4) * 3;
    ctx.save();
    ctx.translate(this.x, this.y + bob);
    ctx.rotate(Math.PI / 4);
    const color = this.kind === 'weapon' ? this.payload.rarityColor : '#f0c419';
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    const s = this.kind === 'weapon' ? 9 : 6;
    ctx.fillRect(-s, -s, s * 2, s * 2);
    ctx.restore();
  }
}

// ---------- Floating damage numbers ----------
let _dmgSeq = 1;
class DamageNumber {
  constructor(x, y, text, color) {
    this.id = _dmgSeq++;
    this.x = x; this.y = y;
    this.text = text;
    this.color = color || '#fff';
    this.t = 0;
    this.life = 0.7;
    this.alive = true;
  }
  update(dt) {
    this.t += dt;
    this.y -= 38 * dt;
    if (this.t >= this.life) this.alive = false;
  }
  draw(ctx) {
    ctx.save();
    ctx.globalAlpha = clamp(1 - this.t / this.life, 0, 1);
    ctx.fillStyle = this.color;
    ctx.font = 'bold 14px Segoe UI';
    ctx.textAlign = 'center';
    ctx.fillText(this.text, this.x, this.y);
    ctx.restore();
  }
}
