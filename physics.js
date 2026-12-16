/* 抓準時機扭蛋機 — 設定與物理（瀏覽器與 Node 共用）
 * 座標：玻璃罩半徑 = 1，圓心為原點，y 軸向下。
 */
(function (root) {
  'use strict';

  const CFG = {
    types: {
      gold:   { c: '#ffc21a', n: '金色大獎', p: 20 },
      purple: { c: '#9b4dff', n: '紫色稀有', p: 4 },
      blue:   { c: '#2f86ff', n: '藍色普通', p: 1 },
      white:  { c: '#e8e4da', n: '白色槓龜', p: 0 }
    },
    mix: { gold: 1, purple: 2, blue: 5, white: 10 },
    CR: 0.135,          // 膠囊半徑
    HOLE_K: 1.35,       // 洞口半寬 = CR × 1.35
    G: 4.2,             // 重力
    STEP: 1 / 240,      // 固定物理步長（秒）
    STIR_FILL: 0.55,    // 攪拌力 0→1 秒數
    STIR_DROP: 0.25,    // 放開後歸零秒數
    AUTO_STIR: 0.7,     // 投幣自動翻攪起始值
    AUTO_DECAY: 0.9,    // 自動翻攪每秒衰減
    COUNTDOWN: 5,       // 投幣後倒數秒數，到 0 自動開閘
    SWIRL: 4,           // 攪拌旋轉力（規格原值 9 會讓膠囊全部貼壁繞圈）
    JITTER: 24,         // 攪拌隨機抖動強度
    TILT_PER_SHAKE: 0.41, // 規格原值 0.34 時連拍 3 下永遠到不了 1.0；0.41 才符合「約 1 秒內連拍 3 下觸發」
    TILT_DECAY: 0.22,
    TILT_RESET: 1.9,
    NUDGE_AFTER: 2.5,   // 開閘多久沒出蛋開始輕推
    NUDGE_EVERY: 0.7,
    // 投幾枚 → [這局最多出幾顆, 第一顆出蛋後閘門再開幾秒]；模擬：投 3 枚約五成拿 2 顆，投 5 枚約兩成 1 顆、五成多 2 顆、兩成 3 顆
    FIG_CHANCE: { white: 0.15, blue: 0.3, purple: 0.5, gold: 1 },   // 開出公仔的機率（使用者 12-16：要機率出現，不能每次都有）
    PRE_CATCH: [0.1, 0.6], // 開局前拍機台被抓（扣 1 枚）的機率：第一下、拍滿
    BETS: { 1: [1, 0], 3: [2, 0.35], 6: [3, 0.6] },   // 投幾枚 → [最多出幾顆, 第一顆出來後閘門再開幾秒]；3 顆是機率出現（使用者 12-16 說這樣很好）
    START_COINS: 20
  };

  function createWorld(cfg, rand) {
    rand = rand || Math.random;
    const CR = cfg.CR, HOLE = cfg.CR * cfg.HOLE_K, G = cfg.G;
    const RIM = Math.sqrt(1 - HOLE * HOLE);   // 洞口下緣的 y
    const LIM = 1 - CR;
    const balls = [];
    for (const k of Object.keys(cfg.mix)) for (let i = 0; i < cfg.mix[k]; i++) balls.push({ c: k, x: 0, y: 0, vx: 0, vy: 0 });
    for (let i = balls.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = balls[i]; balls[i] = balls[j]; balls[j] = t; }
    for (const b of balls) { b.x = (rand() - 0.5) * 1.3; b.y = -0.6 + rand() * 1.2; }
    // 角度 a 與轉速 sp 只影響畫面，不影響位置；初始角度由位置推出，不多消耗亂數（模擬結果不變）
    for (const b of balls) { b.a = ((b.x * 7.3 + b.y * 13.1) % 6.2832 + 6.2832) % 6.2832; b.sp = 0; }

    const w = { balls, CR, HOLE, RIM, stir: 0, auto: 0, gate: false, won: null, wins: [], maxWin: 1, winWin: 0, winT: 0, onHit: null, onWin: null };
    for (const b of balls) b.out = false;

    w.step = function (dt) {
      if (w.gate && w.wins.length) { w.winT += dt; if (w.winT >= w.winWin) w.gate = false; }
      const s = Math.max(w.stir, w.auto);
      for (const b of balls) {
        if (b.out) continue;
        b.vy += G * dt;
        if (s > 0) {
          const d = Math.hypot(b.x, b.y) || 1;
          // 隨機抖動依 √dt 縮放，換步長或幀率手感都一樣；依 dt 縮放會在小步長下互相抵消，膠囊只會繞圈貼壁
          const j = cfg.JITTER * s * Math.sqrt(dt);
          b.vx += (-b.y / d) * cfg.SWIRL * s * dt + (rand() - 0.5) * j;
          b.vy += (b.x / d) * cfg.SWIRL * s * dt + (rand() - 0.5) * j;
          if (b.y > 0.2) b.vy -= 14 * s * dt * rand();
        }
        b.vx *= 0.996; b.vy *= 0.996;
        b.x += b.vx * dt; b.y += b.vy * dt;
        // 幾乎靜止就停轉（靜摩擦）
        b.sp *= (b.vx * b.vx + b.vy * b.vy < 0.0225) ? 0.9 : 0.998; if (b.sp > 45) b.sp = 45; else if (b.sp < -45) b.sp = -45;
        b.a += b.sp * dt;
      }
      const m = CR * 2, m2 = m * m;
      for (let i = 0; i < balls.length; i++) {
        const a = balls[i]; if (a.out) continue;
        for (let j = i + 1; j < balls.length; j++) {
          const b = balls[j]; if (b.out) continue;
          const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
          if (d2 >= m2 || d2 < 1e-12) continue;
          const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, o = (m - d) / 2;
          a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o;
          const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          // 互撞時表面摩擦：只抵銷接觸面的打滑量，不會無限累積轉速
          const slip = (b.vx - a.vx) * -ny + (b.vy - a.vy) * nx - CR * (a.sp + b.sp);
          if (Math.abs(slip) > 0.15) { a.sp += 0.15 * slip / CR; b.sp += 0.15 * slip / CR; }
          if (rv < 0) { const k = -1.55 * rv / 2; a.vx -= k * nx; a.vy -= k * ny; b.vx += k * nx; b.vy += k * ny; if (w.onHit) w.onHit(-rv); }
        }
      }
      for (const b of balls) {
        if (b.out) continue;
        if (w.gate && Math.abs(b.x) < HOLE && b.y > 0) {
          // 洞口兩側的邊緣當成兩個點障礙，膠囊會被導進洞口
          for (let side = -1; side <= 1; side += 2) {
            const sx = side * HOLE, dx = b.x - sx, dy = b.y - RIM, d = Math.hypot(dx, dy);
            if (d < CR && d > 1e-9) {
              const nx = dx / d, ny = dy / d; b.x = sx + nx * CR; b.y = RIM + ny * CR;
              const vn = b.vx * nx + b.vy * ny; if (vn < 0) { b.vx -= 1.5 * vn * nx; b.vy -= 1.5 * vn * ny; }
            }
          }
          if (b.y > RIM) {
            const lim = HOLE - CR;
            if (b.x > lim) { b.x = lim; if (b.vx > 0) b.vx *= -0.3; } else if (b.x < -lim) { b.x = -lim; if (b.vx < 0) b.vx *= -0.3; }
            // 出蛋：可出多顆時閘門先不關，等滿額或時間到
            b.out = true; w.wins.push(b); if (!w.won) w.won = b;
            if (w.wins.length >= w.maxWin) w.gate = false;
            if (w.onWin) w.onWin(b);
          }
          continue;
        }
        const d = Math.hypot(b.x, b.y);
        if (d > LIM) {
          const nx = b.x / d, ny = b.y / d; b.x = nx * LIM; b.y = ny * LIM;
          const vn = b.vx * nx + b.vy * ny;
          if (vn > 0) { b.vx -= 1.5 * vn * nx; b.vy -= 1.5 * vn * ny; if (w.onHit) w.onHit(vn); }
          if (s === 0) { b.vx *= 0.97; b.vy *= 0.97; }
          // 貼著罩壁滾：不打滑時轉速 = -切向速度 / 半徑
          const vt = b.vx * -ny + b.vy * nx; if (Math.abs(vt) > 0.15) b.sp += (-vt / CR - b.sp) * 0.25;
        }
      }
    };

    // 開閘太久沒出蛋：把下半部膠囊往洞口輕推
    w.nudge = function () {
      for (const b of balls) { if (b.out) continue; if (b.y > 0.3) b.vx += -b.x * 0.8 + (rand() - 0.5) * 0.6; }
    };
    // 拍機台：dir = -1 左、1 右
    w.shake = function (dir) {
      for (const b of balls) { if (b.out) continue; b.vx += dir * (1.6 + rand() * 1.4); b.vy -= 0.6 + rand() * 1.6; }
    };
    // 抽出的膠囊從頂部放回（同色）
    w.respawn = function (b) { b.out = false; b.x = (rand() - 0.5) * 0.4; b.y = -0.75; b.vx = (rand() - 0.5) * 2; b.vy = 0; };
    // 新的一局：清掉上一局的出蛋紀錄，設定這局最多出幾顆
    w.reset = function (maxWin, winWin) { for (const b of w.wins) w.respawn(b); w.wins = []; w.won = null; w.winT = 0; w.maxWin = maxWin || 1; w.winWin = winWin || 0; };
    return w;
  }

  const api = { CFG, createWorld };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Gacha = api;
})(typeof window !== 'undefined' ? window : globalThis);
