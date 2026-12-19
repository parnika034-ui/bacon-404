document.addEventListener('DOMContentLoaded', () => {
  const byId = id => document.getElementById(id);
  const CUR = String.fromCharCode(36);

  // State
  let selectedFighter = 'KAIRO-404';
  let audioOn = true;
  let volume = 0.55;
  let crtOn = true;
  let starSpeed = 'Cruise';
  let inGame = false;
  let isPaused = false;
  let timeLeft = 3600;
  let cash = 0;

  // Web Audio Synth
  let audioCtx = null;
  function playTone(freq, dur = 0.08, type = 'triangle', gainVal = 0.12) {
    if (!audioOn) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      g.gain.setValueAtTime(gainVal * volume, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      osc.connect(g);
      g.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + dur);
    } catch (e) {}
  }

  // Fighter Card Selection on Title Screen
  const fighterCards = document.querySelectorAll('[data-fighter], .fighter-card, .equip-card');
  function selectFighter(name) {
    selectedFighter = name.toUpperCase().includes('VEX') ? 'VEX-01' : 'KAIRO-404';
    playTone(selectedFighter === 'KAIRO-404' ? 520 : 420, 0.1);
    fighterCards.forEach(c => {
      const isMatch = c.textContent.toUpperCase().includes(selectedFighter);
      c.classList.toggle('active', isMatch);
      c.style.borderColor = isMatch ? '#f59e0b' : 'rgba(255,255,255,0.12)';
      c.style.boxShadow = isMatch ? '0 0 20px rgba(245,158,11,0.35)' : 'none';
    });
    const hudName = document.querySelector('#top-header .fighter-name, #header-fighter-name');
    const hudWeapon = document.querySelector('#top-header .fighter-weapon, #header-fighter-weapon');
    const hudImg = document.querySelector('#top-header img');
    if (hudName) hudName.textContent = selectedFighter;
    if (hudWeapon) hudWeapon.textContent = selectedFighter === 'KAIRO-404' ? 'Cyan Plasma Katana' : 'Singularity Core Orb';
    if (hudImg) hudImg.src = selectedFighter === 'KAIRO-404' ? 'assets/bacon_portrait.png' : 'assets/guest_sprite.jpg';
    const activeLabel = byId('active-player-label') || document.querySelector('.active-player-text');
    if (activeLabel) activeLabel.textContent = 'Click either fighter to equip · Active Player: ' + selectedFighter;
  }

  fighterCards.forEach(card => {
    card.style.cursor = 'pointer';
    card.addEventListener('click', () => selectFighter(card.textContent));
  });

  // Top Right Controls & Modals
  const cruiseBtn = byId('btn-cruise') || document.querySelector('.cruise-btn');
  if (cruiseBtn) {
    cruiseBtn.addEventListener('click', () => {
      starSpeed = starSpeed === 'Cruise' ? 'Hyper' : starSpeed === 'Hyper' ? 'Still' : 'Cruise';
      cruiseBtn.textContent = '✨ ' + starSpeed;
      playTone(600, 0.06);
    });
  }

  const audioBtn = byId('btn-audio') || document.querySelector('.audio-btn');
  if (audioBtn) {
    audioBtn.addEventListener('click', () => {
      audioOn = !audioOn;
      audioBtn.textContent = audioOn ? '🔊' : '🔇';
      if (audioOn) playTone(660, 0.08);
    });
  }

   function openModal(id) {
    const m = byId(id);
    if (m) {
      m.style.setProperty('display', 'flex', 'important');
      m.style.setProperty('z-index', '9999', 'important');
      m.classList.remove('hidden');
      playTone(480, 0.07);
    }
  }
  function closeModal(id) {
    const m = byId(id);
    if (m) {
      m.style.setProperty('display', 'none', 'important');
      playTone(340, 0.06);
    }
  }

  document.querySelectorAll('button').forEach(btn => {
    const txt = btn.textContent.toLowerCase();
    if (btn.id === 'btn-settings' || txt.includes('setting')) {
      btn.addEventListener('click', e => { e.stopPropagation(); openModal('modal-settings'); });
    }
    if (btn.id === 'btn-rules' || txt.includes('rule') || txt.includes('regulation')) {
      btn.addEventListener('click', e => { e.stopPropagation(); openModal('modal-rules'); });
    }
  });

  document.querySelectorAll('[data-close], .close-btn, .modal-close, .modal button').forEach(b => {
    b.addEventListener('click', () => {
      closeModal('modal-settings');
      closeModal('modal-rules');
    });
  });


  const scanToggle = byId('toggle-crt') || byId('btn-crt');
  const scanOverlay = byId('scanlines') || document.querySelector('.scanlines');
  if (scanToggle) {
    scanToggle.addEventListener('click', () => {
      crtOn = !crtOn;
      scanToggle.textContent = crtOn ? 'Enabled' : 'Disabled';
      if (scanOverlay) scanOverlay.style.display = crtOn ? 'block' : 'none';
      playTone(540, 0.06);
    });
  }

  // Load Sprites Safely (NO getImageData)
  const kairoImg = new Image(); kairoImg.src = 'assets/bacon_sprite.jpg';
  const vexImg = new Image(); vexImg.src = 'assets/guest_sprite.jpg';

  // Canvas & Level 1 Engine
  const screenTitle = byId('screen-title');
  const topHeader = byId('top-header');
  const screenArena = byId('screen-arena');
  const canvas = byId('arena-canvas') || byId('game-canvas');
  const ctx = canvas ? canvas.getContext('2d') : null;

  let W = window.innerWidth;
  let H = window.innerHeight;
  let shutterTimer = 0;
  let bannerTimer = 0;
  let camX = 0;
  let shake = 0;
  let difficulty = 1.0;
  let shopOpen = false;

  // 45-Second Gravity Cycle Timer
  let gravCycleTimer = 0;
  const GRAV_CYCLE_PERIOD = 45.0;
  let lastWarningBeep = -1;
  const SLOW_MAX_TIME = 6.0;
  const SLOW_COOLDOWN_MAX = 5.0;
  let slowTimer = SLOW_MAX_TIME;
  let slowCooldown = 0;
  let slowActive = false;

  // Player Physics State
  const player = {
    x: 140, y: 300, w: 38, h: 74,
    vx: 0, vy: 0,
    facing: 1,
    gravityDir: 1,
    grounded: false,
    coyote: 0,
    jumpBuffer: 0,
    stridePhase: 0,
    dashTimer: 0,
    dashCooldown: 0,
    atkTimer: 0,
    weaponSlot: 1,
    railgunUnlocked: false,
    vortexUnlocked: false,
    hp: 100, maxHp: 100,
    mem: 100,
    checkpointX: 140, checkpointY: 300, checkpointGrav: 1,
    ghosts: []
  };

  let platforms = [];
  let movingPlats = [];
  let holoBridges = [];
  let hazards = [];
  let gravNodes = [];
  let checkpoints = [];
  let shopStations = [];
  let dataShards = [];
  let drones = [];
  let projectiles = [];
  let enemyShots = [];
  let particles = [];
  let floatTexts = [];
  let bgMonoliths = [];
  let boss = null;
  let levelCleared = false;

  function exitToMenu() {
    inGame = false;
    isPaused = false;
    shopOpen = false;
    if (screenArena) screenArena.style.setProperty('display', 'none', 'important');
    if (canvas) canvas.style.setProperty('display', 'none', 'important');
    if (screenTitle) screenTitle.removeAttribute('style');
    if (topHeader) topHeader.removeAttribute('style');
    playTone(300, 0.08);
  }

  const keys = {};
  window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (inGame && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    if (!inGame) return;

    // Pause Toggle ([ESC] or [P])
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (shopOpen) {
        shopOpen = false;
      } else {
        isPaused = !isPaused;
        playTone(isPaused ? 360 : 580, 0.08);
      }
      return;
    }

    if (isPaused) return;

    if (e.code === 'KeyE') {
      const nearShop = shopStations.some(s => Math.abs((player.x + player.w / 2) - s.x) < 85 && Math.abs((player.y + player.h / 2) - s.y) < 95);
      if (nearShop) {
        shopOpen = !shopOpen;
        playTone(shopOpen ? 640 : 380, 0.08);
      } else if (shopOpen) {
        shopOpen = false;
      }
    }

    if (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') {
      if (!shopOpen) player.jumpBuffer = 0.14;
    }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (!shopOpen) triggerDash();
    }
    if (e.code === 'KeyJ') {
      if (!shopOpen) triggerAttack();
    }
    if (e.code === 'Digit1') {
      player.weaponSlot = 1;
      playTone(520, 0.06);
    }
    if (e.code === 'Digit2') {
      if (player.railgunUnlocked) {
        player.weaponSlot = 2;
        playTone(680, 0.08);
      } else if (cash >= 50) {
        cash -= 50;
        player.railgunUnlocked = true;
        player.weaponSlot = 2;
        playTone(840, 0.15);
        addFloatText('ORBIT RAILGUN UNLOCKED!', player.x, player.y - 24, '#facc15');
        spawnBurst(player.x + player.w / 2, player.y + player.h / 2, '#facc15', 18);
      } else {
        addFloatText('NEED ' + CUR + '50 SHARDS', player.x, player.y - 20, '#f43f5e');
      }
    }
    if (e.code === 'Digit3') {
      if (player.vortexUnlocked) {
        player.weaponSlot = 3;
        playTone(720, 0.08);
      } else if (cash >= 80) {
        cash -= 80;
        player.vortexUnlocked = true;
        player.weaponSlot = 3;
        playTone(900, 0.16);
        addFloatText('VOID VORTEX UNLOCKED!', player.x, player.y - 24, '#c084fc');
        spawnBurst(player.x + player.w / 2, player.y + player.h / 2, '#c084fc', 20);
      } else {
        addFloatText('NEED ' + CUR + '80 SHARDS', player.x, player.y - 20, '#f43f5e');
      }
    }
        if (e.code === 'KeyR' && levelCleared) loadCurrentLevel();
    if (e.code === 'KeyN' && levelCleared) {
      currentLevel = currentLevel < 3 ? currentLevel + 1 : 1;
      loadCurrentLevel();
    }

  });

  window.addEventListener('keyup', e => {
    keys[e.code] = false;
    if (inGame && !isPaused && (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp')) {
      if ((player.gravityDir === 1 && player.vy < -220) || (player.gravityDir === -1 && player.vy > 220)) {
        player.vy *= 0.58;
      }
    }
  });

  if (canvas) {
    canvas.addEventListener('mousedown', e => {
      if (!inGame) return;
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      // Top-right HUD Pause Button Click (W - 235, 16, 95, 34)
      if (mx >= W - 235 && mx <= W - 140 && my >= 16 && my <= 50) {
        isPaused = !isPaused;
        playTone(isPaused ? 360 : 580, 0.08);
        return;
      }
      // Top-right HUD Exit Button Click (W - 130, 16, 114, 34)
      if (mx >= W - 130 && mx <= W - 16 && my >= 16 && my <= 50) {
        exitToMenu();
        return;
      }

      // Pause Menu Buttons Click
     if (isPaused) {
        const pw = 264, px = W - pw - 16, py = 60;
        if (mx >= px + 18 && mx <= px + pw - 18 && my >= py + 48 && my <= py + 88) {
          isPaused = false; playTone(580, 0.08); return;
        }
        if (mx >= px + 18 && mx <= px + pw - 18 && my >= py + 98 && my <= py + 138) {
          isPaused = false; buildLevel1(); playTone(460, 0.1); return;
        }
        if (mx >= px + 18 && mx <= px + pw - 18 && my >= py + 148 && my <= py + 188) {
          exitToMenu(); return;
        }
        return;
      }

      // Weapon Shop Clicks
            if (shopOpen) {
        const boxW = 460, boxH = 250;
        const bx = W / 2 - boxW / 2, by = H / 2 - boxH / 2;
        if (mx < bx || mx > bx + boxW || my < by || my > by + boxH) {
          shopOpen = false;
          return;
        }
        if (mx >= bx + 20 && mx <= bx + boxW - 20) {
          if (my >= by + 62 && my <= by + 110) {
            player.weaponSlot = 1;
            playTone(520, 0.08);
          } else if (my >= by + 120 && my <= by + 168) {
            if (player.railgunUnlocked) {
              player.weaponSlot = 2;
              playTone(680, 0.08);
            } else if (cash >= 50) {
              cash -= 50;
              player.railgunUnlocked = true;
              player.weaponSlot = 2;
              playTone(840, 0.15);
              addFloatText('ORBIT RAILGUN UNLOCKED!', player.x, player.y - 24, '#facc15');
            } else {
              playTone(200, 0.12, 'sawtooth');
              addFloatText('NEED ' + CUR + '50 SHARDS!', player.x, player.y - 24, '#f43f5e');
            }
          } else if (my >= by + 178 && my <= by + 226) {
            if (player.vortexUnlocked) {
              player.weaponSlot = 3;
              playTone(720, 0.08);
            } else if (cash >= 80) {
              cash -= 80;
              player.vortexUnlocked = true;
              player.weaponSlot = 3;
              playTone(900, 0.16);
              addFloatText('VOID VORTEX UNLOCKED!', player.x, player.y - 24, '#c084fc');
            } else {
              playTone(200, 0.12, 'sawtooth');
              addFloatText('NEED ' + CUR + '80 SHARDS!', player.x, player.y - 24, '#f43f5e');
            }
          }
        }
        return;
      }

      triggerAttack();
    });
  }

  function addFloatText(text, x, y, color = '#38bdf8') {
    floatTexts.push({ text, x, y, life: 1.2, color });
  }

  function spawnBurst(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 80 + Math.random() * 180;
      particles.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life: 0.45, color, size: 3 + Math.random() * 3 });
    }
  }

  function triggerDash() {
    if (player.dashCooldown > 0 || player.dashTimer > 0) return;
    player.dashTimer = 0.16;
    player.dashCooldown = 0.65;
    player.vx = player.facing * 460;
    player.vy = 0;
    playTone(740, 0.1, 'sawtooth', 0.1);
    spawnBurst(player.x + player.w / 2, player.y + player.h / 2, selectedFighter === 'KAIRO-404' ? '#38bdf8' : '#f43f5e', 10);
  }

  function triggerAttack() {
    if (player.atkTimer > 0) return;

    if (player.weaponSlot === 3 && player.vortexUnlocked) {
      player.atkTimer = 0.45;
      playTone(300, 0.2, 'sawtooth', 0.15);
      projectiles.push({
        type: 'vortex',
        x: player.x + player.w / 2 + player.facing * 28,
        y: player.y + player.h * 0.42,
        vx: player.facing * 310,
        vy: 0,
        bounces: 2,
        life: 2.0
      });
      return;
    }

    if (player.weaponSlot === 2 && player.railgunUnlocked) {
      player.atkTimer = 0.35;
      player.vx -= player.facing * 150;
      playTone(880, 0.14, 'sawtooth', 0.15);
      projectiles.push({
        type: 'rail',
        x: player.x + player.w / 2 + player.facing * 26,
        y: player.y + player.h * 0.4,
        vx: player.facing * 820,
        vy: 0,
        bounces: 0,
        life: 0.9
      });
      return;
    }

    if (selectedFighter === 'KAIRO-404') {
      player.atkTimer = 0.25;
      player.vx += player.facing * 105;
      playTone(620, 0.09, 'sawtooth', 0.12);
      const reach = 105;
      const hx = player.facing === 1 ? player.x + player.w : player.x - reach;
      drones.forEach(d => {
        if (d.hp > 0 && d.x < hx + reach && d.x + d.w > hx && Math.abs(d.y - player.y) < 90) {
          d.hp -= 35;
          shake = 6;
          spawnBurst(d.x + d.w / 2, d.y + d.h / 2, '#38bdf8', 12);
          if (d.hp <= 0) { cash += 25; addFloatText('+' + CUR + '25', d.x, d.y - 12, '#38bdf8'); playTone(880, 0.12); }
        }
      });
      if (boss && boss.hp > 0 && boss.x < hx + reach && boss.x + boss.w > hx && Math.abs(boss.y - player.y) < 130) {
        boss.hp -= 30;
        shake = 8;
        spawnBurst(boss.x + boss.w / 2, boss.y + boss.h / 2, '#38bdf8', 16);
      }
    } else {
      player.atkTimer = 0.24;
      playTone(460, 0.11, 'sine', 0.16);
      const spawnX = player.x + player.w / 2 + player.facing * 26;
      const spawnY = player.y + player.h * 0.42;
      spawnBurst(spawnX, spawnY, '#f43f5e', 7);
      projectiles.push({
        type: 'orb',
        x: spawnX,
        y: spawnY,
        vx: player.facing * 460,
        vy: -45 * player.gravityDir,
        bounces: 4,
        life: 2.5
      });
    }
  }
  let currentLevel = 1;
  let chronoLasers = [];

 function buildLevel1() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
    const floorY = H - 64;
    const ceilY = 64;

    const activeCard = document.querySelector('.fighter-card.active, .equip-card.active');
    if (activeCard && activeCard.textContent.toUpperCase().includes('VEX')) {
      selectedFighter = 'VEX-01';
    }

    currentLevel = 1;
    chronoLasers = [];
    shutterTimer = 0;
    bannerTimer = 0;
    gravCycleTimer = 0;
    lastWarningBeep = -1;
    slowTimer = SLOW_MAX_TIME;
    slowCooldown = 0;
    slowActive = false;
    camX = 0;
    levelCleared = false;
    shopOpen = false;
    isPaused = false;

    player.x = 140;
    player.y = floorY - player.h;
    player.vx = 0;
    player.vy = 0;
    player.gravityDir = 1;
    player.hp = 100;
    player.mem = 100;
    player.checkpointX = 140;
    player.checkpointY = floorY - player.h;
    player.checkpointGrav = 1;
    player.ghosts = [];
    projectiles = [];
    enemyShots = [];
    particles = [];
    floatTexts = [];

    bgMonoliths = [];
    for (let i = 0; i < 24; i++) {
      bgMonoliths.push({
        x: i * 260 + 80,
        y: 120 + (i % 3) * 110,
        size: 38 + (i % 4) * 18,
        speed: 0.18 + (i % 3) * 0.06,
        rot: i * 0.7
      });
    }

    // Level 01 Platforms (Original layout preserved + elevated challenges in empty middle stretch)
    platforms = [
      { x: 0, y: floorY, w: 520, h: 64, side: 'floor' },
      { x: 800, y: floorY, w: 720, h: 64, side: 'floor' },
      { x: 1050, y: floorY - 125, w: 260, h: 22, side: 'mid' },
      { x: 1800, y: floorY, w: 820, h: 64, side: 'floor' },
      { x: 2100, y: floorY - 135, w: 240, h: 22, side: 'mid' },
      { x: 2660, y: floorY, w: 2740, h: 64, side: 'floor' },
      { x: 3180, y: floorY - 125, w: 260, h: 22, side: 'mid' },
      { x: 3860, y: ceilY + 115, w: 260, h: 22, side: 'mid' },

      { x: 0, y: 0, w: 520, h: ceilY, side: 'ceil' },
      { x: 800, y: 0, w: 720, h: ceilY, side: 'ceil' },
      { x: 1800, y: 0, w: 820, h: ceilY, side: 'ceil' },
      { x: 2660, y: 0, w: 2740, h: ceilY, side: 'ceil' }
    ];

    movingPlats = [
      { x: 1550, y: floorY - 95, w: 160, h: 18, vx: 75, minX: 1530, maxX: 1740, side: 'mid' },
      { x: 2650, y: ceilY + 95, w: 160, h: 18, vx: 85, minX: 2630, maxX: 2840, side: 'mid' },
      { x: 3560, y: floorY - 105, w: 160, h: 18, vx: 95, minX: 3500, maxX: 3780, side: 'mid' }
    ];

    holoBridges = [
      { x: 520, y: floorY, w: 280, h: 14 },
      { x: 520, y: ceilY - 14, w: 280, h: 14 },
      { x: 1520, y: floorY, w: 280, h: 14 },
      { x: 1520, y: ceilY - 14, w: 280, h: 14 },
      { x: 2380, y: floorY, w: 280, h: 14 },
      { x: 2380, y: ceilY - 14, w: 280, h: 14 }
    ];

    hazards = [
      { x: 920, y: floorY - 10, w: 85, h: 10 },
      { x: 1960, y: floorY - 10, w: 95, h: 10 },
      { x: 2220, y: ceilY, w: 95, h: 10 },
      { x: 2880, y: floorY - 10, w: 100, h: 10 },
      { x: 3420, y: floorY - 10, w: 110, h: 10 },
      { x: 3680, y: ceilY, w: 110, h: 10 },
      { x: 4160, y: floorY - 10, w: 110, h: 10 }
    ];

    gravNodes = [
      { x: 430, y: H * 0.5, dir: 1, cd: 0 },
      { x: 860, y: H * 0.5, dir: -1, cd: 0 },
      { x: 1660, y: H * 0.5, dir: 1, cd: 0 },
      { x: 2380, y: H * 0.5, dir: -1, cd: 0 },
      { x: 3020, y: H * 0.5, dir: 1, cd: 0 },
      { x: 3440, y: H * 0.5, dir: -1, cd: 0 },
      { x: 3980, y: H * 0.5, dir: 1, cd: 0 }
    ];

    shopStations = [
      { x: 310, y: floorY - 42, label: 'WEAPON FORGE' },
      { x: 2020, y: floorY - 42, label: 'WEAPON FORGE' },
      { x: 3620, y: floorY - 42, label: 'WEAPON FORGE' }
    ];

    checkpoints = [
      { x: 1180, y: floorY - 125, active: false, name: 'SECTOR 01-A' },
      { x: 2220, y: floorY - 135, active: false, name: 'SECTOR 01-B' },
      { x: 3310, y: floorY - 125, active: false, name: 'SECTOR 01-C' },
      { x: 4460, y: floorY, active: false, name: 'BOSS AIRLOCK' }
    ];

    dataShards = [
      { x: 560, y: floorY - 42, taken: false },
      { x: 625, y: floorY - 82, taken: false },
      { x: 695, y: floorY - 82, taken: false },
      { x: 760, y: floorY - 42, taken: false },
      { x: 960, y: ceilY + 32, taken: false },
      { x: 1010, y: ceilY + 32, taken: false },
      { x: 1060, y: ceilY + 32, taken: false },
      { x: 1110, y: floorY - 156, taken: false },
      { x: 1160, y: floorY - 156, taken: false },
      { x: 2150, y: floorY - 166, taken: false },
      { x: 2200, y: floorY - 166, taken: false },
      { x: 3240, y: floorY - 156, taken: false },
      { x: 3300, y: floorY - 156, taken: false },
      { x: 3920, y: ceilY + 85, taken: false },
      { x: 3980, y: ceilY + 85, taken: false },
      { x: 4120, y: floorY - 32, taken: false },
      { x: 4170, y: floorY - 32, taken: false }
    ];

    // 11 Hunter Drones across entire level (including the middle-to-late stretch!)
    drones = [
      { x: 1060, y: floorY - 52, w: 38, h: 38, vx: 75 * difficulty, minX: 1015, maxX: 1390, hp: 50, maxHp: 50 },
      { x: 1280, y: ceilY + 18, w: 38, h: 38, vx: -85 * difficulty, minX: 840, maxX: 1390, hp: 55, maxHp: 55 },
      { x: 1860, y: ceilY + 18, w: 38, h: 38, vx: 95 * difficulty, minX: 1740, maxX: 2100, hp: 65, maxHp: 65 },
      { x: 2180, y: floorY - 52, w: 38, h: 38, vx: -90 * difficulty, minX: 1760, maxX: 2340, hp: 65, maxHp: 65 },
      { x: 2820, y: floorY - 52, w: 38, h: 38, vx: 105 * difficulty, minX: 2700, maxX: 3100, hp: 70, maxHp: 70 },
      { x: 3120, y: floorY - 52, w: 38, h: 38, vx: 110 * difficulty, minX: 2990, maxX: 3390, hp: 75, maxHp: 75 },
      { x: 3560, y: ceilY + 18, w: 38, h: 38, vx: -115 * difficulty, minX: 3350, maxX: 3660, hp: 75, maxHp: 75 },
      { x: 3940, y: floorY - 52, w: 38, h: 38, vx: 120 * difficulty, minX: 3800, maxX: 4130, hp: 80, maxHp: 80 },
      { x: 4320, y: floorY - 52, w: 38, h: 38, vx: 115 * difficulty, minX: 4150, maxX: 4520, hp: 80, maxHp: 80 },
      { x: 4360, y: ceilY + 18, w: 38, h: 38, vx: -120 * difficulty, minX: 4100, maxX: 4520, hp: 85, maxHp: 85 }
    ];

    boss = {
      x: 5050, y: floorY - 125, w: 88, h: 120,
      name: 'WARDEN.SYS', spriteKey: 'warden',
      hp: Math.round(280 * difficulty), maxHp: Math.round(280 * difficulty),
      vx: -145, minX: 4680, maxX: 5260,
      laserTimer: 2.2, laserActive: 0, laserY: floorY - 26, active: false, bannerTimer: 0
    };
  }

  function buildLevel2() {
    buildLevel1();
    currentLevel = 2;
    const floorY = H - 64;
    const ceilY = 64;

    // Chrono-Laser Grids (Press Q Slow-Mo to safely phase through!)
    chronoLasers = [
      { x: 1350, y: ceilY, w: 18, h: floorY - ceilY, period: 2.8, phase: 0 },
      { x: 2480, y: ceilY, w: 18, h: floorY - ceilY, period: 2.5, phase: 1.2 },
      { x: 3720, y: ceilY, w: 18, h: floorY - ceilY, period: 2.3, phase: 0.6 }
    ];

    // Faster Void Stalker Mobs (Slice: 'stalker')
    drones.forEach((d, idx) => {
      d.spriteKey = 'stalker';
      d.vx = (idx % 2 === 0 ? 125 : -125) * difficulty;
      d.hp = Math.round(85 * difficulty);
      d.maxHp = d.hp;
    });

    // Level 02 Boss: CHRONO-SERAPH (Slice: 'seraph')
    boss = {
      x: 5100, y: H * 0.40, w: 92, h: 120,
      name: 'CHRONO-SERAPH',
      spriteKey: 'seraph',
      hp: Math.round(360 * difficulty), maxHp: Math.round(360 * difficulty),
      vy: 155, laserTimer: 1.9, laserActive: 0, laserY: floorY - 26, active: false
    };
  }

  function buildLevel3() {
    buildLevel1();
    currentLevel = 3;
    const floorY = H - 64;
    const ceilY = 64;

    chronoLasers = [
      { x: 1180, y: ceilY, w: 18, h: floorY - ceilY, period: 2.2, phase: 0 },
      { x: 2260, y: ceilY, w: 18, h: floorY - ceilY, period: 2.0, phase: 0.9 },
      { x: 3340, y: ceilY, w: 18, h: floorY - ceilY, period: 1.9, phase: 1.5 },
      { x: 4240, y: ceilY, w: 18, h: floorY - ceilY, period: 1.8, phase: 0.4 }
    ];

    // Elite Glitch Phantom Mobs (Slice: 'phantom')
    drones.forEach((d, idx) => {
      d.spriteKey = 'phantom';
      d.vx = (idx % 2 === 0 ? 150 : -150) * difficulty;
      d.hp = Math.round(110 * difficulty);
      d.maxHp = d.hp;
    });

    // Level 03 Final Boss: NULL-PRIME (Slice: 'nullBoss')
    boss = {
      x: 5100, y: H * 0.38, w: 100, h: 130,
      name: 'NULL-PRIME',
      spriteKey: 'nullBoss',
      hp: Math.round(480 * difficulty), maxHp: Math.round(480 * difficulty),
      vy: 185, laserTimer: 1.6, laserActive: 0, laserY: floorY - 26, active: false
    };
  }

  function loadCurrentLevel() {
    if (currentLevel === 2) buildLevel2();
    else if (currentLevel === 3) buildLevel3();
    else buildLevel1();
  }

  function startLevel1() {
    if (screenTitle) screenTitle.style.setProperty('display', 'none', 'important');
    if (topHeader) topHeader.style.setProperty('display', 'none', 'important');
    if (screenArena) {
      screenArena.style.setProperty('display', 'block', 'important');
      screenArena.style.setProperty('opacity', '1', 'important');
      screenArena.style.setProperty('z-index', '40', 'important');
      screenArena.style.setProperty('background', '#0b0719', 'important');
    }
    if (canvas) {
      canvas.style.setProperty('display', 'block', 'important');
      canvas.style.setProperty('opacity', '1', 'important');
      canvas.style.setProperty('z-index', '45', 'important');
      canvas.style.setProperty('background', '#0b0719', 'important');
    }
    // Hide tacky plain HTML text bar so our custom cyberpunk HUD shines
    document.querySelectorAll('#screen-arena div, #screen-arena p, #screen-arena span, #screen-arena header, #screen-arena button').forEach(el => {
      if (el.id !== 'arena-canvas' && el.id !== 'game-canvas') {
        el.style.setProperty('display', 'none', 'important');
      }
    });

    buildLevel1();
    inGame = true;
    playTone(330, 0.25, 'sawtooth', 0.12);
  }

  const startBtn = byId('btn-start');
  if (startBtn) {
    startBtn.onclick = () => startLevel1();
  }

  window.addEventListener('resize', () => {
    if (inGame && canvas) {
      W = canvas.width = window.innerWidth;
      H = canvas.height = window.innerHeight;
    }
  });

  function loadSmartImg(basePath) {
    const img = new Image();
    const exts = ['.png', '.jpg', '.jpeg', '.webp'];
    let idx = 0;
    img.onerror = () => {
      idx++;
      if (idx < exts.length) img.src = basePath + exts[idx];
    };
    img.src = basePath + exts[0];
    return img;
  }

  const droneImg = loadSmartImg('assets/drone_sprite');
  const enemiesSheet = loadSmartImg('assets/enemies_sheet');

  const ENEMY_SLICES = {
    warden: [0.01, 0.20], // Level 01 Boss: WARDEN.SYS
    stalker: [0.20, 0.39], // Level 02 Mob: Void Stalker
    seraph: [0.39, 0.59], // Level 02 Boss: CHRONO-SERAPH
    phantom: [0.59, 0.78], // Level 03 Mob: Glitch Phantom
    nullBoss:[0.78, 0.94] // Level 03 Boss: NULL-PRIME
  };

function drawSlicedEnemy(key, cx, cy, drawW, drawH, flipX = false) {
    if (!enemiesSheet.complete || enemiesSheet.naturalWidth === 0) return false;
    const [y0, y1] = ENEMY_SLICES[key];
    const sx = enemiesSheet.naturalWidth * 0.28;
    const sw = enemiesSheet.naturalWidth * 0.44;
    const sy = enemiesSheet.naturalHeight * y0;
    const sh = enemiesSheet.naturalHeight * (y1 - y0);

    ctx.save();
    ctx.translate(cx, cy);
    if (flipX) ctx.scale(-1, 1);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(enemiesSheet, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.drawImage(enemiesSheet, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
    return true;
  }

  function drawDrones(now) {
    drones.forEach(d => {
      if (d.hp <= 0) return;
      let renderY = d.y;
      let tilt = 0;

      if (!d.spriteKey) {
        renderY = d.y + Math.sin(now * 0.0025 + d.x * 0.02) * 3;
      } else if (d.spriteKey === 'stalker') {
        renderY = d.y - Math.abs(Math.sin(now * 0.014 + d.x * 0.05)) * 4;
        tilt = (d.vy || 0) < -40 ? -0.18 : 0.05;
      } else if (d.spriteKey === 'phantom') {
        renderY = d.y;
        tilt = (d.vx >= 0 ? 1 : -1) * 0.12;
      }

      if (d.spriteKey) {
        ctx.save();
        ctx.translate(d.x + d.w / 2, renderY + d.h / 2);
        ctx.rotate(tilt);
        drawSlicedEnemy(d.spriteKey, 0, 0, 86, 82, d.vx < 0);
        ctx.restore();
      } else if (droneImg.complete && droneImg.naturalWidth > 0) {
        const cropH = droneImg.naturalHeight * 0.84;
        ctx.save();
        ctx.translate(d.x + d.w / 2, renderY + d.h / 2);
        if (d.vx < 0) ctx.scale(-1, 1);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'screen';
        ctx.drawImage(droneImg, 0, 0, droneImg.naturalWidth, cropH, -44, -36, 88, 72);
        ctx.drawImage(droneImg, 0, 0, droneImg.naturalWidth, cropH, -44, -36, 88, 72);
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(d.x, renderY - 14, d.w, 4);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(d.x, renderY - 14, d.w * (d.hp / d.maxHp), 4);
    });
  }

  function drawWardenBoss(now) {
    if (!boss || boss.hp <= 0) return;
    const cx = boss.x + boss.w / 2;
    const cy = boss.y + boss.h / 2 + Math.sin(now * 0.004) * 3;
    const faceRight = (boss.vx || 0) > 0;
    drawSlicedEnemy(boss.spriteKey || 'warden', cx, cy, 132, 155, faceRight);

    if (boss.laserActive > 0) {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.85)';
      ctx.fillRect(4550, boss.laserY - 12, 850, 24);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(4550, boss.laserY - 3, 850, 6);
    }
  }

  function drawFighter() {
    const cx = player.x + player.w / 2;
    const cy = player.y + player.h / 2;
    const isKairo = selectedFighter === 'KAIRO-404';
    const accent = isKairo ? '#38bdf8' : '#f43f5e';
    const img = isKairo ? kairoImg : vexImg;

    player.ghosts.forEach(g => {
      ctx.save();
      ctx.globalAlpha = g.life * 1.4;
      ctx.fillStyle = accent;
      ctx.fillRect(g.x + 6, g.y + 8, player.w - 12, player.h - 14);
      ctx.restore();
    });

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(player.facing, player.gravityDir);

    const bob = player.grounded ? Math.abs(Math.sin(player.stridePhase)) * -3 : -2;
    const lean = (player.vx / 400) * 0.12;
    ctx.rotate(lean);

    // 1. Articulated 2-Segment Folding Legs
    const hipY = 6 + bob;
    for (let leg = 0; leg < 2; leg++) {
      const phase = player.stridePhase + leg * Math.PI;
      let thighAngle = 0;
      let kneeBend = 0.15;

      if (!player.grounded) {
        thighAngle = leg === 0 ? -0.45 : 0.35;
        kneeBend = leg === 0 ? 0.85 : 0.55;
      } else if (Math.abs(player.vx) > 15) {
        thighAngle = Math.sin(phase) * 0.65;
        kneeBend = Math.max(0.12, Math.sin(phase + 1.3) * 0.95);
      }

      const thighLen = 15;
      const shinLen = 15;
      const kneeX = Math.sin(thighAngle) * thighLen;
      const kneeY = hipY + Math.cos(thighAngle) * thighLen;
      const shinAngle = thighAngle - kneeBend;
      const footX = kneeX + Math.sin(shinAngle) * shinLen;
      const footY = kneeY + Math.cos(shinAngle) * shinLen;

      ctx.strokeStyle = leg === 0 ? '#1e293b' : '#0f172a';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(leg === 0 ? -3 : 3, hipY);
      ctx.lineTo(kneeX, kneeY);
      ctx.stroke();

      ctx.strokeStyle = leg === 0 ? '#334155' : '#1e293b';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(kneeX, kneeY);
      ctx.lineTo(footX, footY);
      ctx.stroke();

      ctx.fillStyle = accent;
      ctx.fillRect(footX - 3, footY - 3, 9, 5);
    }

    // 2. Upper Body Sprite
    if (img.complete && img.naturalWidth > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight * 0.58, -26, -38 + bob, 52, 48);
      ctx.restore();
    } else {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-12, -30 + bob, 24, 36);
      ctx.fillStyle = accent;
      ctx.fillRect(2, -22 + bob, 10, 4);
    }

    // 3. Visible Equipped Weapon in Hand
    ctx.save();
    ctx.translate(12, -2 + bob);
    if (player.weaponSlot === 3 && player.vortexUnlocked) {
      ctx.fillStyle = '#c084fc';
      ctx.shadowColor = '#c084fc';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(12, -2, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    } else if (player.weaponSlot === 2 && player.railgunUnlocked) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, -4, 28, 8);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(4, -2, 20, 3);
    } else if (isKairo) {
      let swingAngle = -0.55;
      if (player.atkTimer > 0) {
        swingAngle = -1.2 + (1 - player.atkTimer / 0.25) * 2.5;
      }
      ctx.rotate(swingAngle);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-4, -3, 10, 6);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(5, -5, 3, 10);
      ctx.fillStyle = '#e0f2fe';
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 12;
      ctx.fillRect(8, -2, 34, 4);
      ctx.shadowBlur = 0;
    } else {
      const pulse = 6 + Math.sin(performance.now() * 0.01) * 1.8;
      ctx.fillStyle = '#f43f5e';
      ctx.shadowColor = '#f43f5e';
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(12, -2, pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(12, -2, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.restore();

    if (player.atkTimer > 0 && isKairo && player.weaponSlot === 1) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 5;
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(14, -4 + bob, 48, -1.1, 1.1);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    ctx.restore();
  }

  // Creative Cyberpunk HUD (Replaces tacky plain bar)
  function drawCreativeHUD(now) {
    const mins = String(Math.floor(timeLeft / 60)).padStart(2, '0');
    const secs = String(Math.floor(timeLeft % 60)).padStart(2, '0');
    const timeRemainingCycle = Math.ceil(GRAV_CYCLE_PERIOD - gravCycleTimer);

    // 1. Top-Left Fighter & Segmented HP / MEM Capsule
    ctx.save();
    ctx.fillStyle = 'rgba(10, 15, 30, 0.86)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(14, 14);
    ctx.lineTo(340, 14);
    ctx.lineTo(324, 66);
    ctx.lineTo(14, 66);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Fighter Tag & Gravity Polarity Pill
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(selectedFighter, 26, 30);

    const gravText = player.gravityDir === 1 ? 'GRAV: FLOOR ▼' : 'GRAV: CEILING ▲';
    ctx.fillStyle = player.gravityDir === 1 ? '#f59e0b' : '#38bdf8';
    ctx.fillText(gravText, 130, 30);

    // Segmented Health Cells (10 blocks)
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 9px monospace';
    ctx.fillText('HP', 26, 46);
    const activeCells = Math.ceil((player.hp / player.maxHp) * 10);
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = i < activeCells ? (player.hp > 35 ? '#10b981' : '#ef4444') : 'rgba(255,255,255,0.1)';
      ctx.fillRect(46 + i * 11, 38, 8, 9);
    }

    // Neon Cyan MEM Bar
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('MEM', 170, 46);
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(194, 38, 110, 9);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(194, 38, 110 * (player.mem / 100), 9);

    // Next Auto-Gravity Flip Countdown Micro-Bar
    ctx.fillStyle = '#64748b';
    ctx.font = '9px monospace';
    ctx.fillText('AUTO-INVERSION IN ' + timeRemainingCycle + 's', 26, 60);

    // 2. Top-Center Sleek Chronometer & Data Shards Capsule
    const cx = W / 2;
    ctx.fillStyle = 'rgba(10, 15, 30, 0.88)';
    ctx.strokeStyle = '#a855f7';
    ctx.beginPath();
    ctx.moveTo(cx - 125, 14);
    ctx.lineTo(cx + 125, 14);
    ctx.lineTo(cx + 110, 52);
    ctx.lineTo(cx - 110, 52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('⏱ ' + mins + ':' + secs, cx - 44, 38);

    ctx.fillStyle = '#38bdf8';
    ctx.fillText('◆ ' + CUR + cash, cx + 52, 38);

    // 3. Top-Right PAUSE & EXIT Action Pills
    // Pause Button
    ctx.fillStyle = isPaused ? 'rgba(245, 158, 11, 0.25)' : 'rgba(15, 23, 42, 0.88)';
    ctx.strokeStyle = '#f59e0b';
    ctx.strokeRect(W - 235, 16, 95, 34);
    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(isPaused ? '▶ RESUME' : '⏸ PAUSE', W - 187, 37);

    // Exit Button
    ctx.fillStyle = 'rgba(127, 29, 29, 0.45)';
    ctx.strokeStyle = '#f43f5e';
    ctx.strokeRect(W - 130, 16, 114, 34);
    ctx.fillStyle = '#fda4af';
    ctx.fillText('EXIT MENU', W - 73, 37);

    // 4. 45-Second Gravity Inversion Flashing Warning Banner (Last 4 seconds before flip!)
    if (gravCycleTimer >= GRAV_CYCLE_PERIOD - 4.0) {
      const rem = (GRAV_CYCLE_PERIOD - gravCycleTimer).toFixed(1);
      const flash = Math.sin(now * 0.025) > 0;
      ctx.fillStyle = flash ? 'rgba(245, 158, 11, 0.92)' : 'rgba(220, 38, 38, 0.92)';
      ctx.fillRect(cx - 210, 62, 420, 34);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 210, 62, 420, 34);
      ctx.fillStyle = '#090d16';
      ctx.font = 'bold 13px monospace';
      ctx.fillText('⚠ GRAVITY INVERSION IN ' + rem + 's — PREPARE FOR CEILING!', cx, 83);
    }

    ctx.restore();
  }

  let lastTime = performance.now();
  function loop(now) {
    const rawDt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    if (inGame && ctx) {
      const frozen = shopOpen || isPaused;

      if (!frozen) {
        shutterTimer += rawDt;
        if (shutterTimer >= 1.2) bannerTimer += rawDt;
        timeLeft = Math.max(0, timeLeft - rawDt);

        // 45-Second Global Gravity Inversion Cycle
        if (!levelCleared) {
          gravCycleTimer += rawDt;
          const secLeft = Math.ceil(GRAV_CYCLE_PERIOD - gravCycleTimer);
          if (secLeft <= 3 && secLeft > 0 && secLeft !== lastWarningBeep) {
            lastWarningBeep = secLeft;
            playTone(760, 0.09, 'sawtooth', 0.14);
          }
          if (gravCycleTimer >= GRAV_CYCLE_PERIOD) {
            gravCycleTimer = 0;
            lastWarningBeep = -1;
            player.gravityDir *= -1;
            player.vy = 160 * player.gravityDir;
            shake = 12;
            const label = player.gravityDir === -1 ? 'WORLD GRAVITY INVERTED (CEILING ▲)' : 'WORLD GRAVITY RESTORED (FLOOR ▼)';
            addFloatText(label, player.x, player.y - 24, player.gravityDir === -1 ? '#38bdf8' : '#f59e0b');
            spawnBurst(player.x + player.w / 2, player.y + player.h / 2, '#f59e0b', 22);
            playTone(player.gravityDir === -1 ? 820 : 340, 0.25, 'sawtooth', 0.16);
          }
        }
      }

      if (!frozen) {
        if (slowActive) {
          slowTimer -= rawDt;
          if (Math.random() < 0.45) player.ghosts.push({ x: player.x, y: player.y, life: 0.28 });
          if (slowTimer <= 0) {
            slowTimer = 0;
            slowActive = false;
            slowCooldown = SLOW_COOLDOWN_MAX;
            addFloatText('CHRONO RECHARGING (5s)', player.x, player.y - 20, '#f43f5e');
          }
        } else if (slowCooldown > 0) {
          slowCooldown = Math.max(0, slowCooldown - rawDt);
          if (slowCooldown === 0) slowTimer = SLOW_MAX_TIME;
        } else if (slowTimer < SLOW_MAX_TIME) {
          slowTimer = Math.min(SLOW_MAX_TIME, slowTimer + rawDt * 0.8);
        }
      }
      const slowMo = slowActive && !frozen;
      let dt = rawDt;
      if (frozen) dt = 0;
      else if (slowMo) dt = rawDt * 0.25;


      if (!levelCleared && !frozen) {
        let move = 0;
        if (keys['KeyD'] || keys['ArrowRight']) move += 1;
        if (keys['KeyA'] || keys['ArrowLeft']) move -= 1;

        if (player.dashTimer > 0) {
          player.dashTimer -= rawDt;
        } else {
          if (move !== 0) {
            player.facing = move;
            player.vx += (move * 185 - player.vx) * Math.min(1, 16 * dt);
          } else {
            player.vx *= Math.pow(0.001, dt);
          }
          if (player.grounded) player.coyote = 0.14;
          else player.coyote -= dt;
          if (player.jumpBuffer > 0) player.jumpBuffer -= dt;

          if (player.jumpBuffer > 0 && player.coyote > 0) {
            player.vy = -640 * player.gravityDir;
            player.grounded = false;
            player.coyote = 0;
            player.jumpBuffer = 0;
            playTone(420, 0.09);
          }
          player.vy += 1260 * player.gravityDir * dt;
        }

        if (player.dashCooldown > 0) player.dashCooldown -= rawDt;
        if (player.atkTimer > 0) player.atkTimer -= rawDt;

        movingPlats.forEach(mp => {
          mp.x += mp.vx * dt;
          if (mp.x < mp.minX || mp.x > mp.maxX) mp.vx *= -1;
        });

        player.x += player.vx * dt;
        player.y += player.vy * dt;
        if (player.grounded && Math.abs(player.vx) > 15) {
          player.stridePhase += Math.abs(player.vx) * dt * 0.075;
        }

        // Solid Collisions
        player.grounded = false;
        const activeSolids = (slowMo ? platforms.concat(holoBridges) : platforms).concat(movingPlats);
        activeSolids.forEach(pl => {
          if (player.x + player.w > pl.x && player.x < pl.x + pl.w && player.y + player.h > pl.y && player.y < pl.y + pl.h) {
            if (player.gravityDir === 1 && player.vy >= 0 && player.y + player.h - player.vy * dt <= pl.y + 20) {
              player.y = pl.y - player.h;
              player.vy = 0;
              player.grounded = true;
              if (pl.vx) player.x += pl.vx * dt;
            } else if (player.gravityDir === -1 && player.vy <= 0 && player.y - player.vy * dt >= pl.y + pl.h - 20) {
              player.y = pl.y + pl.h;
              player.vy = 0;
              player.grounded = true;
              if (pl.vx) player.x += pl.vx * dt;
            }
          }
        });

        // Red Plasma Hazards
        hazards.forEach(hz => {
          if (player.dashTimer <= 0 && player.x + player.w > hz.x && player.x < hz.x + hz.w && player.y + player.h > hz.y && player.y < hz.y + hz.h) {
            player.vy = -480 * player.gravityDir;
            player.hp = Math.max(10, player.hp - 15);
            shake = 7;
            spawnBurst(player.x + player.w / 2, player.y + player.h / 2, '#ef4444', 10);
            playTone(200, 0.14, 'sawtooth');
          }
        });

        // Gravity Flip Diamonds
        gravNodes.forEach(n => {
          if (n.cd > 0) n.cd -= dt;
          if (n.cd <= 0 && Math.hypot((player.x + player.w / 2) - n.x, (player.y + player.h / 2) - n.y) < 38) {
            if (player.gravityDir !== n.dir) {
              player.gravityDir = n.dir;
              player.vy = 120 * n.dir;
              n.cd = 0.7;
              spawnBurst(n.x, n.y, n.dir === -1 ? '#38bdf8' : '#f59e0b', 16);
              playTone(n.dir === -1 ? 680 : 380, 0.14);
            }
          }
        });

        // Collectible Data Shards
        dataShards.forEach(c => {
          if (!c.taken && Math.hypot((player.x + player.w / 2) - c.x, (player.y + player.h / 2) - c.y) < 34) {
            c.taken = true;
            cash += 10;
            spawnBurst(c.x, c.y, '#38bdf8', 10);
            addFloatText('+' + CUR + '10', c.x, c.y - 12, '#38bdf8');
            playTone(920, 0.08, 'sine', 0.12);
          }
        });

        // Glowing Quantum Checkpoints
        checkpoints.forEach(cp => {
          if (!cp.active && Math.abs((player.x + player.w / 2) - cp.x) < 42 && Math.abs((player.y + player.h) - cp.y) < 65) {
            cp.active = true;
            player.checkpointX = cp.x - player.w / 2;
            player.checkpointY = cp.y - player.h;
            player.checkpointGrav = player.gravityDir;
            player.hp = Math.min(player.maxHp, player.hp + 25);
            spawnBurst(cp.x, cp.y - 30, '#10b981', 20);
            addFloatText('CHECKPOINT: ' + cp.name + ' (+25 HP)', cp.x, cp.y - 68, '#10b981');
            playTone(780, 0.16);
          }
        });

        // Void Respawn
        if (player.y < -120 || player.y > H + 120) {
          player.x = player.checkpointX;
          player.y = player.checkpointY;
          player.gravityDir = player.checkpointGrav;
          player.vx = 0;
          player.vy = 0;
          player.hp = Math.max(20, player.hp - 20);
          shake = 10;
          addFloatText('RESTORED AT CHECKPOINT (-20 HP)', player.x, player.y - 20, '#f43f5e');
          playTone(180, 0.2, 'sawtooth');
        }

               // Drones (Patrol + Ranged Plasma Attack scaled by difficulty)
        drones.forEach(d => {
          if (d.hp <= 0) return;
          d.x += d.vx * dt;
          if (d.x < d.minX || d.x > d.maxX) d.vx *= -1;
          d.fireCd = (d.fireCd || (1.2 + Math.random())) - dt;

          const distToPlayer = Math.hypot((player.x + player.w / 2) - (d.x + d.w / 2), (player.y + player.h / 2) - (d.y + d.h / 2));
          if (distToPlayer < 560 && d.fireCd <= 0) {
            d.fireCd = Math.max(1.1, 2.4 / difficulty);
            const angle = Math.atan2((player.y + player.h * 0.45) - (d.y + d.h / 2), (player.x + player.w / 2) - (d.x + d.w / 2));
            const spd = 290 * difficulty;
            enemyShots.push({
              x: d.x + d.w / 2,
              y: d.y + d.h / 2,
              vx: Math.cos(angle) * spd,
              vy: Math.sin(angle) * spd,
              dmg: Math.round(12 * difficulty),
              life: 2.6
            });
            playTone(310, 0.06, 'sawtooth', 0.08);
          }

          if (player.dashTimer <= 0 && player.x + player.w > d.x && player.x < d.x + d.w && player.y + player.h > d.y && player.y < d.y + d.h) {
            player.hp = Math.max(5, player.hp - 18 * difficulty * dt);
          }
        });

        // Enemy Drone Plasma Bolts
        enemyShots.forEach(es => {
          es.life -= dt;
          es.x += es.vx * dt;
          es.y += es.vy * dt;
          if (player.dashTimer <= 0 && es.x > player.x && es.x < player.x + player.w && es.y > player.y && es.y < player.y + player.h) {
            es.life = -1;
            player.hp = Math.max(5, player.hp - es.dmg);
            shake = 7;
            spawnBurst(es.x, es.y, '#f43f5e', 10);
            addFloatText('-' + es.dmg + ' HP', player.x + 18, player.y - 10, '#f43f5e');
            playTone(190, 0.12, 'sawtooth', 0.14);
          }
        });
        enemyShots = enemyShots.filter(es => es.life > 0);


        // Projectiles
        projectiles.forEach(b => {
          b.life -= dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;

          if (b.type === 'vortex') {
            drones.forEach(d => {
              if (d.hp > 0 && Math.hypot(d.x - b.x, d.y - b.y) < 150) {
                d.x += (b.x - d.x) * 3 * dt;
                d.hp -= 45 * dt;
                if (d.hp <= 0) { cash += 25; addFloatText('+' + CUR + '25', d.x, d.y - 12, '#c084fc'); }
              }
            });
          }

          if (b.type === 'orb') {
            platforms.forEach(pl => {
              if (b.x + 10 > pl.x && b.x - 10 < pl.x + pl.w && b.y + 10 > pl.y && b.y - 10 < pl.y + pl.h) {
                b.vy *= -1;
                b.bounces--;
                spawnBurst(b.x, b.y, '#f43f5e', 5);
              }
            });
          }

          drones.forEach(d => {
            if (d.hp > 0 && b.x + 12 > d.x && b.x - 12 < d.x + d.w && b.y + 12 > d.y && b.y - 12 < d.y + d.h) {
              let dmg = 40;
              if (b.type === 'rail') dmg = 75;
              if (b.type === 'vortex') dmg = 60;
              d.hp -= dmg;
              if (b.type === 'orb') b.life = -1;
              spawnBurst(d.x + d.w / 2, d.y + d.h / 2, '#f43f5e', 14);
              if (d.hp <= 0) { cash += 25; addFloatText('+' + CUR + '25', d.x, d.y - 12, '#f43f5e'); }
}
});
if (boss && boss.hp > 0 && b.x + 12 > boss.x && b.x - 12 < boss.x + boss.w && b.y + 12 > boss.y && b.y - 12 < boss.y + boss.h) {
let bossDmg = 30;
if (b.type === 'rail') bossDmg = 55;
if (b.type === 'vortex') bossDmg = 48;
boss.hp -= bossDmg;
if (b.type !== 'rail') b.life = -1;
spawnBurst(b.x, b.y, '#f43f5e', 16);
}
});
projectiles = projectiles.filter(b => b.life > 0 && b.bounces >= 0);
// Boss Horizontal Movement & Multi-Shot Barrage
        if (boss && boss.hp > 0) {
          if (player.x > 4420 && !boss.active) {
            boss.active = true;
            boss.x = 4840;
            boss.bannerTimer = 2.8;
            playTone(180, 0.4, 'sawtooth', 0.2);
          }
          if (boss.active) {
            if (boss.bannerTimer > 0) boss.bannerTimer -= rawDt;
            const enraged = boss.hp < boss.maxHp * 0.5;
            const spdMult = enraged ? 1.45 : 1;

            boss.x += (boss.vx || -150) * spdMult * dt;
            if (boss.x < 4620) { boss.x = 4620; boss.vx = Math.abs(boss.vx || 150); }
            if (boss.x > 5040) { boss.x = 5040; boss.vx = -Math.abs(boss.vx || 150); }

            boss.laserTimer -= dt;
            if (boss.laserTimer <= 0) {
              boss.laserTimer = enraged ? 1.8 : 2.6;
              const bx = boss.x + boss.w / 2;
              const by = boss.y + boss.h * 0.45;
              const aim = Math.atan2((player.y + player.h / 2) - by, (player.x + player.w / 2) - bx);
              for (let spread of [-0.2, 0, 0.2]) {
                enemyShots.push({
                  x: bx, y: by,
                  vx: Math.cos(aim + spread) * 340 * difficulty,
                  vy: Math.sin(aim + spread) * 340 * difficulty,
                  dmg: Math.round(15 * difficulty),
                  life: 2.8
                });
              }
              boss.laserActive = 0.55;
              boss.laserY = player.gravityDir === 1 ? H - 84 : 84;
              playTone(210, 0.28, 'sawtooth', 0.16);
            }

            if (boss.laserActive > 0) {
              boss.laserActive -= dt;
              if (Math.abs((player.y + player.h / 2) - boss.laserY) < 28 && player.dashTimer <= 0) {
                player.hp = Math.max(5, player.hp - 25 * difficulty * dt);
              }
            }
          }
        } else if (boss && boss.hp <= 0 && !levelCleared) {
          levelCleared = true;
          cash += 150;
          difficulty += 0.25;
          spawnBurst(boss.x + 42, boss.y + 56, '#f59e0b', 36);
          playTone(880, 0.35);
        }

        let targetCam = Math.max(0, Math.min(5400 - W, player.x - W * 0.32));
        if (boss && boss.active) targetCam = 4560;
        camX += (targetCam - camX) * 0.12;



}
if (!frozen) {
player.ghosts.forEach(g => g.life -= rawDt);
player.ghosts = player.ghosts.filter(g => g.life > 0);
particles.forEach(pt => { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt; });
particles = particles.filter(pt => pt.life > 0);
floatTexts.forEach(ft => { ft.y -= 28 * rawDt; ft.life -= rawDt; });
floatTexts = floatTexts.filter(ft => ft.life > 0);
if (shake > 0.3) shake *= 0.85;
}
// ================= RENDER =================
ctx.globalAlpha = 1;
ctx.globalCompositeOperation = 'source-over';
ctx.filter = 'none';
// Deep Cosmic Synth-Violet & Midnight-Teal Sky
const sky = ctx.createLinearGradient(0, 0, 0, H);
sky.addColorStop(0, '#090617');
sky.addColorStop(0.5, '#160b2e');
sky.addColorStop(1, '#07111f');
ctx.fillStyle = sky;
ctx.fillRect(0, 0, W, H);
ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
ctx.lineWidth = 1;
for (let gx = -(camX * 0.2) % 80; gx < W; gx += 80) {
ctx.beginPath();
ctx.moveTo(gx, 0);
ctx.lineTo(gx, H);
ctx.stroke();
}
// Floating Parallax Geometric Monolith Pyramids
bgMonoliths.forEach(m => {
const mx = ((m.x - camX * m.speed) % (W + 300) + (W + 300)) % (W + 300) - 100;
ctx.save();
ctx.translate(mx, m.y + Math.sin(now * 0.0015 + m.rot) * 12);
ctx.strokeStyle = 'rgba(168, 85, 247, 0.22)';
ctx.lineWidth = 1.5;
ctx.beginPath();
ctx.moveTo(0, -m.size);
ctx.lineTo(m.size * 0.8, m.size * 0.6);
ctx.lineTo(-m.size * 0.8, m.size * 0.6);
ctx.closePath();
ctx.stroke();
ctx.restore();
});
// Fractured Quantum Wormhole Anomaly
const riftX = W * 0.78 - camX * 0.07;
const riftY = H * 0.28;
const aura = ctx.createRadialGradient(riftX, riftY, 30, riftX, riftY, 185);
aura.addColorStop(0, 'rgba(56, 189, 248, 0.65)');
aura.addColorStop(0.45, 'rgba(168, 85, 247, 0.35)');
aura.addColorStop(1, 'rgba(168, 85, 247, 0)');
ctx.fillStyle = aura;
ctx.beginPath();
ctx.arc(riftX, riftY, 185, 0, Math.PI * 2);
ctx.fill();
ctx.save();
ctx.translate(riftX, riftY);
ctx.rotate(now * 0.0005);
ctx.strokeStyle = '#38bdf8';
ctx.lineWidth = 2;
ctx.strokeRect(-72, -72, 144, 144);
ctx.rotate(Math.PI / 4);
ctx.strokeStyle = '#c084fc';
ctx.strokeRect(-72, -72, 144, 144);
ctx.restore();
ctx.fillStyle = '#05030d';
ctx.beginPath();
ctx.arc(riftX, riftY, 58, 0, Math.PI * 2);
ctx.fill();
ctx.save();
if (shake > 0.4 && !frozen) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
      const ZOOM = 1.22;
      ctx.translate(W * 0.5, H * 0.5);
      ctx.scale(ZOOM, ZOOM);
      ctx.translate(-W * 0.5 - camX, -H * 0.5);

// Platforms
platforms.concat(movingPlats).forEach(pl => {
ctx.fillStyle = '#0c1222';
ctx.fillRect(pl.x, pl.y, pl.w, pl.h);
ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
ctx.lineWidth = 1;
for (let sx = pl.x + 12; sx < pl.x + pl.w - 10; sx += 28) {
ctx.beginPath();
ctx.moveTo(sx, pl.y + 6);
ctx.lineTo(sx + 10, pl.y + pl.h - 6);
ctx.stroke();
}
ctx.fillStyle = pl.vx ? '#f59e0b' : '#38bdf8';
if (pl.side === 'floor' || pl.side === 'mid') ctx.fillRect(pl.x, pl.y, pl.w, 3);
if (pl.side === 'ceil') ctx.fillRect(pl.x, pl.y + pl.h - 3, pl.w, 3);
});
// Red Plasma Hazards
hazards.forEach(hz => {
ctx.fillStyle = '#ef4444';
ctx.fillRect(hz.x, hz.y, hz.w, hz.h);
ctx.fillStyle = '#fca5a5';
ctx.fillRect(hz.x + 4, hz.y + 2, hz.w - 8, 3);
});
// Hologram Bridges
holoBridges.forEach(hb => {
ctx.save();
ctx.strokeStyle = '#38bdf8';
ctx.fillStyle = slowMo ? 'rgba(56, 189, 248, 0.45)' : 'rgba(56, 189, 248, 0.14)';
if (!slowMo) ctx.setLineDash( [12, 8]);
ctx.lineWidth = 2;
ctx.fillRect(hb.x, hb.y, hb.w, hb.h);
ctx.strokeRect(hb.x, hb.y, hb.w, hb.h);
ctx.restore();
});
// Gravity Flip Diamonds
gravNodes.forEach(n => {
const col = n.dir === -1 ? '#38bdf8' : '#f59e0b';
ctx.save();
ctx.translate(n.x, n.y);
ctx.rotate(Math.PI / 4);
ctx.strokeStyle = col;
ctx.lineWidth = 2.5;
ctx.strokeRect(-16, -16, 32, 32);
ctx.strokeRect(-10, -10, 20, 20);
ctx.restore();
ctx.fillStyle = col;
ctx.font = 'bold 12px monospace';
ctx.textAlign = 'center';
ctx.fillText(n.dir === -1 ? '▲' : '▼', n.x, n.y + 4);
});
// Interactive Weapon Forge Kiosks
      shopStations.forEach(s => {
        const near = Math.abs((player.x + player.w / 2) - s.x) < 95 && Math.abs((player.y + player.h / 2) - s.y) < 105;
        const primary = near ? '#facc15' : '#a855f7';
        const baseY = s.y + 42;

        ctx.save();
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = primary;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(s.x - 46, baseY);
        ctx.lineTo(s.x - 32, baseY - 24);
        ctx.lineTo(s.x + 32, baseY - 24);
        ctx.lineTo(s.x + 46, baseY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        const beam = ctx.createLinearGradient(0, baseY - 96, 0, baseY - 24);
        beam.addColorStop(0, 'rgba(168, 85, 247, 0)');
        beam.addColorStop(1, near ? 'rgba(250, 204, 21, 0.38)' : 'rgba(168, 85, 247, 0.28)');
        ctx.fillStyle = beam;
        ctx.fillRect(s.x - 28, baseY - 96, 56, 72);

        const floatY = baseY - 56 + Math.sin(now * 0.004) * 4;
        ctx.save();
        ctx.translate(s.x, floatY);
        ctx.rotate(now * 0.002);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.strokeRect(-14, -14, 28, 28);
        ctx.rotate(Math.PI / 4);
        ctx.strokeStyle = primary;
        ctx.strokeRect(-10, -10, 20, 20);
        ctx.restore();

        ctx.fillStyle = 'rgba(9, 13, 22, 0.92)';
        ctx.fillRect(s.x - 54, baseY - 116, 108, 22);
        ctx.strokeStyle = primary;
        ctx.lineWidth = 1.8;
        ctx.strokeRect(s.x - 54, baseY - 116, 108, 22);
        ctx.fillStyle = primary;
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('⚡ FORGE ⚡', s.x, baseY - 101);

        if (near) {
          ctx.fillStyle = '#facc15';
          ctx.font = 'bold 11px monospace';
          ctx.fillText('[PRESS E TO SHOP]', s.x, baseY - 124);
        }
        ctx.restore();
      });

// Holographic Quantum Checkpoints
checkpoints.forEach(cp => {
const col = cp.active ? '#10b981' : '#64748b';
ctx.fillStyle = '#1e293b';
ctx.fillRect(cp.x - 16, cp.y - 6, 32, 6);
if (cp.active) {
const beam = ctx.createLinearGradient(0, cp.y - 65, 0, cp.y);
beam.addColorStop(0, 'rgba(16, 185, 129, 0)');
beam.addColorStop(1, 'rgba(16, 185, 129, 0.45)');
ctx.fillStyle = beam;
ctx.fillRect(cp.x - 10, cp.y - 65, 20, 60);
}
ctx.save();
ctx.translate(cp.x, cp.y - 34 + Math.sin(now * 0.005) * 4);
ctx.rotate(Math.PI / 4);
ctx.fillStyle = col;
ctx.fillRect(-7, -7, 14, 14);
ctx.restore();
});
// Geometric Data Shards
dataShards.forEach(c => {
if (c.taken) return;
const bobY = c.y + Math.sin(now * 0.005 + c.x * 0.03) * 4;
ctx.save();
ctx.translate(c.x, bobY);
ctx.rotate(now * 0.003 + c.x);
ctx.fillStyle = '#38bdf8';
ctx.shadowColor = '#38bdf8';
ctx.shadowBlur = 8;
ctx.beginPath();
ctx.moveTo(0, -10);
ctx.lineTo(7, 0);
ctx.lineTo(0, 10);
ctx.lineTo(-7, 0);
ctx.closePath();
ctx.fill();
ctx.fillStyle = '#e0f2fe';
ctx.fillRect(-2, -2, 4, 4);
ctx.shadowBlur = 0;
ctx.restore();
});
      drawDrones(now);

// Draw Articulated Villain Character: WARDEN.SYS
drawWardenBoss(now);
// Projectiles
projectiles.forEach(b => {
if (b.type === 'rail') {
ctx.fillStyle = '#facc15';
ctx.shadowColor = '#facc15';
ctx.shadowBlur = 12;
ctx.fillRect(b.x - 28, b.y - 4, 56, 8);
ctx.shadowBlur = 0;
} else if (b.type === 'vortex') {
ctx.fillStyle = '#a855f7';
ctx.shadowColor = '#c084fc';
ctx.shadowBlur = 18;
ctx.beginPath();
ctx.arc(b.x, b.y, 16, 0, Math.PI * 2);
ctx.fill();
ctx.strokeStyle = '#f3e8ff';
ctx.lineWidth = 2;
ctx.stroke();
ctx.shadowBlur = 0;
} else {
ctx.fillStyle = '#f43f5e';
ctx.shadowColor = '#f43f5e';
ctx.shadowBlur = 16;
ctx.beginPath();
ctx.arc(b.x, b.y, 11, 0, Math.PI * 2);
ctx.fill();
ctx.fillStyle = '#ffffff';
ctx.beginPath();
ctx.arc(b.x, b.y, 4.5, 0, Math.PI * 2);
ctx.fill();
ctx.shadowBlur = 0;
}
});
      enemyShots.forEach(es => {
        ctx.fillStyle = '#f43f5e';
        ctx.shadowColor = '#f43f5e';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(es.x, es.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(es.x, es.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      });

particles.forEach(pt => {
ctx.fillStyle = pt.color;
ctx.fillRect(pt.x, pt.y, pt.size, pt.size);
});
floatTexts.forEach(ft => {
ctx.save();
ctx.globalAlpha = Math.min(1, ft.life);
ctx.fillStyle = ft.color;
ctx.font = 'bold 11px monospace';
ctx.textAlign = 'center';
ctx.fillText(ft.text, ft.x, ft.y);
ctx.restore();
});
drawFighter();
ctx.restore();
// Creative Cyberpunk HUD (Top-Left, Top-Center, Top-Right + 45s Warning Banner)
drawCreativeHUD(now);
    const wx = 14, wy = 82, ww = 285, wh = 104;
    ctx.fillStyle = 'rgba(8, 12, 24, 0.84)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.fillRect(wx, wy, ww, wh);
    ctx.strokeRect(wx, wy, ww, wh);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('Primary Weapon:', wx + 10, wy + 15);

    const sigLabel = selectedFighter === 'KAIRO-404' ? '1 Plasma Katana' : '1 Singularity Orb';
    const railLabel = player.railgunUnlocked ? '2 Orbit Railgun' : '2 Orbit Railgun (' + CUR + '50)';
    const vortLabel = player.vortexUnlocked ? '3 Void Vortex' : '3 Void Vortex (' + CUR + '80)';

    const loadout = [
      { slot: 1, name: sigLabel, unlocked: true, type: 'sig' },
      { slot: 2, name: railLabel, unlocked: player.railgunUnlocked, type: 'rail' },
      { slot: 3, name: vortLabel, unlocked: player.vortexUnlocked, type: 'vortex' }
    ];

    loadout.forEach((w, idx) => {
      const rowY = wy + 34 + idx * 24;
      const isEquipped = player.weaponSlot === w.slot;

      ctx.save();
      ctx.translate(wx + 12, rowY - 6);
      ctx.fillStyle = isEquipped ? '#4ade80' : (w.unlocked ? '#94a3b8' : '#475569');
      if (w.type === 'sig') {
        ctx.fillRect(0, 2, 7, 3);
        ctx.fillRect(7, 0, 2, 7);
        ctx.fillRect(9, 2, 18, 2);
      } else if (w.type === 'rail') {
        ctx.fillRect(0, 2, 28, 3);
        ctx.fillRect(4, 5, 5, 4);
        ctx.fillRect(10, 0, 8, 2);
      } else {
        ctx.fillRect(0, 1, 24, 6);
        ctx.fillRect(6, 7, 4, 4);
        ctx.fillRect(24, 0, 4, 8);
      }
      ctx.restore();

      ctx.fillStyle = isEquipped ? '#4ade80' : (w.unlocked ? '#f8fafc' : '#64748b');
      ctx.font = isEquipped ? 'bold 11px monospace' : '11px monospace';
            const suffix = isEquipped ? ' [EQUIPPED]' : '';
      ctx.fillText(w.name + suffix, wx + 46, rowY);

    });

// Bottom-Right Quick Controls Legend
ctx.fillStyle = '#94a3b8';
ctx.font = '10px monospace';
ctx.textAlign = 'right';
ctx.fillText('A/D Move · Space Jump · Shift Dash · Click/J Attack · Q Slow-Mo · ESC Pause', W - 20, H - 26);
// Interactive Weapon Forge Shop Modal
if (shopOpen) {
          const sigName = selectedFighter === 'KAIRO-404' ? 'PLASMA KATANA' : 'SINGULARITY ORB';

const boxW = 460, boxH = 250;
const bx = W / 2 - boxW / 2, by = H / 2 - boxH / 2;
ctx.fillStyle = 'rgba(10, 14, 26, 0.96)';
ctx.fillRect(bx, by, boxW, boxH);
ctx.strokeStyle = '#a855f7';
ctx.lineWidth = 3;
ctx.strokeRect(bx, by, boxW, boxH);
ctx.fillStyle = '#facc15';
ctx.font = 'bold 15px monospace';
ctx.textAlign = 'center';
ctx.fillText('SECTOR-404 WEAPON FORGE  (SHARDS: ' + CUR + cash + ')', W / 2, by + 32);
ctx.fillStyle = '#94a3b8';
ctx.font = '10px monospace';
ctx.fillText('Click an item or press [1] [2] [3] · Press [E] or [ESC] to close', W / 2, by + 48);
const s1 = player.weaponSlot === 1 ? 'EQUIPPED' : 'EQUIP';
let s2 = 'UNLOCK ' + CUR + '50';
if (player.railgunUnlocked) s2 = player.weaponSlot === 2 ? 'EQUIPPED' : 'EQUIP';
let s3 = 'UNLOCK ' + CUR + '80';
if (player.vortexUnlocked) s3 = player.weaponSlot === 3 ? 'EQUIPPED' : 'EQUIP';
const items = [
{ slot: 1, title: ' [1] ' + sigName, desc: 'Signature Fighter Weapon', status: s1, col: '#38bdf8' },
{ slot: 2, title: ' [2] ORBIT RAILGUN', desc: 'Piercing Hyper-Laser + Recoil Boost', status: s2, col: '#facc15' },
{ slot: 3, title: ' [3] VOID VORTEX CANNON', desc: 'Gravity Singularity Bomb', status: s3, col: '#c084fc' }
];
items.forEach((it, idx) => {
const ry = by + 62 + idx * 58;
ctx.fillStyle = player.weaponSlot === it.slot ? 'rgba(56, 189, 248, 0.16)' : 'rgba(30, 41, 59, 0.6)';
ctx.fillRect(bx + 20, ry, boxW - 40, 48);
ctx.strokeStyle = it.col;
ctx.lineWidth = 1.5;
ctx.strokeRect(bx + 20, ry, boxW - 40, 48);
ctx.textAlign = 'left';
ctx.fillStyle = '#ffffff';
ctx.font = 'bold 11px monospace';
ctx.fillText(it.title, bx + 32, ry + 20);
ctx.fillStyle = '#94a3b8';
ctx.font = '10px monospace';
ctx.fillText(it.desc, bx + 32, ry + 36);
ctx.textAlign = 'right';
ctx.fillStyle = it.col;
ctx.font = 'bold 11px monospace';
ctx.fillText(it.status, bx + boxW - 32, ry + 28);});
}
if (isPaused) {
        const pw = 264, ph = 204;
        const px = W - pw - 16, py = 60;
        ctx.fillStyle = 'rgba(13, 19, 36, 0.96)';
        ctx.fillRect(px, py, pw, ph);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.strokeRect(px, py, pw, ph);

        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 13px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('SYSTEM PAUSED', px + pw / 2, py + 28);

        const btns = [
          { label: '▶ RESUME', y: py + 48, col: '#10b981' },
          { label: '↻ RESTART LEVEL', y: py + 98, col: '#f59e0b' },
          { label: '✕ EXIT TO MENU', y: py + 148, col: '#f43f5e' }
        ];
        btns.forEach(b => {
          ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
          ctx.fillRect(px + 18, b.y, pw - 36, 40);
          ctx.strokeStyle = b.col;
          ctx.strokeRect(px + 18, b.y, pw - 36, 40);
          ctx.fillStyle = b.col;
          ctx.font = 'bold 11px monospace';
          ctx.fillText(b.label, px + pw / 2, b.y + 24);
        });
      }
      // Boss HP Bar & Dramatic "BOSS FIGHT NOW!" Banner
      if (boss && boss.active && boss.hp > 0) {
        const bw = Math.min(440, W * 0.5);
        const bx = (W - bw) / 2;
        ctx.fillStyle = 'rgba(9, 13, 22, 0.9)';
        ctx.fillRect(bx, 74, bw, 22);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(bx + 2, 76, (bw - 4) * (boss.hp / boss.maxHp), 18);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText((boss.name || 'WARDEN.SYS') + ' // ' + Math.ceil(boss.hp) + ' HP', W / 2, 89);

        if (boss.bannerTimer > 0) {
          const alpha = Math.min(1, boss.bannerTimer);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.fillStyle = 'rgba(127, 29, 29, 0.92)';
          ctx.fillRect(W / 2 - 240, H * 0.34, 480, 56);
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 3;
          ctx.strokeRect(W / 2 - 240, H * 0.34, 480, 56);
          ctx.fillStyle = '#facc15';
          ctx.font = 'bold 20px monospace';
          ctx.fillText('⚠ BOSS FIGHT NOW: ' + (boss.name || 'WARDEN.SYS') + ' ⚠', W / 2, H * 0.34 + 35);
          ctx.restore();
        }
      }
// Level Cleared Banner
      if (levelCleared) {
        const lvlNames = ['LEVEL 01: GRAVITY FRACTURE', 'LEVEL 02: CHRONO COLLAPSE', 'LEVEL 03: KERNEL ZERO'];
        const titleTxt = currentLevel < 3 ? lvlNames[currentLevel - 1] + ' CLEARED!' : 'ALL 3 LEVELS CLEARED — CAMPAIGN COMPLETE!';
        const subTxt = currentLevel < 3 ? 'Press [N] for Next Level  ·  [R] Replay' : 'Difficulty ' + difficulty.toFixed(2) + 'x  ·  Press [N] to Loop Campaign';
        ctx.fillStyle = 'rgba(9, 13, 22, 0.94)';
        ctx.fillRect(W / 2 - 235, H / 2 - 70, 470, 140);
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 3;
        ctx.strokeRect(W / 2 - 235, H / 2 - 70, 470, 140);
        ctx.fillStyle = '#f59e0b';
        ctx.font = 'bold 16px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(titleTxt, W / 2, H / 2 - 18);
        ctx.fillStyle = '#38bdf8';
        ctx.font = '12px monospace';
        ctx.fillText(subTxt, W / 2, H / 2 + 20);
      }

// Split-Window Cinema Shutter Transition
if (shutterTimer < 1.3) {
const p = Math.min(1, shutterTimer / 1.3);
const ease = 1 - Math.pow(1 - p, 3);
const sh = (H / 2) * (1 - ease);
ctx.fillStyle = '#000000';
ctx.fillRect(0, 0, W, sh);
ctx.fillRect(0, H - sh, W, sh);
}
// Big Center Level Banner That Blurs & Fades Out in 2 Seconds
if (shutterTimer >= 1.2 && bannerTimer < 2.0) {
const t = bannerTimer / 2.0;
let blurPx = 0;
let alpha = 1;
if (t > 0.45) {
blurPx = ((t - 0.45) / 0.55) * 14;
alpha = Math.max(0, 1 - (t - 0.45) / 0.55);
}
ctx.save();
ctx.globalAlpha = alpha;
ctx.filter = 'blur(' + blurPx.toFixed(1) + 'px)';
ctx.textAlign = 'center';
ctx.fillStyle = '#f59e0b';
ctx.font = 'bold 15px monospace';
ctx.fillText('LEVEL 01 · QUANTUM SYNTH-RIFT', W / 2, H * 0.36);
ctx.fillStyle = '#ffffff';
ctx.font = 'bold 46px monospace';
ctx.shadowColor = '#000';
ctx.shadowBlur = 12;
ctx.fillText('GRAVITY FRACTURE', W / 2, H * 0.44);
ctx.restore();
}
}
requestAnimationFrame(loop);}
requestAnimationFrame(loop);
});
