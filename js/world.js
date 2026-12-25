/* Bloodshift: Facility 09 — procedural factory world, sector layouts and navigation. */
(function (root) {
  'use strict';

  var HW = 1.85;              // corridor half-width
  var HALF_X = 12, HALF_Z = 9; // outer footprint (metres); walkable inside is 23 x 17
  var WALL_H = 4.6;

  // Pool identifiers — order must match World.prototype._makePools.
  var BOX = 0, WALL = 1, FLOOR = 2, CEIL = 3, HAZARD = 4, DOOR = 5, LOCKER = 6,
      TERMINAL = 7, SIGN = 8, PIPE = 9, CRATE = 10, GRATE = 11, EXIT = 12,
      FUR = 13, TEETH = 14, HAIR = 15, LOGO = 16, BLOOD = 17, RUPTURE = 18, POOL_COUNT = 19;

  var LOOKS = [
    { fog: [0.070, 0.085, 0.105], density: 0.042, wall: [0.74, 0.80, 0.86], floor: [0.66, 0.70, 0.72], light: [0.72, 0.86, 1.00], accent: [1.00, 0.65, 0.20], ambient: 1.0 },
    { fog: [0.110, 0.072, 0.048], density: 0.046, wall: [0.88, 0.70, 0.56], floor: [0.66, 0.58, 0.50], light: [1.00, 0.74, 0.46], accent: [1.00, 0.48, 0.14], ambient: 1.05 },
    { fog: [0.075, 0.082, 0.070], density: 0.043, wall: [0.72, 0.80, 0.72], floor: [0.60, 0.64, 0.60], light: [0.86, 0.98, 0.86], accent: [0.50, 1.00, 0.58], ambient: 1.0 },
    { fog: [0.100, 0.060, 0.110], density: 0.050, wall: [0.84, 0.66, 0.85], floor: [0.62, 0.52, 0.63], light: [1.00, 0.68, 0.95], accent: [1.00, 0.42, 0.72], ambient: 1.0 },
    { fog: [0.060, 0.090, 0.080], density: 0.043, wall: [0.68, 0.82, 0.76], floor: [0.55, 0.66, 0.61], light: [0.70, 1.00, 0.90], accent: [0.40, 1.00, 0.70], ambient: 1.0 },
    { fog: [0.100, 0.082, 0.058], density: 0.046, wall: [0.84, 0.76, 0.62], floor: [0.63, 0.57, 0.46], light: [1.00, 0.88, 0.66], accent: [1.00, 0.78, 0.30], ambient: 1.0 },
    { fog: [0.070, 0.095, 0.130], density: 0.052, wall: [0.72, 0.84, 0.94], floor: [0.64, 0.72, 0.80], light: [0.76, 0.90, 1.00], accent: [0.60, 0.88, 1.00], ambient: 0.95 },
    { fog: [0.105, 0.075, 0.045], density: 0.048, wall: [0.82, 0.68, 0.52], floor: [0.58, 0.50, 0.40], light: [1.00, 0.78, 0.50], accent: [1.00, 0.52, 0.16], ambient: 1.0 },
    { fog: [0.115, 0.050, 0.048], density: 0.050, wall: [0.86, 0.62, 0.60], floor: [0.56, 0.42, 0.40], light: [1.00, 0.60, 0.50], accent: [1.00, 0.28, 0.20], ambient: 1.0 }
  ];

  function lcg(seed) {
    var s = (seed >>> 0) || 1;
    return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  }
  function makeCanvas(w, h, draw) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var ctx = c.getContext('2d'); draw(ctx, w, h); return c;
  }
  function speckle(ctx, w, h, n, alpha, r) {
    for (var i = 0; i < n; i++) {
      var g = Math.floor(r() * 110);
      ctx.fillStyle = 'rgba(' + g + ',' + g + ',' + g + ',' + (alpha * (0.3 + r() * 0.7)).toFixed(3) + ')';
      var s = 1 + Math.floor(r() * 3);
      ctx.fillRect(r() * w, r() * h, s, s);
    }
  }
  function stains(ctx, w, h, n, r, tint, a) {
    for (var i = 0; i < n; i++) {
      var x = r() * w, y = r() * h, rad = 18 + r() * 70;
      var g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, 'rgba(' + tint + ',' + a + ')'); g.addColorStop(1, 'rgba(' + tint + ',0)');
      ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  }
  function rivet(ctx, x, y, r) {
    ctx.fillStyle = 'rgba(15,18,20,0.75)'; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
    ctx.fillStyle = 'rgba(190,200,210,0.42)'; ctx.beginPath(); ctx.arc(x - r * 0.25, y - r * 0.25, r * 0.45, 0, 6.2832); ctx.fill();
  }
  // Run-down dressing: rust weeping down from a seam, and hairline cracks spidering out of it.
  function rustStreaks(ctx, w, h, n, r, alpha) {
    for (var i = 0; i < n; i++) {
      var x = r() * w, y = r() * h * 0.6, len = 30 + r() * 130, ww = 3 + r() * 13;
      var g = ctx.createLinearGradient(0, y, 0, y + len);
      g.addColorStop(0, 'rgba(126,60,20,' + (alpha * (0.55 + r() * 0.45)).toFixed(2) + ')');
      g.addColorStop(0.5, 'rgba(94,46,17,' + (alpha * 0.5).toFixed(2) + ')');
      g.addColorStop(1, 'rgba(70,34,12,0)');
      ctx.fillStyle = g; ctx.fillRect(x, y, ww, len);
    }
  }
  function cracks(ctx, w, h, n, r, len, alpha) {
    ctx.strokeStyle = 'rgba(10,9,8,' + alpha + ')'; ctx.lineWidth = 1.5;
    for (var i = 0; i < n; i++) {
      var x = r() * w, y = r() * h, a = r() * 6.28, steps = 4 + Math.floor(r() * 5), k;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (k = 0; k < steps; k++) { a += (r() - 0.5) * 1.4; x += Math.cos(a) * len / steps; y += Math.sin(a) * len / steps; ctx.lineTo(x, y); }
      ctx.stroke();
    }
  }

  // Decay overlay painted over every static surface: soot above, damp and dirt below, drips and scrapes.
  function grime(ctx, w, h, r) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(9,8,7,0.36)');
    g.addColorStop(0.45, 'rgba(14,12,10,0.06)');
    g.addColorStop(0.8, 'rgba(22,17,11,0.16)');
    g.addColorStop(1, 'rgba(7,6,5,0.38)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    stains(ctx, w, h, 10 + Math.floor(w * h / 26000), r, '18,14,9', 0.26);
    stains(ctx, w, h, 5 + Math.floor(w * h / 42000), r, '96,52,18', 0.18);
    for (var i = 0; i < 22; i++) {
      var x = r() * w, len = 20 + r() * h * 0.6, ww = 1 + r() * 5;
      var d = ctx.createLinearGradient(0, 0, 0, len);
      d.addColorStop(0, 'rgba(12,10,8,' + (0.2 + r() * 0.22).toFixed(2) + ')');
      d.addColorStop(1, 'rgba(12,10,8,0)');
      ctx.fillStyle = d; ctx.fillRect(x, 0, ww, len);
    }
    ctx.strokeStyle = 'rgba(200,190,170,0.09)'; ctx.lineWidth = 1;
    for (i = 0; i < 26; i++) {
      var sx0 = r() * w, sy0 = r() * h, sl = 10 + r() * 46, sa = r() * 6.28;
      ctx.beginPath(); ctx.moveTo(sx0, sy0); ctx.lineTo(sx0 + Math.cos(sa) * sl, sy0 + Math.sin(sa) * sl); ctx.stroke();
    }
  }
  var GRIME_CLEAN = { exit: 1, terminal: 1, fur: 1, hair: 1, teeth: 1, blood: 1, rupture: 1 };

  // Build the complete texture atlas of procedural canvases.
  function drawTextures(engine) {
    var T = {};
    function add(name, w, h, draw) {
      T[name] = engine.makeTexture(makeCanvas(w, h, function (c, cw, ch) {
        draw(c, cw, ch);
        if (!GRIME_CLEAN[name]) grime(c, cw, ch, r);
      }));
    }
    var r = lcg(9001);

    add('metal', 512, 512, function (c, w, h) {
      c.fillStyle = '#454d56'; c.fillRect(0, 0, w, h);
      for (var i = 0; i < 900; i++) {
        c.strokeStyle = 'rgba(' + (r() < 0.5 ? '210,220,230' : '10,12,14') + ',' + (0.03 + r() * 0.07).toFixed(3) + ')';
        c.lineWidth = 1; var x = r() * w; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + (r() * 8 - 4), h); c.stroke();
      }
      c.strokeStyle = 'rgba(8,10,12,0.8)'; c.lineWidth = 4;
      c.strokeRect(0, 0, w, h); c.beginPath(); c.moveTo(0, 256); c.lineTo(w, 256); c.moveTo(256, 0); c.lineTo(256, h); c.stroke();
      c.strokeStyle = 'rgba(160,170,180,0.16)'; c.lineWidth = 1;
      c.strokeRect(3, 3, w - 6, h - 6);
      for (var k = 0; k < 12; k++) { rivet(c, 14, 14 + k * 44, 4); rivet(c, w - 14, 14 + k * 44, 4); }
      rustStreaks(c, w, h, 22, r, 0.42); stains(c, w, h, 16, r, '20,14,8', 0.3); speckle(c, w, h, 1800, 0.14, r);
    });

    add('panel', 512, 512, function (c, w, h) {
      c.fillStyle = '#5b626c'; c.fillRect(0, 0, w, h);
      for (var y = 0; y < h; y += 16) {
        c.fillStyle = y % 32 ? 'rgba(12,14,18,0.22)' : 'rgba(190,200,210,0.07)'; c.fillRect(0, y, w, 3);
        c.fillStyle = 'rgba(10,12,15,0.16)'; c.fillRect(0, y + 8, w, 2);
      }
      c.fillStyle = 'rgba(14,16,20,0.55)'; c.fillRect(0, 0, 5, h); c.fillRect(w - 5, 0, 5, h);
      c.fillStyle = 'rgba(170,180,190,0.14)'; c.fillRect(5, 0, 2, h); c.fillRect(w - 7, 0, 2, h);
      for (var k = 0; k < 16; k++) { rivet(c, 16, 16 + k * 31, 3.4); rivet(c, w - 16, 16 + k * 31, 3.4); }
      c.strokeStyle = 'rgba(18,15,12,0.35)'; c.lineWidth = 2;
      for (var s = 0; s < 4; s++) {
        c.beginPath(); var x = 40 + r() * 420, yy = r() * 480; c.moveTo(x, yy);
        for (var j = 0; j < 4; j++) { x += r() * 24 - 12; yy += 10 + r() * 26; c.lineTo(x, yy); }
        c.stroke();
      }
      stains(c, 20, 470, 9, r, '22,15,8', 0.32); stains(c, w, h, 8, r, '8,10,12', 0.3); speckle(c, w, h, 1600, 0.11, r);
      // neglected for years: rust weeping from the wall channel, paint flaking off in patches
      rustStreaks(c, w, h, 26, r, 0.4);
      for (var pf = 0; pf < 12; pf++) {
        var px = r() * w, py = r() * h, pr = 10 + r() * 26;
        c.fillStyle = 'rgba(58,52,46,' + (0.4 + r() * 0.3).toFixed(2) + ')';
        c.beginPath(); c.ellipse(px, py, pr, pr * (0.6 + r() * 0.7), r() * 3.2, 0, 6.2832); c.fill();
        c.strokeStyle = 'rgba(190,190,185,0.18)'; c.lineWidth = 1.5; c.stroke();
      }
      cracks(c, w, h, 5, r, 70, 0.4);
    });

    add('concrete', 512, 512, function (c, w, h) {
      c.fillStyle = '#6d6a64'; c.fillRect(0, 0, w, h);
      stains(c, w, h, 26, r, '28,24,20', 0.22); stains(c, w, h, 10, r, '190,185,175', 0.10);
      c.strokeStyle = 'rgba(22,20,18,0.5)'; c.lineWidth = 3;
      c.strokeRect(0, 0, w, h); c.strokeStyle = 'rgba(15,13,11,0.35)'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(0, 256); c.lineTo(w, 256); c.moveTo(256, 0); c.lineTo(256, h); c.stroke();
      c.strokeStyle = 'rgba(18,16,14,0.5)'; c.lineWidth = 2;
      for (var s = 0; s < 5; s++) {
        c.beginPath(); var x = r() * w, y = r() * h; c.moveTo(x, y);
        for (var j = 0; j < 6; j++) { x += (r() - 0.5) * 60; y += 14 + r() * 34; c.lineTo(x, y); }
        c.stroke();
      }
      speckle(c, w, h, 3000, 0.13, r);
      // damp floor: dark water stains and hairline cracks spreading from the expansion joints
      stains(c, w, h, 14, r, '18,20,18', 0.3); cracks(c, w, h, 12, r, 120, 0.5);
      rustStreaks(c, w, h, 8, r, 0.3);
    });

    add('ceiling', 256, 256, function (c, w, h) {
      c.fillStyle = '#34383e'; c.fillRect(0, 0, w, h);
      for (var y = 0; y < h; y += 16) {
        c.fillStyle = 'rgba(8,9,11,0.55)'; c.fillRect(0, y, w, 5);
        c.fillStyle = 'rgba(160,170,185,0.12)'; c.fillRect(0, y + 5, w, 2);
      }
      c.fillStyle = 'rgba(8,9,11,0.7)'; c.fillRect(0, 0, 6, h); c.fillRect(w - 6, 0, 6, h);
      speckle(c, w, h, 500, 0.1, r); stains(c, w, h, 6, r, '20,14,8', 0.3);
      // leaking roof: rust-brown tide rings and ceiling panels that have fallen in
      stains(c, w, h, 9, r, '46,30,12', 0.34); rustStreaks(c, w, h, 14, r, 0.42);
      for (var hole = 0; hole < 3; hole++) {
        var hx = 20 + r() * (w - 70), hy = 20 + r() * (h - 70), hw = 22 + r() * 34, hh = 14 + r() * 22;
        c.fillStyle = '#07080a'; c.beginPath(); c.moveTo(hx, hy);
        c.lineTo(hx + hw * 0.5, hy - 4 + r() * 8); c.lineTo(hx + hw, hy + r() * 5); c.lineTo(hx + hw - 3 + r() * 6, hy + hh);
        c.lineTo(hx + hw * 0.4, hy + hh + r() * 4); c.lineTo(hx - 2 + r() * 4, hy + hh * 0.7); c.closePath(); c.fill();
        c.strokeStyle = 'rgba(120,90,60,0.4)'; c.lineWidth = 1.5; c.stroke();
      }
    });

    add('hazard', 256, 256, function (c, w, h) {
      c.fillStyle = '#c9971b'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#17181a';
      for (var i = -h; i < w + h; i += 64) {
        c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 32, 0); c.lineTo(i + 32 + h, h); c.lineTo(i + h, h); c.closePath(); c.fill();
      }
      for (var k = 0; k < 85; k++) {
        c.fillStyle = 'rgba(' + (r() < 0.55 ? '58,52,44' : '8,8,9') + ',' + (0.2 + r() * 0.5).toFixed(3) + ')';
        c.fillRect(r() * w, r() * h, 2 + r() * 22, 1 + r() * 4);
      }
      stains(c, w, h, 8, r, '30,24,15', 0.36); speckle(c, w, h, 500, 0.18, r);
    });

    add('door', 256, 384, function (c, w, h) {
      c.fillStyle = '#5d646c'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#3a4047'; c.fillRect(10, 10, w - 20, h - 20);
      c.fillStyle = '#666e77'; c.fillRect(22, 22, w - 44, h - 44);
      for (var y = 30; y < h - 80; y += 34) { c.fillStyle = 'rgba(12,14,17,0.28)'; c.fillRect(34, y, w - 68, 5); c.fillStyle = 'rgba(190,200,210,0.10)'; c.fillRect(34, y + 5, w - 68, 2); }
      c.fillStyle = '#11161a'; c.fillRect(64, 56, w - 128, 54);
      c.fillStyle = 'rgba(120,160,170,0.18)'; c.fillRect(68, 60, w - 136, 8);
      c.fillStyle = '#c9971b'; c.fillRect(22, h - 74, w - 44, 24);
      c.fillStyle = '#17181a';
      for (var i = -30; i < w + 30; i += 36) { c.beginPath(); c.moveTo(i, h - 74); c.lineTo(i + 18, h - 74); c.lineTo(i + 36, h - 50); c.lineTo(i + 18, h - 50); c.closePath(); c.fill(); }
      c.fillStyle = '#1c1f22'; c.beginPath(); c.arc(w - 46, h * 0.56, 10, 0, 6.2832); c.fill();
      c.strokeStyle = '#9aa3ab'; c.lineWidth = 5; c.beginPath(); c.moveTo(w - 46, h * 0.56); c.lineTo(w - 78, h * 0.56); c.stroke();
      for (var k = 0; k < 8; k++) { rivet(c, 18, 26 + k * 46, 4); rivet(c, w - 18, 26 + k * 46, 4); }
      c.fillStyle = 'rgba(235,230,215,0.72)'; c.font = 'bold 20px monospace'; c.textAlign = 'center'; c.fillText('LOCKDOWN', w / 2, h - 22);
      stains(c, w, h, 12, r, '28,18,10', 0.3); speckle(c, w, h, 900, 0.12, r);
    });

    add('locker', 256, 256, function (c, w, h) {
      c.fillStyle = '#3f5665'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#4b6678'; c.fillRect(14, 14, w - 28, h - 28);
      c.strokeStyle = 'rgba(9,14,18,0.65)'; c.lineWidth = 4; c.strokeRect(14, 14, w - 28, h - 28);
      for (var i = 0; i < 5; i++) { c.fillStyle = '#141b21'; c.fillRect(62, 34 + i * 11, w - 124, 5); c.fillStyle = 'rgba(170,200,215,0.2)'; c.fillRect(62, 39 + i * 11, w - 124, 2); }
      for (i = 0; i < 4; i++) { c.fillStyle = '#141b21'; c.fillRect(62, 150 + i * 10, w - 124, 4); }
      c.fillStyle = '#b9c2c8'; c.fillRect(w - 48, 108, 12, 46); c.fillStyle = '#20262b'; c.fillRect(w - 45, 112, 6, 18);
      c.fillStyle = '#d9c27a'; c.fillRect(34, 42, 30, 18); c.fillStyle = '#2a2415'; c.font = 'bold 12px monospace'; c.textAlign = 'center'; c.fillText('A' + (1 + Math.floor(r() * 9)) + '7', 49, 55);
      stains(c, w, h, 8, r, '84,44,18', 0.42); stains(c, w, h, 5, r, '12,14,16', 0.3); speckle(c, w, h, 700, 0.12, r);
    });

    add('terminal', 256, 256, function (c, w, h) {
      c.fillStyle = '#20262a'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#0d1113'; c.fillRect(12, 12, w - 24, h - 24);
      c.fillStyle = '#2b1d08'; c.fillRect(24, 24, w - 48, 104);
      var g = c.createLinearGradient(0, 24, 0, 128); g.addColorStop(0, '#ffb21c'); g.addColorStop(1, '#b0660a');
      c.fillStyle = g; c.fillRect(30, 30, w - 60, 92);
      c.fillStyle = 'rgba(20,12,2,0.85)'; c.font = 'bold 22px monospace'; c.textAlign = 'left';
      c.fillText('LOCK // SECURE', 40, 62); c.font = 'bold 15px monospace'; c.fillText('> AWAITING INPUT', 40, 86);
      c.fillStyle = 'rgba(20,12,2,0.35)';
      for (var y = 34; y < 118; y += 4) c.fillRect(30, y, w - 60, 1);
      for (var row = 0; row < 2; row++) for (var col = 0; col < 4; col++) {
        c.fillStyle = row === 1 && col === 3 ? '#c9472b' : '#515b63'; c.fillRect(38 + col * 46, 148 + row * 42, 36, 32);
        c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(38 + col * 46, 174 + row * 42, 36, 6);
      }
      c.fillStyle = '#c9971b'; c.fillRect(12, h - 26, w - 24, 12);
      c.fillStyle = '#17181a'; for (var i = -20; i < w + 20; i += 22) { c.beginPath(); c.moveTo(i, h - 26); c.lineTo(i + 11, h - 26); c.lineTo(i + 23, h - 14); c.lineTo(i + 12, h - 14); c.closePath(); c.fill(); }
      speckle(c, w, h, 300, 0.2, r);
    });

    add('crate', 256, 256, function (c, w, h) {
      c.fillStyle = '#4b4a3c'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#575646'; c.fillRect(14, 14, w - 28, h - 28);
      c.strokeStyle = '#2a2a20'; c.lineWidth = 14; c.strokeRect(8, 8, w - 16, h - 16);
      c.strokeStyle = 'rgba(20,20,14,0.55)'; c.lineWidth = 8;
      c.beginPath(); c.moveTo(22, 22); c.lineTo(w - 22, h - 22); c.moveTo(w - 22, 22); c.lineTo(22, h - 22); c.stroke();
      c.strokeStyle = 'rgba(160,150,115,0.22)'; c.lineWidth = 2; c.strokeRect(24, 24, w - 48, h - 48);
      c.fillStyle = 'rgba(225,215,190,0.62)'; c.font = 'bold 30px sans-serif'; c.textAlign = 'center';
      c.fillText('AMBER', w / 2, 96); c.font = 'bold 18px monospace'; c.fillText('FRAGILE · 07', w / 2, 196);
      for (var k = 0; k < 4; k++) for (var j = 0; j < 4; j++) rivet(c, 26 + j * 68, 26 + k * 68, 3.4);
      stains(c, w, h, 9, r, '20,18,10', 0.35); speckle(c, w, h, 600, 0.12, r);
      stains(c, w, h, 8, r, '34,60,26', 0.22); rustStreaks(c, 22, h, 6, r, 0.4);   // damp mould and rusted strapping
    });

    add('pipe', 256, 256, function (c, w, h) {
      var g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#3d3a36'); g.addColorStop(0.35, '#7b5a3f'); g.addColorStop(0.55, '#64432c'); g.addColorStop(1, '#2e2a26');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(10,10,10,0.5)'; c.fillRect(0, 0, w, 8); c.fillRect(0, h - 8, w, 8);
      for (var i = 0; i < 3; i++) {
        var x = 20 + i * 92; c.fillStyle = '#3c3f42'; c.fillRect(x, 0, 22, h);
        c.fillStyle = 'rgba(190,195,200,0.18)'; c.fillRect(x + 2, 0, 5, h);
        c.fillStyle = 'rgba(8,8,8,0.5)'; c.fillRect(x + 19, 0, 4, h);
      }
      stains(c, w, h, 10, r, '112,56,20', 0.4); speckle(c, w, h, 800, 0.15, r);
    });
    add('grate', 256, 256, function (c, w, h) {
      c.fillStyle = '#0b0d0f'; c.fillRect(0, 0, w, h);
      for (var i = 0; i < w; i += 22) {
        c.fillStyle = 'rgba(118,130,140,0.65)'; c.fillRect(i, 0, 5, h);
        c.fillStyle = 'rgba(110,120,130,0.5)'; c.fillRect(0, i, w, 4);
        c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(i + 5, 0, 3, h); c.fillRect(0, i + 4, w, 3);
      }
      speckle(c, w, h, 300, 0.22, r);
    });
    add('exit', 256, 128, function (c, w, h) {
      c.fillStyle = '#08130c'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#78ffb0'; c.lineWidth = 5; c.strokeRect(6, 6, w - 12, h - 12);
      c.shadowColor = '#58ff9a'; c.shadowBlur = 14; c.fillStyle = '#c8ffdc'; c.textAlign = 'center';
      c.font = 'bold 66px sans-serif'; c.fillText('EXIT', w / 2, 74);
      c.shadowBlur = 0; c.font = 'bold 15px monospace'; c.fillText('SORTIE  ·  ISSUE', w / 2, 102);
      for (var y = 0; y < h; y += 4) { c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(0, y, w, 1); }
    });

    // Monster fur (opaque undercoat): dense short strands in matted clumps; grayscale so the monster's tint colours it.
    add('fur', 256, 256, function (c, w, h) {
      c.fillStyle = '#585858'; c.fillRect(0, 0, w, h);
      for (var k = 0; k < 30; k++) {
        var bx = r() * w, by = r() * h;
        c.fillStyle = 'rgba(0,0,0,' + (0.1 + r() * 0.18).toFixed(2) + ')';
        c.beginPath(); c.ellipse(bx, by, 8 + r() * 20, 16 + r() * 34, 0, 0, 6.2832); c.fill();
      }
      // strands follow a few flow lines so the undercoat lies in combed locks instead of uniform noise
      for (var i = 0; i < 5600; i++) {
        var x = r() * w, y = r() * h, len = 14 + r() * 40, flow = Math.sin((x / w) * 6.2832) * 6, dx = flow + (r() - 0.5) * 8;
        var g = 24 + Math.floor(r() * 200); if (r() < 0.04) g = 250;
        c.strokeStyle = 'rgba(' + g + ',' + g + ',' + g + ',' + (0.25 + r() * 0.55).toFixed(2) + ')';
        c.lineWidth = 0.5 + r() * 1.1;
        c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + dx * 0.5, y + len * 0.5, x + dx, y + len); c.stroke();
      }
    });
    // Monster hair cards: long, tapered, overlapping real-hair strands, dark at the root and sun-bleached at the tip.
    // The shader alpha-tests (uHair) so each card is cut into ragged locks that read as fur against the body.
    add('hair', 512, 512, function (c, w, h) {
      c.clearRect(0, 0, w, h);
      var clumps = [], k;
      for (k = 0; k < 44; k++) clumps.push({ x: r() * w, w: 16 + r() * 44, bend: (r() - 0.5) * 100, len: 150 + r() * 200 });
      c.lineCap = 'round';
      for (var i = 0; i < 4200; i++) {
        var cl = clumps[Math.floor(r() * clumps.length)];
        var x = cl.x + (r() - 0.5) * cl.w * 2, y0 = r() * h * 0.5;
        var len = cl.len * (0.45 + r() * 0.65), bend = cl.bend * (0.4 + r() * 0.9), wob = (r() - 0.5) * 16;
        var g = 26 + Math.floor(r() * 200); if (r() < 0.05) g = 238 + Math.floor(r() * 17);
        var lw = 0.7 + r() * 1.8, steps = 7, px = x, py = y0;
        for (var s = 1; s <= steps; s++) {
          var t = s / steps, nx = x + bend * t * t + wob * Math.sin(t * 3.1 + i), ny = y0 + len * t;
          var sg = Math.min(255, Math.floor(g * (0.45 + 0.85 * t)));
          c.strokeStyle = 'rgba(' + sg + ',' + sg + ',' + sg + ',' + (0.72 + 0.24 * t).toFixed(2) + ')';
          c.lineWidth = lw * (1.25 - 0.9 * t);
          c.beginPath(); c.moveTo(px, py); c.lineTo(nx, ny); c.stroke();
          px = nx; py = ny;
        }
      }
      // stray flyaway wisps curling out of the locks catch the light
      for (var f = 0; f < 300; f++) {
        var fx = r() * w, fy = r() * h, fl = 30 + r() * 80, fa = r() * 6.28, fg = 40 + Math.floor(r() * 200);
        c.strokeStyle = 'rgba(' + fg + ',' + fg + ',' + fg + ',0.85)'; c.lineWidth = 0.6 + r() * 0.9;
        c.beginPath(); c.moveTo(fx, fy); c.quadraticCurveTo(fx + Math.cos(fa) * fl * 0.5 + (r() - 0.5) * 26, fy + Math.sin(fa) * fl * 0.5, fx + Math.cos(fa) * fl, fy + Math.sin(fa) * fl); c.stroke();
      }
    });
    // Monster teeth: ivory gradient from the gum line, with stains and hairline cracks.
    add('teeth', 128, 128, function (c, w, h) {
      var gr = c.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#7d6a45'); gr.addColorStop(0.22, '#e2d7b4'); gr.addColorStop(0.75, '#f2ead0'); gr.addColorStop(1, '#c9bc95');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      for (var k = 0; k < 34; k++) { c.fillStyle = 'rgba(88,66,36,' + (0.05 + r() * 0.13).toFixed(2) + ')'; c.fillRect(r() * w, r() * h, 1 + r() * 3, 10 + r() * 44); }
      c.strokeStyle = 'rgba(80,58,28,0.4)'; c.lineWidth = 1;
      for (var i = 0; i < 9; i++) { var x = r() * w, y = r() * h * 0.7; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 16, y + 14 + r() * 28); c.stroke(); }
      speckle(c, w, h, 130, 0.16, r);
    });

    // The facility logo, painted on corridor walls: dead clock-gear at 02:13 beside the wordmark.
    add('logo', 768, 256, function (c, w, h) {
      var bg = c.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#1a2026'); bg.addColorStop(1, '#090c0f');
      c.fillStyle = bg; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#ffb21c'; c.lineWidth = 5; c.strokeRect(5, 5, w - 10, h - 10);
      c.strokeStyle = 'rgba(255,255,255,.13)'; c.lineWidth = 1; c.strokeRect(12, 12, w - 24, h - 24);
      c.save(); c.translate(112, 124);
      for (var t = 0; t < 12; t++) {
        c.save(); c.rotate(t * Math.PI / 6);
        c.fillStyle = '#4b545e'; c.strokeStyle = '#05070a'; c.lineWidth = 3;
        c.beginPath(); if (c.roundRect) c.roundRect(-10, -98, 20, 28, 4); else c.rect(-10, -98, 20, 28); c.fill(); c.stroke();
        c.restore();
      }
      c.beginPath(); c.arc(0, 0, 82, 0, 6.2832); c.fillStyle = '#3e4751'; c.fill(); c.lineWidth = 5; c.strokeStyle = '#05070a'; c.stroke();
      c.beginPath(); c.arc(0, 0, 69, 0, 6.2832); c.fillStyle = '#080b0e'; c.fill(); c.lineWidth = 4; c.strokeStyle = '#9c1616'; c.stroke();
      c.beginPath(); c.arc(0, 0, 59, 0, 6.2832); c.fillStyle = '#0e1318'; c.fill();
      c.strokeStyle = '#d7ccb8'; c.lineWidth = 3; c.lineCap = 'round';
      for (t = 0; t < 12; t++) { var a = t * Math.PI / 6; c.beginPath(); c.moveTo(Math.sin(a) * 55, -Math.cos(a) * 55); c.lineTo(Math.sin(a) * 46, -Math.cos(a) * 46); c.stroke(); }
      function hand(angleDeg, len, width, color) {
        c.save(); c.rotate(angleDeg * Math.PI / 180); c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round';
        c.beginPath(); c.moveTo(0, 8); c.lineTo(0, -len); c.stroke(); c.restore();
      }
      hand(78, 48, 5, '#f3ede1'); hand(66.5, 31, 8, '#ffb21c');
      c.fillStyle = '#ffb21c'; c.beginPath(); c.arc(0, 0, 8, 0, 6.2832); c.fill();
      c.fillStyle = '#1a0a04'; c.beginPath(); c.arc(0, 0, 3, 0, 6.2832); c.fill();
      c.fillStyle = '#ffb21c'; c.font = 'bold 19px Impact, "Arial Black", sans-serif'; c.textAlign = 'center'; c.fillText('09', 0, 46);
      c.fillStyle = '#b51717';
      c.beginPath(); c.moveTo(-48, 68); c.bezierCurveTo(-42, 88, -40, 106, -46, 120); c.bezierCurveTo(-50, 130, -62, 127, -61, 116); c.bezierCurveTo(-59, 100, -52, 84, -48, 68); c.fill();
      c.beginPath(); c.moveTo(4, 76); c.bezierCurveTo(7, 92, 10, 104, 5, 114); c.bezierCurveTo(2, 122, -8, 119, -8, 110); c.bezierCurveTo(-7, 98, 0, 88, 4, 76); c.fill();
      c.beginPath(); c.moveTo(46, 72); c.bezierCurveTo(51, 86, 54, 98, 49, 108); c.bezierCurveTo(46, 115, 37, 112, 37, 104); c.bezierCurveTo(38, 92, 42, 84, 46, 72); c.fill();
      c.beginPath(); c.arc(-47, 132, 5, 0, 6.2832); c.fill();
      c.beginPath(); c.arc(4, 124, 4, 0, 6.2832); c.fill();
      c.beginPath(); c.arc(48, 117, 3.5, 0, 6.2832); c.fill();
      c.restore();
      c.fillStyle = '#ffb21c'; c.fillRect(196, 32, 4, 192);
      c.fillStyle = '#c41b1b'; c.fillRect(196, 112, 4, 96);
      c.textAlign = 'left'; c.textBaseline = 'alphabetic';
      c.font = '900 86px Impact, "Arial Black", "Helvetica Neue", sans-serif';
      var bw = c.measureText('BLOOD').width, sw = c.measureText('SHIFT').width, sx = 214 + Math.max(0, (w - 228 - (bw + sw + 6)) / 2);
      c.fillStyle = 'rgba(40,3,4,.9)'; c.fillText('BLOOD', sx + 4, 135); c.fillText('SHIFT', sx + bw + 10, 135);
      c.fillStyle = '#f0e9dc'; c.fillText('BLOOD', sx, 130);
      c.fillStyle = '#dd2a24'; c.fillText('SHIFT', sx + bw + 6, 130);
      c.fillStyle = 'rgba(255,60,40,.55)'; c.fillRect(sx + bw + 16, 90, sw - 10, 4);
      c.fillStyle = '#ffb21c'; c.font = '900 27px "Arial Black", Impact, sans-serif'; c.fillText('FACILITY 09', sx, 168);
      c.fillStyle = 'rgba(230,220,205,.72)'; c.font = 'bold 13px "Courier New", monospace'; c.fillText('NOBODY CLOCKS OUT', sx, 190);
      c.fillStyle = '#961314'; c.fillRect(sx + bw - 3, 132, 4, 22);
      c.beginPath(); c.arc(sx + bw - 1, 160, 3, 0, 6.2832); c.fill();
      speckle(c, w, h, 420, 0.22, r); stains(c, w, h, 8, r, '20,12,8', 0.26);
    });

    // Blood on the walls: a transparent splatter card with a central smear, a dragging handprint
    // and long drips running down the wall. Rendered alpha-cut (see Engine.decalPool).
    add('blood', 512, 512, function (c, w, h) {
      function blob(x, y, rx, ry, rot, col) {
        c.save(); c.translate(x, y); c.rotate(rot || 0); c.fillStyle = col;
        c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, 6.2832); c.fill(); c.restore();
      }
      // broad smeared impact, dark at the edges and wetter/brighter in the middle
      blob(265, 170, 115, 62, -0.18, 'rgba(58,3,5,0.94)');
      blob(250, 158, 88, 44, -0.12, 'rgba(104,6,8,0.96)');
      blob(288, 186, 56, 30, 0.2, 'rgba(142,10,11,0.92)');
      for (var i = 0; i < 58; i++) {
        var a = r() * 6.2832, rr = Math.pow(r(), 0.65) * 190, x = 260 + Math.cos(a) * rr, y = 172 + Math.sin(a) * rr * 0.58;
        blob(x, y, 4 + r() * 19, 3 + r() * 11, r() * 3.14, r() < 0.35 ? 'rgba(150,12,12,0.94)' : 'rgba(78,4,6,0.95)');
      }
      // flecks flung further out
      for (i = 0; i < 46; i++) {
        var fa = r() * 6.2832, fr = 170 + r() * 75;
        blob(260 + Math.cos(fa) * fr, 168 + Math.sin(fa) * fr * 0.62, 1.5 + r() * 5.5, 1.5 + r() * 4.5, r() * 3.14, 'rgba(112,7,9,0.93)');
      }
      // long running drips with pooled beads at the tips
      for (i = 0; i < 22; i++) {
        var dx = 142 + r() * 236, dy = 150 + r() * 118, dl = 100 + r() * 235, dw = 3 + r() * 11;
        var gd = c.createLinearGradient(0, dy, 0, dy + dl);
        gd.addColorStop(0, 'rgba(118,8,10,0.95)'); gd.addColorStop(0.55, 'rgba(92,5,7,0.93)'); gd.addColorStop(1, 'rgba(66,3,5,0.9)');
        c.fillStyle = gd; c.beginPath();
        c.moveTo(dx - dw * 0.55, dy); c.quadraticCurveTo(dx - dw * 0.32, dy + dl * 0.55, dx - dw * 0.28, dy + dl);
        c.quadraticCurveTo(dx, dy + dl + dw * 1.25, dx + dw * 0.28, dy + dl);
        c.quadraticCurveTo(dx + dw * 0.32, dy + dl * 0.55, dx + dw * 0.55, dy); c.closePath(); c.fill();
        blob(dx, dy + dl + dw * 0.55, dw * 0.6, dw * 0.82, 0, 'rgba(104,6,8,0.96)');
      }
      // a splayed, dragged handprint below the smear
      c.save(); c.translate(128, 392); c.rotate(-0.24);
      blob(0, 2, 23, 27, 0, 'rgba(104,6,8,0.9)');
      var fingers = [[-22, -19, -0.34], [-10, -31, -0.12], [3, -34, 0.04], [16, -30, 0.2], [27, -17, 0.42]];
      for (i = 0; i < fingers.length; i++) blob(fingers[i][0], fingers[i][1], 6.5, 18, fingers[i][2], 'rgba(116,8,10,0.9)');
      for (i = 0; i < 5; i++) blob(-15 + i * 8, 24 + r() * 8, 3 + r() * 2, 22 + r() * 24, -0.08, 'rgba(94,5,7,0.88)');
      c.restore();
      // a second, fainter claw-drag lower right
      c.save(); c.translate(386, 356); c.rotate(0.34);
      for (i = 0; i < 4; i++) blob(-18 + i * 11, 6 + i * 3, 4.2, 42 - i * 5, 0, 'rgba(98,7,9,0.82)');
      c.restore();
    });

    // Unreachable high wall ruptures: a torn, jagged cavity with black depth and dried dark-red rims.
    add('rupture', 256, 256, function (c, w, h) {
      function jag(radius, jitter, seed) {
        var pts = [], n = 15, k;
        for (k = 0; k < n; k++) {
          var a = k / n * 6.2832, rr = radius + Math.sin(k * 2.7 + seed) * jitter + (r() - 0.5) * jitter * 0.8;
          pts.push([128 + Math.cos(a) * rr * 1.16, 128 + Math.sin(a) * rr * 0.86]);
        }
        c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
        for (k = 1; k < n; k++) c.lineTo(pts[k][0], pts[k][1]);
        c.closePath();
      }
      jag(109, 14, 1.3); c.fillStyle = 'rgba(52,29,21,0.98)'; c.fill(); c.lineWidth = 7; c.strokeStyle = 'rgba(93,13,14,0.95)'; c.stroke();
      jag(91, 13, 2.7); c.fillStyle = '#110708'; c.fill(); c.lineWidth = 4; c.strokeStyle = 'rgba(78,6,8,0.96)'; c.stroke();
      jag(74, 15, 4.1); c.fillStyle = '#020203'; c.fill();
      // torn metal shards curling into the hole
      for (var k = 0; k < 9; k++) {
        var a = r() * 6.2832, x = 128 + Math.cos(a) * 82, y = 128 + Math.sin(a) * 65, s = 9 + r() * 13;
        c.save(); c.translate(x, y); c.rotate(a + 1.57); c.fillStyle = r() < 0.5 ? 'rgba(76,68,62,0.96)' : 'rgba(42,36,32,0.96)';
        c.beginPath(); c.moveTo(-s, 0); c.lineTo(0, -s * 0.7); c.lineTo(s, 0); c.lineTo(0, s * 0.45); c.closePath(); c.fill(); c.restore();
      }
      // wet dark streaks weeping from the lip
      for (var d = 0; d < 5; d++) {
        var sx = 96 + r() * 66, sy = 198 + r() * 12, sw = 3 + r() * 5;
        c.fillStyle = 'rgba(88,6,8,0.95)'; c.fillRect(sx, sy, sw, 16 + r() * 22);
        c.beginPath(); c.arc(sx + sw / 2, sy + 16 + r() * 20, sw * 0.65, 0, 6.2832); c.fill();
      }
    });

    // One stencilled sector sign per zone, so every factory hall is named in-world.
    T._signCanvases = [];
    if (root.PUZZLES && root.PUZZLES.SECTORS) {
      root.PUZZLES.SECTORS.forEach(function (sec, zi) {
        var cv = makeCanvas(768, 192, function (c, w, h) {
          c.fillStyle = '#12161a'; c.fillRect(0, 0, w, h);
          c.fillStyle = '#1c2228'; c.fillRect(8, 8, w - 16, h - 16);
          c.strokeStyle = '#ffb21c'; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16);
          c.fillStyle = '#ffb21c'; c.fillRect(22, 24, 186, h - 48);
          c.fillStyle = '#17120a'; c.font = 'bold 78px sans-serif'; c.textAlign = 'center'; c.fillText('0' + (zi + 1), 115, 122);
          c.textAlign = 'left'; c.fillStyle = '#f2e9dc'; c.font = 'bold 56px sans-serif';
          c.fillText(sec.name.toUpperCase(), 232, 92);
          c.fillStyle = '#b9aa95'; c.font = 'bold 27px monospace'; c.fillText(sec.sub || '', 234, 142);
          c.fillStyle = 'rgba(0,0,0,0.22)'; for (var y = 10; y < h; y += 5) c.fillRect(10, y, w - 20, 1);
          speckle(c, w, h, 360, 0.26, r);
        });
        T._signCanvases.push(cv);
        T['sign' + zi] = engine.makeTexture(cv);
      });
    }
    T._signs = T._signCanvases; delete T._signCanvases;
    return T;
  }

  // Accumulates static geometry grouped per texture pool. Each vertex is pos3 + norm3 + uv2.
  function MeshBuilder() {
    this.v = []; this.i = []; this._idx = []; this.pools = []; this.indexOffsets = [];
    this._cur = 0;
  }
  // Geometry for different pools is emitted in any order; finish() concatenates each
  // pool's triangles into one index buffer so every pool gets a contiguous range.
  MeshBuilder.prototype.begin = function (pool) { this._cur = pool; };
  MeshBuilder.prototype.vert = function (x, y, z, nx, ny, nz, u, v) {
    this.v.push(x, y, z, nx, ny, nz, u, v);
  };
  MeshBuilder.prototype.tri = function (a, b, c) {
    var arr = this._idx[this._cur] || (this._idx[this._cur] = []);
    arr.push(a, b, c);
  };
  MeshBuilder.prototype.finish = function () {
    this.i = [];
    for (var k = 0; k < POOL_COUNT; k++) {
      var arr = this._idx[k] || [];
      this.pools[k] = { start: this.i.length, count: arr.length };
      for (var j = 0; j < arr.length; j++) this.i.push(arr[j]);
    }
    return this.i;
  };

  var FACES = [
    { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0], hu: 'hz', hv: 'hy', hw: 'hz', hh: 'hy' },
    { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], hu: 'hz', hv: 'hy', hw: 'hz', hh: 'hy' },
    { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1], hu: 'hx', hv: 'hz', hw: 'hx', hh: 'hz' },
    { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], hu: 'hx', hv: 'hz', hw: 'hx', hh: 'hz' },
    { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], hu: 'hx', hv: 'hy', hw: 'hx', hh: 'hy' },
    { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0], hu: 'hx', hv: 'hy', hw: 'hx', hh: 'hy' }
  ];
  var CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

  // Add an oriented box. (cx, cy, cz) is the centre; yaw rotates around Y. tile <= 0 -> per-pool default.
  function addBox(mb, pool, cx, cy, cz, sx, sy, sz, yaw, tile) {
    mb.begin(pool);
    var hx = sx / 2, hy = sy / 2, hz = sz / 2, cs = Math.cos(yaw || 0), sn = Math.sin(yaw || 0);
    var H = { hx: hx, hy: hy, hz: hz }, base = mb.v.length / 8;
    for (var f = 0; f < 6; f++) {
      var F = FACES[f], nx = F.n[0], ny = F.n[1], nz = F.n[2], ux = F.u[0], uy = F.u[1], uz = F.u[2], vx = F.v[0], vy = F.v[1], vz = F.v[2];
      var hu = H[F.hu], hv = H[F.hv], W = hu * 2, Ht = hv * 2;
      var rnx = cs * nx + sn * nz, rnz = -sn * nx + cs * nz;
      for (var k = 0; k < 4; k++) {
        var su = CORNERS[k][0], sv = CORNERS[k][1];
        var lx = nx * (nx ? hx : 0) + ux * hu * su + vx * hv * sv;
        var ly = ny * (ny ? hy : 0) + uy * hu * su + vy * hv * sv;
        var lz = nz * (nz ? hz : 0) + uz * hu * su + vz * hv * sv;
        var wx = cx + cs * lx + sn * lz, wz = cz - sn * lx + cs * lz, wy = cy + ly;
        var u = tile > 0 ? (su + 1) * 0.5 * W / tile : (su + 1) * 0.5;
        var v = tile > 0 ? (sv + 1) * 0.5 * Ht / tile : (sv + 1) * 0.5;
        mb.vert(wx, wy, wz, rnx, ny, rnz, u, v);
      }
      var o = base + f * 4;
      mb.tri(o, o + 1, o + 2); mb.tri(o, o + 2, o + 3);
    }
  }
  function addBoxB(mb, pool, cx, bottomY, cz, sx, sy, sz, yaw, tile) {
    addBox(mb, pool, cx, bottomY + sy / 2, cz, sx, sy, sz, yaw, tile);
  }
  function addBeam(mb, pool, x1, y1, z1, x2, y2, z2, thickness, tile) {
    var dx = x2 - x1, dy = y2 - y1, dz = z2 - z1, len = Math.hypot(dx, dy, dz) || 1;
    var cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, cz = (z1 + z2) / 2;
    var tx = thickness, ty = thickness;
    if (Math.abs(dx) >= Math.abs(dz) && Math.abs(dx) >= Math.abs(dy)) addBox(mb, pool, cx, cy, cz, len, ty, tx, 0, tile);
    else if (Math.abs(dy) >= Math.abs(dx) && Math.abs(dy) >= Math.abs(dz)) addBox(mb, pool, cx, cy, cz, tx, len, tx, 0, tile);
    else addBox(mb, pool, cx, cy, cz, tx, ty, len, 0, tile);
  }

  // Oriented box with yaw, pitch and roll (radians). yaw matches addBox; pitch tilts about the local X axis,
  // roll turns in the plane that faces the wall. R = Ry(yaw) * Rx(pitch) * Rz(roll).
  function orient(yaw, pitch, roll, x, y, z) {
    var cr = Math.cos(roll), sr = Math.sin(roll), cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
    var x1 = x * cr - y * sr, y1 = x * sr + y * cr, z1 = z;
    var y2 = y1 * cp - z1 * sp, z2 = y1 * sp + z1 * cp;
    return [x1 * cy + z2 * sy, y2, -x1 * sy + z2 * cy];
  }
  function addOBox(mb, pool, cx, cy, cz, sx, sy, sz, yaw, pitch, roll, tile) {
    mb.begin(pool);
    var hx = sx / 2, hy = sy / 2, hz = sz / 2, H = { hx: hx, hy: hy, hz: hz };
    yaw = yaw || 0; pitch = pitch || 0; roll = roll || 0;
    var base = mb.v.length / 8;
    for (var f = 0; f < 6; f++) {
      var F = FACES[f], hu = H[F.hu], hv = H[F.hv], W = hu * 2, Ht = hv * 2;
      var rn = orient(yaw, pitch, roll, F.n[0], F.n[1], F.n[2]);
      for (var k = 0; k < 4; k++) {
        var su = CORNERS[k][0], sv = CORNERS[k][1];
        var lx = F.n[0] * (F.n[0] ? hx : 0) + F.u[0] * hu * su + F.v[0] * hv * sv;
        var ly = F.n[1] * (F.n[1] ? hy : 0) + F.u[1] * hu * su + F.v[1] * hv * sv;
        var lz = F.n[2] * (F.n[2] ? hz : 0) + F.u[2] * hu * su + F.v[2] * hv * sv;
        var w = orient(yaw, pitch, roll, lx, ly, lz);
        var u = tile > 0 ? (su + 1) * 0.5 * W / tile : (su + 1) * 0.5;
        var v = tile > 0 ? (sv + 1) * 0.5 * Ht / tile : (sv + 1) * 0.5;
        mb.vert(cx + w[0], cy + w[1], cz + w[2], rn[0], rn[1], rn[2], u, v);
      }
      var o = base + f * 4;
      mb.tri(o, o + 1, o + 2); mb.tri(o, o + 2, o + 3);
    }
  }

  // Power cells: heavy canisters you have to pick up with both hands and carry to their wall cradle.
  var CELL_KINDS = ['power', 'coolant'];
  var CELL_TINT = { power: [1.0, 0.6, 0.12], coolant: [0.25, 0.75, 1.0] };
  var CELL_NAME = { power: 'POWER CELL', coolant: 'COOLANT CELL' };

  // ---- Run-down dressing --------------------------------------------------------------
  // Baked into the static mesh (never into colliders): panels ripped out of the walls, holes in the
  // ceiling, peeled sheets hanging off hinges, damp blooms, rust runs, snapped ceilings pipes and dead
  // lamps, sheet metal and planks leaning against the walls, rubble piles, fallen boards and dark puddles.
  World.prototype._decay = function (mb) {
    var self = this, zone = this.zone, rng = lcg((0xDECA7 + zone * 977) >>> 0), i, j;
    var ruin = Math.min(1.55, 0.78 + zone * 0.05);   // each sector further in is more wrecked

    function openAt(x, z) {
      if (x < -11.38 || x > 11.38 || z < -8.38 || z > 8.38) return false;
      for (var b = 0; b < self.blocks.length; b++) {
        var k = self.blocks[b];
        if (x > k.x0 && x < k.x1 && z > k.z0 && z < k.z1) return false;
      }
      return true;
    }
    // Keep the floor clear around anything the player must reach: terminals, lockers, cells and cradles, crates, pickups.
    function clearFloor(x, z, r) {
      var a, t;
      if (x < -11 + r || x > 11 - r || z < -8 + r || z > 8 - r) return false;
      if (Math.hypot(x - self.exitX, z + 8.3) < 2.7 + r) return false;
      if (Math.hypot(x - self.start.x, z - self.start.z) < 1.3 + r) return false;
      for (a = 0; a < self.terminals.length; a++) {
        t = self.terminals[a];
        if (Math.hypot(x - t.x, z - t.z) < 1.1 + r || Math.hypot(x - (t.x + Math.sin(t.yaw) * 0.9), z - (t.z + Math.cos(t.yaw) * 0.9)) < 1.05 + r) return false;
      }
      for (a = 0; a < self.lockers.length; a++) {
        t = self.lockers[a];
        if (Math.hypot(x - t.x, z - t.z) < 1.0 + r || Math.hypot(x - (t.x + Math.sin(t.yaw) * 0.8), z - (t.z + Math.cos(t.yaw) * 0.8)) < 0.9 + r) return false;
      }
      for (a = 0; a < self.cells.length; a++) {
        t = self.cells[a];
        if (Math.hypot(x - t.x, z - t.z) < 0.75 + r || Math.hypot(x - (t.sx + Math.sin(t.syaw) * 0.65), z - (t.sz + Math.cos(t.syaw) * 0.65)) < 1.05 + r) return false;
      }
      for (a = 0; a < self.obstacleDefs.length; a++) {
        t = self.obstacleDefs[a];
        if (Math.abs(x - t.x) < t.hx + 0.22 + r && Math.abs(z - t.z) < t.hz + 0.22 + r) return false;
      }
      for (a = 0; a < self.pickups.length; a++) {
        t = self.pickups[a];
        if (Math.hypot(x - t.x, z - t.z) < 0.4 + r) return false;
      }
      for (a = 0; a < self.lowDefs.length; a++) {
        t = self.lowDefs[a];
        if (Math.abs(x - t.x) < t.hx + r && Math.abs(z - t.z) < t.hz + r) return false;
      }
      return !self.collides(x, z, r, false, true);
    }

    // Wall faces that look onto a corridor. axis 'x': plane x = f, spanning z in [lo,hi], normal n along x.
    var faces = [];
    function face(axis, f, lo, hi, n) { if (hi - lo > 0.8) faces.push({ axis: axis, f: f, lo: lo, hi: hi, n: n }); }
    for (i = 0; i < this.blocks.length; i++) {
      var b = this.blocks[i];
      if (openAt(b.x0 - 0.2, b.cz)) face('x', b.x0, b.z0, b.z1, -1);
      if (openAt(b.x1 + 0.2, b.cz)) face('x', b.x1, b.z0, b.z1, 1);
      if (openAt(b.cx, b.z0 - 0.2)) face('z', b.z0, b.x0, b.x1, -1);
      if (openAt(b.cx, b.z1 + 0.2)) face('z', b.z1, b.x0, b.x1, 1);
    }
    face('x', -11.5, -8.0, 8.0, 1); face('x', 11.5, -8.0, 8.0, -1);
    face('z', -8.5, -10.9, this.exitX - 1.6, 1); face('z', -8.5, this.exitX + 1.6, 10.9, 1);
    face('z', 8.5, -10.9, 10.9, -1);

    // Point on a wall face: `a` runs along the wall, `out` is metres out into the corridor.
    function P(fa, a, y, out) { return fa.axis === 'x' ? [fa.f + fa.n * out, y, a] : [a, y, fa.f + fa.n * out]; }
    function wyaw(fa) { return fa.axis === 'x' ? (fa.n > 0 ? Math.PI / 2 : -Math.PI / 2) : (fa.n > 0 ? 0 : Math.PI); }
    function seen(fa, a, y) { var p = P(fa, a, y, 0.35); return openAt(p[0], p[2]); }
    // A sheet hinged at its top edge, `yTop` up the wall: pitch < 0 swings the bottom out into the corridor.
    function hinge(fa, a, yTop, outTop, w, h, pitch, roll, pool, tile) {
      var yaw = wyaw(fa), t = P(fa, a, yTop, outTop), d = orient(yaw, pitch, roll, 0, -h * 0.5, 0);
      addOBox(mb, pool, t[0] + d[0], t[1] + d[1], t[2] + d[2], w, h, 0.045, yaw, pitch, roll, tile || 0);
    }
    // A sheet leaning against the wall: its foot rests `footOut` from the wall and its top touches the wall.
    function lean(fa, a, footOut, h, w, twist, pool, tile) {
      var yaw = wyaw(fa), L = Math.hypot(footOut, h), p = -Math.atan2(footOut, h);
      var b0 = P(fa, a, 0.02, footOut), d = orient(yaw, p, twist, 0, L * 0.5, 0);
      addOBox(mb, pool, b0[0] + d[0], b0[1] + d[1], b0[2] + d[2], w, L, 0.045, yaw, p, twist, tile || 0);
    }

    // --- Walls: panels torn out, peeled sheets, rust runs, damp blooms, snapped conduit ---
    for (i = 0; i < faces.length; i++) {
      var fa = faces[i], yawF = wyaw(fa), a = fa.lo + 0.45 + rng() * 0.5;
      while (a < fa.hi - 0.45) {
        var step = 0.85 + rng() * 1.35;
        if (seen(fa, a, 2.4)) {
          var pick = rng();
          if (pick < 0.30 * ruin) {
            // A panel ripped out: a black gridded cavity with a lip of bent metal and a sheet hanging off it.
            var pw = 0.55 + rng() * 0.75, ph = 0.42 + rng() * 0.62, py = 1.85 + rng() * 1.45;
            var po = P(fa, a, py, 0.025), lo = P(fa, a - pw * 0.5, py, 0.045), ro = P(fa, a + pw * 0.5, py, 0.045);
            addBox(mb, GRATE, po[0], po[1], po[2], pw, ph, 0.05, yawF, 0);
            addOBox(mb, WALL, lo[0], lo[1], lo[2], 0.07, ph * 1.05, 0.035, yawF, 0, (rng() - 0.5) * 0.35, 0);
            addOBox(mb, WALL, ro[0], ro[1], ro[2], 0.07, ph * 0.85, 0.035, yawF, 0, (rng() - 0.5) * 0.35, 0);
            hinge(fa, a + (rng() - 0.5) * pw * 0.4, py + ph * 0.5 + 0.02, 0.05, pw * (0.35 + rng() * 0.3), 0.55 + rng() * 0.5, -(0.5 + rng() * 0.75), (rng() - 0.5) * 0.5, WALL, 0);
          } else if (pick < 0.50 * ruin) {
            // A sheet of cladding torn loose at the bottom and hanging out from the wall.
            hinge(fa, a, 3.15 + rng() * 0.5, 0.04, 0.6 + rng() * 0.55, 0.7 + rng() * 0.6, -(0.35 + rng() * 0.8), (rng() - 0.5) * 0.5, WALL, 0);
          } else if (pick < 0.80) {
            // Rust and dirty water weeping down from the cable channel.
            var sw = 0.07 + rng() * 0.14, sl = 1.1 + rng() * 1.6, sy0 = 3.9 - rng() * 0.5;
            var so = P(fa, a, sy0 - sl * 0.5, 0.03);
            addBox(mb, PIPE, so[0], so[1], so[2], sw, sl, 0.03, yawF, 0);
            if (rng() < 0.6) {
              var sw2 = sw * (0.45 + rng() * 0.4), sl2 = sl * (0.35 + rng() * 0.4);
              var so2 = P(fa, a + (rng() - 0.5) * 0.24, sy0 - sl + sl2 * 0.5, 0.035);
              addBox(mb, PIPE, so2[0], so2[1], so2[2], sw2, sl2, 0.03, yawF, 0);
            }
          } else if (pick < 0.93 * ruin) {
            // Damp bloom near the skirting, swollen and flaking.
            var dw = 0.5 + rng() * 0.9, dh = 0.28 + rng() * 0.4, dof = P(fa, a, 0.32 + dh * 0.5, 0.022);
            addBox(mb, CRATE, dof[0], dof[1], dof[2], dw, dh, 0.03, yawF, 0);
          } else {
            // Conduit ripped out of its clips, dangling from the ceiling run.
            var cTop = P(fa, a, 3.25 + rng() * 0.4, 0.12), cp2 = -(0.3 + rng() * 0.6), cr2 = (rng() - 0.5) * 0.5, cl = 0.7 + rng() * 0.8;
            var cd = orient(yawF, cp2, cr2, 0, -cl * 0.5, 0);
            addOBox(mb, PIPE, cTop[0] + cd[0], cTop[1] + cd[1], cTop[2] + cd[2], 0.07, cl, 0.07, yawF, cp2, cr2, 0);
          }
        }
        a += step;
      }
    }

    // --- Ceiling: tiles fallen in, jagged plates sagging around the holes, dead lamps, snapped pipes ---
    var holes = 0;
    function tryHole(x, z, alongX) {
      if (holes >= 5 || !openAt(x, z)) return;
      var hw = (alongX ? 1.2 : 0.75) + rng() * 0.9, hd = (alongX ? 0.75 : 1.2) + rng() * 0.9;
      if (!openAt(x - hw * 0.5, z) || !openAt(x + hw * 0.5, z) || !openAt(x, z - hd * 0.5) || !openAt(x, z + hd * 0.5)) return;
      if (Math.abs(x - self.exitX) < 1.7 + hw * 0.5 && z < -6.2) return;
      holes++;
      addBox(mb, GRATE, x, 4.56, z, hw, 0.04, hd, 0, 0);
      var nsh = 2 + Math.floor(rng() * 3);
      for (var s = 0; s < nsh; s++) {
        // plates still clinging to the rim, drooping into the corridor
        var side = rng() < 0.5 ? -1 : 1, yawS = rng() * 6.28;
        var px0 = x + (alongX ? side * hw * (0.38 + rng() * 0.16) : (rng() - 0.5) * hw * 0.7);
        var pz0 = z + (alongX ? (rng() - 0.5) * hd * 0.7 : side * hd * (0.38 + rng() * 0.16));
        var sh = 0.45 + rng() * 0.55, sp2 = -0.2 - rng() * 0.55, sr2 = (rng() - 0.5) * 0.7;
        var dS = orient(yawS, sp2, sr2, 0, -sh * 0.5, 0);
        addOBox(mb, CEIL, px0 + dS[0], 4.53 + dS[1], pz0 + dS[2], 0.55 + rng() * 0.5, sh, 0.04, yawS, sp2, sr2, 0);
      }
    }
    for (i = 0; i < this.xs.length; i++) {
      var nh = Math.round(1 + rng() * 1.6 * ruin);
      for (j = 0; j < nh && holes < 5; j++) tryHole(this.xs[i] + (rng() - 0.5) * 1.5, -6.6 + rng() * 13.2, false);
    }
    for (i = 0; i < this.zs.length; i++) {
      var nh2 = Math.round(1 + rng() * 1.6 * ruin);
      for (j = 0; j < nh2 && holes < 5; j++) tryHole(-9.8 + rng() * 19.6, this.zs[i] + (rng() - 0.5) * 1.5, true);
    }

    // Dead strip lamps hanging askew on one hanger.
    var lampN = 3 + Math.floor(ruin * 2.2), lamps = 0;
    for (i = 0; i < lampN * 12 && lamps < lampN; i++) {
      var lx, lz;
      if (rng() < 0.5 && this.xs.length) { lx = this.xs[Math.floor(rng() * this.xs.length)] + (rng() - 0.5) * 2.0; lz = -6.4 + rng() * 12.8; }
      else if (this.zs.length) { lz = this.zs[Math.floor(rng() * this.zs.length)] + (rng() - 0.5) * 2.0; lx = -9.6 + rng() * 19.2; }
      else continue;
      if (!openAt(lx - 0.6, lz) || !openAt(lx + 0.6, lz) || !openAt(lx, lz - 0.5) || !openAt(lx, lz + 0.5)) continue;
      lamps++;
      var drop = 0.12 + rng() * 0.36, tilt = 0.32 + rng() * 0.5, tyaw = rng() * 6.28;
      addBox(mb, PIPE, lx, 4.6 - drop * 0.5, lz, 0.035, drop, 0.035, 0, 0);
      addOBox(mb, BOX, lx, 4.6 - drop - 0.055, lz, 0.28, 0.09, 1.05, tyaw, 0, tilt, 0);
      if (rng() < 0.6) {
        var yawC = rng() * 6.28, cp3 = -(0.7 + rng() * 0.7), hc = 0.5 + rng() * 0.35;
        var dC = orient(yawC, cp3, 0, 0, -hc * 0.5, 0);
        addOBox(mb, CEIL, lx + dC[0], 4.55 + dC[1], lz + dC[2], 0.24, hc, 0.03, yawC, cp3, 0, 0);
      }
    }

    // A length of ceiling pipe snapped off one hanger and hanging down into the corridor.
    var snapN = 2 + Math.floor(ruin * 2), snaps = 0;
    for (i = 0; i < snapN * 12 && snaps < snapN; i++) {
      var px2, pz2;
      if (rng() < 0.5 && this.xs.length) { px2 = this.xs[Math.floor(rng() * this.xs.length)] + (HW - 0.3) * (rng() < 0.5 ? -1 : 1); pz2 = -6 + rng() * 12; }
      else if (this.zs.length) { pz2 = this.zs[Math.floor(rng() * this.zs.length)] + (HW - 0.3) * (rng() < 0.5 ? -1 : 1); px2 = -9 + rng() * 18; }
      else continue;
      if (!openAt(px2, pz2) || !openAt(px2 - 0.3, pz2) || !openAt(px2 + 0.3, pz2)) continue;
      snaps++;
      var pl2 = 1.1 + rng() * 1.3, droop = 0.28 + rng() * 0.55, pyaw2 = rng() * 6.28, proll = -Math.PI / 2 + droop;
      var axv = orient(pyaw2, 0, proll, 0, 1, 0), cx2 = px2 - axv[0] * pl2 * 0.5, cy2 = 4.5 - axv[1] * pl2 * 0.5, cz2 = pz2 - axv[2] * pl2 * 0.5;
      addOBox(mb, PIPE, cx2, cy2, cz2, 0.13, pl2, 0.13, pyaw2, 0, proll, 2.2);
      addBox(mb, BOX, px2, 4.56, pz2, 0.22, 0.1, 0.22, 0, 0);
    }

    // --- Floor: dark puddles and open drains, rubble at the wall foot, leaning sheets, fallen boards ---
    var puddleN = 6 + Math.round(ruin * 5), made = 0, list = [];
    for (i = 0; i < puddleN * 14 && made < puddleN; i++) {
      var ux = -9.8 + rng() * 19.6, uz = -7.0 + rng() * 14.0, uw = 0.5 + rng() * 0.95, ud = 0.4 + rng() * 0.8, uyaw = rng() * 6.28;
      if (!clearFloor(ux, uz, 0.55 + Math.max(uw, ud) * 0.35)) continue;
      var near = false;
      for (j = 0; j < list.length; j++) if (Math.hypot(ux - list[j][0], uz - list[j][1]) < 1.5) { near = true; break; }
      if (near) continue;
      list.push([ux, uz]); made++;
      addOBox(mb, GRATE, ux, 0.016, uz, uw, 0.03, ud, uyaw, 0, 0, 0);
    }

    var pileN = 4 + Math.round(ruin * 4), piles = 0;
    for (i = 0; i < pileN * 14 && piles < pileN; i++) {
      var fa2 = faces[Math.floor(rng() * faces.length)];
      if (fa2.hi - fa2.lo < 1.4) continue;
      var a2 = fa2.lo + 0.5 + rng() * (fa2.hi - fa2.lo - 1.0), out2 = 0.24 + rng() * 0.24;
      var b2 = P(fa2, a2, 0, out2);
      if (!seen(fa2, a2, 0.6) || !clearFloor(b2[0], b2[2], 0.3)) continue;
      piles++;
      var chunks = 5 + Math.floor(rng() * 5);
      for (j = 0; j < chunks; j++) {
        var chH = 0.07 + rng() * 0.2, chW = 0.14 + rng() * 0.28, chD = 0.12 + rng() * 0.24;
        var ao = a2 + (rng() - 0.5) * 1.1, oo = Math.max(0.16, out2 + (rng() - 0.5) * 0.42);
        var bp = P(fa2, ao, chH * 0.5 + 0.005, oo);
        if (!openAt(bp[0], bp[2])) continue;
        addOBox(mb, FLOOR, bp[0], bp[1], bp[2], chW, chH, chD, rng() * 6.28, (rng() - 0.5) * 0.6, (rng() - 0.5) * 0.6, 0);
      }
    }

    var leanN = 3 + Math.round(ruin * 2.5), leans = 0;
    for (i = 0; i < leanN * 16 && leans < leanN; i++) {
      var fa3 = faces[Math.floor(rng() * faces.length)];
      if (fa3.hi - fa3.lo < 1.9) continue;
      var a3 = fa3.lo + 0.7 + rng() * (fa3.hi - fa3.lo - 1.4), out3 = 0.45 + rng() * 0.3;
      var f3 = P(fa3, a3, 0, out3), w3 = P(fa3, a3, 0, 0.12);
      if (!seen(fa3, a3, 1.2) || !clearFloor(f3[0], f3[2], 0.3) || !clearFloor(w3[0], w3[2], 0.2)) continue;
      leans++;
      var lh = 1.0 + rng() * 0.7, lw = 0.7 + rng() * 0.7, pool3 = rng() < 0.5 ? CRATE : WALL, tw = (rng() - 0.5) * 0.34;
      lean(fa3, a3, out3, lh, lw, tw, pool3, 0);
      if (rng() < 0.55) lean(fa3, a3 + (rng() - 0.5) * 0.4, out3 - 0.1, lh * 0.72, lw * 0.82, -tw * 1.5, pool3, 0);
    }

    var plankN = 3 + Math.round(ruin * 2.5), plankSets = 0;
    for (i = 0; i < plankN * 16 && plankSets < plankN; i++) {
      var bx2 = -9.6 + rng() * 19.2, bz2 = -6.8 + rng() * 13.6;
      if (!clearFloor(bx2, bz2, 0.55)) continue;
      plankSets++;
      var np2 = 2 + Math.floor(rng() * 3), byaw2 = rng() * 6.28;
      for (j = 0; j < np2; j++) {
        var pL = 0.9 + rng() * 1.1, pOff = (j - (np2 - 1) * 0.5) * 0.26, pT = 0.05 + rng() * 0.035;
        var pX = bx2 + Math.cos(byaw2) * pOff + (rng() - 0.5) * 0.16, pZ = bz2 - Math.sin(byaw2) * pOff + (rng() - 0.5) * 0.16;
        if (!openAt(pX, pZ)) continue;
        addOBox(mb, rng() < 0.75 ? CRATE : PIPE, pX, pT * 0.5 + 0.008 + (j % 2) * 0.035, pZ, pT, pL, 0.17 + rng() * 0.13, byaw2 + (rng() - 0.5) * 0.8, 0, Math.PI / 2 + (rng() - 0.5) * 0.08 + (j === 1 ? 0.09 : 0), 0);
      }
    }
  };

  function World(engine) {
    this.engine = engine; this.tex = drawTextures(engine);
    if (engine) {
      engine.hairPool = HAIR;   // alpha-cut hair cards + strand sheen only on the monster's hair pool
      engine.cutPools = engine.cutPools || {};
      engine.cutPools[BLOOD] = 1; engine.cutPools[RUPTURE] = 1;
    }
    this.zone = -1; this.exitOpen = false; this.time = 0; this.mb = null;
    this.blocks = []; this.colliders = []; this.terminals = []; this.lockers = [];
    this.obstacleDefs = []; this.lowDefs = []; this.signDefs = []; this.logoDefs = []; this.bloodDefs = []; this.highHoles = []; this.pickups = []; this.cells = []; this.xs = []; this.zs = [];
    this.vents = []; this.holes = []; this.knife = null;
    this.start = { x: 0, z: 3 }; this.exitX = -3.8; this.look = LOOKS[0];
  }

  World.prototype._poolDefs = function (zone) {
    var T = this.tex, L = this.look, defs = [];
    var signTex = T['sign' + zone] || T.metal;
    function put(i, name, tile, tint, emissive) { defs[i] = { tex: T[name], tile: tile, tint: tint || [1, 1, 1], emissive: emissive || 0 }; }
    put(BOX, 'metal', 1.6, [0.80, 0.83, 0.88]);
    put(WALL, 'panel', 3.2, L.wall, 0);
    put(FLOOR, 'concrete', 3.0, L.floor, 0);
    put(CEIL, 'ceiling', 2.8, [0.56, 0.58, 0.62], 0);
    put(HAZARD, 'hazard', 1.1, [1, 1, 1], 0.05);
    put(DOOR, 'door', 0, [1, 1, 1], 0.06);
    put(LOCKER, 'locker', 0, [1, 1, 1], 0.03);
    put(TERMINAL, 'terminal', 0, [1, 1, 1], 0.42);
    defs[SIGN] = { tex: signTex, tile: 0, tint: [1, 1, 1], emissive: 0.62 };
    put(PIPE, 'pipe', 2.0, [1, 1, 1], 0);
    put(CRATE, 'crate', 0, [1, 1, 1], 0);
    put(GRATE, 'grate', 1.4, [1, 1, 1], 0);
    put(EXIT, 'exit', 0, [1, 1, 1], 0.8);
    put(LOGO, 'logo', 0, [1, 1, 1], 0.24);
    put(BLOOD, 'blood', 0, [1, 1, 1], 0.04);
    put(RUPTURE, 'rupture', 0, [1, 1, 1], 0);
    // Dynamic-only pools used by the monster; no static geometry is emitted into them.
    put(FUR, 'fur', 0, [1, 1, 1], 0);
    put(TEETH, 'teeth', 0, [1, 1, 1], 0);
    put(HAIR, 'hair', 0, [1, 1, 1], 0);
    return defs;
  };

  World.prototype._rebuildMesh = function () {
    var mb = this.mb = new MeshBuilder(), defs = this._poolDefs(this.zone), i, j, b, p;
    var cs = 0, sn = 0;

    // Floor, ceiling and structural shell.
    addBox(mb, FLOOR, 0, -0.1, 0, HALF_X * 2, 0.2, HALF_Z * 2, 0, 3.0);
    addBox(mb, CEIL, 0, 4.66, 0, HALF_X * 2, 0.14, HALF_Z * 2, 0, 2.8);
    var ex = this.exitX, openAll = (this.holes || []).concat(this.vents || []);
    var opsN = [], opsS = [], opsW = [], opsE = [];
    for (i = 0; i < openAll.length; i++) {
      var op = openAll[i], orec = { u: 0, w: op.w, h: op.h };
      if (Math.abs(op.z + HALF_Z) < 0.05) { orec.u = op.x; opsN.push(orec); }
      else if (Math.abs(op.z - HALF_Z) < 0.05) { orec.u = op.x; opsS.push(orec); }
      else if (Math.abs(op.x + HALF_X) < 0.05) { orec.u = op.z; opsW.push(orec); }
      else if (Math.abs(op.x - HALF_X) < 0.05) { orec.u = op.z; opsE.push(orec); }
    }
    wallRun(mb, true, HALF_Z - 0.25, -HALF_X, HALF_X, opsS);
    wallRun(mb, false, -HALF_X + 0.25, -HALF_Z, HALF_Z, opsW);
    wallRun(mb, false, HALF_X - 0.25, -HALF_Z, HALF_Z, opsE);
    wallRun(mb, true, -HALF_Z + 0.25, -HALF_X, ex - 1.2, opsN);
    wallRun(mb, true, -HALF_Z + 0.25, ex + 1.2, HALF_X, opsN);
    addBox(mb, WALL, ex, 4.0, -HALF_Z + 0.25, 2.42, 1.2, 0.5, 0, 3.2);
    // Recessed interiors behind every vent and hiding hole, with a hazard-striped frame.
    for (i = 0; i < openAll.length; i++) {
      var q = openAll[i], qs = Math.sin(q.yaw), qc = Math.cos(q.yaw), qlx = qc, qlz = -qs, qd = q.d || 1.1, qw = q.w, qh = q.h;
      var RP = function (pool, lat, y, out, sx, sy, sz) {
        addBox(mb, pool, q.x + qlx * lat - qs * out, y, q.z + qlz * lat - qc * out, sx, sy, sz, q.yaw, 0);
      };
      RP(GRATE, 0, qh / 2, qd + 0.04, qw + 0.16, qh + 0.08, 0.08);
      RP(GRATE, -(qw / 2 + 0.04), qh / 2, qd / 2, 0.08, qh + 0.06, qd);
      RP(GRATE, qw / 2 + 0.04, qh / 2, qd / 2, 0.08, qh + 0.06, qd);
      RP(GRATE, 0, qh + 0.04, qd / 2, qw + 0.16, 0.08, qd);
      RP(BOX, 0, -0.05, qd / 2, qw + 0.16, 0.1, qd + 0.08);
      RP(HAZARD, -(qw / 2 + 0.06), (qh + 0.05) / 2, -0.05, 0.14, qh + 0.1, 0.12);
      RP(HAZARD, qw / 2 + 0.06, (qh + 0.05) / 2, -0.05, 0.14, qh + 0.1, 0.12);
      RP(HAZARD, 0, qh + 0.06, -0.05, qw + 0.26, 0.14, 0.12);
    }

    // Solid service blocks with hazard skirting, vents and sector signs.
    for (i = 0; i < this.blocks.length; i++) {
      b = this.blocks[i];
      addBox(mb, WALL, b.cx, WALL_H / 2, b.cz, b.w, WALL_H, b.d, 0, 3.2);
      addBox(mb, HAZARD, b.cx, 0.15, b.z0 - 0.03, b.w + 0.08, 0.3, 0.06, 0, 1.1);
      addBox(mb, HAZARD, b.cx, 0.15, b.z1 + 0.03, b.w + 0.08, 0.3, 0.06, 0, 1.1);
      addBox(mb, HAZARD, b.x0 - 0.03, 0.15, b.cz, 0.06, 0.3, b.d + 0.08, 0, 1.1);
      addBox(mb, HAZARD, b.x1 + 0.03, 0.15, b.cz, 0.06, 0.3, b.d + 0.08, 0, 1.1);
      if (b.w > 2.2) {
        addBox(mb, GRATE, b.cx, 2.55, b.z0 - 0.04, 1.25, 0.75, 0.05, 0, 0);
        addBox(mb, GRATE, b.cx, 2.55, b.z1 + 0.04, 1.25, 0.75, 0.05, 0, 0);
      }
      if (b.d > 2.2) {
        addBox(mb, GRATE, b.x0 - 0.04, 2.55, b.cz, 0.05, 0.75, 1.25, 0, 0);
        addBox(mb, GRATE, b.x1 + 0.04, 2.55, b.cz, 0.05, 0.75, 1.25, 0, 0);
      }
    }
    for (i = 0; i < this.signDefs.length; i++) {
      var s = this.signDefs[i];
      addBox(mb, SIGN, s.x, s.y == null ? 3.35 : s.y, s.z, s.sx, s.sy, s.sz, s.yaw || 0, 0);
    }
    for (i = 0; i < this.logoDefs.length; i++) {
      var lg = this.logoDefs[i];
      addBox(mb, LOGO, lg.x, lg.y, lg.z, lg.sx, lg.sy, lg.sz, lg.yaw || 0, 0);
    }
    for (i = 0; i < this.bloodDefs.length; i++) {
      var bl = this.bloodDefs[i];
      addBox(mb, BLOOD, bl.x, bl.y, bl.z, bl.sx, bl.sy, 0.025, bl.yaw || 0, 0);
    }
    for (i = 0; i < this.highHoles.length; i++) {
      var hh = this.highHoles[i];
      addBox(mb, RUPTURE, hh.x, hh.y, hh.z, hh.sx, hh.sy, 0.025, hh.yaw || 0, 0);
    }

    // Ceiling conduit, pipes and cross-beams (pure decoration, above head height).
    for (i = 0; i < this.xs.length; i++) {
      addBox(mb, PIPE, this.xs[i] + HW - 0.22, 4.12, 0, 0.16, 0.16, 16.6, 0, 2.0);
      addBox(mb, PIPE, this.xs[i] - HW + 0.2, 4.24, 0, 0.1, 0.1, 16.6, 0, 2.0);
    }
    for (i = 0; i < this.zs.length; i++) {
      addBox(mb, PIPE, 0, 4.02, this.zs[i] + HW - 0.22, 23.0, 0.16, 0.16, 0, 2.0);
      addBox(mb, PIPE, 0, 4.2, this.zs[i] - HW + 0.2, 23.0, 0.1, 0.1, 0, 2.0);
    }
    for (var z = -7.5; z <= 7.6; z += 3.0) addBox(mb, BOX, 0, 4.42, z, 23.0, 0.16, 0.22, 0, 1.6);
    // Hanging chains with a hook on the end, so the ceiling has depth above you in the lamp light.
    for (i = 0; i < 14; i++) {
      var chx = -9.5 + ((i * 37 + this.zone * 11) % 190) / 10, chz = -6.5 + ((i * 53 + this.zone * 7) % 130) / 10;
      var chn = 4 + ((i * 13 + this.zone * 5) % 5);
      addBox(mb, PIPE, chx, 4.6 - chn * 0.15, chz, 0.05, chn * 0.3, 0.05, 0, 0);
      addBox(mb, BOX, chx, 4.6 - chn * 0.3 - 0.08, chz, 0.13, 0.17, 0.13, 0, 0);
    }

    // Exit frame, sign and (unless unlocked) the lockdown door itself.
    addBox(mb, HAZARD, ex - 1.32, 1.95, -HALF_Z + 0.52, 0.24, 3.9, 0.44, 0, 1.0);
    addBox(mb, HAZARD, ex + 1.32, 1.95, -HALF_Z + 0.52, 0.24, 3.9, 0.44, 0, 1.0);
    addBox(mb, HAZARD, ex, 3.62, -HALF_Z + 0.52, 2.88, 0.24, 0.44, 0, 1.0);
    addBox(mb, EXIT, ex, 4.2, -HALF_Z + 0.42, 1.85, 0.52, 0.09, 0, 0);
    addBox(mb, GRATE, ex, 0.025, -HALF_Z + 0.62, 2.4, 0.05, 1.0, 0, 0);
    if (!this.exitOpen) {
      addBox(mb, DOOR, ex, 1.7, -HALF_Z + 0.28, 2.4, 3.4, 0.34, 0, 0);
      addBox(mb, BOX, ex, 0.3, -HALF_Z + 0.52, 2.2, 0.1, 0.12, 0, 0);
    } else {
      addBox(mb, BOX, ex, 0.06, -HALF_Z - 0.15, 2.3, 0.12, 0.9, 0, 0);
    }

    // Puzzle terminals.
    for (i = 0; i < this.terminals.length; i++) {
      var t = this.terminals[i], tc = Math.cos(t.yaw), ts = Math.sin(t.yaw);
      addBox(mb, BOX, t.x, 0.56, t.z, 0.9, 1.0, 0.55, t.yaw, 1.6);
      addBox(mb, HAZARD, t.x, 0.07, t.z, 1.0, 0.14, 0.65, t.yaw, 0);
      addBox(mb, TERMINAL, t.x + ts * 0.27, 1.28, t.z + tc * 0.27 + 0.0, 0.76, 0.5, 0.06, t.yaw, 0);
      addBox(mb, BOX, t.x, 1.05, t.z, 0.98, 0.1, 0.62, t.yaw, 1.6);
    }
    // Hiding lockers.
    for (i = 0; i < this.lockers.length; i++) {
      var lk = this.lockers[i];
      addBox(mb, LOCKER, lk.x, 0.98, lk.z, 0.85, 1.95, 0.6, lk.yaw, 0);
      addBox(mb, BOX, lk.x, 2.0, lk.z, 0.92, 0.08, 0.67, lk.yaw, 1.6);
    }
    // Floor clutter / cover props.
    for (i = 0; i < this.obstacleDefs.length; i++) {
      var o = this.obstacleDefs[i]; cs = Math.cos(o.yaw || 0); sn = Math.sin(o.yaw || 0);
      var L = function (ox, oz) { return [o.x + cs * ox + sn * oz, o.z - sn * ox + cs * oz]; };
      var q;
      if (o.kind === 'crate') {
        addBoxB(mb, CRATE, o.x, 0, o.z, o.size, o.size, o.size, o.yaw, 0);
        if (o.stack) { q = L(o.size * 0.18, -o.size * 0.1); addBoxB(mb, CRATE, q[0], o.size, q[1], o.size * 0.72, o.size * 0.66, o.size * 0.72, o.yaw + 0.28, 0); }
      } else if (o.kind === 'barrel') {
        addBoxB(mb, PIPE, o.x, 0, o.z, 0.72, 1.08, 0.72, o.yaw, 1.1);
        addBoxB(mb, BOX, o.x, 1.08, o.z, 0.78, 0.06, 0.78, o.yaw, 1.6);
      } else if (o.kind === 'barrier') {
        addBox(mb, HAZARD, o.x, 0.5, o.z, 1.5, 0.62, 0.3, o.yaw, 1.0);
        q = L(-0.62, 0); addBoxB(mb, BOX, q[0], 0, q[1], 0.16, 0.2, 0.62, o.yaw, 1.6);
        q = L(0.62, 0); addBoxB(mb, BOX, q[0], 0, q[1], 0.16, 0.2, 0.62, o.yaw, 1.6);
      } else {
        addBoxB(mb, BOX, o.x, 0, o.z, 1.25, 1.8, 1.1, o.yaw, 1.6);
        q = L(0, 0.56); addBox(mb, GRATE, q[0], 1.1, q[1], 0.95, 1.15, 0.05, o.yaw, 0);
        q = L(0, -0.56); addBox(mb, GRATE, q[0], 1.1, q[1], 0.95, 1.15, 0.05, o.yaw, 0);
      }
    }
    // Power-cell cradles: a steel backplate bolted to the wall with a recessed socket and contact prongs.
    for (i = 0; i < this.cells.length; i++) {
      var cl = this.cells[i], cnx = Math.sin(cl.syaw), cnz = Math.cos(cl.syaw);
      addBox(mb, BOX, cl.sx + cnx * 0.045, 1.32, cl.sz + cnz * 0.045, 0.54, 0.72, 0.09, cl.syaw, 1.2);
      addBox(mb, GRATE, cl.sx + cnx * 0.085, 1.32, cl.sz + cnz * 0.085, 0.32, 0.42, 0.05, cl.syaw, 0);
      addBox(mb, PIPE, cl.sx + cnx * 0.115, 1.56, cl.sz + cnz * 0.115, 0.26, 0.06, 0.08, cl.syaw, 0);
      addBox(mb, PIPE, cl.sx + cnx * 0.115, 1.08, cl.sz + cnz * 0.115, 0.26, 0.06, 0.08, cl.syaw, 0);
      addBox(mb, PIPE, cl.sx + cnx * 0.07, 2.75, cl.sz + cnz * 0.07, 0.055, 2.15, 0.055, cl.syaw, 0);
    }
    // Collapsed ceilings are NOT baked in here: they are drawn dynamically from lowDefs (see lowParts)
    // so the stalker can shove them further down as it forces its way through. Everything else that is
    // broken, peeled, snapped, missing or fallen is baked in by _decay.
    this._decay(mb);
    mb.finish();

    var pools = [];
    for (i = 0; i < POOL_COUNT; i++) {
      p = mb.pools[i] || { start: 0, count: 0 }; p.tex = defs[i].tex; p.tint = defs[i].tint; p.emissive = defs[i].emissive; pools[i] = p;
    }
    this.engine.setMesh({ v: new Float32Array(mb.v), i: new Uint16Array(mb.i), pools: pools });
  };


  function shuffle(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) { var k = Math.floor(rng() * (i + 1)); var t = arr[i]; arr[i] = arr[k]; arr[k] = t; }
    return arr;
  }
  function dist2(ax, az, bx, bz) { var dx = ax - bx, dz = az - bz; return dx * dx + dz * dz; }

  World.prototype._layout = function (rng) {
    var patterns = [
      [[-3.8, 3.8], [-3.0, 3.0]],
      [[-4.0, 4.0], [0]],
      [[0], [-3.2, 3.2]],
      [[-3.1, 3.1], [-2.9, 2.9]]
    ];
    var pat = patterns[this.zone % 4], self = this;
    this.xs = pat[0].map(function (v) { return v + (rng() < 0.5 ? -0.3 : 0.3); });
    this.zs = pat[1].map(function (v) { return v + (rng() < 0.5 ? -0.28 : 0.28); });
    var xE = [-11.5], zE = [-8.5];
    this.xs.forEach(function (c) { xE.push(c - HW); xE.push(c + HW); });
    this.zs.forEach(function (c) { zE.push(c - HW); zE.push(c + HW); });
    xE.push(11.5); zE.push(8.5);
    this.blocks = [];
    for (var xi = 0; xi <= this.xs.length; xi++) {
      for (var zi = 0; zi <= this.zs.length; zi++) {
        var x0 = xE[xi * 2], x1 = xE[xi * 2 + 1], z0 = zE[zi * 2], z1 = zE[zi * 2 + 1];
        if (x1 - x0 < 0.25 || z1 - z0 < 0.25) continue;
        this.blocks.push({ x0: x0, x1: x1, z0: z0, z1: z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 });
      }
    }
    // Interior partitions divide every sector into several rooms joined by doorways. The panels
    // only span the open corridor bands, so they meet the existing block walls at each end.
    var hasCentreX = this.xs.some(function (v) { return Math.abs(v) < 0.9; });
    var hasCentreZ = this.zs.some(function (v) { return Math.abs(v) < 0.9; });
    var pxList = hasCentreX ? [-2.5, 2.5] : [0];
    var pzList = hasCentreZ ? [-2.2, 2.2] : [0];
    this.roomLinesX = pxList.slice(); this.roomLinesZ = pzList.slice();
    this.roomPartitions = [];
    var selfL = this, doorHalf = 0.9, wallT = 0.26;
    function roomWall(x0, x1, z0, z1, axis, at) {
      if (x1 - x0 < 0.15 || z1 - z0 < 0.15) return;
      var rec = { x0: x0, x1: x1, z0: z0, z1: z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 };
      selfL.blocks.push(rec);
      selfL.roomPartitions.push({ axis: axis, at: at, x0: x0, x1: x1, z0: z0, z1: z1, doorHalf: doorHalf });
    }
    var pi, ci, lo, hi;
    for (pi = 0; pi < pxList.length; pi++) {
      for (ci = 0; ci < this.zs.length; ci++) {
        lo = this.zs[ci] - HW; hi = this.zs[ci] + HW;
        roomWall(pxList[pi] - wallT / 2, pxList[pi] + wallT / 2, lo, this.zs[ci] - doorHalf, 'z', pxList[pi]);
        roomWall(pxList[pi] - wallT / 2, pxList[pi] + wallT / 2, this.zs[ci] + doorHalf, hi, 'z', pxList[pi]);
      }
    }
    for (pi = 0; pi < pzList.length; pi++) {
      for (ci = 0; ci < this.xs.length; ci++) {
        lo = this.xs[ci] - HW; hi = this.xs[ci] + HW;
        roomWall(lo, this.xs[ci] - doorHalf, pzList[pi] - wallT / 2, pzList[pi] + wallT / 2, 'x', pzList[pi]);
        roomWall(this.xs[ci] + doorHalf, hi, pzList[pi] - wallT / 2, pzList[pi] + wallT / 2, 'x', pzList[pi]);
      }
    }
    this.exitX = this.xs[rng() < 0.5 ? 0 : this.xs.length - 1];
    var startBand = this.zs[this.zs.length - 1];
    var startX = this.xs[Math.floor(rng() * this.xs.length)];
    this.start = { x: startX + (rng() - 0.5) * 0.8, z: startBand + (rng() - 0.5) * 0.6 };
  };

  // Candidate wall-adjacent spots (terminals and lockers sit against blocks or the outer wall).
  World.prototype._wallSpots = function (off) {
    var out = [], step = 0.7, ex = this.exitX, i, j, blocks = this.blocks;
    function inBlock(x, z, m) {
      m = m || 0.05;
      for (var q = 0; q < blocks.length; q++) {
        var b = blocks[q];
        if (x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m) return true;
      }
      return false;
    }
    // Front of a terminal/locker is (sin yaw, cos yaw); skip spots buried in a block or facing one.
    function add(x, z, yaw) {
      if (inBlock(x, z)) return;
      // Keep 0.4 m clear around the standing spot (player radius is 0.34) so block corners never trap a panel.
      if (inBlock(x + Math.sin(yaw) * 0.8, z + Math.cos(yaw) * 0.8, 0.4)) return;
      out.push({ x: x, z: z, yaw: yaw });
    }
    for (i = 0; i < this.blocks.length; i++) {
      var b = this.blocks[i];
      if (b.w >= 1.7) {
        for (j = b.x0 + 0.55; j <= b.x1 - 0.55; j += step) {
          if (b.z0 - off > -8.25) add(j, b.z0 - off, Math.PI);
          if (b.z1 + off < 8.25) add(j, b.z1 + off, 0);
        }
      }
      if (b.d >= 1.7) {
        for (j = b.z0 + 0.55; j <= b.z1 - 0.55; j += step) {
          if (b.x0 - off > -11.25) add(b.x0 - off, j, -Math.PI / 2);
          if (b.x1 + off < 11.25) add(b.x1 + off, j, Math.PI / 2);
        }
      }
    }
    for (j = -10.7; j <= 10.7; j += step) {
      if (Math.abs(j - ex) > 1.9) add(j, -8.5 + off, 0);
      add(j, 8.5 - off, Math.PI);
    }
    for (j = -7.6; j <= 7.6; j += step) {
      add(-11.5 + off, j, Math.PI / 2);
      add(11.5 - off, j, -Math.PI / 2);
    }
    return out;
  };

  World.prototype._far = function (x, z, list, minD) {
    for (var i = 0; i < list.length; i++) if (dist2(x, z, list[i].x, list[i].z) < minD * minD) return false;
    return true;
  };

  // True when every point in pts has a reachable walk cell within 1.6 m, walking a 0.5 m grid with
  // radius r (same cell layout and clearance as buildGrid() in game.js) against the given colliders.
  World.prototype._reachable = function (cols, pts, r) {
    var C = 0.5, X0 = -11.5, Z0 = -8.5, NX = 46, NZ = 34, i, gz, gx, n = NX * NZ;
    var walk = new Uint8Array(n);
    for (gz = 0; gz < NZ; gz++) for (gx = 0; gx < NX; gx++) {
      var wx = X0 + (gx + 0.5) * C, wz = Z0 + (gz + 0.5) * C;
      walk[gz * NX + gx] = (wz > -7.95 && !rectCollides(cols, wx, wz, r)) ? 1 : 0;
    }
    function cellOf(x, z) {
      var a = Math.max(0, Math.min(NX - 1, Math.floor((x - X0) / C))), b = Math.max(0, Math.min(NZ - 1, Math.floor((z - Z0) / C)));
      return b * NX + a;
    }
    var st = cellOf(pts[0].x, pts[0].z), seen = new Uint8Array(n), q = [st];
    seen[st] = 1;
    while (q.length) {
      var cur = q.shift(), a = cur % NX, b = Math.floor(cur / NX);
      for (var o = -1; o <= 1; o++) for (var p = -1; p <= 1; p++) {
        if (!o && !p) continue;
        var nx = a + p, nz = b + o; if (nx < 0 || nz < 0 || nx >= NX || nz >= NZ) continue;
        var ni = nz * NX + nx; if (!walk[ni] || seen[ni]) continue;
        if (o && p && (!walk[b * NX + nx] || !walk[nz * NX + a])) continue;
        seen[ni] = 1; q.push(ni);
      }
    }
    function near(pt, maxD) {
      var c0 = cellOf(pt.x, pt.z), R = Math.ceil(maxD / C), g0x = c0 % NX, g0z = Math.floor(c0 / NX);
      for (var d = -R; d <= R; d++) for (var e = -R; e <= R; e++) {
        var X = g0x + e, Z = g0z + d; if (X < 0 || Z < 0 || X >= NX || Z >= NZ) continue;
        var id = Z * NX + X; if (!seen[id]) continue;
        var dx = X0 + (X + 0.5) * C - pt.x, dz = Z0 + (Z + 0.5) * C - pt.z;
        if (dx * dx + dz * dz <= maxD * maxD) return true;
      }
      return false;
    }
    for (i = 1; i < pts.length; i++) if (!near(pts[i], 1.6)) return false;
    return true;
  };
  function rectCollides(cols, x, z, r) {
    var pad = r + 0.02;
    if (x < -11.5 + pad || x > 11.5 - pad || z > 8.5 - pad || z < -8.5 + pad) return true;
    for (var i = 0; i < cols.length; i++) {
      var c = cols[i];
      var cx = x < c.x0 ? c.x0 : (x > c.x1 ? c.x1 : x), cz = z < c.z0 ? c.z0 : (z > c.z1 ? c.z1 : z);
      var dx = x - cx, dz = z - cz;
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  }
  function obstacleHalf(o) {
    var cs = Math.abs(Math.cos(o.yaw || 0)), sn = Math.abs(Math.sin(o.yaw || 0));
    if (o.kind === 'crate') return { hx: o.size * 0.5, hz: o.size * 0.5 };
    if (o.kind === 'barrel') return { hx: 0.37, hz: 0.37 };
    if (o.kind === 'barrier') return { hx: 0.75 * cs + 0.16 * sn, hz: 0.75 * sn + 0.16 * cs };
    return { hx: 0.66 * cs + 0.58 * sn, hz: 0.66 * sn + 0.58 * cs };
  }

  // Outer wall built in pieces so openings (vents, hiding holes) are real gaps in the shell.
  // alongX: wall runs along x at fixed z; openings are { u, w, h } with u the centre along the run.
  function wallRun(mb, alongX, fixed, a0, a1, ops) {
    ops = (ops || []).slice().sort(function (p, q) { return p.u - q.u; });
    var cur = a0, i, o;
    function solid(u0, u1) {
      if (u1 - u0 < 0.02) return;
      var mid = (u0 + u1) / 2, len = u1 - u0;
      if (alongX) addBox(mb, WALL, mid, WALL_H / 2, fixed, len, WALL_H, 0.5, 0, 3.2);
      else addBox(mb, WALL, fixed, WALL_H / 2, mid, 0.5, WALL_H, len, 0, 3.2);
    }
    for (i = 0; i < ops.length; i++) {
      o = ops[i];
      var o0 = Math.max(a0, o.u - o.w / 2), o1 = Math.min(a1, o.u + o.w / 2);
      if (o1 <= o0) continue;
      solid(cur, o0);
      var lintH = WALL_H - o.h;
      if (lintH > 0.02) {
        if (alongX) addBox(mb, WALL, (o0 + o1) / 2, o.h + lintH / 2, fixed, o1 - o0, lintH, 0.5, 0, 3.2);
        else addBox(mb, WALL, fixed, o.h + lintH / 2, (o0 + o1) / 2, 0.5, lintH, o1 - o0, 0, 3.2);
      }
      cur = Math.max(cur, o1);
    }
    solid(cur, a1);
  }

  // Corridor ends on the outer walls: the only free stretches of shell where a vent or hole can sit.
  World.prototype._wallEnds = function () {
    var out = [], i;
    for (i = 0; i < this.xs.length; i++) {
      if (Math.abs(this.xs[i] - this.exitX) > 2.4) out.push({ x: this.xs[i], z: -HALF_Z, yaw: 0, side: 0 });
      out.push({ x: this.xs[i], z: HALF_Z, yaw: Math.PI, side: 1 });
    }
    for (i = 0; i < this.zs.length; i++) {
      out.push({ x: -HALF_X, z: this.zs[i], yaw: Math.PI / 2, side: 2 });
      out.push({ x: HALF_X, z: this.zs[i], yaw: -Math.PI / 2, side: 3 });
    }
    return out;
  };

  // Is the wall end e clear for an opening of width w: approach strip free of blocks/props and
  // well away from terminals, lockers, cradles, collapses, the hanging wall and other openings?
  World.prototype._openingClear = function (e, w, gap) {
    var fx = Math.sin(e.yaw), fz = Math.cos(e.yaw), lx = Math.cos(e.yaw), lz = -Math.sin(e.yaw), i, ds, dl;
    // The wall face itself is outside the walkable boundary, so sample only where a player can stand.
    for (ds = 0.95; ds <= 1.55; ds += 0.3) {
      if (this.collides(e.x + fx * ds, e.z + fz * ds, 0.36, false)) return false;
      for (dl = -w * 0.32; dl <= w * 0.32 + 0.001; dl += w * 0.32) {
        if (this.collides(e.x + fx * ds + lx * dl, e.z + fz * ds + lz * dl, 0.34, false)) return false;
      }
    }
    var pts = this.terminals.concat(this.lockers, this.obstacleDefs, this.lowDefs, this.holes, this.vents);
    for (i = 0; i < this.cells.length; i++) pts.push({ x: this.cells[i].sx, z: this.cells[i].sz });
    for (i = 0; i < pts.length; i++) {
      var ax = pts[i].x, az = pts[i].z;
      if (Math.hypot(ax - e.x, az - e.z) < gap + 0.25) return false;
      if (Math.hypot(ax - (e.x + fx * 0.85), az - (e.z + fz * 0.85)) < gap) return false;
    }
    if (Math.hypot(this.start.x - e.x, this.start.z - e.z) < gap + 0.6) return false;
    if (this.hang && Math.hypot(this.hang.x - e.x, this.hang.z - e.z) < 3.4) return false;
    return true;
  };

  // Two linked pairs of wall vents (four ducts) and two hiding holes per sector, all on clear outer wall.
  World.prototype._placeOpenings = function (rng) {
    var extra = [], u;
    for (u = -10.4; u <= 10.4; u += 1.7) {
      if (Math.abs(u - this.exitX) > 2.4) extra.push({ x: u, z: -HALF_Z, yaw: 0, side: 0 });
      extra.push({ x: u, z: HALF_Z, yaw: Math.PI, side: 1 });
    }
    for (u = -7.4; u <= 7.4; u += 1.7) {
      extra.push({ x: -HALF_X, z: u, yaw: Math.PI / 2, side: 2 });
      extra.push({ x: HALF_X, z: u, yaw: -Math.PI / 2, side: 3 });
    }
    // Each corridor end gives two side-by-side slots so four vents and two holes fit even when a
    // layout has only five wall ends (one corridor end can carry two openings without overlapping).
    // Shuffle the wall ends exactly once (one rng draw per end, as before) and derive both slots
    // from that order, so all placements after the openings keep their original random sequence.
    var baseEnds = shuffle(this._wallEnds(), rng), slots = [], si, se, so;
    for (si = 0; si < baseEnds.length; si++) {
      se = baseEnds[si];
      var tx = Math.cos(se.yaw), tz = -Math.sin(se.yaw);
      for (so = -1; so <= 1; so += 2) {
        var sx = se.x + tx * 0.85 * so, sz = se.z + tz * 0.85 * so;
        if (se.side === 0 && Math.abs(sx - this.exitX) <= 2.4) continue;
        slots.push({ x: sx, z: sz, yaw: se.yaw, side: se.side });
      }
    }
    // Corridor-end slots are tried first, then any other clear outer-wall stretch.
    var ends = slots.concat(shuffle(extra, rng)), i, k, passes = [1.6, 1.3, 1.05, 0.85];
    this.vents = []; this.holes = [];
    function pickVent(list, id, partner) {
      for (k = 0; k < passes.length; k++) {
        for (i = 0; i < list.length; i++) {
          var e = list[i]; if (e.taken) continue;
          if (!this._openingClear(e, 1.45, passes[k])) continue;
          e.taken = true;
          var res = { x: e.x, z: e.z, yaw: e.yaw, side: e.side, w: 1.45, h: 1.45, d: 1.0, id: id, pair: partner };
          res._end = e;
          return res;
        }
      }
      return null;
    }
    for (var pr = 0; pr < 2; pr++) {
      var id1 = this.vents.length;
      var v1 = pickVent.call(this, ends, id1, id1 + 1);
      if (!v1) break;
      var s0 = v1.side, opp = s0 ^ 1;
      var ranked = ends.slice().sort(function (a, b) {
        var ra = a.taken ? 9 : (a.side === opp ? 0 : a.side !== s0 ? 1 : 2);
        var rb = b.taken ? 9 : (b.side === opp ? 0 : b.side !== s0 ? 1 : 2);
        return ra - rb;
      });
      var v2 = pickVent.call(this, ranked, id1 + 1, id1);
      if (!v2) { v1._end.taken = false; break; }
      delete v1._end; delete v2._end;
      this.vents.push(v1, v2);
    }
    for (k = 0; k < passes.length && this.holes.length < 2; k++) {
      for (i = 0; i < ends.length && this.holes.length < 2; i++) {
        var h = ends[i]; if (h.taken) continue;
        if (!this._openingClear(h, 1.6, passes[k])) continue;
        this.holes.push({ x: h.x, z: h.z, yaw: h.yaw, side: h.side, w: 1.6, h: 1.45, d: 1.15, id: this.holes.length });
        h.taken = true;
      }
    }
    // Last resort so every sector always has four vents in two linked pairs: take the remaining ends.
    for (i = 0; i < ends.length && this.vents.length < 4; i++) {
      var a = ends[i]; if (a.taken) continue;
      var b = null;
      for (k = i + 1; k < ends.length; k++) {
        var cand = ends[k]; if (cand.taken) continue;
        if (cand.side === a.side && Math.abs((a.side < 2 ? a.x : a.z) - (cand.side < 2 ? cand.x : cand.z)) < 1.6) continue;
        b = cand; break;
      }
      if (!b) continue;
      var fa = this.vents.length, fb = fa + 1;
      a.taken = true; b.taken = true;
      this.vents.push({ x: a.x, z: a.z, yaw: a.yaw, side: a.side, w: 1.45, h: 1.45, d: 1.0, id: fa, pair: fb });
      this.vents.push({ x: b.x, z: b.z, yaw: b.yaw, side: b.side, w: 1.45, h: 1.45, d: 1.0, id: fb, pair: fa });
    }
    for (i = 0; i < ends.length && this.holes.length < 2; i++) {
      var he = ends[i]; if (he.taken) continue;
      this.holes.push({ x: he.x, z: he.z, yaw: he.yaw, side: he.side, w: 1.6, h: 1.45, d: 1.15, id: this.holes.length }); he.taken = true;
    }
  };


  // Purely decorative outer-wall dressing: high ruptures nobody can reach and blood splatters
  // low enough to walk past. Drawn as thin cards a few centimetres off the wall face.
  World.prototype._placeWallDecor = function (rng) {
    var self = this;
    var walls = [
      { side: 1, axis: 'x', fixed: HALF_Z - 0.53, yaw: Math.PI, a0: -HALF_X + 1.0, a1: HALF_X - 1.0 },
      { side: 0, axis: 'x', fixed: -HALF_Z + 0.53, yaw: 0, a0: -HALF_X + 1.0, a1: HALF_X - 1.0 },
      { side: 2, axis: 'z', fixed: -HALF_X + 0.53, yaw: Math.PI / 2, a0: -HALF_Z + 1.0, a1: HALF_Z - 1.0 },
      { side: 3, axis: 'z', fixed: HALF_X - 0.53, yaw: -Math.PI / 2, a0: -HALF_Z + 1.0, a1: HALF_Z - 1.0 }
    ];
    var opens = this.vents.concat(this.holes);
    this.bloodDefs = []; this.highHoles = [];
    function blocked(w, u, half) {
      if (w.axis === 'x' && w.side === 0 && Math.abs(u - self.exitX) < 2.0 + half) return true;
      for (var j = 0; j < opens.length; j++) {
        var o = opens[j]; if (o.side !== w.side) continue;
        if (Math.abs(u - (w.axis === 'x' ? o.x : o.z)) < o.w / 2 + half + 0.4) return true;
      }
      return false;
    }
    function clearOf(list, w, u, half) {
      for (var j = 0; j < list.length; j++) {
        var d = list[j];
        if (d.side === w.side && Math.abs(d.u - u) < d.sx / 2 + half + 0.3) return false;
      }
      return true;
    }
    function pos(w, u) { return w.axis === 'x' ? { x: u, z: w.fixed } : { x: w.fixed, z: u }; }
    var b, h, w, u, p, sx, sy, y;
    // High ragged holes in the wall: at least 3.25 m to the lower lip, far beyond the 1.62 m eye line.
    for (b = 0; b < 120 && this.highHoles.length < 5; b++) {
      w = walls[b % 4]; u = w.a0 + rng() * (w.a1 - w.a0);
      sx = 0.78 + rng() * 0.55; sy = 0.62 + rng() * 0.32; y = 3.84 + rng() * 0.14;
      if (blocked(w, u, sx / 2) || !clearOf(this.highHoles, w, u, sx / 2)) continue;
      p = pos(w, u);
      this.highHoles.push({ x: p.x, y: y, z: p.z, yaw: w.yaw, sx: sx, sy: sy, side: w.side, u: u });
    }
    // Blood: ten big splatters/smears per sector, then a weeping run beneath every other high hole.
    for (b = 0; b < 140 && this.bloodDefs.length < 10; b++) {
      w = walls[b % 4]; u = w.a0 + rng() * (w.a1 - w.a0);
      sx = 1.25 + rng() * 1.05; sy = 1.55 + rng() * 0.75; y = 2.02 + rng() * 0.4;
      if (blocked(w, u, sx / 2) || !clearOf(this.bloodDefs, w, u, sx / 2)) continue;
      p = pos(w, u);
      this.bloodDefs.push({ x: p.x, y: y, z: p.z, yaw: w.yaw, sx: sx, sy: sy, side: w.side, u: u });
    }
    for (b = 0; b < this.highHoles.length; b += 2) {
      h = this.highHoles[b]; y = h.y - h.sy / 2 - 0.48; sx = h.sx * 0.46; sy = 0.62 + rng() * 0.35;
      if (y - sy / 2 < 0.35) continue;
      this.bloodDefs.push({ x: h.x, y: y, z: h.z, yaw: h.yaw, sx: sx, sy: sy, side: h.side, u: h.u });
    }
  };

  World.prototype._nearOpening = function (x, z, d) {
    var hs = this.vents.concat(this.holes), i;
    for (i = 0; i < hs.length; i++) {
      var h = hs[i], fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
      if (Math.hypot(x - h.x, z - h.z) < d + 0.3) return true;
      if (Math.hypot(x - (h.x + fx * 0.85), z - (h.z + fz * 0.85)) < d) return true;
    }
    return false;
  };

  World.prototype._placeAll = function (rng) {
    var self = this, i, s, o, k;
    var spots = shuffle(this._wallSpots(0.35), rng);
    this.terminals = []; this.lockers = []; this.obstacleDefs = []; this.lowDefs = []; this.signDefs = []; this.logoDefs = []; this.bloodDefs = []; this.highHoles = []; this.pickups = []; this.cells = []; this.hang = null; this.vents = []; this.holes = [];
    this.breakers = []; this.haul = null; this.knife = null;
    // Blocks are already solid while placing props, so the monster spawn can avoid them.
    this.colliders = this.blocks.map(function (b) { return { x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, tag: 'block', h: WALL_H }; });
    var sx = this.start.x, sz = this.start.z;
    function nearExit(s) { return dist2(s.x, s.z, self.exitX, -8.3) < 2.3 * 2.3; }

    // Wall vents and hiding holes go in first, on clear wall ends; everything placed afterwards
    // (terminals, lockers, props, collapsed beams, the hanging slab) keeps their approach strips free.
    this._placeOpenings(rng);
    this._placeWallDecor(rng);

    // 12 puzzle terminals per sector, strung along the walls.
    var passes = [1.5, 1.05, 0.65, 0.01];
    for (var pi = 0; pi < passes.length && this.terminals.length < 12; pi++) {
      for (i = 0; i < spots.length && this.terminals.length < 12; i++) {
        s = spots[i];
        if (s.taken) continue;
        if (this._nearOpening(s.x, s.z, 1.7)) continue;
        if (dist2(s.x, s.z, sx, sz) < 1.6 * 1.6) continue;
        if (nearExit(s)) continue;
        if (!this._far(s.x, s.z, this.terminals, passes[pi])) continue;
        this.terminals.push({ x: s.x, z: s.z, yaw: s.yaw, lock: this.terminals.length + 1, index: this.zone * 12 + this.terminals.length, done: false, phase: rng() * 6.28 });
        s.taken = true;
      }
    }

    // Three hiding lockers.
    for (i = 0; i < spots.length && this.lockers.length < 3; i++) {
      s = spots[i];
      if (s.taken) continue;
      if (this._nearOpening(s.x, s.z, 1.7)) continue;
      if (dist2(s.x, s.z, sx, sz) < 2.2 * 2.2) continue;
      if (nearExit(s)) continue;
      if (!this._far(s.x, s.z, this.terminals, 1.45)) continue;
      if (!this._far(s.x, s.z, this.lockers, 2.8)) continue;
      this.lockers.push({ x: s.x, z: s.z, yaw: s.yaw, id: this.lockers.length });
      s.taken = true;
    }

    // One locked knife case per sector, mounted on a wall in a room other than the start room.
    // It needs its own extra puzzle before the knife can be taken.
    var roomLX = this.roomLinesX || [], roomLZ = this.roomLinesZ || [];
    function roomOf(x, z) {
      var rx = 0, rz = 0;
      while (rx < roomLX.length && x > roomLX[rx]) rx++;
      while (rz < roomLZ.length && z > roomLZ[rz]) rz++;
      return rx + ',' + rz;
    }
    var startRoom = roomOf(sx, sz), knifeSpot = null;
    for (var kp = 0; kp < 2 && !knifeSpot; kp++) {
      for (i = 0; i < spots.length; i++) {
        s = spots[i];
        if (s.taken) continue;
        if (kp === 0 && roomOf(s.x, s.z) === startRoom) continue;
        if (this._nearOpening(s.x, s.z, 1.7)) continue;
        if (dist2(s.x, s.z, sx, sz) < 2.8 * 2.8 || nearExit(s)) continue;
        if (!this._far(s.x, s.z, this.terminals, 1.45) || !this._far(s.x, s.z, this.lockers, 2.2)) continue;
        var kfx = s.x + Math.sin(s.yaw) * 0.85, kfz = s.z + Math.cos(s.yaw) * 0.85;
        if (this.collides(s.x, s.z, 0.34, false, true) || this.collides(kfx, kfz, 0.34, false, true)) continue;
        knifeSpot = s; break;
      }
    }
    if (knifeSpot) {
      this.knife = { x: knifeSpot.x, z: knifeSpot.z, yaw: knifeSpot.yaw, room: roomOf(knifeSpot.x, knifeSpot.z), open: false, taken: false };
      knifeSpot.taken = true;
    }

    // Floor obstacles in the middle of corridors: cover and atmosphere. A prop is only kept if
    // every terminal, locker and the exit stay reachable — props must never wall off a corridor.
    var keyPts = [{ x: sx, z: sz }, { x: this.exitX, z: -7.9 }].concat(this.terminals, this.lockers);
    if (this.knife) keyPts.push({ x: this.knife.x + Math.sin(this.knife.yaw) * 0.85, z: this.knife.z + Math.cos(this.knife.yaw) * 0.85 });
    var baseCols = this.blocks.map(function (b) { return { x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1 }; });
    this.lockers.forEach(function (lk) {
      var lc = Math.abs(Math.cos(lk.yaw)), ls = Math.abs(Math.sin(lk.yaw));
      var lx = 0.425 * lc + 0.3 * ls, lz = 0.425 * ls + 0.3 * lc;
      baseCols.push({ x0: lk.x - lx, x1: lk.x + lx, z0: lk.z - lz, z1: lk.z + lz });
    });
    var kinds = ['crate', 'barrel', 'barrier', 'rack'];
    var want = 6 + (this.zone % 3);
    // Standing spot in front of each terminal/locker: props must not cover it, or the panel becomes hard to reach.
    var fronts = [];
    this.terminals.concat(this.lockers).forEach(function (t) { fronts.push({ x: t.x + Math.sin(t.yaw) * 0.85, z: t.z + Math.cos(t.yaw) * 0.85 }); });
    if (this.knife) fronts.push({ x: this.knife.x + Math.sin(this.knife.yaw) * 0.85, z: this.knife.z + Math.cos(this.knife.yaw) * 0.85 });
    for (var tries = 0; tries < 500 && this.obstacleDefs.length < want; tries++) {
      var vert = rng() < 0.5, x, z, yaw;
      if (vert) {
        var xc = this.xs[Math.floor(rng() * this.xs.length)];
        x = xc + (rng() * 2 - 1) * (HW - 0.95); z = (rng() * 2 - 1) * 7.2; yaw = Math.PI / 2;
      } else {
        var zc = this.zs[Math.floor(rng() * this.zs.length)];
        z = zc + (rng() * 2 - 1) * (HW - 0.95); x = (rng() * 2 - 1) * 10.3; yaw = 0;
      }
      var kind = kinds[Math.floor(rng() * kinds.length)];
      o = { kind: kind, x: x, z: z, yaw: yaw + (kind === 'crate' || kind === 'barrel' ? (rng() - 0.5) * 0.9 : 0), size: 0.92 + rng() * 0.2 };
      if (o.kind === 'crate') { o.stack = rng() < 0.45; if (o.stack) o.size = Math.min(o.size, 0.98); }
      var hf = obstacleHalf(o); o.hx = hf.hx; o.hz = hf.hz;
      if (this._nearOpening(x, z, 1.6 + Math.max(hf.hx, hf.hz))) continue;
      if (dist2(x, z, sx, sz) < 2.0 * 2.0) continue;
      if (dist2(x, z, this.exitX, -7.9) < 2.8 * 2.8) continue;
      if (!this._far(x, z, this.terminals, 1.65) || !this._far(x, z, this.lockers, 1.65)) continue;
      if (this.knife && !this._far(x, z, [this.knife], 1.4)) continue;
      var frontBlocked = false;
      for (k = 0; k < fronts.length; k++) {
        if (Math.abs(fronts[k].x - x) < o.hx + 0.62 && Math.abs(fronts[k].z - z) < o.hz + 0.62) { frontBlocked = true; break; }
      }
      if (frontBlocked) continue;
      if (!this._far(x, z, this.obstacleDefs, 2.35)) continue;
      var propCols = this.obstacleDefs.map(function (d) { return { x0: d.x - d.hx, x1: d.x + d.hx, z0: d.z - d.hz, z1: d.z + d.hz }; });
      propCols.push({ x0: x - o.hx, x1: x + o.hx, z0: z - o.hz, z1: z + o.hz });
      if (!this._reachable(baseCols.concat(propCols), keyPts, 0.4)) continue;
      this.obstacleDefs.push(o);
    }
    this._buildColliders();   // spawn choice below must avoid lockers and props too
    // Low collapses you have to crouch under, then rebuild the colliders so pickups avoid them too.
    this._placeLows(rng);
    this._buildColliders();
    this._placeHang(rng);

    // Throwable tools lying on the floor (non-solid): six per sector, all reachable from the spawn.
    var pkKinds = ['wrench', 'bottle', 'brick', 'bolt'];
    // The player crouches under collapsed beams, so reachability for tools ignores low colliders.
    var colRects = this.colliders.filter(function (c) { return c.tag !== 'low'; }).map(function (c) { return { x0: c.x0, x1: c.x1, z0: c.z0, z1: c.z1 }; });
    var startPt = [{ x: sx, z: sz }];
    for (var pk = 0; pk < 700 && this.pickups.length < 6; pk++) {
      var px = -10.2 + rng() * 20.4, pz = -7.5 + rng() * 15.4;
      if (dist2(px, pz, sx, sz) < 1.8 * 1.8) continue;
      if (dist2(px, pz, this.exitX, -7.9) < 2.4 * 2.4) continue;
      if (this._nearOpening(px, pz, 1.4)) continue;
      if (this.collides(px, pz, 0.5, false)) continue;
      if (!this._far(px, pz, this.terminals, 1.5) || !this._far(px, pz, this.lockers, 1.3)) continue;
      if (this.knife && !this._far(px, pz, [this.knife], 1.2)) continue;
      var pkBad = false;
      for (k = 0; k < this.obstacleDefs.length; k++) { o = this.obstacleDefs[k]; if (Math.abs(px - o.x) < o.hx + 0.75 && Math.abs(pz - o.z) < o.hz + 0.75) { pkBad = true; break; } }
      if (pkBad) continue;
      if (!this._far(px, pz, this.pickups, 2.4)) continue;
      if (!this._reachable(colRects, startPt.concat([{ x: px, z: pz }]), 0.34)) continue;
      this.pickups.push({ x: px, z: pz, yaw: rng() * 6.28, kind: pkKinds[Math.floor(rng() * pkKinds.length)], taken: false });
    }

    // Two heavy power cells lying loose in the hall. Each has its own wall cradle somewhere far off:
    // you have to pick a cell up with your hands, haul it across the sector and slot it in to restore power.
    for (var ci = 0; ci < 2; ci++) {
      var cx0 = this.start.x, cz0 = Math.max(-6.4, this.start.z - 1.4), placedCell = false;
      for (var ct = 0; ct < 1500 && !placedCell; ct++) {
        var cx = -10.2 + rng() * 20.4, cz = -7.3 + rng() * 15.0;
        if (dist2(cx, cz, sx, sz) < 2.2 * 2.2 || dist2(cx, cz, this.exitX, -7.9) < 2.6 * 2.6) continue;
        if (this._nearOpening(cx, cz, 1.7)) continue;
        if (this.collides(cx, cz, 0.55, false)) continue;
        if (!this._far(cx, cz, this.terminals, 1.6) || !this._far(cx, cz, this.lockers, 1.5) || !this._far(cx, cz, this.pickups, 1.3)) continue;
        if (!this._far(cx, cz, this.cells, 4.5)) continue;
        var cbad = false;
        for (k = 0; k < this.cells.length; k++) if (dist2(cx, cz, this.cells[k].sx, this.cells[k].sz) < 2.8 * 2.8) { cbad = true; break; }
        if (cbad) continue;
        for (k = 0; k < this.obstacleDefs.length; k++) { o = this.obstacleDefs[k]; if (Math.abs(cx - o.x) < o.hx + 0.8 && Math.abs(cz - o.z) < o.hz + 0.8) { cbad = true; break; } }
        if (cbad) continue;
        if (!this._reachable(colRects, startPt.concat([{ x: cx, z: cz }]), 0.34)) continue;
        cx0 = cx; cz0 = cz; placedCell = true;
      }
      var cell = { id: this.zone * 2 + ci, kind: CELL_KINDS[ci], x: cx0, z: cz0, yaw: rng() * 6.28, sx: 0, sz: 0, syaw: 0, done: false };
      // The cradle: a wall spot well away from where the cell lies, so it has to be carried across the hall.
      var ws2 = shuffle(this._wallSpots(0.4), rng), picked = null;
      for (var wi = 0; wi < ws2.length; wi++) {
        s = ws2[wi];
        if (dist2(s.x, s.z, cell.x, cell.z) < 6.2 * 6.2) continue;
        if (dist2(s.x, s.z, sx, sz) < 2.0 * 2.0 || nearExit(s)) continue;
        if (!this._far(s.x, s.z, this.terminals, 1.55) || !this._far(s.x, s.z, this.lockers, 1.6)) continue;
        if (this.knife && !this._far(s.x, s.z, [this.knife], 1.5)) continue;
        if (this.cells.length && (dist2(s.x, s.z, this.cells[0].sx, this.cells[0].sz) < 4.2 * 4.2 || dist2(s.x, s.z, this.cells[0].x, this.cells[0].z) < 2.4 * 2.4)) continue;
        // The spot you stand on to slot the cell (0.65 m out from the wall) must stay clear of props, beams and tools.
        var sxf = s.x + Math.sin(s.yaw) * 0.65, szf = s.z + Math.cos(s.yaw) * 0.65, sbad = false;
        if (this._nearOpening(s.x, s.z, 2.0) || this._nearOpening(sxf, szf, 1.6)) continue;
        if (this.collides(sxf, szf, 0.34, false, true) || this.collides(s.x, s.z, 0.34, false, true)) sbad = true;
        if (!this._far(sxf, szf, this.pickups, 0.75)) sbad = true;
        for (k = 0; k < this.obstacleDefs.length && !sbad; k++) { o = this.obstacleDefs[k]; if (Math.abs(sxf - o.x) < o.hx + 0.6 && Math.abs(szf - o.z) < o.hz + 0.6) sbad = true; }
        for (k = 0; k < this.lowDefs.length && !sbad; k++) { var lw = this.lowDefs[k]; if (Math.abs(sxf - lw.x) < lw.hx + 0.55 && Math.abs(szf - lw.z) < lw.hz + 0.55) sbad = true; }
        if (sbad) continue;
        if (!this._reachable(colRects, startPt.concat([{ x: sxf, z: szf }]), 0.34)) continue;
        picked = s; break;
      }
      if (!picked) picked = ws2[0];
      cell.sx = picked.x - Math.sin(picked.yaw) * 0.4;
      cell.sz = picked.z - Math.cos(picked.yaw) * 0.4;
      cell.syaw = picked.yaw;
      this.cells.push(cell);
    }

    // Two stencilled sector signs: one near the spawn, one near the exit.
    var signSpots = [];
    for (i = 0; i < this.blocks.length; i++) {
      var b = this.blocks[i];
      if (b.w >= 3.3) {
        if (b.z0 - 0.06 > -8.3) signSpots.push({ x: b.cx, y: 3.55, z: b.z0 - 0.06, sx: Math.min(3.0, b.w - 0.8), sy: 0.72, sz: 0.1 });
        if (b.z1 + 0.06 < 8.3) signSpots.push({ x: b.cx, y: 3.55, z: b.z1 + 0.06, sx: Math.min(3.0, b.w - 0.8), sy: 0.72, sz: 0.1 });
      }
      if (b.d >= 2.2) {
        if (b.x0 - 0.06 > -11.3) signSpots.push({ x: b.x0 - 0.06, y: 3.55, z: b.cz, sx: 0.1, sy: 0.72, sz: Math.min(2.4, b.d - 0.6) });
        if (b.x1 + 0.06 < 11.3) signSpots.push({ x: b.x1 + 0.06, y: 3.55, z: b.cz, sx: 0.1, sy: 0.72, sz: Math.min(2.4, b.d - 0.6) });
      }
    }
    var bestStart = -1, bestExit = -1, dS = 1e9, dE = 1e9;
    for (i = 0; i < signSpots.length; i++) {
      var ds = dist2(signSpots[i].x, signSpots[i].z, sx, sz), de = dist2(signSpots[i].x, signSpots[i].z, this.exitX, -8.4);
      if (ds < dS) { dS = ds; bestStart = i; }
      if (de < dE) { dE = de; bestExit = i; }
    }
    var usedSign = {};
    if (bestStart >= 0) { this.signDefs.push(signSpots[bestStart]); usedSign[bestStart] = true; }
    if (bestExit >= 0 && bestExit !== bestStart) { this.signDefs.push(signSpots[bestExit]); usedSign[bestExit] = true; }

    // Two more corridor-facing block faces carry the facility logo at eye-catching height.
    var logoCands = [];
    for (i = 0; i < signSpots.length; i++) {
      if (usedSign[i]) continue;
      s = signSpots[i];
      if ((s.sz < 0.2 ? s.sx : s.sz) >= 2.3) logoCands.push(i);
    }
    shuffle(logoCands, rng);
    for (i = 0; i < logoCands.length && this.logoDefs.length < 2; i++) {
      s = signSpots[logoCands[i]];
      var zface = s.sz < 0.2, lw = Math.min(2.55, zface ? s.sx : s.sz);
      this.logoDefs.push({ x: s.x, y: 2.48, z: s.z, yaw: 0, sx: zface ? lw : 0.08, sy: lw / 3, sz: zface ? 0.08 : lw });
    }

    // Monster spawn: a corridor point as far from the player as possible.
    var cands = [];
    for (i = 0; i < this.xs.length; i++) for (k = 0; k < this.zs.length; k++) cands.push({ x: this.xs[i] + (rng() - 0.5) * 1.6, z: this.zs[k] + (rng() - 0.5) * 1.6 });
    for (i = 0; i < this.xs.length; i++) { cands.push({ x: this.xs[i], z: -6.4 }); cands.push({ x: this.xs[i], z: 6.0 }); } 
    for (i = 0; i < this.zs.length; i++) { cands.push({ x: -8.8, z: this.zs[i] }); cands.push({ x: 8.8, z: this.zs[i] }); }
    var best = null, bestD = -1, bestAny = null;
    for (i = 0; i < cands.length; i++) {
      var c = cands[i];
      if (this.collides(c.x, c.z, 0.55, false)) continue;
      if (this._nearOpening(c.x, c.z, 1.5)) continue;
      if (!this._far(c.x, c.z, this.terminals, 1.2) || !this._far(c.x, c.z, this.lockers, 1.2)) continue;
      var found = false;
      for (k = 0; k < this.obstacleDefs.length; k++) { o = this.obstacleDefs[k]; if (Math.abs(c.x - o.x) < o.hx + 0.75 && Math.abs(c.z - o.z) < o.hz + 0.75) { found = true; break; } }
      if (found) continue;
      var dd = dist2(c.x, c.z, sx, sz);
      if (dd > bestD) { bestD = dd; best = c; }
      if (dd > 80 && !bestAny) bestAny = c;
    }
    this.monsterSpawn = bestAny || best || { x: this.xs[0], z: this.zs[0] };

    // Multi-task fittings: four wall breaker stations and one relay-crate / floor-socket pair.
    // Nothing here is a collider; the floor spots are checked so the player can stand close
    // and the crate can be shoved along an unobstructed line to its socket.
    this.breakers = [];
    for (i = 0; i < spots.length && this.breakers.length < 4; i++) {
      s = spots[i];
      if (s.taken) continue;
      if (this._nearOpening(s.x, s.z, 1.75)) continue;
      if (dist2(s.x, s.z, sx, sz) < 2.3 * 2.3 || nearExit(s)) continue;
      if (!this._far(s.x, s.z, this.terminals, 1.15) || !this._far(s.x, s.z, this.lockers, 1.15)) continue;
      if (this.knife && !this._far(s.x, s.z, [this.knife], 1.3)) continue;
      if (!this._far(s.x, s.z, this.breakers, 2.2)) continue;
      if (!this._far(s.x, s.z, [this.monsterSpawn], 1.6)) continue;
      var bfx = s.x + Math.sin(s.yaw) * 0.95, bfz = s.z + Math.cos(s.yaw) * 0.95, bbad = false;
      if (this.collides(s.x, s.z, 0.34, false, true) || this.collides(bfx, bfz, 0.34, false, true)) continue;
      for (k = 0; k < this.obstacleDefs.length && !bbad; k++) { o = this.obstacleDefs[k]; if (Math.abs(bfx - o.x) < o.hx + 0.55 && Math.abs(bfz - o.z) < o.hz + 0.55) bbad = true; }
      for (k = 0; k < this.lowDefs.length && !bbad; k++) { var lb = this.lowDefs[k]; if (Math.abs(bfx - lb.x) < lb.hx + 0.55 && Math.abs(bfz - lb.z) < lb.hz + 0.55) bbad = true; }
      if (bbad) continue;
      if (!this._far(bfx, bfz, this.pickups, 0.7)) continue;
      for (k = 0; k < this.cells.length; k++) {
        var cc0 = this.cells[k];
        if (dist2(s.x, s.z, cc0.x, cc0.z) < 1.15 * 1.15 || dist2(s.x, s.z, cc0.sx, cc0.sz) < 1.15 * 1.15) { bbad = true; break; }
        if (dist2(bfx, bfz, cc0.x, cc0.z) < 1.55 * 1.55 || dist2(bfx, bfz, cc0.sx, cc0.sz) < 1.55 * 1.55) { bbad = true; break; }
      }
      if (bbad) continue;
      if (!this._reachable(colRects, startPt.concat([{ x: bfx, z: bfz }]), 0.34)) continue;
      this.breakers.push({ x: s.x, z: s.z, yaw: s.yaw, id: this.breakers.length, pulled: false, active: false });
      s.taken = true;
    }

    var hself = this, haulSpots = this.pickups.concat(this.cells.map(function (c) { return { x: c.x, z: c.z }; }), this.cells.map(function (c) { return { x: c.sx, z: c.sz }; }));
    function haulClear(x, z) {
      if (x < -10.6 || x > 10.6 || z < -7.4 || z > 7.8) return false;
      if (dist2(x, z, sx, sz) < 1.8 * 1.8 || dist2(x, z, hself.exitX, -7.9) < 2.4 * 2.4) return false;
      if (hself._nearOpening(x, z, 1.4)) return false;
      if (hself.collides(x, z, 0.44, false, false)) return false;
      if (!hself._far(x, z, hself.terminals, 0.9) || !hself._far(x, z, hself.lockers, 0.9)) return false;
      if (!hself._far(x, z, hself.pickups, 0.65) || !hself._far(x, z, hself.breakers, 0.95)) return false;
      if (hself.knife && !hself._far(x, z, [hself.knife], 1.0)) return false;
      if (!hself._far(x, z, haulSpots, 0.8)) return false;
      for (var hk = 0; hk < hself.obstacleDefs.length; hk++) { var ho = hself.obstacleDefs[hk]; if (Math.abs(x - ho.x) < ho.hx + 0.55 && Math.abs(z - ho.z) < ho.hz + 0.55) return false; }
      for (hk = 0; hk < hself.lowDefs.length; hk++) { var hl = hself.lowDefs[hk]; if (Math.abs(x - hl.x) < hl.hx + 0.55 && Math.abs(z - hl.z) < hl.hz + 0.55) return false; }
      return true;
    }
    for (var ht = 0; ht < 24000 && !this.haul; ht++) {
      var hx0 = -10.0 + rng() * 20.0, hz0 = -6.8 + rng() * 14.4;
      if (!haulClear(hx0, hz0)) continue;
      var ha = rng() * Math.PI * 2, hd = 2.4 + rng() * 1.5, hseg = 12, hx1 = hx0 + Math.sin(ha) * hd, hz1 = hz0 + Math.cos(ha) * hd, hlineOk = true;
      for (var hs = 1; hs <= hseg; hs++) {
        var hfrac = hs / hseg;
        if (!haulClear(hx0 + Math.sin(ha) * hd * hfrac, hz0 + Math.cos(ha) * hd * hfrac)) { hlineOk = false; break; }
      }
      if (!hlineOk) continue;
      if (!this._reachable(colRects, startPt.concat([{ x: hx0, z: hz0 }, { x: hx1, z: hz1 }]), 0.42)) continue;
      this.haul = { x: hx0, z: hz0, sx: hx1, sz: hz1 };
    }
    // Layout is deterministic per sector, so this fallback should never be needed; keep the
    // task playable anyway by using two open spots near the player start if no line was found.
    if (!this.haul) {
      var hfx = Math.max(-9.5, Math.min(9.5, sx + 1.6)), hfz = Math.max(-6.2, Math.min(6.8, sz + 1.2));
      this.haul = { x: hfx, z: hfz, sx: Math.max(-9.5, Math.min(9.5, hfx + 1.2)), sz: hfz };
    }
  };

  // Geometry of one collapsed ceiling, in world space: a snapped beam, a fallen ventilation duct and
  // jammed posts wedged wall-to-wall — the gap underneath is too low to walk through stood up, so
  // you have to crouch under it. sink/tilt say how far and how crooked each piece drops when the
  // stalker shoves it: the beams stop just above your crouched eye line (EYE_CROUCH 0.95, clear 1.08).
  function lowParts(ld) {
    var lcs = Math.cos(ld.yaw), lsn = Math.sin(ld.yaw), cl = ld.clear, out = [];
    function W(ox, oz) { return [ld.x + lcs * ox + lsn * oz, ld.z - lsn * ox + lcs * oz]; }
    function add(pool, ox, y, oz, sx, sy, sz, dyaw, sink, tilt) {
      var q = W(ox, oz);
      out.push({ pool: pool, x: q[0], y: y, z: q[1], sx: sx, sy: sy, sz: sz, yaw: ld.yaw + dyaw, sink: sink || 0, tilt: tilt || 0 });
    }
    add(BOX, -0.95, cl + 0.19, 0.04, 1.95, 0.36, 0.44, 0.045, 0.10, 0.07);
    add(BOX, 0.93, cl + 0.24, -0.03, 1.95, 0.36, 0.44, -0.06, 0.10, -0.06);
    add(PIPE, 0.02, cl + 0.62, 0.02, HW * 2 - 0.1, 0.36, 0.38, 0.03, 0.22, 0.04);
    add(HAZARD, -HW + 0.3, cl + 0.2, 0.04, 0.5, 0.38, 0.46, 0.045, 0.10, 0.07);
    add(HAZARD, HW - 0.3, cl + 0.25, -0.03, 0.5, 0.38, 0.46, -0.06, 0.10, -0.06);
    add(PIPE, -HW + 0.12, (cl + 0.55) / 2, 0.22, 0.22, cl + 0.55, 0.22, 0.05, 0, 0);
    add(PIPE, HW - 0.12, (cl + 0.42) / 2, -0.22, 0.22, cl + 0.42, 0.22, -0.07, 0, 0);
    add(GRATE, 0.35, cl + 0.98, 0.05, 1.15, 0.07, 0.85, 0.22, 0.24, 0.10);
    add(BOX, -HW + 0.42, 0.1, -0.34, 0.34, 0.2, 0.3, 0.7, 0, 0);
    add(BOX, HW - 0.44, 0.08, 0.3, 0.4, 0.16, 0.28, -0.5, 0, 0);
    add(BOX, -HW + 0.55, 0.13, 0.3, 0.22, 0.26, 0.2, 1.1, 0, 0);
    add(CRATE, HW - 0.36, 0.06, -0.2, 0.46, 0.12, 0.36, 0.25, 0, 0);
    return out;
  }

  // Collapsed ceiling beams across corridor sections. `lowPass` in collides() means "I fit under
  // or can climb over": the crouched player crawls under, the stalker forces its way through
  // (shoving the beams down as it goes), and a standing player is blocked (and cannot stand up
  // while underLow).
  // Placed where a corridor runs between two junctions (or a junction and the end wall) so the
  // gap is open across the whole corridor width and there is no way around it.
  World.prototype._placeLows = function (rng) {
    var LOW_CLEAR = 1.08;
    var cands = [], i, j;
    var zEdges = [-HALF_Z], xEdges = [-HALF_X];
    for (i = 0; i < this.zs.length; i++) { zEdges.push(this.zs[i] - HW, this.zs[i] + HW); }
    for (i = 0; i < this.xs.length; i++) { xEdges.push(this.xs[i] - HW, this.xs[i] + HW); }
    zEdges.push(HALF_Z); xEdges.push(HALF_X);
    zEdges.sort(function (a, b) { return a - b; }); xEdges.sort(function (a, b) { return a - b; });
    function awayFromZ(z) { for (var k = 0; k < this.zs.length; k++) if (Math.abs(z - this.zs[k]) < HW + 1.0) return false; return true; }
    function awayFromX(x) { for (var k = 0; k < this.xs.length; k++) if (Math.abs(x - this.xs[k]) < HW + 1.0) return false; return true; }
    var fracs = [0.5, 0.34, 0.66, 0.2, 0.8, 0.14, 0.86, 0.27, 0.73, 0.4, 0.6];
    for (i = 0; i < this.xs.length; i++) for (j = 0; j + 1 < zEdges.length; j++) {
      if (zEdges[j + 1] - zEdges[j] < 1.5) continue;
      for (var fi = 0; fi < fracs.length; fi++) {
        var zm = zEdges[j] + (zEdges[j + 1] - zEdges[j]) * fracs[fi];
        if (awayFromZ.call(this, zm)) cands.push({ x: this.xs[i], z: zm, yaw: 0 });
      }
    }
    for (i = 0; i < this.zs.length; i++) for (j = 0; j + 1 < xEdges.length; j++) {
      if (xEdges[j + 1] - xEdges[j] < 1.5) continue;
      for (var fj = 0; fj < fracs.length; fj++) {
        var xm = xEdges[j] + (xEdges[j + 1] - xEdges[j]) * fracs[fj];
        if (awayFromX.call(this, xm)) cands.push({ x: xm, z: this.zs[i], yaw: Math.PI / 2 });
      }
    }
    cands = shuffle(cands, rng);
    var want = 3 + (this.zone % 3), sx = this.start.x, sz = this.start.z, pts = this.terminals.concat(this.lockers);
    if (this.knife) pts.push(this.knife);
    // Second pass packs beams closer to props and each other when the first is too strict;
    // terminals, lockers and their approach spots keep their full clearance.
    for (var lp = 0; lp < 2 && this.lowDefs.length < want; lp++) {
      var slack = lp ? 0.4 : 0, mBody = 0.42, mFront = 0.45;
      var mLow = Math.max(0.12, 0.4 - slack), mObs = Math.max(0.08, 0.25 - slack);
      for (i = 0; i < cands.length && this.lowDefs.length < want; i++) {
        var c = cands[i];
        var hx = c.yaw ? 0.45 : HW + 0.3, hz = c.yaw ? HW + 0.3 : 0.45;
        // Keep the beam and a full 1.1 m approach clear of the outer walls on its crossing axis.
        if (c.yaw ? Math.abs(c.x) > HALF_X - 2.1 : Math.abs(c.z) > HALF_Z - 2.1) continue;
        // Only reject a beam that overlaps an opening's approach strip, not the whole corridor.
        var ops = this.vents.concat(this.holes), inStrip = false;
        for (j = 0; j < ops.length && !inStrip; j++) {
          var op = ops[j], ofx = Math.sin(op.yaw), ofz = Math.cos(op.yaw), ow = op.w / 2 + 0.45, ax0, ax1, az0, az1;
          if (Math.abs(ofx) > 0.5) {
            ax0 = Math.min(op.x + ofx * 0.8, op.x + ofx * 1.9); ax1 = Math.max(op.x + ofx * 0.8, op.x + ofx * 1.9);
            az0 = op.z - ow; az1 = op.z + ow;
          } else {
            az0 = Math.min(op.z + ofz * 0.8, op.z + ofz * 1.9); az1 = Math.max(op.z + ofz * 0.8, op.z + ofz * 1.9);
            ax0 = op.x - ow; ax1 = op.x + ow;
          }
          if (c.x + hx + 0.15 > ax0 && c.x - hx - 0.15 < ax1 && c.z + hz + 0.15 > az0 && c.z - hz - 0.15 < az1) inStrip = true;
        }
        if (inStrip) continue;
        if (dist2(c.x, c.z, sx, sz) < 2.6 * 2.6) continue;
        if (dist2(c.x, c.z, this.exitX, -7.9) < 3.0 * 3.0) continue;
        var clash = false;
        for (j = 0; j < pts.length && !clash; j++) {
          var t = pts[j], fx = t.x + Math.sin(t.yaw) * 0.85, fz = t.z + Math.cos(t.yaw) * 0.85;
          if (Math.abs(t.x - c.x) < hx + mBody && Math.abs(t.z - c.z) < hz + mBody) clash = true;
          else if (Math.abs(fx - c.x) < hx + mFront && Math.abs(fz - c.z) < hz + mFront) clash = true;
        }
        for (j = 0; j < this.lowDefs.length && !clash; j++) {
          var lw = this.lowDefs[j];
          if (Math.abs(lw.x - c.x) < lw.hx + hx + mLow && Math.abs(lw.z - c.z) < lw.hz + hz + mLow) clash = true;
        }
        for (j = 0; j < this.obstacleDefs.length && !clash; j++) {
          var o = this.obstacleDefs[j];
          if (Math.abs(o.x - c.x) < o.hx + hx + mObs && Math.abs(o.z - c.z) < o.hz + hz + mObs) clash = true;
        }
        if (clash) continue;
        var ld = { kind: 'low', x: c.x, z: c.z, yaw: c.yaw, hx: hx, hz: hz, clear: LOW_CLEAR, push: 0, pushAge: 0, pushed: false };
        ld.parts = lowParts(ld);
        this.lowDefs.push(ld);
      }
    }
  };

  // One big wall slab hanging above a corridor per sector (not solid — you walk under it).
  // Punch it with your hands and it drops flat on the floor, once. Anything under it is crushed.
  // `state` is 'up' → 'falling' → 'down'; game.js owns the fall and the kill.
  World.prototype._placeHang = function (rng) {
    var W = 2.8, H = 2.0, T = 0.26;
    this.hang = null;
    var cands = [], i, j, vert, x, z, yaw;
    for (i = 0; i < 400; i++) {
      vert = rng() < 0.5;
      if (vert) { x = this.xs[Math.floor(rng() * this.xs.length)]; z = -6.0 + rng() * 12.0; yaw = 0; }
      else { z = this.zs[Math.floor(rng() * this.zs.length)]; x = -9.4 + rng() * 18.8; yaw = Math.PI / 2; }
      cands.push({ x: x, z: z, yaw: yaw });
    }
    var sx = this.start.x, sz = this.start.z;
    // First pass keeps a wide berth around terminals and lockers; second pass relaxes it.
    for (var pass = 0; pass < 2 && !this.hang; pass++) {
      var keepT = pass ? 1.5 : 2.2, keepL = pass ? 1.7 : 2.5;
      for (i = 0; i < cands.length && !this.hang; i++) {
        var c = cands[i], ok = true;
        if (this._nearOpening(c.x, c.z, 3.2)) continue;
        if (dist2(c.x, c.z, sx, sz) < 4.0 * 4.0) continue;
        if (dist2(c.x, c.z, this.exitX, -7.9) < 3.6 * 3.6) continue;
        if (!this._far(c.x, c.z, this.terminals, keepT) || !this._far(c.x, c.z, this.lockers, keepL)) continue;
        // The whole drop footprint must be open floor (2.8 m across the corridor, 2.0 m along it).
        var ex = c.yaw ? H / 2 : W / 2, ez = c.yaw ? W / 2 : H / 2;
        for (var a = -1; a <= 1 && ok; a++) for (var b = -1; b <= 1 && ok; b++) {
          if (this.collides(c.x + a * (ex - 0.2), c.z + b * (ez - 0.2), 0.38, false, true)) ok = false;
        }
        for (j = 0; j < this.lowDefs.length && ok; j++) {
          var lw = this.lowDefs[j];
          if (Math.abs(lw.x - c.x) < lw.hx + ex + 0.5 && Math.abs(lw.z - c.z) < lw.hz + ez + 0.5) ok = false;
        }
        if (!ok) continue;
        this.hang = { x: c.x, z: c.z, yaw: c.yaw, w: W, h: H, t: T, state: 'up', t: 0, fallDur: 0.62 };
      }
    }
    if (!this.hang) {
      // Last resort (not solid, so it only risks a visual overlap): a corridor point near the middle.
      this.hang = { x: this.xs[Math.min(1, this.xs.length - 1)], z: -4.2, yaw: 0, w: W, h: H, t: T, state: 'up', t: 0, fallDur: 0.62 };
    }
  };

  World.prototype._buildColliders = function () {
    var cols = [{ x0: this.exitX - 1.2, x1: this.exitX + 1.2, z0: -9.3, z1: -8.32, tag: 'door', h: 3.4 }];
    var i, b, o, lk;
    for (i = 0; i < this.blocks.length; i++) { b = this.blocks[i]; cols.push({ x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, tag: 'block', h: WALL_H }); }
    for (i = 0; i < this.lockers.length; i++) {
      lk = this.lockers[i];
      var lc = Math.abs(Math.cos(lk.yaw)), ls = Math.abs(Math.sin(lk.yaw));
      var lx = 0.425 * lc + 0.3 * ls, lz = 0.425 * ls + 0.3 * lc;
      cols.push({ x0: lk.x - lx, x1: lk.x + lx, z0: lk.z - lz, z1: lk.z + lz, tag: 'locker', h: 1.95 });
    }
    for (i = 0; i < this.obstacleDefs.length; i++) {
      o = this.obstacleDefs[i];
      cols.push({ x0: o.x - o.hx, x1: o.x + o.hx, z0: o.z - o.hz, z1: o.z + o.hz, tag: 'prop', h: o.kind === 'crate' ? (o.stack ? 1.55 : o.size) : o.kind === 'barrel' ? 1.14 : o.kind === 'barrier' ? 0.8 : 1.8 });
    }
    for (i = 0; i < this.lowDefs.length; i++) {
      o = this.lowDefs[i];
      // tag 'low': solid unless the mover is crouched; h above the sight gate so it also blocks sightlines
      cols.push({ x0: o.x - o.hx, x1: o.x + o.hx, z0: o.z - o.hz, z1: o.z + o.hz, tag: 'low', h: 1.6 });
    }
    this.colliders = cols;
  };

  // Can a crouched body of radius r at (x, z) fit inside one of the wall hiding recesses?
  World.prototype._holeFit = function (x, z, r) {
    var hs = this.holes || [];
    for (var i = 0; i < hs.length; i++) {
      var h = hs[i], sy = Math.sin(h.yaw), cy = Math.cos(h.yaw), dx = x - h.x, dz = z - h.z;
      var depth = -(dx * sy + dz * cy), lat = dx * cy - dz * sy;
      // Starts at the inner wall face (0.5 m of wall thickness before the opening centre) so a
      // crouched body can walk from the room, through the wall opening, and into the recess.
      if (depth >= -(0.52 + r) && depth <= h.d - r - 0.02 && Math.abs(lat) <= h.w / 2 - r - 0.02) return true;
    }
    return false;
  };
  // The hiding hole the point (x, z) is standing inside, or null.
  World.prototype.inHole = function (x, z) {
    var hs = this.holes || [];
    for (var i = 0; i < hs.length; i++) {
      var h = hs[i], sy = Math.sin(h.yaw), cy = Math.cos(h.yaw), dx = x - h.x, dz = z - h.z;
      var depth = -(dx * sy + dz * cy), lat = dx * cy - dz * sy;
      if (depth > 0.04 && depth <= h.d && Math.abs(lat) <= h.w / 2) return h;
    }
    return null;
  };

  // Can a body of radius r at (x, z) fit inside one of the walk-through wall vents?
  World.prototype._ventFit = function (x, z, r) {
    var vs = this.vents || [];
    for (var i = 0; i < vs.length; i++) {
      var v = vs[i], sy = Math.sin(v.yaw), cy = Math.cos(v.yaw), dx = x - v.x, dz = z - v.z;
      var depth = -(dx * sy + dz * cy), lat = dx * cy - dz * sy;
      if (depth >= -(0.52 + r) && depth <= v.d - r - 0.02 && Math.abs(lat) <= v.w / 2 - r - 0.02) return true;
    }
    return false;
  };
  // The wall vent the point (x, z) is standing in (with depth into the duct), or null.
  World.prototype.ventDepth = function (x, z) {
    var vs = this.vents || [];
    for (var i = 0; i < vs.length; i++) {
      var v = vs[i], sy = Math.sin(v.yaw), cy = Math.cos(v.yaw), dx = x - v.x, dz = z - v.z;
      var depth = -(dx * sy + dz * cy), lat = dx * cy - dz * sy;
      if (depth > -0.08 && depth <= v.d + 0.08 && Math.abs(lat) <= v.w / 2) return { vent: v, depth: depth };
    }
    return null;
  };

  World.prototype.collides = function (x, z, r, doorOpen, lowPass, ventPass) {
    var pad = r + 0.02;
    // A crouched player (and nothing larger) may pass the wall face into a hiding recess.
    var inHole = !!(lowPass && r <= 0.36 && this.holes && this.holes.length && this._holeFit(x, z, r));
    // The player with empty hands (r <= 0.36) may walk into a vent duct and out the far side.
    var inVent = !!(ventPass && r <= 0.36 && this.vents && this.vents.length && this._ventFit(x, z, r));
    if (!inHole && !inVent) {
      if (x < -11.5 + pad || x > 11.5 - pad) return true;
      if (z > 8.5 - pad) return true;
      if (z < -8.5 + pad) {
        // Only the unlocked exit doorway lets anyone through the north wall.
        if (!(doorOpen && Math.abs(x - this.exitX) < 1.08 - r && z > -11.2)) return true;
      }
    }
    var cols = this.colliders;
    for (var i = 0; i < cols.length; i++) {
      var c = cols[i];
      if (c.tag === 'door' && doorOpen) continue;
      if (c.tag === 'low' && lowPass) continue;
      var cx = x < c.x0 ? c.x0 : (x > c.x1 ? c.x1 : x);
      var cz = z < c.z0 ? c.z0 : (z > c.z1 ? c.z1 : z);
      var dx = x - cx, dz = z - cz;
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  };

  // True when a low collapse is directly above (x, z) — standing up here would smack your head.
  World.prototype.underLow = function (x, z, r) {
    var cols = this.colliders;
    for (var i = 0; i < cols.length; i++) {
      var c = cols[i];
      if (c.tag !== 'low') continue;
      var cx = x < c.x0 ? c.x0 : (x > c.x1 ? c.x1 : x), cz = z < c.z0 ? c.z0 : (z > c.z1 ? c.z1 : z);
      var dx = x - cx, dz = z - cz;
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  };

  World.prototype._makeLights = function () {
    var L = this.look, out = [], i;
    for (var zi = 0; zi < this.zs.length; zi++) {
      var zc = this.zs[zi], xsAt = [-8.6, -2.9, 2.9, 8.6];
      for (i = 0; i < xsAt.length; i++) out.push({ x: xsAt[i], y: 4.26, z: zc, color: L.light, intensity: 1.5, range: 12.5, flicker: true, phase: (zi * 4 + i) * 1.7 + this.zone });
    }
    for (i = 0; i < this.xs.length; i++) out.push({ x: this.xs[i], y: 4.26, z: 0, color: L.light, intensity: 1.45, range: 12.5, flicker: true, phase: (i + 3) * 2.3 + this.zone });
    out.push({ x: this.exitX, y: 4.0, z: -8.1, color: [0.32, 1.0, 0.55], intensity: 1.4, range: 9.5, flicker: false, phase: 0 });
    this.baseLights = out;
  };

  // Static ceiling lamps + per-terminal glow + any extra lights the game passes in.
  // Extras (torch, monster eyes) go first so the length cap can never trim them.
  World.prototype.collectLights = function (t, extra) {
    var out = [], i;
    if (extra) for (i = 0; i < extra.length; i++) out.push(extra[i]);
    for (i = 0; i < this.baseLights.length; i++) {
      var l = this.baseLights[i], fl = 1;
      if (l.flicker) {
        fl = 0.84 + 0.16 * Math.sin(t * 2.1 + l.phase);
        if (Math.sin(t * 17.3 + l.phase * 2.7) > 0.955) fl *= 0.35;
      }
      out.push({ x: l.x, y: l.y, z: l.z, r: l.color[0], g: l.color[1], b: l.color[2], intensity: l.intensity * fl, radius: l.range });
    }
    for (i = 0; i < this.terminals.length; i++) {
      var tm = this.terminals[i], sy = Math.sin(tm.yaw), cy = Math.cos(tm.yaw), pulse = 0.78 + 0.22 * Math.sin(t * 3.2 + tm.phase);
      var px = tm.x + sy * 0.62, pz = tm.z + cy * 0.62, inten, r, g, b, range;
      if (tm.done) { r = 0.25; g = 1.0; b = 0.45; inten = 0.34; range = 3.2; }
      else { r = 1.0; g = 0.6; b = 0.12; inten = 0.78 * pulse; range = 5.2; }
      out.push({ x: px, y: 1.38, z: pz, r: r, g: g, b: b, intensity: inten, radius: range });
    }
    for (i = 0; i < (this.breakers || []).length; i++) {
      var bk = this.breakers[i], bks = Math.sin(bk.yaw), bkc = Math.cos(bk.yaw);
      var bkx = bk.x + bks * 0.55, bkz = bk.z + bkc * 0.55;
      if (bk.pulled) out.push({ x: bkx, y: 1.42, z: bkz, r: 0.3, g: 1.0, b: 0.45, intensity: 0.45, radius: 3.8 });
      else if (bk.active) out.push({ x: bkx, y: 1.42, z: bkz, r: 1.0, g: 0.28, b: 0.08, intensity: 1.05 * (0.72 + 0.28 * Math.sin(t * 7 + i)), radius: 5.8 });
    }
    for (i = 0; i < this.cells.length; i++) {
      var cl = this.cells[i], cc = CELL_TINT[cl.kind] || CELL_TINT.power;
      var lx = cl.sx + Math.sin(cl.syaw) * 0.34, lz = cl.sz + Math.cos(cl.syaw) * 0.34;
      if (cl.done) out.push({ x: lx, y: 1.34, z: lz, r: 0.35, g: 1.0, b: 0.5, intensity: 0.42, radius: 3.6 });
      else out.push({ x: lx, y: 1.34, z: lz, r: cc[0], g: cc[1], b: cc[2], intensity: 0.62 * (0.7 + 0.3 * Math.sin(t * 4.5 + i * 2.1)), radius: 4.6 });
    }
    if (out.length > 32) out.length = 32;
    return out;
  };

  World.prototype.buildSector = function (zone) {
    this.zone = zone; this.exitOpen = false; this.time = 0;
    this.look = LOOKS[zone % LOOKS.length];
    var rng = lcg((0xA1117 + zone * 7919) >>> 0);
    this._layout(rng);
    this._placeAll(rng);
    this._buildColliders();
    this._makeLights();
    this._rebuildMesh();
  };

  World.prototype.setExitOpen = function (open) {
    if (this.exitOpen === open) return;
    this.exitOpen = open; this._rebuildMesh();
  };

  World.prototype.update = function (dt) { this.time += dt; };

  World.POOL = { BOX: BOX, FUR: FUR, TEETH: TEETH, HAIR: HAIR, LOGO: LOGO, BLOOD: BLOOD, RUPTURE: RUPTURE, POOL_COUNT: POOL_COUNT };
  World.CELL_TINT = CELL_TINT; World.CELL_NAME = CELL_NAME;
  root.World = World;
  if (typeof module !== 'undefined' && module.exports) module.exports = World;
})(typeof window !== 'undefined' ? window : globalThis);


