// Amber Works — the caught jumpscare.
// The stalker lunges out of the dark, clamps its claws around the edges of your view,
// unhinges its jaw over the screen, bites down, chews, and swallows you.
// Everything is drawn procedurally on the #js-face canvas in a fixed 1024x576 space.
(function (root) {
  'use strict';

  var W = 1024, H = 576, CX = W * 0.5, CY = H * 0.5;
  // Timeline in seconds. For a brief hit the whole thing is simply played faster.
  var T_LUNGE = 0.55, T_GRAB = 0.50, T_OPEN = 0.64, T_SNAP = 0.26, T_CHEW = 0.62, T_SWALLOW = 0.80;
  var TOTAL = T_LUNGE + T_GRAB + T_OPEN + T_SNAP + T_CHEW + T_SWALLOW;
  var P_GRAB = T_LUNGE, P_OPEN = P_GRAB + T_GRAB, P_SNAP = P_OPEN + T_OPEN;
  var P_CHEW = P_SNAP + T_SNAP, P_SWALLOW = P_CHEW + T_CHEW;

  // Deterministic pseudo-random: static textures stay put from frame to frame instead of crawling.
  function h(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function rgb(a, k) {
    k = k == null ? 1 : k;
    return 'rgb(' + Math.round(Math.min(1, a[0] * k) * 255) + ',' + Math.round(Math.min(1, a[1] * k) * 255) + ',' + Math.round(Math.min(1, a[2] * k) * 255) + ')';
  }
  function clampN(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function ease(p) { p = clampN(p, 0, 1); return p * p * (3 - 2 * p); }

  // One clawed hand. (x, y) is the wrist, ang points the fingers (0 = straight up), s scales it,
  // curl bends the fingers in from splayed to gripping. flip mirrors it for the other arm.
  function drawHand(g, x, y, ang, s, curl, fur, flip) {
    var i;
    g.save(); g.translate(x, y); g.rotate(ang); g.scale(flip ? -s : s, s);

    // Forearm: dark hide running off the edge, lit along the top, with clumps of fur.
    var fg = g.createLinearGradient(-74, 0, 74, 0);
    fg.addColorStop(0, rgb(fur, 0.1)); fg.addColorStop(0.45, rgb(fur, 0.3)); fg.addColorStop(1, rgb(fur, 0.07));
    g.fillStyle = fg;
    g.beginPath(); g.moveTo(-74, 330); g.lineTo(-58, 0); g.lineTo(58, 0); g.lineTo(74, 330); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineCap = 'round';
    for (i = 0; i < 18; i++) {
      var sx0 = -58 + (i % 6) * 22 + h(i + 3) * 8, sy0 = 20 + h(i + 11) * 240;
      g.lineWidth = 1.6 + h(i + 7) * 1.4;
      g.beginPath(); g.moveTo(sx0, sy0); g.quadraticCurveTo(sx0 - 3, sy0 + 18, sx0 - 5 + (i % 3), sy0 + 36); g.stroke();
    }
    // Veins under the hide.
    g.strokeStyle = 'rgba(92,30,26,0.5)'; g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(-20, 240); g.bezierCurveTo(-30, 160, -8, 90, -14, 4); g.stroke();
    g.beginPath(); g.moveTo(26, 250); g.bezierCurveTo(34, 170, 16, 100, 22, 6); g.stroke();

    // Palm: rounded, shaded like a lit sphere, darker at the edges.
    var pg = g.createRadialGradient(-22, -82, 8, 0, -56, 92);
    pg.addColorStop(0, rgb(fur, 0.86)); pg.addColorStop(0.55, rgb(fur, 0.52)); pg.addColorStop(1, rgb(fur, 0.13));
    g.fillStyle = pg; g.beginPath(); g.ellipse(0, -58, 73, 79, 0, 0, Math.PI * 2); g.fill();
    // Palm creases and pads.
    g.strokeStyle = 'rgba(0,0,0,0.32)'; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(-52, -44); g.quadraticCurveTo(-10, -22, 44, -40); g.stroke();
    g.beginPath(); g.moveTo(-40, -78); g.quadraticCurveTo(-4, -64, 40, -76); g.stroke();
    // Tendons fanning to the finger roots.
    g.strokeStyle = 'rgba(255,236,214,0.1)'; g.lineWidth = 5;
    for (i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-14 + i * 8, 6); g.lineTo(-56 + i * 37, -96); g.stroke(); }
    // Specular wet highlight on the heel of the palm.
    var hg = g.createRadialGradient(-24, -104, 2, -24, -104, 40);
    hg.addColorStop(0, 'rgba(255,246,232,0.30)'); hg.addColorStop(1, 'rgba(255,246,232,0)');
    g.fillStyle = hg; g.beginPath(); g.ellipse(-24, -104, 40, 26, 0, 0, Math.PI * 2); g.fill();

    // Four long knuckled fingers, each ending in a hooked bone claw.
    for (var f = 0; f < 4; f++) {
      var fx = -56 + f * 37, len = 118 + (f === 1 || f === 2 ? 26 : 0);
      var bend = (f - 1.5) * 0.13 - curl * (f - 1.5) * 0.2;
      // Knuckle swelling at the root of each finger.
      var kg = g.createRadialGradient(fx - 4, -102, 2, fx, -100, 26);
      kg.addColorStop(0, rgb(fur, 0.74)); kg.addColorStop(1, rgb(fur, 0.22));
      g.fillStyle = kg; g.beginPath(); g.ellipse(fx, -102, 21, 15, 0, 0, Math.PI * 2); g.fill();
      g.save(); g.translate(fx, -106); g.rotate(bend);
      // Finger shaft: lit from the left, deep shadow down the right, shaded along its length.
      var lg = g.createLinearGradient(0, 0, 0, -len);
      lg.addColorStop(0, rgb(fur, 0.24)); lg.addColorStop(0.45, rgb(fur, 0.6)); lg.addColorStop(0.9, rgb(fur, 0.46));
      var sg = g.createLinearGradient(-16, 0, 16, 0);
      g.fillStyle = lg;
      g.beginPath(); g.moveTo(-16, 0); g.quadraticCurveTo(-17, -len * 0.55, -10, -len); g.lineTo(10, -len); g.quadraticCurveTo(17, -len * 0.55, 16, 0); g.closePath(); g.fill();
      sg.addColorStop(0, 'rgba(0,0,0,0)'); sg.addColorStop(0.62, 'rgba(0,0,0,0)'); sg.addColorStop(1, 'rgba(0,0,0,0.5)');
      g.fillStyle = sg; g.fill();
      // Highlight running down the knuckle side of the finger.
      g.strokeStyle = 'rgba(255,238,214,0.13)'; g.lineWidth = 3.4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-8, -8); g.quadraticCurveTo(-9, -len * 0.55, -4, -len + 6); g.stroke();
      // Joint creases.
      g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 1.8;
      for (i = 0; i < 3; i++) { var jy = -len * (0.36 + i * 0.13); g.beginPath(); g.moveTo(-11, jy); g.quadraticCurveTo(0, jy + 3, 11, jy); g.stroke(); }
      // Knuckle bumps.
      g.fillStyle = rgb(fur, 0.16);
      g.beginPath(); g.ellipse(-3, -len * 0.52, 11, 6, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(-2, -len * 0.76, 9, 5, 0, 0, Math.PI * 2); g.fill();
      // Claw: bone gradient from a bloodied root to a dark worn tip, with a wet glint.
      var cg = g.createLinearGradient(0, -len + 2, 0, -len - 44);
      cg.addColorStop(0, '#b99a86'); cg.addColorStop(0.25, '#e9dfc6'); cg.addColorStop(0.8, '#f4ecd7'); cg.addColorStop(1, '#7a6a56');
      g.fillStyle = cg;
      g.beginPath(); g.moveTo(-9, -len + 3); g.quadraticCurveTo(-6, -len - 22, 2 + curl * 12, -len - 44); g.quadraticCurveTo(10, -len - 16, 9, -len + 3); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1.8;
      g.beginPath(); g.moveTo(-4, -len - 6); g.quadraticCurveTo(-1, -len - 20, 2 + curl * 6, -len - 32); g.stroke();
      g.strokeStyle = 'rgba(120,12,10,0.6)'; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(-5 + curl * 6, -len - 30); g.lineTo(3 + curl * 11, -len - 42); g.stroke();
      g.fillStyle = 'rgba(70,10,8,0.6)';
      g.beginPath(); g.ellipse(0, -len - 5, 8, 3, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    // Thumb.
    g.save(); g.translate(-62, -46); g.rotate(-0.9 - curl * 0.22);
    var tg2 = g.createLinearGradient(0, 0, 0, -92);
    tg2.addColorStop(0, rgb(fur, 0.25)); tg2.addColorStop(0.6, rgb(fur, 0.56)); tg2.addColorStop(1, rgb(fur, 0.4));
    g.fillStyle = tg2;
    g.beginPath(); g.moveTo(-15, 0); g.quadraticCurveTo(-17, -52, -7, -92); g.lineTo(8, -92); g.quadraticCurveTo(17, -48, 15, 0); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,238,214,0.12)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(-8, -10); g.lineTo(-3, -84); g.stroke();
    var cg2 = g.createLinearGradient(0, -90, 0, -134);
    cg2.addColorStop(0, '#b99a86'); cg2.addColorStop(0.3, '#efe4ca'); cg2.addColorStop(1, '#7a6a56');
    g.fillStyle = cg2;
    g.beginPath(); g.moveTo(-8, -90); g.quadraticCurveTo(-4, -114, 4 + curl * 8, -134); g.quadraticCurveTo(11, -108, 9, -90); g.closePath(); g.fill();
    g.restore();
    g.restore();
  }
  // The stalker's face in extreme close-up, in a 1024x576 box centred on (CX, CY).
  // jaw: 1 = hinged wide open, 0 = teeth clamped shut.
  function drawFace(g, look, jaw) {
    look = look || { fur: [0.6, 0.45, 0.3], eye: [1, 0.6, 0.2], eyes: 2 };
    jaw = jaw == null ? 1 : clampN(jaw, 0, 1);
    var eye = look.eye || [1, 0.6, 0.2], fur = look.fur || [0.6, 0.45, 0.3], nEyes = look.eyes || 2;
    var hx = CX, hy = CY, gy = hy + 250, i, a, t, arch;

    // Matted fur hide: a lit crown falling off into black, streaked with clogged, bloody strands.
    var hg = g.createRadialGradient(hx - 130, hy - 130, 30, hx, hy - 20, 440);
    hg.addColorStop(0, rgb(fur, 1.34)); hg.addColorStop(0.42, rgb(fur, 0.74)); hg.addColorStop(0.82, rgb(fur, 0.26)); hg.addColorStop(1, rgb(fur, 0.07));
    g.fillStyle = hg; g.beginPath(); g.ellipse(hx, hy, 340, 310, 0, 0, Math.PI * 2); g.fill();
    // Mottled skin under the fur: darker blotches and liver spots, static from frame to frame.
    for (i = 0; i < 44; i++) {
      var ma = h(i + 1) * Math.PI * 2, mr = 60 + h(i + 50) * 250;
      g.fillStyle = i % 3 === 0 ? 'rgba(20,6,4,0.26)' : 'rgba(120,60,44,0.12)';
      g.beginPath(); g.ellipse(hx + Math.cos(ma) * mr * 1.02, hy + Math.sin(ma) * mr * 0.9 - 30, 14 + h(i + 90) * 30, 8 + h(i + 130) * 18, ma, 0, Math.PI * 2); g.fill();
    }
    // Fine fur strokes lying along the crown.
    g.lineCap = 'round';
    for (i = 0; i < 74; i++) {
      a = -2.95 + (i / 73) * 5.9;
      var fr0 = 150 + h(i + 7) * 150;
      g.strokeStyle = i % 4 === 0 ? 'rgba(255,232,200,0.13)' : 'rgba(0,0,0,0.34)';
      g.lineWidth = 1.4 + h(i + 19) * 1.6;
      g.beginPath(); g.moveTo(hx + Math.cos(a) * fr0 * 1.04, hy + Math.sin(a) * fr0 * 0.94 - 26);
      g.quadraticCurveTo(hx + Math.cos(a + 0.05) * (fr0 + 22) * 1.04, hy + Math.sin(a + 0.05) * (fr0 + 22) * 0.94 - 26,
        hx + Math.cos(a + 0.11) * (fr0 + 48) * 1.04, hy + Math.sin(a + 0.11) * (fr0 + 48) * 0.94 - 26); g.stroke();
    }
    // Coarse matted strands in the outer ring.
    for (i = 0; i < 90; i++) {
      a = (i / 90) * Math.PI * 2 + (i % 5) * 0.07;
      var r0 = 210 + (i % 7) * 8, r1 = r0 + 60 + (i % 3) * 30;
      g.strokeStyle = i % 4 === 0 ? 'rgba(60,8,6,0.55)' : 'rgba(0,0,0,0.4)'; g.lineWidth = 2 + (i % 3);
      g.beginPath(); g.moveTo(hx + Math.cos(a) * r0 * 1.05, hy + Math.sin(a) * r0 * 0.95); g.lineTo(hx + Math.cos(a + 0.06) * r1 * 1.05, hy + Math.sin(a + 0.06) * r1 * 0.95); g.stroke();
    }
    // Pores: tiny dark specks scattered over the brow and cheeks.
    g.fillStyle = 'rgba(14,6,4,0.5)';
    for (i = 0; i < 150; i++) {
      var pa = h(i + 200) * Math.PI * 2, pr = 40 + h(i + 400) * 250;
      var px = hx + Math.cos(pa) * pr * 1.04, py = hy + Math.sin(pa) * pr * 0.86 - 40;
      g.beginPath(); g.ellipse(px, py, 1.6 + h(i + 600) * 1.8, 1.2 + h(i + 800), 0, 0, Math.PI * 2); g.fill();
    }
    // Wet sheen across the brow where the lamp catches it.
    var shg = g.createRadialGradient(hx - 96, hy - 150, 6, hx - 96, hy - 150, 150);
    shg.addColorStop(0, 'rgba(255,240,220,0.20)'); shg.addColorStop(1, 'rgba(255,240,220,0)');
    g.fillStyle = shg; g.beginPath(); g.ellipse(hx - 96, hy - 150, 150, 62, -0.2, 0, Math.PI * 2); g.fill();

    // Lower jaw: a heavy mass hanging under the mouth, dropping as the jaw unhinges.
    var jg = g.createRadialGradient(hx - 40, gy + 60 + jaw * 40, 20, hx, gy + 100 + jaw * 70, 250);
    jg.addColorStop(0, '#33120d'); jg.addColorStop(0.6, '#1c0b09'); jg.addColorStop(1, '#070202');
    g.fillStyle = jg; g.beginPath(); g.ellipse(hx, gy + 66 + jaw * 78, 236, 158, 0, 0, Math.PI * 2); g.fill();
    // Wet red throat deep inside.
    var tg = g.createRadialGradient(hx, gy + 30 + jaw * 100, 10, hx, gy + 30 + jaw * 100, 190);
    tg.addColorStop(0, '#5a0707'); tg.addColorStop(0.42, 'rgba(74,8,8,0.75)'); tg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = tg; g.beginPath(); g.ellipse(hx, gy + 24 + jaw * 96, 186, 60 + jaw * 84, 0, 0, Math.PI * 2); g.fill();
    // Ruptured skin split down both cheeks, glistening and weeping.
    g.lineWidth = 9;
    for (i = 0; i < 2; i++) { var ss = i ? 1 : -1;
      g.strokeStyle = 'rgba(48,4,4,0.92)';
      g.beginPath(); g.moveTo(hx + ss * 225, hy + 60); g.quadraticCurveTo(hx + ss * 270, hy + 150, hx + ss * 215, gy + 4 + jaw * 40); g.stroke();
      g.strokeStyle = 'rgba(150,18,12,0.62)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(hx + ss * 230, hy + 70); g.quadraticCurveTo(hx + ss * 262, hy + 150, hx + ss * 218, gy - 6 + jaw * 40); g.stroke();
      g.strokeStyle = 'rgba(255,170,150,0.28)'; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(hx + ss * 234, hy + 84); g.quadraticCurveTo(hx + ss * 258, hy + 150, hx + ss * 222, gy - 20 + jaw * 40); g.stroke();
      g.lineWidth = 9;
    }
    // Creases across the brow, and veins crawling up from the temples.
    g.strokeStyle = 'rgba(18,10,8,0.72)'; g.lineWidth = 5;
    for (i = 0; i < 7; i++) {
      a = -2.6 + i * 0.55;
      g.beginPath(); g.moveTo(hx + Math.cos(a) * 70, hy - 220 + i * 22); g.lineTo(hx + Math.cos(a) * 215, hy - 118 + i * 40); g.stroke();
    }
    g.strokeStyle = 'rgba(132,22,18,0.66)'; g.lineWidth = 2.6;
    for (i = 0; i < 5; i++) {
      g.beginPath(); g.moveTo(hx - 180 + i * 90, hy - 215); g.quadraticCurveTo(hx - 150 + i * 80, hy - 150, hx - 165 + i * 82, hy - 90); g.stroke();
      g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(hx - 158 + i * 80, hy - 166); g.quadraticCurveTo(hx - 132 + i * 82, hy - 150, hx - 120 + i * 84, hy - 120); g.stroke();
      g.lineWidth = 2.6;
    }
    // Eyes: black sunken sockets, burning irises, wet highlight, slit pupil boring into you.
    var eyes = [[hx - 130, hy - 60, 96, 68], [hx + 130, hy - 60, 96, 68]];
    if (nEyes >= 4) eyes.push([hx - 238, hy - 152, 50, 36], [hx + 238, hy - 152, 50, 36]);
    if (nEyes >= 6) eyes.push([hx - 52, hy - 196, 42, 30], [hx + 52, hy - 196, 42, 30]);
    g.fillStyle = '#0a0504';
    for (i = 0; i < eyes.length; i++) { var e0 = eyes[i]; g.beginPath(); g.ellipse(e0[0], e0[1], e0[2] * 1.12, e0[3] * 1.2, 0, 0, Math.PI * 2); g.fill(); }
    for (i = 0; i < eyes.length; i++) {
      var e = eyes[i];
      // Bloodshot sclera rim around the iris.
      g.strokeStyle = 'rgba(150,24,18,0.55)'; g.lineWidth = 2;
      g.beginPath(); g.ellipse(e[0], e[1], e[2] * 0.94, e[3] * 0.9, 0, 0, Math.PI * 2); g.stroke();
      for (var v = 0; v < 4; v++) {
        var va = v * 1.57 + i;
        g.beginPath(); g.moveTo(e[0] + Math.cos(va) * e[2] * 0.95, e[1] + Math.sin(va) * e[3] * 0.92);
        g.lineTo(e[0] + Math.cos(va + 0.3) * e[2] * 0.62, e[1] + Math.sin(va + 0.3) * e[3] * 0.6); g.stroke();
      }
      var eg = g.createRadialGradient(e[0], e[1], 4, e[0], e[1], e[2]);
      eg.addColorStop(0, '#fffbe0'); eg.addColorStop(0.28, rgb(eye, 1)); eg.addColorStop(0.55, rgb(eye, 0.55)); eg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = eg; g.beginPath(); g.ellipse(e[0], e[1], e[2], e[3], 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#0d0403'; g.beginPath(); g.ellipse(e[0] + 4, e[1] + 4, e[2] * 0.12, e[3] * 0.62, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.ellipse(e[0] - e[2] * 0.28, e[1] - e[3] * 0.3, e[2] * 0.09, e[3] * 0.11, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(e[0] + e[2] * 0.22, e[1] + e[3] * 0.24, e[2] * 0.045, e[3] * 0.05, 0, 0, Math.PI * 2); g.fill();
    }
    // Raw red gums hugging the teeth, top and bottom, with a wet gloss line.
    g.fillStyle = '#5c0b0b';
    g.beginPath(); g.moveTo(hx - 240, gy + 6); g.quadraticCurveTo(hx, gy - 84, hx + 240, gy + 6); g.quadraticCurveTo(hx, gy - 30, hx - 240, gy + 6); g.fill();
    g.beginPath(); g.moveTo(hx - 236, gy + 8); g.quadraticCurveTo(hx, gy + 56 + jaw * 150, hx + 236, gy + 8); g.quadraticCurveTo(hx, gy + 26 + jaw * 96, hx - 236, gy + 8); g.fill();
    g.strokeStyle = 'rgba(255,170,150,0.35)'; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(hx - 190, gy - 6); g.quadraticCurveTo(hx, gy - 58, hx + 190, gy - 6); g.stroke();
    g.beginPath(); g.moveTo(hx - 160, gy + 30 + jaw * 70); g.quadraticCurveTo(hx, gy + 44 + jaw * 128, hx + 160, gy + 30 + jaw * 70); g.stroke();
    // The gaping mouth: a black pit between the arches.
    g.fillStyle = '#080202';
    g.beginPath(); g.moveTo(hx - 232, gy + 4); g.quadraticCurveTo(hx, gy - 66, hx + 232, gy + 4); g.quadraticCurveTo(hx, gy + 12 + jaw * 168, hx - 232, gy + 4); g.fill();
    // Teeth: long uneven upper fangs and shorter lower teeth, each shaded root to tip, cracked and blood-flecked.
    for (i = 0; i < 15; i++) {
      t = i / 14; var tx = hx - 212 + t * 424; arch = Math.sin(t * Math.PI);
      var tl = (i % 3 === 0 ? 96 : (i % 2 ? 46 : 70));
      var ty = gy + 2 - arch * 62;
      var tg2 = g.createLinearGradient(tx, ty, tx, ty + tl);
      tg2.addColorStop(0, i % 4 === 2 ? '#6a1a14' : '#b9ae94'); tg2.addColorStop(0.3, i % 4 === 2 ? '#a63028' : '#ece4cf'); tg2.addColorStop(1, i % 4 === 2 ? '#701c16' : '#d6cdb4');
      g.fillStyle = tg2;
      var tipx = tx + (i % 2 ? 5 : -5), bend2 = (i % 3 - 1) * 3;
      g.beginPath(); g.moveTo(tx - 15, ty); g.lineTo(tx + 15, ty); g.quadraticCurveTo(tx + tipx - tx, ty + tl * 0.6, tipx, ty + tl); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(30,16,10,0.42)'; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(tx + bend2, ty + tl * 0.22); g.lineTo(tx + bend2 * 0.5 + (i % 2 ? 2 : -2), ty + tl * 0.74); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(tx - 8, ty + 6); g.lineTo(tx - 6 + bend2, ty + tl * 0.7); g.stroke();
      var by = gy + 8 + arch * (118 * jaw + 12);
      var bg2 = g.createLinearGradient(tx, by, tx, by - tl * 0.72);
      bg2.addColorStop(0, i % 4 === 1 ? '#6a1a14' : '#b3a88e'); bg2.addColorStop(0.35, i % 4 === 1 ? '#a63028' : '#e4dcc4'); bg2.addColorStop(1, i % 4 === 1 ? '#701c16' : '#cfc6ac');
      g.fillStyle = bg2;
      g.beginPath(); g.moveTo(tx - 14, by); g.lineTo(tx + 14, by); g.lineTo(tx + (i % 2 ? -4 : 4), by - tl * 0.72); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.2)'; g.lineWidth = 1.8;
      g.beginPath(); g.moveTo(tx - 7, by - 4); g.lineTo(tx + (i % 2 ? -6 : 1), by - tl * 0.6); g.stroke();
    }
    // Blood and saliva hanging in strings and beads from the teeth.
    for (i = 0; i < 9; i++) {
      var dx = hx - 200 + i * 50 + (i % 3) * 9, dl = 34 + (i % 4) * 26, dyy = gy + 22 + jaw * 128 + (i % 3) * 14;
      g.fillStyle = 'rgba(110,8,8,0.82)';
      g.beginPath(); g.ellipse(dx, dyy, 5 + (i % 2) * 2, dl * 0.5, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,190,170,0.5)';
      g.beginPath(); g.ellipse(dx - 1.5, dyy - dl * 0.2, 1.4, dl * 0.12, 0, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = 'rgba(220,200,188,0.4)'; g.lineWidth = 2.4;
    for (i = 0; i < 6; i++) {
      var sx0 = hx - 180 + i * 72, sl = 50 + jaw * 70 + (i % 3) * 30;
      g.beginPath(); g.moveTo(sx0, gy - 24); g.quadraticCurveTo(sx0 + 4, gy - 24 + sl * 0.6, sx0 + (i % 2 ? 6 : -6), gy - 24 + sl); g.stroke();
      g.fillStyle = 'rgba(230,212,198,0.45)';
      g.beginPath(); g.ellipse(sx0 + (i % 2 ? 6 : -6), gy - 24 + sl + 3, 3.2, 4.2, 0, 0, Math.PI * 2); g.fill();
    }
  }

  // The whole jumpscare at scene-time t (0..TOTAL), drawn into a 2D context of cw x ch pixels.
  function drawFrame(g, cw, ch, look, t) {
    look = look || {};
    var fur = look.fur || [0.6, 0.45, 0.3];
    t = clampN(t, 0, TOTAL);
    var p, e, i;

    g.save();
    g.setTransform(cw / W, 0, 0, ch / H, 0, 0);
    g.fillStyle = '#030202'; g.fillRect(0, 0, W, H);

    // Shake: rising through the lunge, violent once its claws are in you, gone after the bite.
    var shake = t < P_GRAB ? 2 + 9 * (t / P_GRAB) : (t < P_CHEW ? 9 + 7 * Math.abs(Math.sin(t * 43)) : 0);
    g.save();
    if (shake) g.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);

    // Put the face's gum line at the centre of the screen, scaled and offset.
    function face(scale, jaw, oy) {
      g.save();
      g.translate(CX, CY + (oy || 0));
      g.scale(scale, scale);
      g.translate(-CX, -(CY + 250));
      drawFace(g, look, jaw);
      g.restore();
    }

    if (t < P_GRAB) {
      // LUNGE — the head rushes up out of the dark with both clawed hands sweeping toward you.
      p = t / P_GRAB; e = ease(p);
      var bg = g.createRadialGradient(CX, CY, 40, CX, CY, W * 0.62);
      bg.addColorStop(0, 'rgba(96,18,12,' + (0.35 + 0.3 * p) + ')'); bg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      // Dust hanging in the lamp beam.
      g.fillStyle = 'rgba(240,220,200,0.22)';
      for (i = 0; i < 26; i++) {
        var da = h(i + 20) * Math.PI * 2, dr = 80 + h(i + 60) * 460;
        g.beginPath(); g.ellipse(CX + Math.cos(da) * dr, CY + Math.sin(da) * dr * 0.7, 1.4 + h(i + 90) * 1.6, 1.4 + h(i + 90) * 1.6, 0, 0, Math.PI * 2); g.fill();
      }
      face(0.42 + 0.62 * p, 0.55 + 0.45 * p, -26 + 18 * p);
      g.strokeStyle = 'rgba(170, 34, 22, ' + (0.26 - 0.2 * p) + ')'; g.lineWidth = 3;
      for (i = 0; i < 22; i++) {
        var an = i / 22 * Math.PI * 2 + 0.3, r0 = 200 + (i % 5) * 42 + p * 190, r1 = r0 + 120 + (i % 3) * 70;
        g.beginPath(); g.moveTo(CX + Math.cos(an) * r0, CY + Math.sin(an) * r0 * 0.8); g.lineTo(CX + Math.cos(an) * r1, CY + Math.sin(an) * r1 * 0.8); g.stroke();
      }
      var hs = 0.72 + 0.85 * e;
      drawHand(g, CX - 310 + 140 * e, 640 - 150 * e, 0.52, hs, 0.2 + 0.4 * p, fur, false);
      drawHand(g, CX + 310 - 140 * e, 640 - 150 * e, -0.52, hs, 0.2 + 0.4 * p, fur, true);
    } else if (t < P_OPEN) {
      // GRAB — the claws slam onto the edges of your view and clamp; the face charges in between them.
      p = (t - P_GRAB) / T_GRAB; e = ease(Math.min(1, p * 1.25));
      var jolt = p < 0.18 ? (1 - p / 0.18) * 18 : 0;
      face(1.04 + 0.5 * e, 0.86 + 0.14 * e, -14 + 8 * e);
      drawHand(g, -230 + 190 * e, 330 + jolt, 1.35, 2.45, 0.55 + 0.55 * e, fur, false);
      drawHand(g, W + 230 - 190 * e, 330 + jolt, -1.35, 2.45, 0.55 + 0.55 * e, fur, true);
      if (p < 0.14) { g.fillStyle = 'rgba(255,225,205,' + (0.4 * (1 - p / 0.14)) + ')'; g.fillRect(0, 0, W, H); }
    } else if (t < P_SNAP) {
      // OPEN — the face fills the screen and the jaw unhinges over you; the claws tremble at the edges.
      p = (t - P_OPEN) / T_OPEN; e = ease(p);
      face(1.54 + 0.62 * e, 0.88 + 0.12 * e, -6 + 6 * e);
      var tr = Math.sin(t * 31) * 3;
      drawHand(g, -52 + tr, 320, 1.42, 2.6, 1.15 + 0.08 * Math.sin(t * 23), fur, false);
      drawHand(g, W + 52 + tr, 320, -1.42, 2.6, 1.15 + 0.08 * Math.sin(t * 23), fur, true);
    } else if (t < P_CHEW) {
      // SNAP — the jaws power shut across the whole view, the head lunging past the lenses.
      p = (t - P_SNAP) / T_SNAP; e = ease(p);
      face(2.16 + 0.34 * e, 1 - e, 2);
      drawHand(g, -52, 320, 1.42, 2.7, 1.3, fur, false);
      drawHand(g, W + 52, 320, -1.42, 2.7, 1.3, fur, true);
      // saliva thrown off the closing teeth
      g.fillStyle = 'rgba(220,206,196,' + (0.5 * (1 - p)) + ')';
      for (i = 0; i < 14; i++) { var sa = h(i + 5) * 6.28, sr = 40 + p * (220 + h(i + 33) * 240);
        g.beginPath(); g.ellipse(CX + Math.cos(sa) * sr, CY + Math.sin(sa) * sr * 0.66, 4, 2, sa, 0, Math.PI * 2); g.fill(); }
    } else if (t < P_SWALLOW) {
      // CHEW — in the dark the jaws grind shut again and again, rent flesh and blood flying.
      p = (t - P_CHEW) / T_CHEW;
      var chomp = Math.abs(Math.sin(p * Math.PI * 3));          // 0 = clamped, 1 = open
      face(2.55 + 0.12 * chomp, 0.04 + 0.34 * chomp, 2 + chomp * 6);
      g.fillStyle = 'rgba(6,1,1,' + (0.62 - 0.3 * (1 - chomp)) + ')'; g.fillRect(0, 0, W, H);
      var fx3 = chomp < 0.22 ? (0.22 - chomp) * 2.4 : 0;
      if (fx3 > 0) { g.fillStyle = 'rgba(255,205,185,' + (fx3 * 0.32) + ')'; g.fillRect(0, 0, W, H); }
      g.fillStyle = 'rgba(110,8,8,0.72)';
      for (i = 0; i < 12; i++) {
        var an3 = i * 0.628 + p * 4, r3 = 40 + ((p * 3 + i * 0.37) % 1) * 460;
        g.beginPath(); g.ellipse(CX + Math.cos(an3) * r3, CY + Math.sin(an3) * r3 * 0.7, 5 + (i % 3) * 3, 10 + (i % 4) * 6, an3, 0, Math.PI * 2); g.fill();
      }
    }
    g.restore(); // shake

    if (t >= P_SWALLOW) {
      // SWALLOW — the bite lands, blood splashes the lens, and everything closes in as you go down.
      var p5 = (t - P_SWALLOW) / T_SWALLOW;
      var flash = Math.max(0, 1 - p5 * 4);
      if (flash > 0) { g.fillStyle = 'rgba(255,225,205,' + (flash * 0.85) + ')'; g.fillRect(0, 0, W, H); }
      g.fillStyle = 'rgba(96,6,6,' + Math.max(0, 0.7 - p5 * 0.3) + ')';
      for (i = 0; i < 12; i++) {
        var bx = 60 + ((i * 197) % 900), bw = 26 + (i % 4) * 22, bh = 90 + (i % 5) * 90, byy = -80 + p5 * 460 + (i % 3) * 60;
        g.beginPath(); g.ellipse(bx, byy, bw, bh, 0, 0, Math.PI * 2); g.fill();
      }
      var ir = Math.max(1, 620 * (1 - p5 * 0.95));
      g.save();
      g.beginPath(); g.rect(0, 0, W, H); g.ellipse(CX, CY, ir, ir * 0.72, 0, 0, Math.PI * 2); g.clip('evenodd');
      g.fillStyle = 'rgba(0,0,0,' + Math.min(1, p5 * 1.4) + ')'; g.fillRect(0, 0, W, H);
      g.restore();
      g.fillStyle = 'rgba(58,4,4,' + Math.max(0, 0.45 - p5 * 0.45) + ')'; g.fillRect(0, 0, W, H);
      if (p5 > 0.7) { g.fillStyle = 'rgba(0,0,0,' + Math.min(1, (p5 - 0.7) / 0.3) + ')'; g.fillRect(0, 0, W, H); }
    }

    // Film grain over everything, so the whole frame breathes like low-light camera footage.
    var gs = Math.floor(t * 60);
    for (i = 0; i < 64; i++) {
      var ga = 0.03 + 0.05 * h(i + gs * 0.7);
      g.fillStyle = i % 2 ? 'rgba(255,240,220,' + ga + ')' : 'rgba(0,0,0,' + (ga * 2.2) + ')';
      g.fillRect(h(gs * 0.37 + i * 3.1) * W, h(gs * 0.71 + i * 7.7) * H, 2 + (i % 3), 2);
    }
    // Lens vignette.
    var vg = g.createRadialGradient(CX, CY, H * 0.34, CX, CY, W * 0.62);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.72)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    g.restore();
  }

  var rAF = root.requestAnimationFrame || function (fn) { return setTimeout(function () { fn(); }, 16); };
  var cAF = root.cancelAnimationFrame || function () {};

  // Plays the jumpscare on a canvas for `seconds`, compressed to fit. Returns a handle to cancel it.
  function play(canvas, look, seconds) {
    var ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    if (!ctx) return { cancel: function () {} };
    var cw = canvas.width || W, ch = canvas.height || H;
    var dur = Math.max(0.05, seconds), start = performance.now(), raf = 0, cancelled = false;
    function tick() {
      if (cancelled) return;
      var f = Math.min(1, (performance.now() - start) / 1000 / dur);
      drawFrame(ctx, cw, ch, look, f * TOTAL);
      if (f < 1) raf = rAF(tick);
    }
    tick();
    return { cancel: function () { cancelled = true; if (raf) cAF(raf); } };
  }

  root.Scare = { TOTAL: TOTAL, SNAP: P_SNAP, CHEW: P_CHEW, SWALLOW: P_SWALLOW, drawFace: drawFace, drawHand: drawHand, drawFrame: drawFrame, play: play };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Scare;
})(typeof window !== 'undefined' ? window : globalThis);
