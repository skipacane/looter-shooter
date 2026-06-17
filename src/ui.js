class UI {
  constructor(game) {
    this.game = game;
    this.el = {
      hud: document.getElementById('hud'),
      shieldFill: document.getElementById('shield-fill'),
      healthFill: document.getElementById('health-fill'),
      xpFill: document.getElementById('xp-fill'),
      levelLabel: document.getElementById('level-label'),
      dashIndicator: document.getElementById('dash-indicator'),
      weaponName: document.getElementById('weapon-name'),
      weaponElement: document.getElementById('weapon-element'),
      ammoCounter: document.getElementById('ammo-counter'),
      powerLevel: document.getElementById('power-level'),
      waveCounter: document.getElementById('wave-counter'),
      killCounter: document.getElementById('kill-counter'),
      scripCounter: document.getElementById('scrip-counter'),
      waveBanner: document.getElementById('wave-banner'),
      toastContainer: document.getElementById('toast-container'),
      inventoryScreen: document.getElementById('inventory-screen'),
      equipSlots: document.getElementById('equip-slots'),
      vaultGrid: document.getElementById('vault-grid'),
      itemDetail: document.getElementById('item-detail'),
      startScreen: document.getElementById('start-screen'),
      gameoverScreen: document.getElementById('gameover-screen'),
      gameoverStats: document.getElementById('gameover-stats'),
    };
    this._lastWave = 0;
    this._bannerT = 0;

    document.getElementById('start-button').addEventListener('click', () => this.game.start());
    document.getElementById('restart-button').addEventListener('click', () => this.game.start());
    document.getElementById('close-inventory').addEventListener('click', () => this.game.toggleInventory(false));
  }

  showStart() { this.el.startScreen.classList.remove('hidden'); }
  hideStart() { this.el.startScreen.classList.add('hidden'); }
  showGameOver(stats) {
    this.el.gameoverStats.innerHTML =
      `Power Level reached: <b style="color:#f0c419">${stats.power}</b><br>` +
      `Waves survived: <b>${stats.wave}</b><br>` +
      `Kills: <b>${stats.kills}</b><br>` +
      `Scrip collected: <b>${fmtNum(stats.scrip)}</b>`;
    this.el.gameoverScreen.classList.remove('hidden');
  }
  hideGameOver() { this.el.gameoverScreen.classList.add('hidden'); }

  toast(text, color) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.style.borderLeftColor = color || '#9aa3ad';
    t.textContent = text;
    this.el.toastContainer.appendChild(t);
    setTimeout(() => t.remove(), 3100);
  }

  flashWaveBanner(text) {
    this.el.waveBanner.textContent = text;
    this.el.waveBanner.classList.add('show');
    this._bannerT = 2.2;
  }

  update(dt) {
    const p = this.game.player;
    if (!p) return;

    this.el.shieldFill.style.width = `${(p.shield / p.maxShield) * 100}%`;
    this.el.healthFill.style.width = `${(p.health / p.maxHealth) * 100}%`;
    this.el.xpFill.style.width = `${(p.xp / p.xpToNext) * 100}%`;
    this.el.levelLabel.textContent = `LVL ${p.level}`;

    if (p.dashCooldown <= 0) this.el.dashIndicator.classList.add('ready');
    else this.el.dashIndicator.classList.remove('ready');

    const w = p.weapon;
    if (w) {
      this.el.weaponName.textContent = w.name;
      this.el.weaponName.style.color = w.rarityColor;
      this.el.weaponElement.textContent = w.elementLabel;
      this.el.weaponElement.style.background = w.elementColor + '33';
      this.el.weaponElement.style.color = w.elementColor;
      this.el.ammoCounter.textContent = w.reloading ? 'RELOADING' : `${w.ammo} / ${w.reserve}`;
    } else {
      this.el.weaponName.textContent = 'NO WEAPON';
      this.el.weaponName.style.color = '#9aa3ad';
      this.el.weaponElement.textContent = '';
      this.el.ammoCounter.textContent = '— / —';
    }

    this.el.powerLevel.textContent = p.powerLevel;
    this.el.waveCounter.textContent = this.game.waves.wave;
    this.el.killCounter.textContent = p.kills;
    this.el.scripCounter.textContent = fmtNum(p.scrip);

    if (this._bannerT > 0) {
      this._bannerT -= dt;
      if (this._bannerT <= 0) this.el.waveBanner.classList.remove('show');
    }
  }

  // ---------- Inventory ----------
  openInventory() {
    this.render();
    this.el.inventoryScreen.classList.remove('hidden');
  }
  closeInventory() { this.el.inventoryScreen.classList.add('hidden'); }

  render() {
    const p = this.game.player;
    const slots = ['kinetic', 'energy', 'power'];
    this.el.equipSlots.innerHTML = '';
    slots.forEach(slotKey => {
      const item = p.equipped[slotKey];
      const card = document.createElement('div');
      card.className = 'item-card' + (item ? ' equipped' : ' empty');
      card.style.flex = '1';
      if (item) {
        card.style.borderColor = item.rarityColor;
        card.innerHTML = `<div class="slot-label">${slotKey.toUpperCase()}</div>
          <div class="item-name" style="color:${item.rarityColor}">${item.name}</div>
          <div class="item-power">PWR ${item.power}</div>
          <div style="font-size:11px;color:#7d8896">${item.archetypeName} · ${item.elementLabel}</div>`;
        card.addEventListener('click', () => this.showDetail(item, true));
      } else {
        card.textContent = `${slotKey.toUpperCase()} — empty`;
      }
      this.el.equipSlots.appendChild(card);
    });

    this.el.vaultGrid.innerHTML = '';
    if (!p.vault.length) {
      const empty = document.createElement('div');
      empty.style.color = '#3a4250';
      empty.style.fontSize = '13px';
      empty.textContent = 'No spare weapons. Loot more.';
      this.el.vaultGrid.appendChild(empty);
    }
    p.vault.forEach(item => {
      const card = document.createElement('div');
      card.className = 'item-card';
      card.style.borderColor = item.rarityColor;
      card.innerHTML = `<div class="slot-label">${item.slot.toUpperCase()}</div>
        <div class="item-name" style="color:${item.rarityColor}">${item.name}</div>
        <div class="item-power">PWR ${item.power}</div>
        <div style="font-size:11px;color:#7d8896">${item.archetypeName} · ${item.elementLabel}</div>`;
      card.addEventListener('click', () => this.showDetail(item, false));
      this.el.vaultGrid.appendChild(card);
    });
  }

  showDetail(item, isEquipped) {
    if (!isEquipped) {
      this.game.equipFromVault(item);
      this.render();
    }
    const dps = weaponDps(item).toFixed(0);
    let html = `${item.rarityLabel} ${item.archetypeName} — ${item.elementLabel}\n` +
      `Power ${item.power}  ·  DPS ~${dps}\n` +
      `DMG ${item.stats.damage.toFixed(0)}   RPM ${item.stats.rpm.toFixed(0)}   MAG ${item.stats.magazine}\n` +
      `Reload ${item.stats.reloadTime.toFixed(1)}s   Reserve ${item.stats.reserveMax}`;
    if (item.perkDesc) html += `\n\nEXOTIC PERK: ${item.perkDesc}`;
    html += `\n\n[Equipped]`;
    this.el.itemDetail.textContent = html;
  }
}
