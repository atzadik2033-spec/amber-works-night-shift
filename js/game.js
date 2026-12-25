/* Bloodshift: Facility 09 — game glue: controls, stalker AI, puzzle terminal UI, HUD, saves. */
(function () {
  'use strict';

  var PZ = window.PUZZLES, SECTORS = PZ.SECTORS, TOTAL = PZ.TOTAL, PER_ZONE = PZ.PER_ZONE;
  var SAVE_KEY = 'amberworks.save.v1', SET_KEY = 'amberworks.settings.v1';
  // mult = stalker speed, sight = sight-range factor, grace = seconds it cannot see at spawn,
  // recover = seconds it is blind after a hit, stun = stagger factor for a thrown tool.
  var DIFFS = {
    intern:     { mult: 0.60, lives: 8, sight: 0.80, grace: 60, recover: 16, stun: 1.40, notice: 4.0, name: 'Intern' },
    story:      { mult: 0.82, lives: 6, sight: 0.90, grace: 55, recover: 13, stun: 1.20, notice: 3.2, name: 'Story' },
    standard:   { mult: 1.0,  lives: 4, sight: 1.0,  grace: 45, recover: 11, stun: 1.0,  notice: 2.2, name: 'Standard' },
    hard:       { mult: 1.1,  lives: 3, sight: 1.1,  grace: 35, recover: 8,  stun: 0.85, notice: 1.2, name: 'Hard' },
    nightmare:  { mult: 1.2,  lives: 2, sight: 1.2,  grace: 25, recover: 6,  stun: 0.75, notice: 0.75, name: 'Nightmare' },
    extreme:    { mult: 1.35, lives: 2, sight: 1.35, grace: 15, recover: 4,  stun: 0.60, notice: 0.35, name: 'Extreme' },
    impossible: { mult: 1.55, lives: 2, sight: 1.5,  grace: 8,  recover: 3,  stun: 0.50, notice: 0, name: 'Impossible' }
  };
  var EYE = 1.62, EYE_CROUCH = 0.95, PLAYER_R = 0.34, WALK = 3.45, SPRINT = 5.85, CROUCH_SPEED = 1.75;
  var CROUCH_MAX = 6.0, CROUCH_RECOVER = 4.0;   // seconds you can stay crouched, then seconds to stand before you may crouch again
  var CELL = 0.5, GX0 = -11.5, GZ0 = -8.5, GNX = 46, GNZ = 34;

  // ---- DOM -----------------------------------------------------------------
  function $(id) { return document.getElementById(id); }
  var els = {
    canvas: $('game'), menu: $('menu'), how: $('how'), puzzle: $('puzzle'), pause: $('pause'), caught: $('caught'), win: $('win'),
    hud: $('hud'), hudSector: $('hud-sector'), hudObjective: $('hud-objective'), hudHearts: $('hud-hearts'), hudTotal: $('hud-total'),
    hudNext: $('hud-next'), hudNextName: $('hud-next-name'),
    pips: $('zone-pips'), prompt: $('prompt'), promptText: $('prompt-text'), subtitle: $('subtitle'),
    stamina: $('stamina-fill'), torch: $('torch-fill'), crouch: $('crouch-fill'), crouchRow: $('crouch-row'), crosshair: $('crosshair'), threat: $('threat'),
    hideView: $('hide-view'), damage: $('damage'), flash: $('flash'), clickToPlay: $('click-to-play'), hintLine: $('hint-line'),
    toast: $('location-toast'), panel: $('puzzle-panel'), pzTitle: $('pz-title'), pzKicker: $('pz-kicker'), pzZone: $('pz-zone'),
    pzCount: $('pz-count'), pzPrompt: $('pz-prompt'), pzStage: $('pz-stage'), pzPips: $('pz-pips'), pzFeedback: $('pz-feedback'),
    pzHintText: $('pz-hint-text'), pzHintBtn: $('pz-hint'), pzSubmit: $('pz-submit'), pzClose: $('pz-close'),
    btnContinue: $('btn-continue'), btnNew: $('btn-new'), btnHow: $('btn-how'), btnHowClose: $('btn-how-close'),
    difficulty: $('difficulty'), btnResume: $('btn-resume'), btnRestart: $('btn-restart-sector'), btnQuit: $('btn-quit'),
    btnRetry: $('btn-retry'), btnCaughtMenu: $('btn-caught-menu'), btnAgain: $('btn-again'), btnWinMenu: $('btn-win-menu'),
    winTotal: $('win-total'), winStats: $('win-stats'), caughtTitle: $('caught-title'), caughtText: $('caught-text'),
    setSens: $('set-sens'), setFov: $('set-fov'), setVol: $('set-vol'), setGore: $('set-gore'), setInvert: $('set-invert'), setGamma: $('set-gamma'),
    sensOut: $('sens-out'), fovOut: $('fov-out'), volOut: $('vol-out'), gammaOut: $('gamma-out'),
    jumpscare: $('jumpscare'), jsFace: $('js-face'), toolCount: $('tool-count')
  };

  function makeEl(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function show(node, on) { node.classList.toggle('hidden', !on); }

  // ---- Persistent settings ---------------------------------------------------
  var S = { sens: 1, fov: 76, vol: 70, gore: true, invert: false, gamma: 1 };
  try { var rawSet = localStorage.getItem(SET_KEY); if (rawSet) { var s0 = JSON.parse(rawSet); for (var k in S) if (typeof s0[k] === typeof S[k]) S[k] = s0[k]; } } catch (e) {}
  function saveSettings() { try { localStorage.setItem(SET_KEY, JSON.stringify(S)); } catch (e) {} }

  // ---- Game state ------------------------------------------------------------
  var G = {
    state: 'menu', diffName: 'standard', D: DIFFS.standard,
    seed: 1, zone: 0, done: [], lives: 3, maxLives: 3, solved: 0, time: 0, deaths: 0, hints: 0, wrong: 0,
    player: { x: 0, z: 0, yaw: Math.PI, pitch: 0, vx: 0, vz: 0, stamina: 100, battery: 100, torch: true, stepT: 0, bob: 0, grace: 0, shakeT: 0,
      crouch: false, crouchMeter: 100, eyeH: 1.62, carried: [] },
    proj: null,
    carryCell: null,
    hands: { anim: null },
    hide: { on: false, locker: null, breath: 100, gasT: 0 },
    mon: null, keys: {}, locked: false, wantLock: false,
    puz: null, puzzleTimer: null, noiseT: 0, sayT: 0, toastT: 0, hintT: 0, hitT: 0,
    ventT: 0, ambient: { screamT: 5, screams: 0 },
    multi: null, haul: null,
    knifeSolved: false, knifeTaken: false, knifeZone: -1,
    interact: null
  };
  var engine = null, world = null, sound = null;

  function say(text, ms) { els.subtitle.textContent = text; G.sayT = (ms || 3400) / 1000; }
  function toast(strong, small) {
    els.toast.querySelector('strong').textContent = strong;
    els.toast.querySelector('small').textContent = small || '';
    els.toast.classList.add('on'); G.toastT = 3.0;
  }
  function flash() { els.flash.classList.remove('on'); void els.flash.offsetWidth; els.flash.classList.add('on'); }
  function hitFlash() { els.damage.classList.add('on'); setTimeout(function () { els.damage.classList.remove('on'); }, 240); }

  // ---- Save / load -----------------------------------------------------------
  function writeSave() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        v: 1, seed: G.seed, zone: G.zone, done: G.done, lives: G.lives, maxLives: G.maxLives,
        diff: G.diffName, time: G.time, deaths: G.deaths, hints: G.hints, wrong: G.wrong, solved: G.solved,
        knifeSolved: !!G.knifeSolved, knifeTaken: !!G.knifeTaken
      }));
    } catch (e) {}
  }
  function readSave() {
    try {
      var s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      if (!s || s.v !== 1 || !Array.isArray(s.done) || s.done.length !== TOTAL || !DIFFS[s.diff]) return null;
      return s;
    } catch (e) { return null; }
  }
  function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} }

  // ---- HUD -------------------------------------------------------------------
  function doneInZone(z) { var n = 0; for (var i = 0; i < PER_ZONE; i++) if (G.done[z * PER_ZONE + i]) n++; return n; }
  // Interlocks must be bypassed in lock order: the next one is the lowest-numbered unfinished terminal in the sector.
  function nextTermInZone(z) {
    var base = z * PER_ZONE, best = null;
    for (var i = 0; i < world.terminals.length; i++) {
      var t = world.terminals[i];
      if (t.index < base || t.index >= base + PER_ZONE || t.done) continue;
      if (!best || t.lock < best.lock) best = t;
    }
    return best;
  }
  // Set up the physical task for whichever interlock is next (pull breakers, haul crate) or clear it.
  function syncMultiTask() {
    var nextT = nextTermInZone(G.zone);
    if (!nextT) { G.multi = null; return; }
    var pz = PZ.generate(G.seed, nextT.index);
    if (!pz.multi) { G.multi = null; return; }
    if (G.multi && G.multi.term === nextT.index && G.multi.kind === pz.multi) return;
    if (pz.multi === 'pull') {
      for (var i = 0; i < (world.breakers || []).length; i++) { world.breakers[i].pulled = false; world.breakers[i].active = false; }
      G.multi = { term: nextT.index, kind: 'pull', active: false };
    } else {
      if (world.haul) world.haul.done = false;
      G.multi = { term: nextT.index, kind: 'haul', active: false };
    }
  }
  // Called once a terminal or physical interlock is finished: unlock the gate or announce the next one.
  function zoneAfterInterlock(term) {
    syncMultiTask();
    if (doneInZone(G.zone) >= PER_ZONE) {
      if (!world.exitOpen) {
        world.setExitOpen(true); sound.unlock();
        say('GATE RELEASED. Get to the green EXIT sign on the north wall — and it knows you are done.', 5400);
        alertNoise(G.player.x, G.player.z, 999);
        if (G.mon && G.mon.state === 'patrol') { G.mon.idle = 0.15; }
      } else {
        say('Gate is already open — reach the EXIT sign.', 2600);
      }
    } else {
      var nxt = nextTermInZone(G.zone), np = PZ.generate(G.seed, nxt.index);
      var how = np.multi === 'pull' ? ' (pull all four wall breakers)'
        : np.multi === 'haul' ? ' (shove the relay crate into its floor socket)' : '';
      say('Interlock ' + String(term.lock).padStart(2, '0') + ' bypassed. Next: interlock ' +
        String(nxt.lock).padStart(2, '0') + ' — ' + np.title + how + '.', 3000);
    }
  }
  function updateHUD() {
    var z = G.zone, n = doneInZone(z);
    els.hudSector.textContent = String(z + 1).padStart(2, '0') + ' · ' + SECTORS[z].name;
    var cd = 0; for (var cdi = 0; cdi < world.cells.length; cdi++) if (world.cells[cdi].done) cd++;
    var nextT = nextTermInZone(z);
    if (els.hudNext && els.hudNextName) {
      if (nextT) {
        var nextP = PZ.generate(G.seed, nextT.index);
        var taskNote = nextP.multi === 'pull' ? ' · PULL ALL 4 WALL BREAKERS'
          : nextP.multi === 'haul' ? ' · SHOVE THE RELAY CRATE TO ITS FLOOR SOCKET' : '';
        els.hudNextName.textContent = 'Interlock ' + String(nextT.lock).padStart(2, '0') + ' · ' + nextP.title + taskNote;
        els.hudNext.classList.remove('done');
      } else {
        els.hudNextName.textContent = 'Gate released — reach the EXIT';
        els.hudNext.classList.add('done');
      }
    }
    els.hudObjective.textContent = (n >= PER_ZONE
      ? 'Gate released — reach the green EXIT sign on the north wall.'
      : 'Bypass the interlocks in order. ' + n + ' of ' + PER_ZONE + ' done in this sector.') +
      (world.cells.length ? ' Power cradles live ' + cd + ' of ' + world.cells.length + '.' : '') +
      (world.knife ? (world.knife.taken ? ' The knife is out of its case.' : world.knife.open ? ' The knife case is unlocked — take the knife.' : ' A locked knife case hides an extra puzzle.') : '');
    els.hudTotal.textContent = G.solved + ' / ' + TOTAL;
    clear(els.pips);
    for (var i = 0; i < PER_ZONE; i++) { var p = makeEl('i'); els.pips.appendChild(p); }
    for (i = 0; i < PER_ZONE; i++) {
      var term = world.terminals[i];
      els.pips.children[i].classList.toggle('on', !!(term && term.done));
      els.pips.children[i].classList.toggle('next', !!(nextT && term && term.index === nextT.index));
    }
    clear(els.hudHearts);
    for (i = 0; i < G.maxLives; i++) { var h = makeEl('i'); if (i >= G.lives) h.className = 'off'; els.hudHearts.appendChild(h); }
  }
  function updateBars() {
    var p = G.player;
    els.stamina.style.width = Math.max(0, Math.min(100, p.stamina)) + '%';
    els.torch.style.width = Math.max(0, Math.min(100, G.hide.on ? G.hide.breath : p.battery)) + '%';
    els.crouch.style.width = Math.max(0, Math.min(100, p.crouchMeter)) + '%';
    els.crouchRow.classList.toggle('crouched', p.crouch);
    els.crouchRow.classList.toggle('locked', !p.crouch && p.crouchMeter < 100);
    if (els.toolCount) {
      var n = p.carried.length;
      if (G.carryCell) els.toolCount.textContent = 'hauling the ' + cellName(G.carryCell.kind) + ' — hands full, find its cradle';
      else els.toolCount.textContent = n ? n + ' / ' + CARRY_MAX + ' · ' + p.carried.join(', ') : 'nothing carried — find something to throw';
      els.toolCount.classList.toggle('has', n > 0 || !!G.carryCell);
    }
  }

  // ---- Sector flow -----------------------------------------------------------
  function loadSector(zone) {
    G.zone = zone;
    if (G.knifeZone !== zone) { G.knifeSolved = false; G.knifeTaken = false; G.knifeZone = zone; }
    world.buildSector(zone);
    if (world.knife) { world.knife.open = !!G.knifeSolved; world.knife.taken = !!G.knifeTaken; }
    buildGrid();
    for (var i = 0; i < world.terminals.length; i++) world.terminals[i].done = !!G.done[world.terminals[i].index];
    // Restore physical multi-task fittings from saved progress, then set up whichever task is next.
    G.multi = null; G.haul = null;
    for (i = 0; i < (world.breakers || []).length; i++) { world.breakers[i].pulled = false; world.breakers[i].active = false; }
    var base = zone * PER_ZONE;
    if (G.done[base + 2] || G.done[base + 10]) {
      for (i = 0; i < world.breakers.length; i++) world.breakers[i].pulled = true;
    }
    if (world.haul && G.done[base + 6]) G.haul = { x: world.haul.sx, z: world.haul.sz, yaw: 0.18, attached: false, seated: true };
    if (doneInZone(zone) >= PER_ZONE) world.setExitOpen(true);
    syncMultiTask();
    G.hide.on = false; G.hide.locker = null; G.hide.breath = 100; G.threat = 0;
    els.hideView.classList.remove('on');
    var p = G.player;
    p.x = world.start.x; p.z = world.start.z; p.yaw = Math.PI; p.pitch = 0; p.vx = 0; p.vz = 0;
    p.stamina = 100; p.battery = 100; p.grace = 1.5; p.torch = true;
    p.crouch = false; p.crouchMeter = 100; p.cramped = false; p.eyeH = EYE;
    p.carried = []; G.proj = null; G.carryCell = null; G.hands.anim = null;
    // The case stays empty once looted, so a reload puts the already-taken knife back in your hand.
    if (G.knifeTaken) p.carried.push('knife');
    G.ventT = 0; G.ambient.screamT = 4 + Math.random() * 6;
    spawnMonster();
    updateHUD();
    toast(String(zone + 1).padStart(2, '0') + ' · ' + SECTORS[zone].name, SECTORS[zone].tag + ' · ' + G.mon.name.toUpperCase() + ' has not noticed you yet (' + Math.round(G.mon.calm) + 's quiet)');
  }

  function startGame(fromSave) {
    sound.init();
    sound.setVolume(S.vol / 100);
    sound.setIntense(S.gore);
    var s = fromSave ? readSave() : null;
    if (s) {
      G.seed = s.seed; G.zone = s.zone; G.done = s.done.slice();
      G.knifeZone = s.zone; G.knifeSolved = !!s.knifeSolved; G.knifeTaken = !!s.knifeTaken;
      G.diffName = s.diff; G.maxLives = DIFFS[s.diff].lives;
      G.lives = Math.max(1, Math.min(G.maxLives, s.lives || G.maxLives));
      if (G.lives === 1 && G.maxLives > 1) G.lives = G.maxLives;   // old one-heart saves get the new hearts
      G.time = s.time || 0; G.deaths = s.deaths || 0; G.hints = s.hints || 0; G.wrong = s.wrong || 0; G.solved = s.solved || 0;
    } else {
      G.seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
      G.done = []; for (var i = 0; i < TOTAL; i++) G.done.push(false);
      G.lives = G.maxLives = DIFFS[G.diffName].lives;
      G.zone = 0; G.time = 0; G.deaths = 0; G.hints = 0; G.wrong = 0; G.solved = 0;
      G.knifeSolved = false; G.knifeTaken = false; G.knifeZone = 0;
    }
    G.D = DIFFS[G.diffName];
    show(els.menu, false); show(els.win, false); show(els.caught, false); show(els.pause, false); show(els.how, false); show(els.puzzle, false);
    show(els.hud, true);
    els.hintLine.classList.remove('gone'); G.hintT = 22;
    loadSector(G.zone);
    writeSave();
    G.state = 'playing';
    G.wantLock = true;
    requestLock();
    updateLockOverlay();
    if (!s) say('The lights cut out. Somewhere in the hall, something heavy starts walking.', 5200);
  }

  function toMenu() {
    G.state = 'menu';
    exitPuzzle(false);
    if (document.pointerLockElement) document.exitPointerLock();
    show(els.hud, false); show(els.pause, false); show(els.caught, false); show(els.win, false); show(els.menu, true);
    show(els.clickToPlay, false);
    els.btnContinue.classList.toggle('hidden', !readSave());
    if (sound.ctx) sound.tick(0, { paused: true });
  }

  function pauseGame() {
    if (G.state !== 'playing') return;
    G.state = 'paused';
    show(els.pause, true);
    show(els.clickToPlay, false);
  }
  function resumeGame() {
    if (G.state !== 'paused') return;
    G.state = 'playing'; show(els.pause, false); G.wantLock = true; requestLock(); updateLockOverlay();
  }

  function sectorRestart() {
    G.lives = G.maxLives;
    var z = G.zone;
    for (var i = 0; i < PER_ZONE; i++) G.done[z * PER_ZONE + i] = false;
    G.solved = 0; for (i = 0; i < TOTAL; i++) if (G.done[i]) G.solved++;
    show(els.caught, false); show(els.pause, false);
    exitPuzzle(false);
    loadSector(z);
    writeSave();
    G.state = 'playing'; G.wantLock = true; requestLock(); updateLockOverlay();
  }

  // ---- Jump scare overlay --------------------------------------------------------
  // The drawing and timeline live in js/scare.js; here we play it and cue the sounds.
  var scareT = null, scareH = null;
  function showScare(ms, brief) {
    if (!els.jumpscare) return;
    if (scareH) { scareH.cancel(); scareH = null; }
    var dur = brief ? 0.72 : (window.Scare ? Scare.TOTAL : 3.37);
    els.jumpscare.classList.remove('hidden', 'on', 'brief');
    void els.jumpscare.offsetWidth; // restart
    els.jumpscare.classList.add(brief ? 'brief' : 'on');
    if (window.Scare) {
      scareH = Scare.play(els.jsFace, G.mon && G.mon.look, dur);
      // Cues follow the timeline: jaws slam at the end of the open phase, a second crunch as it chews,
      // the wet swallow as the screen closes in.
      var k = dur / Scare.TOTAL;
      sound.crunch(k * (Scare.CHEW - 0.03));
      if (!brief) {
        sound.crunch(k * (Scare.CHEW + 0.31));
        sound.gulp(k * (Scare.SWALLOW + 0.02));
      }
    }
    if (scareT) clearTimeout(scareT);
    scareT = setTimeout(function () {
      els.jumpscare.classList.add('hidden'); els.jumpscare.classList.remove('on', 'brief'); scareT = null;
      if (scareH) { scareH.cancel(); scareH = null; }
    }, ms);
  }

  function caught() {
    G.deaths++;
    G.state = 'caught';
    if (document.pointerLockElement) document.exitPointerLock();
    els.caughtTitle.textContent = 'THE SHIFT TOOK YOU.';
    els.caughtText.textContent = 'Your condition hit zero in ' + SECTORS[G.zone].name + '. This sector restarts from its first interlock.';
    show(els.caught, true);
    show(els.clickToPlay, false);
    sound.jumpscare();
    showScare(3480, false);
  }

  function winGame() {
    G.state = 'win';
    if (document.pointerLockElement) document.exitPointerLock();
    sound.win();
    els.winTotal.textContent = String(TOTAL);
    var mins = Math.floor(G.time / 60), secs = Math.floor(G.time % 60);
    var stats = [
      ['SHIFT TIME', mins + ':' + String(secs).padStart(2, '0')],
      ['INTERLOCKS', G.solved + ' / ' + TOTAL],
      ['DIFFICULTY', G.D.name.toUpperCase()],
      ['TIMES CAUGHT', String(G.deaths)],
      ['HINTS USED', String(G.hints)],
      ['REJECTED CODES', String(G.wrong)]
    ];
    clear(els.winStats);
    stats.forEach(function (st) { var d = makeEl('div'); d.appendChild(makeEl('span', 'eyebrow', st[0])); d.appendChild(makeEl('strong', '', st[1])); els.winStats.appendChild(d); });
    clearSave();
    show(els.hud, false); show(els.win, true); show(els.clickToPlay, false);
  }

  function setDifficulty(name) {
    if (!DIFFS[name]) return;
    G.diffName = name;
    Array.prototype.forEach.call(els.difficulty.querySelectorAll('button'), function (b) {
      var on = b.getAttribute('data-diff') === name;
      b.classList.toggle('active', on); b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
  }

  function requestLock() {
    if (G.state !== 'playing' || !els.canvas.requestPointerLock) return;
    try {
      var r = els.canvas.requestPointerLock();
      if (r && typeof r.catch === 'function') r.catch(function () { G.wantLock = true; updateLockOverlay(); });
    } catch (e) { G.wantLock = true; updateLockOverlay(); }
  }
  function updateLockOverlay() {
    show(els.clickToPlay, G.state === 'playing' && !G.locked);
  }

  // ---- Math helpers ----------------------------------------------------------
  function normAng(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }
  function approachAngle(cur, target, maxStep) {
    var d = normAng(target - cur);
    if (Math.abs(d) <= maxStep) return target;
    return cur + (d > 0 ? maxStep : -maxStep);
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // ---- Pathfinding on a 0.5 m walkability grid --------------------------------
  var GRID = null;
  var pfG = new Float32Array(GNX * GNZ), pfF = new Float32Array(GNX * GNZ), pfCame = new Int32Array(GNX * GNZ);
  var pfStamp = new Int32Array(GNX * GNZ), pfClosed = new Int32Array(GNX * GNZ), pfId = 0;
  function buildGrid() {
    var walk = new Uint8Array(GNX * GNZ);
    for (var gz = 0; gz < GNZ; gz++) for (var gx = 0; gx < GNX; gx++) {
      var x = GX0 + (gx + 0.5) * CELL, z = GZ0 + (gz + 0.5) * CELL;
      // The stalker climbs over collapsed beams, so 'low' colliders never block its nav grid.
      walk[gz * GNX + gx] = (z > -7.95 && !world.collides(x, z, 0.4, false, true)) ? 1 : 0;
    }
    // Keep the doorway and monster spawn cell usable.
    var sp = world.monsterSpawn;
    if (sp) { var c = cellOf(sp.x, sp.z); walk[c] = 1; }
    GRID = walk;
  }
  function cellOf(x, z) {
    var gx = clamp(Math.floor((x - GX0) / CELL), 0, GNX - 1), gz = clamp(Math.floor((z - GZ0) / CELL), 0, GNZ - 1);
    return gz * GNX + gx;
  }
  function cellX(i) { return GX0 + ((i % GNX) + 0.5) * CELL; }
  function cellZ(i) { return GZ0 + (Math.floor(i / GNX) + 0.5) * CELL; }
  function nearestWalkCell(x, z, maxR) {
    var c = cellOf(x, z); if (GRID[c]) return c;
    var gx = c % GNX, gz = Math.floor(c / GNX), best = -1, bestD = 1e9;
    for (var dz = -maxR; dz <= maxR; dz++) for (var dx = -maxR; dx <= maxR; dx++) {
      var nx = gx + dx, nz = gz + dz; if (nx < 0 || nz < 0 || nx >= GNX || nz >= GNZ) continue;
      var n = nz * GNX + nx; if (!GRID[n]) continue;
      var d = dx * dx + dz * dz; if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }
  function gridLineClear(ax, az, bx, bz) {
    var dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(len / (CELL * 0.5)));
    for (var s = 0; s <= n; s++) {
      var t = s / n, i = cellOf(ax + dx * t, az + dz * t);
      if (!GRID[i]) return false;
    }
    return true;
  }
  function findPath(sx, sz, tx, tz) {
    if (!GRID) return [];
    var start = nearestWalkCell(sx, sz, 3), goal = nearestWalkCell(tx, tz, 8);
    if (start < 0 || goal < 0) return [];
    if (start === goal) return [{ x: cellX(goal), z: cellZ(goal) }];
    var id = ++pfId, heap = [], gx = goal % GNX, gz = Math.floor(goal / GNX);
    function h(i) { var dx = Math.abs((i % GNX) - gx), dz = Math.abs(Math.floor(i / GNX) - gz); return Math.max(dx, dz) + 0.4142 * Math.min(dx, dz); }
    function push(i) {
      heap.push(i); var k = heap.length - 1;
      while (k > 0) { var p = (k - 1) >> 1; if (pfF[heap[p]] <= pfF[heap[k]]) break; var t = heap[p]; heap[p] = heap[k]; heap[k] = t; k = p; }
    }
    function pop() {
      var top = heap[0], last = heap.pop();
      if (heap.length) { heap[0] = last; var k = 0;
        for (;;) { var l = k * 2 + 1, r = l + 1, m = k;
          if (l < heap.length && pfF[heap[l]] < pfF[heap[m]]) m = l;
          if (r < heap.length && pfF[heap[r]] < pfF[heap[m]]) m = r;
          if (m === k) break; var t = heap[m]; heap[m] = heap[k]; heap[k] = t; k = m; }
      }
      return top;
    }
    pfStamp[start] = id; pfG[start] = 0; pfF[start] = h(start); pfCame[start] = -1; push(start);
    var found = false, guard = 0;
    while (heap.length && guard++ < 2600) {
      var cur = pop();
      if (pfClosed[cur] === id) continue;
      pfClosed[cur] = id;
      if (cur === goal) { found = true; break; }
      var cx = cur % GNX, cz = Math.floor(cur / GNX);
      for (var oz = -1; oz <= 1; oz++) for (var ox = -1; ox <= 1; ox++) {
        if (!ox && !oz) continue;
        var nx = cx + ox, nz = cz + oz; if (nx < 0 || nz < 0 || nx >= GNX || nz >= GNZ) continue;
        var ni = nz * GNX + nx; if (!GRID[ni]) continue;
        if (ox && oz && (!GRID[cz * GNX + nx] || !GRID[nz * GNX + cx])) continue;
        // g and h are both in grid steps (CFG: mixing units here breaks the heuristic and creates parent cycles)
        var ng = pfG[cur] + (ox && oz ? 1.4142 : 1);
        if (pfClosed[ni] === id || (pfStamp[ni] === id && ng >= pfG[ni])) continue;
        pfStamp[ni] = id; pfG[ni] = ng; pfF[ni] = ng + h(ni); pfCame[ni] = cur; push(ni);
      }
    }
    if (!found) return [];
    var cells = [], c = goal, hops = 0;
    while (c !== -1 && c !== start && hops++ < GNX * GNZ) { cells.push(c); c = pfCame[c]; }
    cells.reverse();
    // String-pull: skip intermediate cells while a straight line stays walkable.
    var pts = [], fromX = cellX(start), fromZ = cellZ(start), i = 0;
    while (i < cells.length) {
      var far = i;
      for (var j = cells.length - 1; j > i; j--) {
        if (gridLineClear(fromX, fromZ, cellX(cells[j]), cellZ(cells[j]))) { far = j; break; }
      }
      pts.push({ x: cellX(cells[far]), z: cellZ(cells[far]) });
      fromX = cellX(cells[far]); fromZ = cellZ(cells[far]); i = far + 1;
    }
    return pts;
  }

  // ---- Line of sight ---------------------------------------------------------
  function losClear(x1, z1, x2, z2) {
    var dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz), steps = Math.max(1, Math.ceil(len / 0.3));
    var cols = world.colliders, n = cols.length;
    for (var s = 1; s < steps; s++) {
      var t = s / steps, x = x1 + dx * t, z = z1 + dz * t;
      for (var i = 0; i < n; i++) {
        var c = cols[i];
        if (c.tag === 'door' && world.exitOpen) continue;
        if ((c.h || 4.6) < 1.15) continue;
        if (x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1) return false;
      }
    }
    return true;
  }

  // ---- Stalker -----------------------------------------------------------------
  // One completely different creature per sector: not bigger versions of the same beast, but nine
  // separate body plans, materials and horrors (see buildMonsterDyn). eyeY/eyeZ/chestY/chestZ place its glow.
  var MON_TALL = 1.28;   // vertical-only stretch so every stalker towers over the player
  var MON_LOOKS = [
    { name: 'The Dockhand',   kind: 'brute',  fur: [0.60, 0.38, 0.13], suit: [0.46, 0.26, 0.08], eye: [1.0, 0.72, 0.18], scale: 1.00, eyes: 2, fangs: 1.0, tufts: 1.0,  extra: 'cap',     eyeY: 1.94, eyeZ: 0.36, chestY: 1.16, chestZ: 0.34 },
    { name: 'The Moulder',    kind: 'bloat',  fur: [0.22, 0.17, 0.15], suit: [0.33, 0.12, 0.05], eye: [1.0, 0.45, 0.05], scale: 0.98, eyes: 2, fangs: 0.9, tufts: 0.8,  extra: 'melt',    eyeY: 1.13, eyeZ: 0.64, chestY: 0.64, chestZ: 0.46 },
    { name: 'The Assembler',  kind: 'stilt',  fur: [0.44, 0.47, 0.52], suit: [0.16, 0.19, 0.24], eye: [1.0, 0.85, 0.40], scale: 1.08, eyes: 2, fangs: 0.8, tufts: 0.55, extra: 'mask',    eyeY: 2.36, eyeZ: 0.26, chestY: 1.75, chestZ: 0.20 },
    { name: 'The Painter',    kind: 'wraith', fur: [0.82, 0.80, 0.76], suit: [0.80, 0.78, 0.72], eye: [1.0, 0.25, 0.30], scale: 1.06, eyes: 2, fangs: 0.7, tufts: 1.1,  extra: 'apron',   eyeY: 1.96, eyeZ: 0.40, chestY: 1.32, chestZ: 0.22 },
    { name: 'The Inspector',  kind: 'spider', fur: [0.56, 0.60, 0.66], suit: [0.13, 0.17, 0.28], eye: [0.45, 0.85, 1.0], scale: 0.92, eyes: 4, fangs: 1.3, tufts: 0.6,  extra: 'monocle', eyeY: 1.14, eyeZ: 0.36, chestY: 1.05, chestZ: 0.10 },
    { name: 'The Packager',   kind: 'hulk',   fur: [0.55, 0.47, 0.34], suit: [0.60, 0.50, 0.34], eye: [1.0, 0.78, 0.20], scale: 1.24, eyes: 2, fangs: 0.9, tufts: 0.85, extra: 'sack',    eyeY: 1.98, eyeZ: 0.34, chestY: 1.32, chestZ: 0.42 },
    { name: 'The Frozen One', kind: 'hound',  fur: [0.74, 0.86, 0.94], suit: [0.24, 0.34, 0.44], eye: [0.70, 0.95, 1.0], scale: 1.06, eyes: 2, fangs: 1.5, tufts: 0.9,  extra: 'frost',   eyeY: 0.96, eyeZ: 0.92, chestY: 1.00, chestZ: 0.35 },
    { name: 'The Mechanic',   kind: 'metal',  fur: [0.26, 0.22, 0.20], suit: [0.22, 0.10, 0.06], eye: [1.0, 0.30, 0.10], scale: 1.22, eyes: 2, fangs: 1.0, tufts: 0,    extra: 'horns',   eyeY: 2.04, eyeZ: 0.32, chestY: 1.32, chestZ: 0.40 },
    { name: 'The Doll',       kind: 'doll',   fur: [0.94, 0.90, 0.86], suit: [0.72, 0.64, 0.68], eye: [1.0, 0.20, 0.28], scale: 0.70, eyes: 2, fangs: 0.5, tufts: 0.4,  extra: 'crown',   eyeY: 1.62, eyeZ: 0.34, chestY: 1.10, chestZ: 0.16 }
  ];
  // Throwable tools found on the floor. Each hit stuns the stalker.
  var TOOLS = {
    wrench: { name: 'heavy wrench', c: [0.64, 0.68, 0.74] },
    bottle: { name: 'glass bottle', c: [0.30, 0.52, 0.34] },
    brick:  { name: 'brick',        c: [0.62, 0.30, 0.22] },
    bolt:   { name: 'steel bolt',   c: [0.72, 0.62, 0.40] },
    knife:  { name: 'bloodied knife', c: [0.86, 0.88, 0.92], lethal: true }
  };
  var CARRY_MAX = 3, THROW_V = 15, THROW_T = 1.15, STUN_TIME = 3.8;
  var GRAB_REACH = 3.0;   // only used to tell "aiming at another tool" from "throwing" while already carrying
  var CellTint = (window.World && window.World.CELL_TINT) || { power: [1.0, 0.6, 0.12], coolant: [0.25, 0.75, 1.0] };
  var CellNames = (window.World && window.World.CELL_NAME) || { power: 'POWER CELL', coolant: 'COOLANT CELL' };
  function cellName(kind) { return CellNames[kind] || 'CELL'; }
  function cellTint(kind) { return CellTint[kind] || CellTint.power; }
  // A heavy cell-shaped battery: dark casing, glowing band, end caps, carry handle.
  function drawCell(dyn, x, y, z, yaw, col, em) {
    var cs = Math.cos(yaw), sn = Math.sin(yaw);
    function box(ox, oy, oz, sx, sy, sz, tint, e) {
      dyn.push({ pool: 0, x: x + cs * ox + sn * oz, y: y + oy, z: z - sn * ox + cs * oz, yaw: yaw, pitch: 0, sx: sx, sy: sy, sz: sz, tint: tint, emissive: e == null ? em : e });
    }
    box(0, 0, 0, 0.26, 0.34, 0.21, [0.19, 0.21, 0.24], 0.05);
    box(0, 0.0, 0, 0.275, 0.13, 0.225, col, em);
    box(0, 0.155, 0, 0.29, 0.055, 0.24, [0.34, 0.36, 0.38], 0.05);
    box(0, -0.155, 0, 0.29, 0.055, 0.24, [0.34, 0.36, 0.38], 0.05);
    box(0, 0.20, 0, 0.21, 0.045, 0.05, [0.30, 0.32, 0.35], 0.04);
  }
  function spawnMonster() {
    var sp = world.monsterSpawn || world.start;
    var look = MON_LOOKS[G.zone % MON_LOOKS.length];
    G.mon = {
      x: sp.x, z: sp.z, yaw: Math.atan2(sp.x, sp.z), state: 'patrol', blind: G.D.grace, calm: G.D.grace, path: [], repath: 0, goalX: sp.x, goalZ: sp.z,
      lookX: sp.x, lookZ: sp.z, lost: 0, scan: 0, searchN: 0, speed: 0, anim: 0, idle: Math.min(2.5, G.D.grace), noiseT: 0, stun: 0, notice: 0, noticed: false, noticeAnnounced: false,
      visible: false, wasChase: false, look: look, name: look.name, scale: look.scale, saidWait: false, pzGrace: 0
    };
  }
  function setGoal(m, x, z, force) {
    if (force || Math.abs(m.goalX - x) > 0.45 || Math.abs(m.goalZ - z) > 0.45) {
      m.goalX = x; m.goalZ = z; m.path = findPath(m.x, m.z, x, z);
    }
  }
  function alertNoise(x, z, r) {
    var m = G.mon; if (!m || m.dead || m.state === 'chase' || m.blind > 0 || m.calm > 0 || m.stun > 0) return;
    var d = Math.hypot(m.x - x, m.z - z); if (d > r) return;
    if (m.state === 'patrol' || (m.state === 'investigate' && Math.hypot(m.goalX - x, m.goalZ - z) > 1.6)) {
      m.state = 'investigate'; m.scan = 0; m.lookX = x; m.lookZ = z; setGoal(m, x, z, true);
    }
  }
  // Multi-task alarm: the stalker instantly knows exactly where the player is and beelines there,
  // ignoring blindness, crouching and distance until the alarm stops.
  function stalkerKnows(x, z, announce) {
    var m = G.mon; if (!m || m.dead || m.stun > 0 || m.calm > 0) return;   // opening calm: nothing can wake it early
    if (m.state !== 'chase') { m.state = 'chase'; m.repath = 0; m.scan = 0; m.searchN = 0; m.saidWait = false; }
    m.blind = 0; m.lost = 0; m.lookX = x; m.lookZ = z;
    if (announce) {
      sound.alarm(); sound.sting(); hitFlash();
      say('THE ALARM SCREAMS — it knows exactly where you are! KEEP MOVING!', 3200);
    }
  }
  function monsterVision() {
    var m = G.mon, p = G.player;
    if (!m || m.dead) return { vis: false, dist: 999 };
    var dx = p.x - m.x, dz = p.z - m.z, dist = Math.hypot(dx, dz);
    if (G.hide.on) return { vis: false, dist: dist };
    if (m.blind > 0) return { vis: false, dist: dist };
    if (m.stun > 0) return { vis: false, dist: dist };   // dazed after a thrown tool
    if (p.crouch) return { vis: false, dist: dist };   // crouched, it cannot pick you out of the gloom
    var range = (8.5 + (p.torch && p.battery > 0 ? 3.0 : 0) + (p.sprinting ? 3.0 : 0)) * (G.D.sight || 1);
    if (dist > range) return { vis: false, dist: dist };
    var ang = Math.abs(normAng(Math.atan2(dx, dz) - m.yaw));
    if (dist > 2.6 && ang > 0.95) return { vis: false, dist: dist };
    if (!losClear(m.x, m.z, p.x, p.z)) return { vis: false, dist: dist };
    return { vis: true, dist: dist };
  }
  function pickPatrolGoal(m) {
    for (var t = 0; t < 14; t++) {
      var x = -10.2 + Math.random() * 20.4, z = -6.8 + Math.random() * 13.6;
      if (world.collides(x, z, 0.5, false, true)) continue;
      var d = Math.hypot(x - m.x, z - m.z); if (d < 5) continue;
      var path = findPath(m.x, m.z, x, z); if (path.length) { m.path = path; m.goalX = x; m.goalZ = z; return true; }
    }
    m.idle = 0.6; return false;
  }
  function pickSearchGoal(m) {
    var ax = m.lookX, az = m.lookZ;
    for (var t = 0; t < 12; t++) {
      var a = Math.random() * Math.PI * 2, rr = 1.6 + Math.random() * 3.4;
      var x = clamp(ax + Math.cos(a) * rr, -10.6, 10.6), z = clamp(az + Math.sin(a) * rr, -7.4, 7.8);
      if (world.collides(x, z, 0.5, false, true)) continue;
      var path = findPath(m.x, m.z, x, z); if (path.length) { m.path = path; m.goalX = x; m.goalZ = z; return true; }
    }
    return false;
  }

  function updateMonster(dt) {
    var m = G.mon, p = G.player; if (!m || m.dead) return;
    var vis = monsterVision(), dist = vis.dist;
    m.visible = vis.vis;
    m.repath -= dt; m.noiseT -= dt; m.anim += dt; if (m.blind > 0) m.blind -= dt;
    // Opening calm: the stalker stays at its spawn, ignores every noise and cannot hurt you,
    // so nobody is chased or killed in the first seconds of a shift.
    if (m.calm > 0) {
      m.calm = Math.max(0, m.calm - dt);
      m.state = 'patrol'; m.path = []; m.speed = 0; m.scan = 0; m.lost = 0;
      m.noticed = false; m.notice = 0; m.noticeAnnounced = false; m.visible = false;
      if (m.calm === 0) say('The opening calm is over — it is looking for you now.', 2800);
      return;
    }

    // Stunned by a thrown tool: frozen, blind and deaf until it shakes it off.
    if (m.stun > 0) {
      m.stun = Math.max(0, m.stun - dt);
      m.visible = false; m.speed = 0; m.path = []; m.state = 'patrol'; m.lost = 0; m.scan = 0;
      if (m.stun === 0) { m.blind = Math.max(m.blind, 1.5); m.idle = 1.2; say('It is getting back up — move!', 2200); }
      return;
    }

    // The lock just closed with the stalker standing over you: it rears up and roars
    // before it can touch you, so you get one heartbeat to run.
    if (m.state === 'wait' && G.state !== 'puzzle') {
      m.state = 'chase'; m.pzGrace = 1.6; m.lost = 0; m.repath = 0; m.goalX = m.goalZ = NaN;
      m.lookX = p.x; m.lookZ = p.z; m.saidWait = false;
      sound.alarm(); sound.sting(); hitFlash(); p.shakeT = 0.4; say('It lunges — RUN!', 2600);
    }
    if (m.pzGrace > 0) m.pzGrace = Math.max(0, m.pzGrace - dt);

    // While a terminal is open the stalker cannot take you: it is drawn to the terminal,
    // closes in and then stands just out of reach, staring, waiting for you to finish.
    if (G.state === 'puzzle') {
      var pzR = 1.15 + 0.5 * (m.look.scale || 1);
      if (Math.hypot(m.x - p.x, m.z - p.z) < pzR) {
        if (m.state !== 'wait') {
          m.state = 'wait'; m.path = []; m.speed = 0; m.repath = 0; m.scan = 0; m.lost = 0;
          if (!m.saidWait) { m.saidWait = true; sound.alarm(); hitFlash(); say('It has found you — it is waiting for you to finish.', 3600); }
        }
        m.yaw = approachAngle(m.yaw, Math.atan2(p.x - m.x, p.z - m.z), 5 * dt);
        // If it arrived right on top of you, it shuffles back to arm's length and holds there.
        var bdx = m.x - p.x, bdz = m.z - p.z, bd = Math.hypot(bdx, bdz) || 1;
        if (bd < pzR - 0.2) {
          var bx = m.x + bdx / bd * 1.1 * dt, bz = m.z + bdz / bd * 1.1 * dt;
          if (!world.collides(bx, bz, 0.42, false, true)) { m.x = bx; m.z = bz; }
        }
        return;
      }
      if (m.state === 'wait') { m.state = 'investigate'; m.path = []; }
      if (m.blind <= 0 && m.state !== 'chase') {     // drawn to the terminal glow
        m.state = 'investigate'; m.lookX = p.x; m.lookZ = p.z; m.saidWait = false;
        if (m.repath <= 0) { setGoal(m, p.x, p.z, true); m.repath = 0.5; }
      }
    }

    // Continuous noise: footsteps and torch buzz. Crouched movement is silent.
    if (m.blind <= 0 && !G.hide.on && p.moving && !p.crouch) {
      var noiseR = (p.sprinting ? 9.0 : 4.0) + (p.torch && p.battery > 0 ? 1.2 : 0);
      if (m.noiseT <= 0 && dist < noiseR && m.state !== 'chase' && m.state !== 'search') {
        m.noiseT = 0.55;
        if (m.state === 'patrol' || Math.hypot(m.goalX - p.x, m.goalZ - p.z) > 1.2) {
          m.state = 'investigate'; m.scan = 0; m.lookX = p.x; m.lookZ = p.z; setGoal(m, p.x, p.z, true);
        }
      }
    }

    // Sight → hesitate (easier shifts) → chase; losing sight → search.
    if (vis.vis) {
      if (m.state !== 'chase') {
        if (!m.noticed) {
          m.noticed = true; m.notice = G.D.notice || 0; m.noticeAnnounced = false;
          if (m.notice > 0) { sound.alarm(); hitFlash(); say('It has noticed you — it is hesitating. Move before it commits!', 2200); }
        }
        if (m.notice > 0) {
          m.notice = Math.max(0, m.notice - dt);
          if (m.notice > 0) {
            m.state = 'patrol'; m.path = []; m.speed = 0; m.repath = 0; m.scan = 0; m.lookX = p.x; m.lookZ = p.z;
            m.yaw = approachAngle(m.yaw, Math.atan2(p.x - m.x, p.z - m.z), 3 * dt);
            return;
          }
        }
        if (!m.noticeAnnounced) { sound.alarm(); sound.sting(); say('IT SEES YOU — break line of sight!', 2400); hitFlash(); m.noticeAnnounced = true; }
      }
      m.state = 'chase'; m.lost = 0; m.lookX = p.x; m.lookZ = p.z;
    } else {
      m.noticed = false; m.notice = 0; m.noticeAnnounced = false;
      if (m.state === 'chase') {
        m.lost += dt * (G.hide.on ? 2.2 : 1);
        if (m.lost > 2.2) { m.state = 'search'; m.searchN = 0; m.scan = 0; m.path = []; }
      }
    }

    var arrived = m.path.length === 0;
    switch (m.state) {
      case 'patrol':
        m.speed = 1.6 * G.D.mult;
        if (arrived) { m.idle -= dt; if (m.idle <= 0) { m.idle = 1.1; pickPatrolGoal(m); } }
        break;
      case 'investigate':
        m.speed = 2.3 * G.D.mult;
        if (m.repath <= 0) { setGoal(m, m.lookX, m.lookZ, true); m.repath = 0.6; }
        if (arrived && m.repath < 0.42) {
          m.scan += dt; m.yaw += dt * 1.5;
          if (m.scan > 1.8) { m.state = 'patrol'; m.scan = 0; m.idle = 0.4; m.path = []; }
        }
        break;
      case 'search':
        m.speed = 2.1 * G.D.mult;
        if (arrived) {
          m.scan += dt; m.yaw += dt * 2.0;
          if (m.scan > 0.9) {
            m.scan = 0; m.searchN++;
            if (m.searchN > 2 || !pickSearchGoal(m)) { m.state = 'patrol'; m.idle = 1.0; }
          }
        }
        break;
      case 'chase':
        m.speed = (vis.vis ? 3.6 : 3.0) * G.D.mult;   // slower when it has lost sight of you
        if (m.repath <= 0) { m.repath = vis.vis ? 0.42 : 0.6; m.goalX = m.goalZ = NaN; setGoal(m, m.lookX, m.lookZ, true); }
        break;
    }

    // Follow the path.
    if (m.path.length) {
      var wp = m.path[0], dx = wp.x - m.x, dz = wp.z - m.z, d = Math.hypot(dx, dz), step = m.speed * dt;
      if (d <= step + 0.02) { m.x = wp.x; m.z = wp.z; m.path.shift(); }
      else { m.x += dx / d * step; m.z += dz / d * step; }
      var want = (m.state === 'chase' && vis.vis) ? Math.atan2(p.x - m.x, p.z - m.z) : Math.atan2(dx, dz);
      m.yaw = approachAngle(m.yaw, want, 7.5 * dt);
    } else if (m.state === 'chase' && vis.vis) {
      m.yaw = approachAngle(m.yaw, Math.atan2(p.x - m.x, p.z - m.z), 8 * dt);
    }

    // Contact. It can only touch you while you are free to run — never with a terminal open,
    // and not during the beat it takes to rear up after a puzzle closes.
    if (G.state === 'playing' && !G.hide.on && !inWallHole() && p.grace <= 0 && m.pzGrace <= 0 && m.calm <= 0) {
      var cd = Math.hypot(m.x - p.x, m.z - p.z);
      if (cd < 0.92) hitPlayer();
    }
  }

  // The stalker shoves the collapsed ceilings down as it forces its way through: once it reaches one,
  // the beams drop and tilt with a clang and stay lower for the rest of the sector — still too low to
  // walk under, so you still have to crouch (and now you can hear it coming across the gap).
  function updateCollapses(dt) {
    var lows = world.lowDefs || [], p = G.player, m = G.mon;
    for (var i = 0; i < lows.length; i++) {
      var ld = lows[i];
      if (ld.pushed && ld.push < 1) {
        ld.pushAge += dt;
        ld.push = ease(clamp(ld.pushAge / 0.42, 0, 1));
      }
      if (ld.pushed || !m || m.dead || m.stun > 0) continue;
      var dx = Math.max(Math.abs(m.x - ld.x) - ld.hx, 0), dz = Math.max(Math.abs(m.z - ld.z) - ld.hz, 0);
      if (dx * dx + dz * dz > 1.2 * 1.2) continue;
      ld.pushed = true; ld.pushAge = 0;
      var cd = Math.hypot(m.x - p.x, m.z - p.z);
      var pan = -Math.sin(normAng(Math.atan2(m.x - p.x, m.z - p.z) - p.yaw));
      sound.clank(clamp(pan, -1, 1), clamp(0.4 - cd * 0.016, 0.08, 0.34));
      if (cd < 7) {
        p.shakeT = Math.max(p.shakeT, 0.32 * clamp(1 - cd / 10, 0.35, 1));
        if (!ld.said && G.state === 'playing' && m.state !== 'wait') { ld.said = true; say('It shoves the collapse down — keep low!', 2200); }
      }
    }
  }

  // ---- Hanging wall trap -----------------------------------------------------------
  // One big slab per sector hangs above a corridor. With empty hands, aim at it and click to
  // punch it loose: it drops flat in about 0.6 s, and anything underneath is crushed. One try
  // per attempt — once it is down it stays down, until the stalker catches you (which resets it).
  var HANG_HANG_Y = 3.55, HANG_FALL_DUR = 0.62;
  function hangAxes(h) {
    return { sx: h.yaw ? h.t / 2 : h.w / 2, sz: h.yaw ? h.w / 2 : h.t / 2, dx: h.yaw ? h.h / 2 : h.w / 2, dz: h.yaw ? h.w / 2 : h.h / 2 };
  }
  function underHang(h, x, z, pad) {
    var c = Math.cos(h.yaw), s = Math.sin(h.yaw), dx = x - h.x, dz = z - h.z;
    var lx = c * dx - s * dz, lz = s * dx + c * dz, ax = hangAxes(h);
    return Math.abs(lx) <= ax.dx + pad && Math.abs(lz) <= ax.dz + pad;
  }
  function resetHang() {
    var h = world && world.hang;
    if (h) { h.state = 'up'; h.t = 0; }
  }
  // Is the crosshair on the hanging slab, with no wall in between? Returns the ray hit distance.
  function hangAim() {
    var h = world && world.hang; if (!h || h.state !== 'up' || G.hide.on) return null;
    var p = G.player, sy = Math.sin(p.yaw), cy = Math.cos(p.yaw), sp = Math.sin(p.pitch), cp = Math.cos(p.pitch);
    var fx = sy * cp, fy = sp, fz = cy * cp, ey = p.eyeH, ax = hangAxes(h);
    var bx = ax.sx + 0.42, bz = ax.sz + 0.42, y0 = HANG_HANG_Y - h.h / 2 - 0.15, y1 = 4.62;
    var x0 = h.x - bx, x1 = h.x + bx, z0 = h.z - bz, z1 = h.z + bz;
    var t0 = 0.25, t1 = 30, o, d, a, b;
    var O = [p.x, ey, p.z], D = [fx, fy, fz], lo = [x0, y0, z0], hi = [x1, y1, z1];
    for (var i = 0; i < 3; i++) {
      o = O[i]; d = D[i]; a = lo[i]; b = hi[i];
      if (Math.abs(d) < 1e-6) { if (o < a || o > b) return null; continue; }
      var ta = (a - o) / d, tb = (b - o) / d;
      if (ta > tb) { var tmp = ta; ta = tb; tb = tmp; }
      if (ta > t0) t0 = ta;
      if (tb < t1) t1 = tb;
      if (t0 > t1) return null;
    }
    // Line of sight: anything solid (wall, block, prop) between your eye and the slab stops the arm.
    for (d = 0.35; d < t0 - 0.1; d += 0.22) {
      if (world.collides(p.x + fx * d, p.z + fz * d, 0.05, false, true)) return null;
    }
    return { dist: t0 };
  }
  function punchHang(ha) {
    var h = world && world.hang; if (!h || h.state !== 'up') return;
    h.state = 'falling'; h.t = 0; h.fallDur = HANG_FALL_DUR;
    if (!G.hands.anim) startGrab({ ref: null, isCell: false, dist: ha.dist, wx: h.x, wy: HANG_HANG_Y, wz: h.z, empty: true });
    sound.clank(0, 0.28);
    say('Your hand slams the slab — the chains snap!', 1400);
  }
  function killMonster(m, cause) {
    if (!m || m.dead) return;
    m.dead = true; m.state = 'dead'; m.visible = false; m.speed = 0; m.path = []; m.stun = 0; m.lost = 0;
    G.threat = 0;
    sound.groan(0);
    if (cause === 'knife') {
      sound.crunch(0.18);
      say('The knife buries itself in ' + m.name + ' — it shudders, folds to the floor and does not get up.', 4400);
    } else {
      sound.crunch(0.05);
      say('The slab crashes down flat — ' + m.name + ' is crushed under it. Nothing moves.', 4200);
    }
  }
  function updateHang(dt) {
    var h = world && world.hang; if (!h || h.state !== 'falling') return;
    h.t += dt;
    if (h.t < (h.fallDur || HANG_FALL_DUR)) return;
    h.state = 'down'; h.t = 0;
    var p = G.player, m = G.mon;
    var cd = Math.hypot(h.x - p.x, h.z - p.z);
    sound.clank(clamp((h.x - p.x) * 0.08, -1, 1), 0.55);
    sound.hit();
    if (cd < 15) p.shakeT = Math.max(p.shakeT, 0.55 * clamp(1 - cd / 15, 0.2, 1));
    if (m && !m.dead && underHang(h, m.x, m.z, 0.35)) {
      flash(); killMonster(m, 'crush');
    } else {
      alertNoise(h.x, h.z, 18);
      say('The wall slams into the floor — nothing under it. That was your one shot.', 2600);
    }
  }

  function hitPlayer() {
    var p = G.player;
    if (G.state === 'puzzle') { exitPuzzle(false); G.state = 'playing'; show(els.clickToPlay, false); }
    sound.hit(); hitFlash(); p.shakeT = 0.5; if (S.gore) showScare(760, true);
    if (G.hide.on) leaveLocker(true);
    G.lives--; updateHUD();
    if (G.lives <= 0) { caught(); return; }
    say('It caught you — you wrench free and stumble back to the entrance. Condition ' + G.lives + ' left.', 3600);
    if (G.hands.anim && G.hands.anim.type === 'grab') G.hands.anim = null;
    if (G.carryCell) {
      var dc = G.carryCell; dc.held = false; G.carryCell = null;
      if (!world.collides(p.x, p.z, 0.25, false)) { dc.x = p.x; dc.z = p.z; }
      say('It caught you — the cell is knocked from your hands and rolls across the floor.', 3600);
      updateBars();
    }
    if (G.haul && G.haul.attached) { G.haul.attached = false; say('It caught you — you lose your grip on the relay crate.', 2600); }
    if (G.multi && G.multi.active) {
      G.multi.active = false;
      for (var bi2 = 0; bi2 < (world.breakers || []).length; bi2++) world.breakers[bi2].active = false;
    }
    p.x = world.start.x; p.z = world.start.z; p.yaw = Math.PI; p.pitch = 0; p.vx = 0; p.vz = 0;
    p.grace = 2.4; p.stamina = 100; p.crouch = false; p.crouchMeter = 100; p.cramped = false;
    resetHang();   // the hanging wall is back up: getting caught costs you the attempt
    var sp = world.monsterSpawn, m = G.mon;
    m.x = sp.x; m.z = sp.z; m.state = 'patrol'; m.path = []; m.lost = 0; m.visible = false; m.idle = 1.3; m.scan = 0; m.blind = G.D.recover; m.calm = 0; m.stun = 0; m.pzGrace = 0; m.saidWait = false; m.notice = 0; m.noticed = false; m.noticeAnnounced = false;
    updateLockOverlay();
  }

  // Is the player tucked inside one of the wall hiding holes? The stalker cannot reach in there.
  function inWallHole() {
    var p = G.player;
    return !!(world && world.inHole && world.inHole(p.x, p.z));
  }

  // Somebody out in the dark gets caught and eaten — heard, never seen.
  function triggerScream() {
    var pan = (Math.random() * 2 - 1) * 0.85, vol = 0.3 + Math.random() * 0.15;
    G.ambient.screams++;
    sound.scream(pan, vol);
    var lines = [
      '*Somewhere in the plant, someone screams — and then it stops.*',
      '*A scream echoes down the corridors, cut short with a wet crack.*',
      '*Someone out there screams as something eats them. You hear every second of it.*'
    ];
    say(lines[Math.floor(Math.random() * lines.length)], 3000);
  }

  // ---- Player ------------------------------------------------------------------
  function updatePlayer(dt) {
    var p = G.player, k = G.keys;
    p.grace = Math.max(0, p.grace - dt);
    if (G.ventT > 0) G.ventT = Math.max(0, G.ventT - dt);
    updateHands(dt);
    if (p.shakeT > 0) p.shakeT -= dt;
    if (p.torch) { p.battery -= 1.1 * dt; if (p.battery <= 0) { p.battery = 0; p.torch = false; say('Torch battery dead. It will trickle back if you keep it off.', 3000); } }
    else p.battery = Math.min(100, p.battery + 2.6 * dt);

    // Crouch: a full crouch lasts CROUCH_MAX seconds, then you must stand for CROUCH_RECOVER seconds
    // while the meter refills before you can crouch again. Inside a wall hiding hole the meter is
    // frozen (infinite crouch); once you crawl back out it carries on draining from where it stopped.
    var inHole = !!(world.inHole && world.inHole(p.x, p.z));
    if (p.crouch) {
      if (!inHole) p.crouchMeter = Math.max(0, p.crouchMeter - (100 / CROUCH_MAX) * dt);
      if (p.crouchMeter <= 0 && !inHole) {
        if (world.underLow && world.underLow(p.x, p.z, PLAYER_R)) {
          // Pinned under a collapsed ceiling: there is no room to stand until you crawl clear.
          if (!p.cramped) { p.cramped = true; say('No room to stand under here — crawl out first!', 2400); }
        } else {
          p.crouch = false; p.sprinting = false; p.cramped = false;
          say('Your legs give out — you have to stand and catch your breath.', 2600);
        }
      }
    } else if (p.crouchMeter < 100) {
      p.crouchMeter = Math.min(100, p.crouchMeter + (100 / CROUCH_RECOVER) * dt);
    }
    p.eyeH += ((p.crouch ? EYE_CROUCH : EYE) - p.eyeH) * Math.min(1, dt * 12);

    if (G.hide.on) {
      var h = G.hide, lk = h.locker, m = G.mon, md = m ? Math.hypot(m.x - p.x, m.z - p.z) : 99;
      var danger = md < 7.5;
      if (danger) h.breath = Math.max(0, h.breath - (m && m.state === 'chase' ? 15 : 10) * dt); else h.breath = Math.min(100, h.breath + 24 * dt);
      h.gasT = Math.max(0, h.gasT - dt);
      if (h.breath <= 0.5 && h.gasT <= 0) {
        h.gasT = 2.4; say('*You gasp for air — it heard that.*', 2400); alertNoise(lk.x, lk.z, 6.5);
      }
      p.moving = false; p.sprinting = false;
      return;
    }

    var fwd = (k.w ? 1 : 0) - (k.s ? 1 : 0), side = (k.d ? 1 : 0) - (k.a ? 1 : 0);
    var len = Math.hypot(fwd, side);
    p.moving = len > 0;
    p.sprinting = !!(k.shift && p.stamina > 2 && p.moving && !p.crouch);
    if (p.sprinting) p.stamina = Math.max(0, p.stamina - 19 * dt); else p.stamina = Math.min(100, p.stamina + (p.moving ? 12 : 16) * dt);
    var speed = p.crouch ? CROUCH_SPEED : (p.sprinting ? SPRINT : WALK), sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
    var tx = 0, tz = 0;
    if (p.moving) { fwd /= len; side /= len; tx = (sy * fwd - cy * side) * speed; tz = (cy * fwd + sy * side) * speed; }
    var acc = Math.min(1, dt * 13);
    p.vx += (tx - p.vx) * acc; p.vz += (tz - p.vz) * acc;

    var mx = p.vx * dt, mz = p.vz * dt, steps = Math.max(1, Math.ceil(Math.max(Math.abs(mx), Math.abs(mz)) / 0.18));
    var canVent = !G.carryCell && !(G.haul && G.haul.attached && !G.haul.seated);
    var px0 = p.x, pz0 = p.z;
    for (var s = 0; s < steps; s++) {
      var nx = p.x + mx / steps;
      if (!world.collides(nx, p.z, PLAYER_R, world.exitOpen, p.crouch, canVent)) p.x = nx; else p.vx = 0;
      var nz = p.z + mz / steps;
      if (!world.collides(p.x, nz, PLAYER_R, world.exitOpen, p.crouch, canVent)) p.z = nz; else p.vz = 0;
    }
    // Walking deep into a wall vent carries you through the duct to the linked vent's far side.
    if (canVent && world.ventDepth) {
      var vd = world.ventDepth(p.x, p.z);
      if (vd && vd.depth >= 0.42) useVent(vd.vent, true);
    }
    // Hauled relay crate: it moves with every step you take, as long as its wider body stays clear.
    if (G.haul && G.haul.attached && !G.haul.seated && (p.x !== px0 || p.z !== pz0)) dragHaul(p.x - px0, p.z - pz0);

    if (p.moving) {
      p.bob += dt * (p.crouch ? 5.2 : (p.sprinting ? 11.5 : 7.6));
      p.stepT -= dt * (p.crouch ? 0.65 : (p.sprinting ? 1.55 : 1));
      if (p.stepT <= 0) { p.stepT = 0.44; sound.step(p.sprinting && !p.crouch); }
    } else { p.bob += dt * 1.2; p.stepT = 0; }

    // Slipped through the open gate → next sector (or daylight).
    if (world.exitOpen && p.z < -9.25) nextSector();
  }

  // ---- First-person hands: click to stretch out and grab, or to throw -----------------
  // The reaching arm's line: it runs straight down your view with no length limit until it hits
  // something — a wall, an obstacle or the floor. Whatever loose tool or cell lies on that line
  // before the stop is grabbed; otherwise the arm goes all the way to the stop and closes on air.
  function aimGrab() {
    var p = G.player, sy = Math.sin(p.yaw), cy = Math.cos(p.yaw), sp = Math.sin(p.pitch), cp = Math.cos(p.pitch);
    var fx = sy * cp, fy = sp, fz = cy * cp, ey = p.eyeH, MAXD = 60;
    var stop = MAXD;
    for (var d = 0.25; d <= MAXD; d += 0.1) {
      if (world.collides(p.x + fx * d, p.z + fz * d, 0.07, false, true)) { stop = d; break; }
    }
    if (fy < -1e-4) stop = Math.min(stop, (ey - 0.06) / -fy);   // the floor stops the arm too
    var best = null;
    function test(x, y, z, ref, isCell) {
      var dx = x - p.x, dy = y - ey, dz = z - p.z;
      var L = dx * fx + dy * fy + dz * fz;                 // how far along the line the item sits
      if (L < 0.2 || L > stop + 0.05) return;             // behind you, or behind what stops the arm
      var perp = Math.hypot(dx - fx * L, dy - fy * L, dz - fz * L);
      if (perp > 0.15 + L * 0.004) return;                // not on the strip the arm sweeps
      if (!best || L < best.dist) best = { ref: ref, isCell: isCell, dist: L, wx: x, wy: y, wz: z, empty: false };
    }
    for (var i = 0; i < world.pickups.length; i++) { var pk = world.pickups[i]; if (!pk.taken) test(pk.x, 0.07, pk.z, pk, false); }
    for (i = 0; i < world.cells.length; i++) { var c = world.cells[i]; if (!c.done && G.carryCell !== c) test(c.x, 0.2, c.z, c, true); }
    if (best) return best;
    var reach = Math.max(0.3, Math.min(stop, MAXD) - 0.12);
    return { ref: null, isCell: false, dist: reach, wx: p.x + fx * reach, wy: Math.max(0.06, ey + fy * reach), wz: p.z + fz * reach, empty: true };
  }
  function startGrab(g) {
    // The farther the stretch, the longer it takes, but it grows sublinearly: a cross-room reach
    // should feel fast, not like waiting.
    var dur = 0.36 + Math.sqrt(g.dist) * 0.16;
    G.hands.anim = { type: 'grab', t: 0, dur: dur, dist: g.dist, empty: !!g.empty, isCell: g.isCell, target: g.ref, grabbed: false, kind: g.ref && !g.isCell ? g.ref.kind : null, wx: g.wx, wy: g.wy, wz: g.wz };
  }
  // Reached the item halfway through the stretch: it is torn off the floor into the hand.
  function completeGrab(a) {
    var p = G.player;
    if (a.empty) return;
    if (a.isCell) {
      var c = a.target;
      if (c.done || G.carryCell || p.carried.length) return;
      G.carryCell = c; c.held = true;
      sound.select();
      say('You stretch out and drag the ' + cellName(c.kind) + ' up into both hands — carry it to the matching wall cradle and press E to seat it.', 3200);
      updateBars();
      return;
    }
    var pk = a.target;
    if (!pk || pk.taken || p.carried.length >= CARRY_MAX) return;
    a.picked = true; a.kind = pk.kind;
    pk.taken = true; p.carried.push(pk.kind);
    sound.select();
    if (pk.kind === 'knife') say('You grip the bloodied knife (' + p.carried.length + '/' + CARRY_MAX + ') — aim at the stalker and click to throw it. A hit kills it.', 3000);
    else say('Grabbed the ' + TOOLS[pk.kind].name + ' (' + p.carried.length + '/' + CARRY_MAX + ') — click to throw it where you are looking.', 2200);
    updateBars();
  }
  // Left mouse button while playing.
  //   empty hands  → the arm shoots out along the view, as far as it can until it hits something,
  //                  and grabs any loose tool / cell on that line;
  //   holding tool(s) → throw, unless the crosshair is squarely on another loose tool close by (that stretches out instead).
  function useHands() {
    if (G.state !== 'playing' || !G.locked || G.hide.on) return;
    var p = G.player, held = p.carried.length;
    if (G.carryCell) { throwTool(); return; }
    if (G.hands.anim && G.hands.anim.type === 'grab') return;
    if (held === 0) {
      // Aimed at the hanging wall? A punch with empty hands knocks it loose.
      var ha = hangAim();
      if (ha) { punchHang(ha); return; }
    }
    var g = aimGrab();
    if (held === 0) {
      if (g.empty) say('Nothing in reach — your arm stretches out and closes on empty air.', 1800);
      startGrab(g);
      return;
    }
    if (held < CARRY_MAX && !g.empty && !g.isCell && g.dist <= GRAB_REACH) { startGrab(g); return; }
    throwTool();
  }

  // ---- Throwable tools -----------------------------------------------------------
  function throwTool() {
    var p = G.player;
    if (G.state !== 'playing' || G.hide.on) return;
    if (G.carryCell) { say('Both hands are full of the ' + cellName(G.carryCell.kind) + ' — slot it in its cradle first.', 2000); return; }
    if (p.crouch) { say('Stand up before you throw.', 1500); return; }
    if (!p.carried.length) { say('Nothing to throw — look for a wrench, bottle, brick, bolt or the knife.', 2200); return; }
    if (G.proj) { say('Wait for the last one to land.', 1200); return; }
    var kind = p.carried.pop(), sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
    G.proj = { kind: kind, x: p.x + sy * 0.45, y: p.eyeH - 0.12, z: p.z + cy * 0.45,
      vx: sy * THROW_V, vy: Math.sin(p.pitch) * THROW_V + 1.6, vz: cy * THROW_V, t: 0, spin: 0, delay: 0.1 };
    G.hands.anim = { type: 'throw', t: 0, dur: HAND_ANIM.throw, kind: kind };
    sound.clank(0, 0.5);
    updateBars();
  }
  function updateProjectile(dt) {
    var pr = G.proj; if (!pr) return;
    // The tool is still in your hand through the throw's wind-up; it leaves the fingers at the end of it.
    if (pr.delay > 0) { pr.delay -= dt; return; }
    pr.t += dt; pr.spin += dt * 14;
    pr.x += pr.vx * dt; pr.z += pr.vz * dt; pr.vy -= 18 * dt; pr.y += pr.vy * dt;
    var m = G.mon, lethal = pr.kind === 'knife';
    // Direct hit on the stalker's body (its hit radius grows with its size).
    if (m && !m.dead && (lethal || m.stun <= 0) && Math.hypot(pr.x - m.x, pr.z - m.z) < 0.62 * (m.scale || 1) + 0.1 && pr.y < 2.6 * (m.scale || 1) + 0.2) {
      if (lethal) {
        G.proj = null; sound.hit(); flash();
        killMonster(m, 'knife');
        return;
      }
      var stunT = STUN_TIME * (G.D.stun || 1);
      m.stun = stunT; m.state = 'patrol'; m.path = []; m.lost = 0; m.scan = 0; m.visible = false; m.speed = 0;
      G.proj = null; sound.hit(); flash();
      say('Direct hit — ' + m.name + ' is down! It will be up again in ' + stunT.toFixed(1) + ' seconds.', 3000);
      return;
    }
    var wall = world.collides(pr.x, pr.z, 0.12, world.exitOpen, true);
    if (pr.y <= 0.1 || wall || pr.t > 2.2) {
      var lx = pr.x, lz = pr.z, kind = pr.kind;
      G.proj = null;
      sound.clank(0, 0.35);
      if (lx > -11.2 && lx < 11.2 && lz > -8.2 && lz < 8.2 && !world.collides(lx, lz, 0.4, false, true)) {
        world.pickups.push({ x: lx, z: lz, yaw: pr.spin, kind: kind, taken: false });
        say('Missed — the ' + TOOLS[kind].name + ' clattered onto the floor.', 1800);
        alertNoise(lx, lz, 4.5);
      } else { say('Missed — the ' + TOOLS[kind].name + ' is gone.', 1800); }
    }
  }

  function nextSector() {
    var last = G.zone >= SECTORS.length - 1;
    if (last) { winGame(); return; }
    flash(); sound.unlock();
    G.zone++;
    loadSector(G.zone);
    writeSave();
    say('Sector ' + String(G.zone + 1).padStart(2, '0') + ' — ' + SECTORS[G.zone].name + '. ' + PER_ZONE + ' more interlocks.', 4200);
    alertNoise(G.player.x, G.player.z, 999);
  }

  function toggleCrouch() {
    var p = G.player;
    if (G.state !== 'playing' || G.hide.on) return;
    if (p.crouch) {
      if (world.inHole && world.inHole(p.x, p.z)) { say('No room to stand in the wall hole — crawl back out first.', 1800); sound.click(); return; }
      if (world.underLow && world.underLow(p.x, p.z, PLAYER_R + 0.22)) { say('Not enough headroom — crawl out from under the collapse first.', 1800); sound.click(); return; }
      p.crouch = false; p.sprinting = false; p.cramped = false; sound.click(); return;
    }
    if (p.crouchMeter < 100) { say('You need to stand still a moment before crouching again.', 1800); sound.click(); return; }
    p.crouch = true; p.sprinting = false; sound.click();
  }

  function toggleTorch() {
    var p = G.player;
    if (!p.torch && p.battery < 6) { say('Torch needs a moment to recover.', 1600); return; }
    p.torch = !p.torch; sound.click();
  }

  // ---- Hiding --------------------------------------------------------------------
  function enterLocker(lk) {
    var p = G.player;
    G.hide.on = true; G.hide.locker = lk; G.hide.breath = 100; G.hide.gasT = 0;
    p.crouch = false; p.sprinting = false;
    p.x = lk.x - Math.sin(lk.yaw) * 0.12; p.z = lk.z - Math.cos(lk.yaw) * 0.12;
    p.yaw = lk.yaw; p.pitch = 0; p.vx = 0; p.vz = 0;
    els.hideView.classList.add('on');
    els.prompt.classList.add('hidden'); els.crosshair.classList.remove('active');
    sound.door();
    say('Hold still. [E] to leave the locker.', 2600);
  }
  function leaveLocker(silent) {
    var p = G.player, lk = G.hide.locker; if (!lk) return;
    var ox = Math.sin(lk.yaw), oz = Math.cos(lk.yaw), placed = false;
    var offs = [0.95, 0.78, 1.15, 0.62];
    for (var i = 0; i < offs.length; i++) {
      var nx = lk.x + ox * offs[i], nz = lk.z + oz * offs[i];
      if (!world.collides(nx, nz, PLAYER_R, world.exitOpen)) { p.x = nx; p.z = nz; placed = true; break; }
    }
    if (!placed) { p.x = world.start.x; p.z = world.start.z; }
    p.pitch = 0;
    G.hide.on = false; G.hide.locker = null;
    els.hideView.classList.remove('on');
    if (!silent) sound.door();
  }

  // ---- Physical multi-task interlocks -----------------------------------------------
  function pulledCount() { var n = 0; for (var i = 0; i < (world.breakers || []).length; i++) if (world.breakers[i].pulled) n++; return n; }
  function dragHaul(dx, dz) {
    var h = G.haul, hs = world.haul; if (!h || !hs || h.seated) return;
    var nx = h.x + dx, nz = h.z + dz;
    if (world.collides(nx, nz, 0.4, world.exitOpen, false)) return;
    if (world.collides((h.x + nx) * 0.5, (h.z + nz) * 0.5, 0.38, world.exitOpen, false)) return;
    h.x = nx; h.z = nz; h.yaw = Math.atan2(dx, dz);
    if (Math.hypot(h.x - hs.sx, h.z - hs.sz) < 0.52) seatHaul();
  }
  function grabHaul() {
    if (!G.multi || G.multi.kind !== 'haul' || !world.haul) return;
    if (!G.haul) G.haul = { x: world.haul.x, z: world.haul.z, yaw: 0.18, attached: false, seated: false };
    if (G.haul.seated) return;
    if (G.haul.attached) { releaseHaul(); return; }
    G.haul.attached = true;
    if (!G.multi.active) { G.multi.active = true; stalkerKnows(G.player.x, G.player.z, false); sound.alarm(); sound.sting(); hitFlash(); say('THE ALARM SCREAMS — it knows exactly where you are! Shove the relay crate into the glowing floor socket!', 3400); }
    else { sound.select(); say('You take hold of the relay crate. Keep moving — shove it into the glowing floor socket!', 2400); }
    updateBars(); updateInteract();
  }
  function releaseHaul() {
    if (!G.haul || !G.haul.attached) return;
    G.haul.attached = false; sound.click();
    say('You let go of the relay crate. The alarm is still screaming.', 2000);
    updateInteract();
  }
  function seatHaul() {
    var h = G.haul, hs = world.haul; if (!h || !hs || h.seated) return;
    h.x = hs.sx; h.z = hs.sz; h.attached = false; h.seated = true; hs.done = true;
    sound.clank(0, 0.55);
    var nextT = nextTermInZone(G.zone);
    if (nextT && G.multi && G.multi.term === nextT.index) completeMulti(nextT);
    else updateInteract();
  }
  function pullBreaker(b) {
    if (!G.multi || G.multi.kind !== 'pull' || !b || b.pulled) return;
    var nextT = nextTermInZone(G.zone);
    if (!nextT || G.multi.term !== nextT.index) return;
    b.pulled = true; b.active = false;
    var first = !G.multi.active;
    if (first) {
      for (var i = 0; i < world.breakers.length; i++) if (!world.breakers[i].pulled) world.breakers[i].active = true;
      G.multi.active = true;
      sound.alarm();
      stalkerKnows(G.player.x, G.player.z, true);
    } else sound.clank(0, 0.4);
    var n = pulledCount();
    if (n >= world.breakers.length) {
      G.multi.active = false;
      sound.solve(); flash();
      completeMulti(nextT);
    } else {
      say('Breaker pulled (' + n + '/' + world.breakers.length + '). The alarm has the stalker coming straight for you — keep moving!', 2400);
      updateHUD(); updateInteract();
    }
  }
  function completeMulti(term) {
    if (!term || term.done) return;
    var p = PZ.generate(G.seed, term.index);
    if (G.multi) G.multi.active = false;
    if (G.haul) { G.haul.attached = false; G.haul.seated = true; }
    term.done = true; G.done[p.index] = true; G.solved++;
    sound.solve(); flash();
    updateHUD(); writeSave();
    zoneAfterInterlock(term);
    updateInteract();
  }

  // ---- Interaction ----------------------------------------------------------------
  function updateInteract() {
    var p = G.player, best = null, bestD = 1e9, i, d;
    if (G.hide.on) { G.interact = null; return; }
    if (G.haul && G.haul.attached && !G.haul.seated) {
      G.interact = { kind: 'hauldrag' };
      els.promptText.textContent = 'Release the relay crate — the alarm keeps screaming';
      els.prompt.classList.remove('hidden'); els.crosshair.classList.add('active');
      return;
    }
    for (i = 0; i < world.terminals.length; i++) {
      var t = world.terminals[i]; if (t.done) continue;
      d = Math.hypot(t.x - p.x, t.z - p.z);
      if (d < 1.7 && d < bestD) { bestD = d; best = { kind: 'terminal', term: t }; }
    }
    for (i = 0; i < world.lockers.length; i++) {
      var lk = world.lockers[i];
      d = Math.hypot(lk.x - p.x, lk.z - p.z) - 0.35;
      if (d < 1.7 && d < bestD) { bestD = d; best = { kind: 'locker', locker: lk }; }
    }
    for (i = 0; i < (world.vents || []).length; i++) {
      var vt = world.vents[i];
      d = Math.hypot(vt.x - p.x, vt.z - p.z) - 0.5;
      if (d < 1.6 && d < bestD) { bestD = d; best = { kind: 'vent', vent: vt }; }
    }
    if (world.knife && !world.knife.taken) {
      d = Math.hypot(world.knife.x - p.x, world.knife.z - p.z) - 0.25;
      if (d < 1.65 && d < bestD) { bestD = d; best = { kind: 'knife', knife: world.knife }; }
    }
    // Heavy power cells: pick one up off the floor, or dock the one you are hauling into its wall cradle.
    for (i = 0; i < world.cells.length; i++) {
      var c = world.cells[i]; if (c.done) continue;
      if (G.carryCell) {
        d = Math.hypot(c.sx + Math.sin(c.syaw) * 0.6 - p.x, c.sz + Math.cos(c.syaw) * 0.6 - p.z);
        if (d < 1.5) {
          var same = G.carryCell === c, dd = same ? d : d + 0.5;
          if (dd < bestD) { bestD = dd; best = same ? { kind: 'dock', cell: c } : { kind: 'dockwrong', cell: c, need: c.kind }; }
        }
      } else {
        d = Math.hypot(c.x - p.x, c.z - p.z);
        if (d < 1.35 && d < bestD) { bestD = d; best = { kind: 'cell', cell: c }; }
      }
    }
    // Physical multi-task fittings: wall breakers to pull, or the relay crate to grab and drag.
    if (G.multi && G.multi.kind === 'pull') {
      for (i = 0; i < (world.breakers || []).length; i++) {
        var br = world.breakers[i]; if (br.pulled) continue;
        d = Math.hypot(br.x - p.x, br.z - p.z) - 0.25;
        if (d < 1.55 && d < bestD) { bestD = d; best = { kind: 'breaker', breaker: br }; }
      }
    } else if (G.multi && G.multi.kind === 'haul' && world.haul && !(G.haul && G.haul.seated)) {
      var hx = G.haul ? G.haul.x : world.haul.x, hz = G.haul ? G.haul.z : world.haul.z;
      d = Math.hypot(hx - p.x, hz - p.z) - 0.25;
      if (d < 1.65 && d < bestD) { bestD = d; best = { kind: 'haul' }; }
    }
    G.interact = best;
    if (!p.carried.length && !G.carryCell && hangAim()) {
      els.promptText.textContent = 'Hanging wall — CLICK to punch it loose (one try)';
      els.prompt.classList.remove('hidden'); els.crosshair.classList.add('active');
    } else if (best) {
      var nextT = nextTermInZone(G.zone);
      var nextP = nextT ? PZ.generate(G.seed, nextT.index) : null;
      var txt;
      if (best.kind === 'terminal') {
        if (nextT && nextT.index !== best.term.index) txt = 'Sealed — bypass interlock ' + String(nextT.lock).padStart(2, '0') + ' first';
        else if (nextP && nextP.multi === 'pull') txt = 'Interlock ' + String(best.term.lock).padStart(2, '0') + ' is physical — pull all four wall breakers (' + pulledCount() + '/' + world.breakers.length + ')';
        else if (nextP && nextP.multi === 'haul') txt = 'Interlock ' + String(best.term.lock).padStart(2, '0') + ' is physical — shove the relay crate into the glowing floor socket';
        else txt = (p.crouch ? 'Stand up (C) to bypass interlock ' : 'Bypass interlock ') + String(best.term.lock).padStart(2, '0') + ' — ' + PZ.generate(G.seed, best.term.index).title;
      }
      else if (best.kind === 'locker') txt = 'Hide in locker';
      else if (best.kind === 'vent') txt = G.carryCell ? 'Vent — too tight to squeeze through with the ' + cellName(G.carryCell.kind) : (G.haul && G.haul.attached && !G.haul.seated) ? 'Vent — too tight to squeeze through while dragging the relay crate' : 'Walk into the vent to crawl through — comes out in the far duct';
      else if (best.kind === 'knife') txt = best.knife.open ? 'Take the bloodied knife — throw it at the stalker to kill it' : 'Locked knife case — solve its extra puzzle (E)';
      else if (best.kind === 'cell') txt = 'Pick up the ' + cellName(best.cell.kind) + ' — haul it to its wall cradle';
      else if (best.kind === 'dock') txt = 'Slot the ' + cellName(best.cell.kind) + ' into its cradle';
      else if (best.kind === 'breaker') txt = 'Pull the breaker (' + pulledCount() + '/' + world.breakers.length + ') — the alarm will bring it straight to you';
      else if (best.kind === 'haul') txt = 'Take hold of the relay crate — drag it into the glowing floor socket';
      else if (best.kind === 'hauldrag') txt = 'Release the relay crate — the alarm keeps screaming';
      else txt = 'Cradle is wired for the ' + cellName(best.need) + ' — wrong cell';
      els.promptText.textContent = txt;
      els.prompt.classList.remove('hidden'); els.crosshair.classList.add('active');
    } else if (world.inHole && world.inHole(p.x, p.z)) {
      els.promptText.textContent = 'Hiding spot — stay crouched as long as you like; crawl out to leave';
      els.prompt.classList.remove('hidden'); els.crosshair.classList.remove('active');
    } else if (holeNearPlayer()) {
      els.promptText.textContent = p.crouch ? 'Wall hole — walk in to hide from the stalker' : 'Wall hole — crouch (C), then walk in to hide';
      els.prompt.classList.remove('hidden'); els.crosshair.classList.remove('active');
    } else {
      els.prompt.classList.add('hidden'); els.crosshair.classList.remove('active');
    }
  }
  // Closest wall hiding hole whose opening or approach strip the player is standing in/near.
  function holeNearPlayer() {
    var p = G.player, hs = world.holes || [], best = null, bestD = 2.0, i;
    for (i = 0; i < hs.length; i++) {
      var h = hs[i], fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
      var d = Math.min(Math.hypot(p.x - h.x, p.z - h.z), Math.hypot(p.x - (h.x + fx * 0.85), p.z - (h.z + fz * 0.85)));
      if (d < bestD) { bestD = d; best = h; }
    }
    return best;
  }
  // Squeeze through a wall vent and come out of the linked vent across the sector.
  // `walked` is true when the player simply walked into the duct (E still works as a shortcut).
  function useVent(v, walked) {
    var p = G.player, w = world, other = null, i;
    if (G.ventT > 0) return;
    if (G.carryCell) { sound.error(); say('The vent is too tight to squeeze through while hauling the ' + cellName(G.carryCell.kind) + '.', 2400); return; }
    if (world.inHole && world.inHole(p.x, p.z)) { sound.error(); say('Back out of the hiding hole first.', 1800); return; }
    for (i = 0; i < w.vents.length; i++) if (w.vents[i] !== v && (w.vents[i].pair === v.id || w.vents[i].pair === v)) { other = w.vents[i]; break; }
    if (!other) return;
    var fx = Math.sin(other.yaw), fz = Math.cos(other.yaw), offs = [0.95, 1.1, 0.8, 1.25], sx = other.x + fx * 0.8, sz = other.z + fz * 0.8;
    for (i = 0; i < offs.length; i++) {
      var nx = other.x + fx * offs[i], nz = other.z + fz * offs[i];
      if (!world.collides(nx, nz, PLAYER_R, world.exitOpen, p.crouch)) { sx = nx; sz = nz; break; }
    }
    p.x = sx; p.z = sz; p.yaw = other.yaw; p.pitch = 0; p.vx = 0; p.vz = 0; p.bob = 0;
    G.ventT = 0.6;
    sound.door(); sound.clank(0, 0.16); flash();
    say(walked ? 'You crawl through the duct and come out of the far vent.' : 'You squeeze through the duct and drop out of the far vent.', 2600);
    alertNoise(other.x, other.z, 5.5);   // the clatter of the grille carries a little
    updateInteract();
  }
  function pickCell(c) {
    if (G.carryCell || c.done) return;
    G.carryCell = c; c.held = true;
    G.hands.anim = { type: 'pick', t: 0, dur: HAND_ANIM.pick, kind: null };
    sound.select();
    say('You heave the ' + cellName(c.kind) + ' up in both hands — carry it across the floor to the matching wall cradle and press E to seat it.', 3400);
    updateBars();
  }
  function dockCell(c) {
    var carry = G.carryCell; if (!carry || carry !== c || c.done) return;
    c.done = true; c.held = false; G.carryCell = null; G.hands.anim = null;
    sound.solve(); flash();
    say('The ' + cellName(c.kind) + ' locks into the cradle — that corner of the sector lights up again.', 3000);
    updateHUD(); updateBars();
  }
  function takeKnife(k) {
    var p = G.player;
    if (!k || k.taken || !k.open) return;
    if (G.carryCell) { sound.error(); say('Both hands are full of the ' + cellName(G.carryCell.kind) + ' — slot it in a cradle before taking the knife.', 2200); return; }
    if (p.carried.length >= CARRY_MAX) { sound.error(); say('Your hands are full — throw something first, then take the knife.', 2000); return; }
    k.taken = true; G.knifeTaken = true;
    p.carried.push('knife');
    G.hands.anim = { type: 'pick', t: 0, dur: HAND_ANIM.pick, kind: null };
    sound.select();
    say('You take the bloodied knife (' + p.carried.length + '/' + CARRY_MAX + ') — aim at the stalker and click to throw it. A hit kills it.', 3400);
    updateHUD(); updateBars(); writeSave(); updateInteract();
  }
  function interact() {
    if (G.state !== 'playing') return;
    if (G.hide.on) { leaveLocker(false); return; }
    var it = G.interact; if (!it) return;
    if (it.kind === 'terminal') {
      var nextT = nextTermInZone(G.zone);
      if (!nextT || nextT.index !== it.term.index) {
        sound.error();
        say('Sealed. The interlocks have to be bypassed in order — interlock ' + String(nextT ? nextT.lock : 1).padStart(2, '0') + ' is next.', 2200);
        return;
      }
      var mp = PZ.generate(G.seed, it.term.index);
      if (mp.multi) {
        sound.error();
        say(mp.multi === 'pull' ? 'This interlock is physical — pull all four wall breakers. No terminal screen.'
          : 'This interlock is physical — grab the relay crate and shove it into the glowing floor socket.', 2600);
        return;
      }
      if (G.player.crouch) { say('You have to stand up before you can use the terminal.', 1800); return; }
      openPuzzle(it.term);
    }
    else if (it.kind === 'breaker') pullBreaker(it.breaker);
    else if (it.kind === 'haul') grabHaul();
    else if (it.kind === 'hauldrag') releaseHaul();
    else if (it.kind === 'locker') enterLocker(it.locker);
    else if (it.kind === 'vent') useVent(it.vent);
    else if (it.kind === 'knife') {
      if (it.knife.open) takeKnife(it.knife);
      else openKnifeCase();
    }
    else if (it.kind === 'cell') pickCell(it.cell);
    else if (it.kind === 'dock') dockCell(it.cell);
    else if (it.kind === 'dockwrong') { sound.error(); say('That cradle is wired for the ' + cellName(it.need) + ' — the ' + cellName(G.carryCell ? G.carryCell.kind : '') + ' will not seat.', 2200); }
  }

  // ---- Puzzle terminal UI -------------------------------------------------------
  function knifePuzzle() {
    var base = G.zone * PER_ZONE;
    for (var i = 0; i < PER_ZONE; i++) {
      var idx = base + ((G.zone * 5 + i) % PER_ZONE);
      var p = PZ.generate((G.seed ^ 0x4b4e4946) >>> 0, idx);
      if (!p.multi) { p.knife = true; return p; }
    }
    return null;
  }
  function beginPuzzle(term, p, isKnife) {
    G.state = 'puzzle';                       // set before unlocking so the pointer-lock handler does not pause
    if (document.pointerLockElement) document.exitPointerLock();
    show(els.clickToPlay, false); show(els.puzzle, true);
    var pz = {
      term: term, p: p, knife: !!isKnife, value: null, input: '', inputEl: null, simon: [], simonBtns: null, simonNote: null, playIdx: -1,
      toggles: Array.isArray(p.start) ? p.start.slice() : null, dials: Array.isArray(p.start) ? p.start.slice() : null,
      tuner: typeof p.start === 'number' ? p.start : 0,
      order: [], orderBtns: null, orderNote: null, answered: false, hintUsed: false, timers: [], extraDraw: null,
      sorted: null, held: null, itemEls: null, binEls: null,
      rigCrates: null, rigHome: null, rigAnchor: null, rigAnchorEls: null, rigCrateEls: null, rigCells: null, rigRope: null, rigReset: null
    };
    G.puz = pz;
    renderPuzzle(pz);
  }
  function openPuzzle(term) {
    if (G.state !== 'playing' || G.hide.on || G.player.crouch) return;
    var nextT = nextTermInZone(G.zone);
    if (!term || term.done || !nextT || nextT.index !== term.index) return;
    var p = PZ.generate(G.seed, term.index);
    if (p.multi) return;   // physical interlocks never open the terminal screen
    beginPuzzle(term, p, false);
    sound.click();
    alertNoise(G.player.x, G.player.z, 24);
    say('Terminal awake — it heard that.', 1800);
  }
  function openKnifeCase() {
    if (G.state !== 'playing' || G.hide.on || G.player.crouch) return;
    var k = world.knife;
    if (!k || k.open || k.taken || G.knifeSolved) return;
    var p = knifePuzzle(); if (!p) return;
    beginPuzzle(null, p, true);
    sound.click();
    alertNoise(G.player.x, G.player.z, 16);
    say('The locked knife case buzzes — its extra puzzle wakes.', 2000);
  }
  function pzLater(pz, fn, ms) { var id = setTimeout(function () { if (G.puz === pz) fn(); }, ms); pz.timers.push(id); return id; }
  function exitPuzzle(backToPlay) {
    var pz = G.puz;
    if (pz) { for (var i = 0; i < pz.timers.length; i++) clearTimeout(pz.timers[i]); pz.timers = []; G.puz = null; }
    show(els.puzzle, false);
    els.panel.classList.remove('shake');
    if (backToPlay) {
      G.state = 'playing'; G.wantLock = true; show(els.clickToPlay, false);
      requestLock(); updateLockOverlay();
    }
  }
  function closePuzzleByPlayer() {
    if (G.state !== 'puzzle' || !G.puz) return;
    exitPuzzle(false);
    G.state = 'playing'; G.wantLock = true; show(els.clickToPlay, false);
    requestLock(); updateLockOverlay();
  }
  function flashFeedback(text, bad) {
    els.pzFeedback.textContent = text;
    els.pzFeedback.className = bad ? 'bad' : 'good';
  }
  function shakePanel() {
    els.panel.classList.remove('shake'); void els.panel.offsetWidth; els.panel.classList.add('shake');
  }
  function renderPuzzle(pz) {
    var p = pz.p, z = G.zone, i;
    els.pzTitle.textContent = p.title;
    els.pzKicker.textContent = pz.knife ? 'EXTRA LOCK · KNIFE CABINET' : 'INTERLOCK ' + p.id + ' · SECURITY TERMINAL';
    els.pzZone.textContent = 'SECTOR ' + String(z + 1).padStart(2, '0') + ' · ' + SECTORS[z].name.toUpperCase();
    els.pzCount.textContent = pz.knife ? 'EXTRA PUZZLE' : 'LOCK ' + p.lock + ' / ' + PER_ZONE;
    els.pzPrompt.textContent = p.prompt;
    els.pzFeedback.textContent = ''; els.pzFeedback.className = '';
    els.pzHintText.textContent = '';
    clear(els.pzPips);
    if (pz.knife) {
      var kp = makeEl('i'); kp.classList.add('on'); els.pzPips.appendChild(kp);
    } else {
      for (i = 0; i < PER_ZONE; i++) {
        var term = world.terminals[i], pip = makeEl('i');
        if (term && term.done) pip.classList.add('on');
        if (term && term.index === p.index) pip.style.outline = '1px solid var(--amber-hot)';
        els.pzPips.appendChild(pip);
      }
    }
    els.pzSubmit.classList.remove('hidden');
    els.pzSubmit.textContent = 'Confirm';
    var auto = p.mode === 'choice' || p.mode === 'odd' || p.mode === 'simon' || p.mode === 'order' || p.mode === 'sort';
    if (auto) els.pzSubmit.classList.add('hidden');
    clear(els.pzStage);
    switch (p.mode) {
      case 'choice': buildChoice(pz); break;
      case 'odd': buildOdd(pz); break;
      case 'code': buildCode(pz); break;
      case 'input': buildInput(pz); break;
      case 'simon': buildSimon(pz); break;
      case 'toggles': buildToggles(pz); break;
      case 'dials': buildDials(pz); break;
      case 'tuner': buildTuner(pz); break;
      case 'order': buildOrder(pz); break;
      case 'sort': buildStow(pz); break;
      case 'rig': buildRig(pz); break;
      default: clear(els.pzStage); break;
    }
  }

  function buildChoice(pz) {
    var p = pz.p;
    if (p.seq) {
      var row = makeEl('div', 'seq-row');
      p.seq.forEach(function (n) { row.appendChild(makeEl('span', 'seq-chip', String(n))); });
      row.appendChild(makeEl('span', 'seq-chip', '?'));
      els.pzStage.appendChild(row);
    }
    if (p.grid) {
      var cols = p.cols || 4, g = makeEl('div', 'sym-grid');
      g.style.gridTemplateColumns = 'repeat(' + cols + ', auto)';
      p.grid.forEach(function (s) {
        if (s === '') g.appendChild(makeEl('span', 'sym-cell missing', '?'));
        else g.appendChild(makeEl('span', 'sym-cell', s));
      });
      els.pzStage.appendChild(g);
    }
    if (p.bits) {
      var bw = makeEl('div', 'seq-row');
      p.bits.forEach(function (b, i) {
        var c = makeEl('span', 'seq-chip', b ? '● ON' : '○ off');
        c.title = 'weight ' + Math.pow(2, 3 - i);
        if (b) c.style.color = 'var(--amber-hot)'; else c.style.color = '#4a4f4c';
        bw.appendChild(c);
      });
      els.pzStage.appendChild(bw);
    }
    if (p.wireColor) {
      var wr = makeEl('div', 'wire-row');
      wr.appendChild(makeEl('span', '', 'LIVE END'));
      var w = makeEl('span', 'wire'); w.style.background = p.wireColor; w.style.boxShadow = '0 0 12px ' + p.wireColor;
      wr.appendChild(w); wr.appendChild(makeEl('span', '', '→  ?'));
      els.pzStage.appendChild(wr);
    }
    var opts = makeEl('div', 'opt-grid four');
    p.options.forEach(function (o, i) {
      var label = typeof o === 'string' ? o : o.label, b = makeEl('button', 'opt'); b.type = 'button';
      if (o && o.color) {
        b.classList.add('color-btn');
        var dot = makeEl('span', 'color-dot'); dot.style.background = o.color;
        b.appendChild(dot); b.appendChild(document.createTextNode(label));
      } else b.textContent = label;
      b.addEventListener('click', function () {
        if (pz.answered || pz.value !== null) return;
        sound.select(); pz.value = i;
        Array.prototype.forEach.call(opts.children, function (c, k) { c.classList.toggle('sel', k === i); });
        submitAnswer();
      });
      opts.appendChild(b);
    });
    els.pzStage.appendChild(opts);
  }
  function buildOdd(pz) {
    var p = pz.p, g = makeEl('div', 'sym-grid');
    g.style.gridTemplateColumns = 'repeat(' + (p.cols || 4) + ', auto)';
    p.grid.forEach(function (s, i) {
      var b = makeEl('button', 'sym-cell', s); b.type = 'button';
      b.addEventListener('click', function () {
        if (pz.answered || pz.value !== null) return;
        sound.select(); pz.value = i; b.classList.add('sel'); submitAnswer();
      });
      g.appendChild(b);
    });
    els.pzStage.appendChild(g);
  }
  function buildCode(pz) {
    var p = pz.p, disp = makeEl('div', 'code-display', p.code.replace(/(.)/g, '$1 ').trim());
    els.pzStage.appendChild(disp);
    buildInput(pz, true);
    pzLater(pz, function () {
      disp.classList.add('blur');
      flashFeedback('Code hidden — enter it from memory.', false);
    }, p.time || 2200);
  }
  function buildInput(pz, numeric) {
    var p = pz.p, inp = makeEl('input', 'pz-input');
    inp.type = 'text'; inp.autocomplete = 'off'; inp.spellcheck = false;
    inp.placeholder = p.placeholder || (numeric ? '••••' : 'Type answer…');
    inp.maxLength = p.maxLength || 12;
    inp.setAttribute('aria-label', 'Answer');
    if (numeric) inp.inputMode = 'numeric';
    inp.addEventListener('input', function () { pz.input = inp.value; });
    inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); pz.input = inp.value; submitAnswer(); } });
    els.pzStage.appendChild(inp);
    pz.inputEl = inp;
    pzLater(pz, function () { try { inp.focus(); } catch (e) {} }, 30);
  }
  function buildSimon(pz) {
    var p = pz.p, grid = makeEl('div', 'opt-grid four');
    pz.simonBtns = [];
    p.buttons.forEach(function (bdef, i) {
      var b = makeEl('button', 'opt', bdef.label); b.type = 'button';
      b.style.minHeight = '62px'; b.style.fontSize = '24px';
      b.addEventListener('click', function () { if (pz.answered || pz.playIdx >= 0) return; simonPress(pz, i); });
      grid.appendChild(b); pz.simonBtns.push(b);
    });
    pz.simonNote = makeEl('p', 'mini-note', 'Watch the console…');
    els.pzStage.appendChild(grid); els.pzStage.appendChild(pz.simonNote);
    pz.playIdx = 0;
    pzLater(pz, function () { playSimon(pz); }, 550);
  }
  function playSimon(pz) {
    var p = pz.p, i = 0;
    pz.simon = []; pz.playIdx = 0; pz.simonNote.textContent = 'Watch…';
    function step() {
      if (i >= p.answer.length) { pz.playIdx = -1; pz.simonNote.textContent = 'Now repeat it on the buttons.'; return; }
      var bi = p.answer[i], b = pz.simonBtns[bi], hex = p.buttons[bi].hex;
      b.style.background = hex; b.style.borderColor = hex; b.style.color = '#0a0a0a';
      sound.tone('sine', 300 + bi * 110, p.playbackMs * 0.0007, 0.07);
      pzLater(pz, function () { b.style.background = ''; b.style.borderColor = ''; b.style.color = ''; }, p.playbackMs * 0.6);
      i++; pzLater(pz, step, p.playbackMs);
    }
    pzLater(pz, step, 350);
  }
  function simonPress(pz, i) {
    var b = pz.simonBtns[i], hex = pz.p.buttons[i].hex;
    b.style.background = hex; b.style.borderColor = hex; b.style.color = '#0a0a0a';
    pzLater(pz, function () { b.style.background = ''; b.style.borderColor = ''; b.style.color = ''; }, 160);
    sound.tone('sine', 300 + i * 110, 0.2, 0.09);
    pz.simon.push(i);
    if (pz.simon.length === pz.p.answer.length) submitAnswer();
  }
  function buildToggles(pz) {
    var p = pz.p, tr = makeEl('div', 'target-row');
    tr.appendChild(makeEl('span', '', 'TARGET'));
    p.target.forEach(function (v) { var d = makeEl('i'); if (v) d.classList.add('on'); tr.appendChild(d); });
    els.pzStage.appendChild(tr);
    var row = makeEl('div', 'toggle-row');
    p.start.forEach(function (v, i) {
      var u = makeEl('div', 'toggle-unit'), b = makeEl('button'); b.type = 'button';
      b.setAttribute('aria-label', 'Breaker ' + (i + 1)); if (v) b.classList.add('on');
      b.addEventListener('click', function () {
        if (pz.answered) return;
        pz.toggles[i] = !pz.toggles[i]; b.classList.toggle('on', pz.toggles[i]); sound.click();
      });
      u.appendChild(b); u.appendChild(makeEl('span', '', String(i + 1))); row.appendChild(u);
    });
    els.pzStage.appendChild(row);
    els.pzStage.appendChild(makeEl('p', 'mini-note', 'Lit lamp = breaker DOWN. Match the target row, then Confirm.'));
  }
  function buildDials(pz) {
    var p = pz.p, grid = makeEl('div', 'dial-grid');
    pz.dials.forEach(function (v, i) {
      var d = makeEl('div', 'dial'), val = makeEl('strong', '', String(v));
      var ctl = makeEl('div'), minus = makeEl('button', '', '−'), plus = makeEl('button', '', '+');
      minus.type = plus.type = 'button';
      function set(nv) { nv = Math.max(p.min, Math.min(p.max, nv)); pz.dials[i] = nv; val.textContent = String(nv); sound.click(); }
      minus.addEventListener('click', function () { if (!pz.answered) set(pz.dials[i] - 1); });
      plus.addEventListener('click', function () { if (!pz.answered) set(pz.dials[i] + 1); });
      ctl.appendChild(minus); ctl.appendChild(plus);
      d.appendChild(makeEl('small', '', 'VALVE ' + (p.labels ? p.labels[i] : i + 1)));
      d.appendChild(val); d.appendChild(ctl); grid.appendChild(d);
    });
    els.pzStage.appendChild(grid);
    els.pzStage.appendChild(makeEl('p', 'mini-note', 'Stamped pressures: ' + p.target.join(' · ')));
  }
  function buildTuner(pz) {
    var p = pz.p, wrap = makeEl('div', 'tune-wrap'), wave = makeEl('div', 'tune-wave'), bars = [], i;
    for (i = 0; i < 28; i++) { var bar = makeEl('i'); wave.appendChild(bar); bars.push(bar); }
    var range = makeEl('input'); range.type = 'range'; range.min = p.min; range.max = p.max; range.step = 1; range.value = pz.tuner;
    range.setAttribute('aria-label', 'Tuning dial');
    var ro = makeEl('div', 'tune-readout'), l = makeEl('span', '', '0'), mid = makeEl('span', '', 'TUNE UNTIL THE WAVE LOCKS'), r = makeEl('span', '', '100');
    ro.appendChild(l); ro.appendChild(mid); ro.appendChild(r);
    function draw() {
      var off = Math.abs(pz.tuner - p.target), noise = clamp(off / 32, 0, 1), clean = off <= p.tolerance + 1, h;
      for (var k = 0; k < bars.length; k++) {
        var b = bars[k];
        if (clean) { h = 28 + 70 * Math.abs(Math.sin(k * 0.72)); b.classList.add('ok'); }
        else { h = 12 + noise * 78 * Math.random() + (Math.random() < 0.35 ? 0 : 12 * Math.sin(k * (1.1 + noise * 2.4))); b.classList.remove('ok'); }
        b.style.height = clamp(h, 8, 100) + '%';
      }
      l.textContent = String(pz.tuner);
    }
    range.addEventListener('input', function () { pz.tuner = Number(range.value); draw(); });
    pz.extraDraw = draw;
    wrap.appendChild(wave); wrap.appendChild(range); wrap.appendChild(ro);
    els.pzStage.appendChild(wrap);
    draw();
  }
  function buildOrder(pz) {
    var p = pz.p, row = makeEl('div', 'seq-row');
    pz.orderBtns = [];
    p.items.forEach(function (it) {
      var b = makeEl('button', 'seq-chip', it); b.type = 'button';
      b.addEventListener('click', function () {
        if (pz.answered || b.classList.contains('done')) return;
        sound.select(); pz.order.push(it); b.classList.add('done');
        if (pz.orderNote) pz.orderNote.textContent = 'Order: ' + pz.order.join('  →  ') + (pz.order.length < p.answer.length ? '  →  ?' : '');
        if (pz.order.length === p.answer.length) submitAnswer();
      });
      row.appendChild(b); pz.orderBtns.push(b);
    });
    pz.orderNote = makeEl('p', 'mini-note', 'Click the valves in ascending pressure order.   →  ?');
    els.pzStage.appendChild(row); els.pzStage.appendChild(pz.orderNote);
  }

  // Pick a loose part up off the tray and drop it into a bin; a wrong bin spits it back.
  function buildStow(pz) {
    var p = pz.p;
    pz.sorted = p.items.map(function () { return null; });
    pz.held = null; pz.itemEls = []; pz.binEls = [];
    var bins = makeEl('div', 'stow-bins'), tray = makeEl('div', 'stow-tray');
    p.bins.forEach(function (b, bi) {
      var el = makeEl('button', 'stow-bin'); el.type = 'button';
      var cap = makeEl('span', 'stow-cap', b.label); cap.style.borderBottomColor = b.color || 'rgba(255,255,255,.2)';
      var slot = makeEl('div', 'stow-inside');
      el.appendChild(cap); el.appendChild(slot);
      el.addEventListener('click', function () {
        if (pz.answered) return;
        if (pz.held == null) { flashFeedback('Pick a part up from the tray first.', true); return; }
        var i = pz.held;
        if (p.answer[i] !== bi) { onWrong(pz); return; }
        pz.sorted[i] = bi; pz.held = null;
        pz.itemEls[i].classList.remove('held'); pz.itemEls[i].classList.add('placed');
        slot.appendChild(pz.itemEls[i]); sound.select();
        for (var k = 0; k < pz.sorted.length; k++) if (pz.sorted[k] == null) return;
        submitAnswer();
      });
      bins.appendChild(el); pz.binEls.push(el);
    });
    p.items.forEach(function (it, i) {
      var el = makeEl('button', 'stow-item'); el.type = 'button';
      if (it.color) { var dot = makeEl('i', 'stow-dot'); dot.style.background = it.color; el.appendChild(dot); }
      el.appendChild(document.createTextNode(it.label));
      el.addEventListener('click', function () {
        if (pz.answered || pz.sorted[i] != null) return;
        if (pz.held === i) { pz.held = null; el.classList.remove('held'); return; }
        if (pz.held != null && pz.itemEls[pz.held]) pz.itemEls[pz.held].classList.remove('held');
        pz.held = i; el.classList.add('held'); sound.click();
      });
      tray.appendChild(el); pz.itemEls.push(el);
    });
    els.pzStage.appendChild(bins); els.pzStage.appendChild(tray);
    els.pzStage.appendChild(makeEl('p', 'mini-note', 'Click a part to pick it up, then click a bin to drop it in.'));
  }

  // Hook a post to a crate, stretch the rope, reel the crate one cell toward the post.
  function buildRig(pz) {
    var p = pz.p;
    pz.rigCrates = p.crates.map(function (c) { return { r: c.r, c: c.c }; });
    pz.rigHome = p.crates.map(function (c) { return { r: c.r, c: c.c }; });
    pz.rigAnchor = null; pz.rigAnchorEls = []; pz.rigCrateEls = []; pz.rigCells = [];
    var grid = makeEl('div', 'rig-grid');
    grid.style.gridTemplateColumns = 'repeat(' + p.cols + ', 1fr)';
    function cellAt(r, c) { return pz.rigCells[r * p.cols + c]; }
    function sync() {
      pz.rigCrates.forEach(function (c, ci) {
        var cell = cellAt(c.r, c.c);
        if (pz.rigCrateEls[ci].parentNode !== cell) cell.appendChild(pz.rigCrateEls[ci]);
      });
      p.targets.forEach(function (t) {
        var cell = cellAt(t.r, t.c), on = pz.rigCrates.some(function (c) { return c.r === t.r && c.c === t.c; });
        cell.classList.toggle('on', on);
      });
      pz.rigAnchorEls.forEach(function (e) { e.classList.remove('sel'); });
      pz.rigRope.style.display = 'none';
    }
    function drawRope(ai, ci) {
      var a = p.anchors[ai], k = pz.rigCrates[ci], rope = pz.rigRope;
      var x1 = (a.c + 0.5) * 100 / p.cols, y1 = (a.r + 0.5) * 100 / p.rows;
      var dx = (k.c - a.c) * 100 / p.cols, dy = (k.r - a.r) * 100 / p.rows;
      rope.style.display = 'block'; rope.style.left = x1 + '%'; rope.style.top = y1 + '%';
      rope.style.width = Math.sqrt(dx * dx + dy * dy) + '%';
      rope.style.transform = 'rotate(' + (Math.atan2(dy, dx) * 180 / Math.PI) + 'deg)';
    }
    pz.rigReset = function () {
      pz.rigCrates = pz.rigHome.map(function (c) { return { r: c.r, c: c.c }; });
      pz.rigAnchor = null; sync();
    };
    for (var r = 0; r < p.rows; r++) for (var c = 0; c < p.cols; c++) {
      var cell = makeEl('div', 'rig-cell'); pz.rigCells.push(cell); grid.appendChild(cell);
    }
    p.walls.forEach(function (w) { cellAt(w.r, w.c).classList.add('rig-wall'); });
    p.targets.forEach(function (t) {
      var cell = cellAt(t.r, t.c); cell.classList.add('rig-target');
      cell.appendChild(makeEl('span', 'rig-plate', 'PLATE'));
    });
    pz.rigRope = makeEl('div', 'rig-rope'); pz.rigRope.style.display = 'none'; grid.appendChild(pz.rigRope);
    p.anchors.forEach(function (a, ai) {
      var cell = cellAt(a.r, a.c), btn = makeEl('button', 'rig-anchor', '⚙'); btn.type = 'button';
      cell.classList.add('rig-mount'); cell.appendChild(btn);
      btn.addEventListener('click', function () {
        if (pz.answered) return;
        pz.rigAnchor = pz.rigAnchor === ai ? null : ai;
        sync();
        if (pz.rigAnchor === ai) btn.classList.add('sel');
        sound.click();
      });
      pz.rigAnchorEls.push(btn);
    });
    p.crates.forEach(function (c0, ci) {
      var el = makeEl('button', 'rig-crate', String.fromCharCode(65 + ci)); el.type = 'button';
      el.addEventListener('click', function () {
        if (pz.answered) return;
        if (pz.rigAnchor == null) { flashFeedback('Pick a winch post first — the rope has to hook somewhere.', true); return; }
        var next = PZ.rigMove(p, pz.rigCrates, pz.rigAnchor, ci);
        if (!next) { sound.error(); flashFeedback('No straight pull from that post to crate ' + el.textContent + ' — line them up in one row or column.', true); return; }
        pz.rigCrates = next; sound.clank(0, 0.3); sync();
        pz.rigAnchorEls[pz.rigAnchor].classList.add('sel');
        drawRope(pz.rigAnchor, ci);
        if (PZ.rigSolved(p, pz.rigCrates)) flashFeedback('ALL PLATES LOADED — confirm the haul.', false);
      });
      pz.rigCrateEls.push(el);
    });
    sync();
    els.pzStage.appendChild(grid);
    els.pzStage.appendChild(makeEl('p', 'mini-note', 'Click a post, then a crate, to haul it one step straight toward the post. Crates A and B are interchangeable.'));
  }

  function submitAnswer() {
    var pz = G.puz; if (!pz || pz.answered) return;
    var p = pz.p, val;
    switch (p.mode) {
      case 'choice': case 'odd': val = pz.value; break;
      case 'input': case 'code': if (pz.inputEl) pz.input = pz.inputEl.value; val = pz.input; break;
      case 'simon': val = pz.simon.slice(); break;
      case 'toggles': val = pz.toggles.slice(); break;
      case 'dials': val = pz.dials.slice(); break;
      case 'tuner': val = pz.tuner; break;
      case 'order': val = pz.order.slice(); break;
      case 'sort':
        val = pz.sorted && pz.sorted.every(function (v) { return v != null; }) ? pz.sorted.slice() : null; break;
      case 'rig':
        val = pz.rigCrates ? pz.rigCrates.map(function (c) { return { r: c.r, c: c.c }; }) : null; break;
      default: val = null;
    }
    if (val === null || val === undefined || val === '') { flashFeedback('Enter an answer first.', true); return; }
    if (PZ.check(p, val)) onSolved(pz); else onWrong(pz);
  }
  function onWrong(pz) {
    var p = pz.p;
    sound.error(); G.wrong++; writeSave(); shakePanel();
    flashFeedback(
      p.mode === 'simon' ? 'WRONG SEQUENCE — watch it again.'
        : p.mode === 'order' ? 'WRONG ORDER — valves reset.'
          : p.mode === 'sort' ? 'REJECTED — that bin spits it back out.'
            : p.mode === 'rig' ? 'REJECTED — the winches slip and every crate rolls back.'
              : 'REJECTED. Try again.', true);
    switch (p.mode) {
      case 'sort':
        pz.held = null;
        if (pz.itemEls) pz.itemEls.forEach(function (e) { e.classList.remove('held'); });
        break;
      case 'rig':
        if (pz.rigReset) pz.rigReset(); break;
      case 'choice':
        var sel = els.pzStage.querySelector('.opt.sel'); if (sel) sel.classList.remove('sel');
        pz.value = null; break;
      case 'odd':
        var s2 = els.pzStage.querySelector('.sym-cell.sel'); if (s2) s2.classList.remove('sel');
        pz.value = null; break;
      case 'input': case 'code':
        if (pz.inputEl) { pz.inputEl.value = ''; pz.inputEl.focus(); } pz.input = ''; break;
      case 'simon':
        pz.simon = []; pz.playIdx = 0;
        pzLater(pz, function () { playSimon(pz); }, 650); break;
      case 'order':
        pz.order = [];
        if (pz.orderBtns) pz.orderBtns.forEach(function (b) { b.classList.remove('done'); });
        if (pz.orderNote) pz.orderNote.textContent = 'Click the valves in ascending pressure order.   →  ?';
        break;
      default: break;
    }
  }
  function onSolved(pz) {
    var p = pz.p, term = pz.term;
    if (pz.knife) {
      pz.answered = true;
      sound.solve(); flashFeedback('ACCEPTED — KNIFE CASE UNLOCKED', false);
      if (world.knife) world.knife.open = true;
      G.knifeSolved = true;
      updateHUD(); writeSave();
      els.pzSubmit.classList.add('hidden');
      pzLater(pz, function () {
        exitPuzzle(false);
        G.state = 'playing'; G.wantLock = true; show(els.clickToPlay, false);
        requestLock(); updateLockOverlay(); updateInteract();
        say('The knife case clicks open — press E to take the knife.', 3000);
      }, 520);
      return;
    }
    pz.answered = true;
    sound.solve(); flashFeedback('ACCEPTED — INTERLOCK BYPASSED', false);
    var sel = els.pzStage.querySelector('.opt.sel'); if (sel) sel.classList.add('good');
    var inps = els.pzStage.querySelector('.pz-input'); if (inps) inps.style.borderColor = 'var(--green)';
    term.done = true; G.done[p.index] = true; G.solved++;
    updateHUD(); writeSave();
    clear(els.pzPips);
    for (var i = 0; i < PER_ZONE; i++) {
      var t = world.terminals[i], pip = makeEl('i'); if (t && t.done) pip.classList.add('on'); els.pzPips.appendChild(pip);
    }
    els.pzSubmit.classList.add('hidden');
    pzLater(pz, function () {
      exitPuzzle(false);
      G.state = 'playing'; G.wantLock = true; show(els.clickToPlay, false);
      requestLock(); updateLockOverlay();
      zoneAfterInterlock(term);
    }, 520);
  }

  // ---- Rendering -------------------------------------------------------------
  var MPOOL = (window.World && window.World.POOL) || { FUR: 13, TEETH: 14, HAIR: 15 };
  function shade(c, k) { return [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)]; }
  // Small throwable tools: a few tinted boxes each, glinting slightly so they read in the dark.
  function drawTool(dyn, kind, x, y, z, yaw, c, em, pitch) {
    var cs = Math.cos(yaw), sn = Math.sin(yaw), hi = shade(c, 1.2);
    function box(ox, oy, oz, sx, sy, sz, tint) {
      dyn.push({ pool: 0, x: x + cs * ox + sn * oz, y: y + oy, z: z - sn * ox + cs * oz, yaw: yaw, pitch: pitch || 0, sx: sx, sy: sy, sz: sz, tint: tint || c, emissive: em == null ? 0.3 : em });
    }
    if (kind === 'wrench') { box(0, 0.02, 0, 0.36, 0.035, 0.05); box(0.19, 0.02, 0, 0.1, 0.04, 0.14, hi); box(-0.2, 0.02, 0, 0.06, 0.04, 0.1, hi); }
    else if (kind === 'bottle') { box(0, 0.045, 0, 0.25, 0.085, 0.085); box(0.16, 0.045, 0, 0.1, 0.04, 0.04, hi); }
    else if (kind === 'brick') { box(0, 0.05, 0, 0.23, 0.095, 0.11); }
    else if (kind === 'knife') {
      box(0.08, 0.045, 0, 0.42, 0.022, 0.085, hi);        // long steel blade
      box(0.23, 0.045, 0, 0.08, 0.026, 0.055, [0.96, 0.98, 1.0]); // bright tip section
      box(0.07, 0.05, 0, 0.12, 0.012, 0.09, [0.48, 0.025, 0.02]); // blood along the blade
      box(-0.15, 0.045, 0, 0.03, 0.035, 0.17, [0.32, 0.32, 0.34]); // crossguard
      box(-0.23, 0.045, 0, 0.16, 0.065, 0.065, [0.24, 0.08, 0.05]); // dark wrapped handle
      box(-0.24, 0.045, 0, 0.08, 0.07, 0.07, [0.42, 0.035, 0.025]); // bloodied grip
    }
    else { box(0, 0.035, 0, 0.12, 0.07, 0.07, hi); box(-0.12, 0.035, 0, 0.14, 0.04, 0.04); }
  }

  // ---- First-person hands (viewmodel) ----------------------------------------------
  // Geometry is laid out in camera space: rr = right, uu = up, ff = forward in metres from the eye.
  var HAND_ANIM = { pick: 0.5, throw: 0.42 };
  // The "skin" palette of the hands is a worn steel shell: plated palm, hinged fingers, a chrome
  // forearm piston — all still soaked in blood and shaking with fear.
  var SKIN = [0.60, 0.64, 0.68], SKIN_D = [0.30, 0.34, 0.40], SLEEVE = [0.23, 0.27, 0.34], CUFF = [0.15, 0.18, 0.24];
  var BLOOD = [0.46, 0.035, 0.03], BLOOD_D = [0.24, 0.02, 0.02];
  var CHROME = [0.84, 0.87, 0.90], JOINT = [0.10, 0.11, 0.13], LED_R = [1.0, 0.18, 0.10], RUST = [0.36, 0.22, 0.12];
  function updateHands(dt) {
    var a = G.hands.anim;
    if (!a) return;
    a.t += dt;
    if (a.type === 'grab' && !a.grabbed && a.t >= a.dur * 0.5) { a.grabbed = true; completeGrab(a); }
    if (a.t >= a.dur) G.hands.anim = null;
  }
  function n3(a, b, c) { var l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l]; }
  function ease(p) { p = clamp(p, 0, 1); return p * p * (3 - 2 * p); }
  function buildHandsDyn(p, dyn, ex, ey, ez, yaw, pitch, t) {
    if (G.hide.on || !(G.state === 'playing' || G.state === 'puzzle' || G.state === 'paused')) return;
    var sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
    var fx = sy * cp, fy = sp, fz = cy * cp, rx = -cy, rz = sy, ux = -sy * sp, uy = cp, uz = -cy * sp;
    function cam(rr, uu, ff) { return [ex + rx * rr + ux * uu + fx * ff, ey + uy * uu + fy * ff, ez + rz * rr + uz * uu + fz * ff]; }
    // Terror: the closer the stalker and the heavier the threat, the more your hands shake.
    var md = G.mon ? Math.hypot(G.mon.x - p.x, G.mon.z - p.z) : 99;
    var fear = clamp(0.22 + (G.threat || 0) * 0.7 + clamp(1 - md / 9, 0, 1) * 0.6, 0, 1);
    var tr = 0.0012 + fear * 0.0034;
    var jx = (Math.sin(t * 29.3) * 0.6 + Math.sin(t * 47.1 + 1.7) * 0.4) * tr;
    var jy = (Math.sin(t * 33.7 + 0.9) * 0.6 + Math.sin(t * 41.3) * 0.4) * tr + Math.sin(t * 2.1) * 0.0016 * fear;
    // A box whose long (y) axis points along the camera-space direction d, centred at camera-space (rr, uu, ff).
    function box(rr, uu, ff, d, len, tx, tz, tint, em) {
      var wx = rx * d[0] + ux * d[1] + fx * d[2], wy = uy * d[1] + fy * d[2], wz = rz * d[0] + uz * d[1] + fz * d[2];
      var pos = cam(rr, uu, ff);
      dyn.push({ pool: 0, vm: 1, x: pos[0], y: pos[1], z: pos[2], yaw: Math.atan2(wx, wz), pitch: Math.atan2(Math.hypot(wx, wz), wy),
        sx: tx, sy: len, sz: tz, tint: tint, emissive: em });
    }
    var a = G.hands.anim, k = a ? clamp(a.t / a.dur, 0, 1) : -1;
    var carried = p.carried;
    var holdR = carried.length ? carried[carried.length - 1] : null, showR = !!holdR;
    var holdL = carried.length >= 2 ? carried[carried.length - 2] : null;
    if (a && a.type === 'throw') { if (k < 0.3) { holdR = a.kind; showR = true; } else if (k < 0.8) showR = false; }
    else if (a && a.type === 'pick' && k < 0.5) { showR = false; holdR = null; }
    else if (a && a.type === 'grab' && k < 0.5) { showR = false; holdR = null; holdL = null; }

    var moving = p.moving && !p.sprinting ? 1 : (p.sprinting ? 1.55 : 0);
    var bo = Math.sin(p.bob * 2) * 0.011 * moving, sw = Math.sin(p.bob) * 0.024 * moving;
    var baseR = 0.34 + jx, baseU = -0.33 + Math.sin(t * 1.6) * 0.007 + jy - (p.crouch ? 0.05 : 0) - Math.abs(Math.sin(p.bob)) * 0.016 * moving;
    var baseF = 0.50 + (p.sprinting && p.moving ? 0.05 : 0) - (p.crouch ? 0.04 : 0);

    function hand(sgn, wr, wu, wf, curl, holdKind) {
      curl = clamp(curl + fear * 0.14, 0, 1);
      var hd = n3(-sgn * 0.28, 0.42, 0.86), wrist = [sgn * wr, wu, wf];
      var kn = [wrist[0] + hd[0] * 0.11, wrist[1] + hd[1] * 0.11, wrist[2] + hd[2] * 0.11];
      var el = [sgn * (wr + 0.17), wu - 0.34, wf - 0.34], fd = n3(wrist[0] - el[0], wrist[1] - el[1], wrist[2] - el[2]);
      var fl = Math.hypot(wrist[0] - el[0], wrist[1] - el[1], wrist[2] - el[2]);
      var mid = [(el[0] + wrist[0]) * 0.5, (el[1] + wrist[1]) * 0.5, (el[2] + wrist[2]) * 0.5];
      box(mid[0], mid[1], mid[2], fd, fl, 0.105, 0.105, SLEEVE, 0.06);
      // Dried streak soaking back up the sleeve from the wrist.
      box(mid[0] - fd[0] * 0.02, mid[1] - fd[1] * 0.02, mid[2] - fd[2] * 0.02, fd, fl * 0.34, 0.109, 0.109, BLOOD_D, 0.04);
      // The sleeve is split along the forearm: a chrome hydraulic piston and a slack cable run up it.
      box(el[0] + fd[0] * fl * 0.44, el[1] + fd[1] * fl * 0.44 + 0.058, el[2] + fd[2] * fl * 0.44 + 0.012, fd, fl * 0.60, 0.017, 0.017, CHROME, 0.30);
      box(el[0] + fd[0] * fl * 0.34, el[1] + fd[1] * fl * 0.34 + 0.058, el[2] + fd[2] * fl * 0.34 + 0.012, fd, fl * 0.14, 0.027, 0.027, RUST, 0.05);
      box(el[0] + fd[0] * fl * 0.30, el[1] + fd[1] * fl * 0.30 - 0.060, el[2] + fd[2] * fl * 0.30 - 0.014, fd, fl * 0.52, 0.013, 0.013, JOINT, 0.04);
      // Blood weeping down from the wrist servo over the chrome.
      box(el[0] + fd[0] * fl * 0.58, el[1] + fd[1] * fl * 0.58 + 0.060, el[2] + fd[2] * fl * 0.58 + 0.012, fd, fl * 0.16, 0.019, 0.019, BLOOD, 0.05);
      // Cuff, steel wrist ring and the soaked torn edge of the sleeve.
      box(wrist[0] - fd[0] * 0.05, wrist[1] - fd[1] * 0.05, wrist[2] - fd[2] * 0.05, fd, 0.075, 0.125, 0.125, CUFF, 0.06);
      box(wrist[0] - fd[0] * 0.092, wrist[1] - fd[1] * 0.092, wrist[2] - fd[2] * 0.092, fd, 0.022, 0.134, 0.134, CHROME, 0.22);
      box(wrist[0] - fd[0] * 0.075, wrist[1] - fd[1] * 0.075, wrist[2] - fd[2] * 0.075, fd, 0.052, 0.132, 0.132, BLOOD_D, 0.05);
      // Steel back plate of the hand, hung on a dark hinge bar at the wrist, with a wet smear over it.
      var ak = n3(hd[2], 0, -hd[0]);
      box(wrist[0] + fd[0] * 0.022, wrist[1] + fd[1] * 0.022, wrist[2] + fd[2] * 0.022, ak, 0.118, 0.030, 0.036, JOINT, 0.05);
      box((wrist[0] + kn[0]) * 0.5, (wrist[1] + kn[1]) * 0.5, (wrist[2] + kn[2]) * 0.5, hd, 0.13, 0.092, 0.078, SKIN, 0.08);
      // Wet smear wrapped across the back of the hand.
      box((wrist[0] + kn[0]) * 0.5 - hd[0] * 0.02, (wrist[1] + kn[1]) * 0.5 - hd[1] * 0.02, (wrist[2] + kn[2]) * 0.5 - hd[2] * 0.02, hd, 0.075, 0.095, 0.081, BLOOD, 0.06);
      // A status lamp stuttering red on the back of the hand, and a rivet beside it.
      box((wrist[0] + kn[0]) * 0.5 - hd[0] * 0.046 + ak[0] * 0.028, (wrist[1] + kn[1]) * 0.5 - hd[1] * 0.046 + ak[1] * 0.028, (wrist[2] + kn[2]) * 0.5 - hd[2] * 0.046 + ak[2] * 0.028, hd, 0.028, 0.019, 0.019, LED_R, Math.max(0.25, 0.55 + 0.45 * Math.sin(t * 7.3 + sgn * 2)));
      box((wrist[0] + kn[0]) * 0.5 - hd[0] * 0.042 - ak[0] * 0.030, (wrist[1] + kn[1]) * 0.5 - hd[1] * 0.042 - ak[1] * 0.030, (wrist[2] + kn[2]) * 0.5 - hd[2] * 0.042 - ak[2] * 0.030, hd, 0.014, 0.020, 0.020, CHROME, 0.25);
      // Knuckle shaft the fingers hinge on.
      box(kn[0], kn[1], kn[2], ak, 0.116, 0.030, 0.032, JOINT, 0.05);
      // finger row runs across the hand: index on the thumb side
      var od = n3(-sgn * 0.22, 0.34, 0.92), cd = n3(-sgn * 0.15, -0.55, 0.45);
      for (var i = 0; i < 4; i++) {
        var off = (i - 1.5) * 0.026 * sgn, ci = clamp(curl + (i === 1 ? -0.06 : (i === 3 ? 0.08 : 0)), 0, 1);
        var rt = [kn[0] + ak[0] * off, kn[1] + ak[1] * off, kn[2] + ak[2] * off];
        var dir = n3(od[0] + (cd[0] - od[0]) * ci, od[1] + (cd[1] - od[1]) * ci, od[2] + (cd[2] - od[2]) * ci);
        var fl2 = [0.088, 0.098, 0.092, 0.078][i];
        // Two steel segments with an exposed dark hinge between them, clamped at the root by a
        // dark knuckle collar that is cracked and bleeding on two fingers.
        box(rt[0] + dir[0] * fl2 * 0.29, rt[1] + dir[1] * fl2 * 0.29, rt[2] + dir[2] * fl2 * 0.29, dir, fl2 * 0.58, 0.024, 0.027, i === 3 ? SKIN_D : SKIN, 0.08);
        box(rt[0] + dir[0] * fl2 * 0.65, rt[1] + dir[1] * fl2 * 0.65, rt[2] + dir[2] * fl2 * 0.65, dir, fl2 * 0.16, 0.020, 0.022, JOINT, 0.05);
        box(rt[0] + dir[0] * fl2 * 0.86, rt[1] + dir[1] * fl2 * 0.86, rt[2] + dir[2] * fl2 * 0.86, dir, fl2 * 0.32, 0.022, 0.025, i === 3 ? SKIN_D : SKIN, 0.08);
        if (i === 1 || i === 3) box(rt[0] + dir[0] * fl2 * 0.98, rt[1] + dir[1] * fl2 * 0.98, rt[2] + dir[2] * fl2 * 0.98, dir, 0.03, 0.024, 0.027, BLOOD, 0.05);
        box(rt[0] + dir[0] * 0.012, rt[1] + dir[1] * 0.012, rt[2] + dir[2] * 0.012, hd, 0.034, 0.026, 0.028, i === 0 || i === 2 ? BLOOD_D : SKIN_D, 0.08);
      }
      // thumb: springs off the inner side of the palm and closes over whatever the fingers are gripping
      var toff = -sgn * 0.055;
      var tr = [wrist[0] + hd[0] * 0.03 + ak[0] * toff, wrist[1] + hd[1] * 0.03 + ak[1] * toff, wrist[2] + hd[2] * 0.03 + ak[2] * toff];
      var td = n3(-sgn * (0.72 - 0.22 * curl), 0.3 - 0.36 * curl, 0.55 + 0.22 * curl);
      box(tr[0] + td[0] * 0.020, tr[1] + td[1] * 0.020, tr[2] + td[2] * 0.020, td, 0.026, 0.034, 0.036, JOINT, 0.05);
      box(tr[0] + td[0] * 0.036, tr[1] + td[1] * 0.036, tr[2] + td[2] * 0.036, td, 0.072, 0.028, 0.031, SKIN, 0.08);
      box(tr[0] + td[0] * 0.072, tr[1] + td[1] * 0.072, tr[2] + td[2] * 0.072, td, 0.03, 0.030, 0.033, BLOOD, 0.05);
      if (holdKind) {
        var hx = kn[0] + hd[0] * 0.02, hy = kn[1] + hd[1] * 0.02 - 0.005, hz = kn[2] + hd[2] * 0.02, wp = cam(hx, hy, hz);
        var dx = -cy * sgn * 0.8 + sy * 0.6, dz = sy * sgn * 0.8 + cy * 0.6, n0 = dyn.length;
        drawTool(dyn, holdKind, wp[0], wp[1], wp[2], Math.atan2(-dz, dx), TOOLS[holdKind].c, 0.3, -pitch + 0.08);
        for (var q = n0; q < dyn.length; q++) dyn[q].vm = 1;
      }
    }
    // Hauling a power cell: both hands are clamped around its casing in front of you.
    // (Not during the first half of a grab: the reaching arm is still on its way to the cell on the floor.)
    if (G.carryCell && !(a && a.type === 'grab' && !a.grabbed)) {
      var ck = G.carryCell.kind, cR = 0.02 + jx * 1.6, cU = -0.26 + bo * 0.7 + jy * 1.6 - (p.crouch ? 0.04 : 0), cF = 0.54;
      var ccol = cellTint(ck), ce = 0.8 + 0.12 * Math.sin(t * 5);
      box(cR, cU, cF, [0, 1, 0], 0.34, 0.24, 0.20, [0.19, 0.21, 0.24], 0.05);
      box(cR, cU, cF - 0.098, [0, 1, 0], 0.13, 0.25, 0.03, ccol, ce);
      box(cR, cU + 0.155, cF, [0, 1, 0], 0.055, 0.27, 0.22, [0.34, 0.36, 0.38], 0.05);
      box(cR, cU - 0.155, cF, [0, 1, 0], 0.055, 0.27, 0.22, [0.34, 0.36, 0.38], 0.05);
      hand(-1, cR - 0.16, cU - 0.02 + bo * 0.6 - sw, cF - 0.03, 0.74, null);
      hand(1, cR + 0.16, cU - 0.02 + bo * 0.6 + sw, cF - 0.03, 0.74, null);
      return;
    }
    // left hand: relaxed, or carrying the spare tool
    hand(-1, baseR + 0.01, baseU + bo - sw, baseF - 0.01, holdL ? 0.86 : 0.42, holdL);
    // right hand: idle, carrying, or driven by the pick / throw animation
    var rR = baseR, rU = baseU + bo + sw, rF = baseF, rC = holdR || showR ? 0.86 : 0.42;
    if (a && a.type === 'grab') {
      // Stretch-grab: the arm shoots out toward the item on the floor, fingers clamp shut, then snaps back
      // with the item in hand. The sleeve and forearm simply lengthen to bridge the gap.
      var reach = k < 0.5 ? ease(k / 0.5) : 1 - ease((k - 0.5) / 0.5);
      var gdx = a.wx - ex, gdy = a.wy - ey, gdz = a.wz - ez;
      var tR = rx * gdx + rz * gdz, tU = ux * gdx + uy * gdy + uz * gdz, tF = fx * gdx + fy * gdy + fz * gdz;
      rR = baseR + (clamp(tR, -1.6, 1.6) - baseR) * reach;
      rU = baseU + (clamp(tU, -1.25, 1.0) - baseU) * reach;
      rF = baseF + (Math.max(0.32, tF) - baseF) * reach;
      rC = k < 0.4 ? 0.42 - 0.34 * ease(k / 0.4) : (k < 0.56 ? 0.08 + 0.86 * ease((k - 0.4) / 0.16) : 0.94);
    } else if (a && a.type === 'pick') {
      var w = k < 0.4 ? ease(k / 0.4) : (k < 0.62 ? 1 : 1 - ease((k - 0.62) / 0.38));
      rR = baseR - 0.08 * w; rU = baseU - 0.21 * w; rF = baseF + 0.30 * w;
      rC = k < 0.4 ? 0.42 + (0.08 - 0.42) * ease(k / 0.4) : (k < 0.62 ? 0.08 + 0.84 * ease((k - 0.4) / 0.22) : 0.92 + (0.42 - 0.92) * ease((k - 0.62) / 0.38));
    } else if (a && a.type === 'throw') {
      if (k < 0.24) { var e1 = ease(k / 0.24); rF = baseF - 0.22 * e1; rU = baseU + 0.16 * e1; rR = baseR + 0.06 * e1; rC = 0.42 + 0.5 * e1; }
      else if (k < 0.46) { var e2 = ease((k - 0.24) / 0.22); rF = baseF - 0.22 + 0.70 * e2; rU = baseU + 0.16 - 0.44 * e2; rR = baseR + 0.06 - 0.12 * e2; rC = 0.92 - 0.9 * e2; }
      else { var e3 = ease((k - 0.46) / 0.54); rF = baseF + 0.48 - 0.48 * e3; rU = baseU - 0.28 + 0.28 * e3; rR = baseR - 0.06 + 0.06 * e3; rC = 0.02 + 0.4 * e3; }
    }
    hand(1, rR, rU, rF, rC, showR ? holdR : null);
  }

  function buildMonsterDyn(m, dyn) {
    var look = m.look, fur = look.fur, suit = look.suit, eye = look.eye;
    var FURP = MPOOL.FUR, TEETHP = MPOOL.TEETH, HAIRP = MPOOL.HAIR;
    var S = look.scale || 1;
    var yaw = m.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx;
    var dazed = m.stun > 0, waiting = m.state === 'wait' && !dazed;
    var chasing = m.state === 'chase' && !dazed, ph = m.anim * (chasing ? 13 : 7);
    // Its head (or face cluster) is on a swivel: it tracks you as it walks, and sways loosely when dazed.
    var pp = G.player, toP = pp ? normAng(Math.atan2(pp.x - m.x, pp.z - m.z) - yaw) : 0;
    var ht = dazed ? 0.55 * Math.sin(m.anim * 1.6) : (Math.abs(toP) < 2.2 ? clamp(toP, -0.95, 0.95) : 0);
    m.headYaw = (m.headYaw || 0) + (ht - (m.headYaw || 0)) * 0.2;
    var hyaw = yaw + m.headYaw, hfx = Math.sin(hyaw), hfz = Math.cos(hyaw), hrx = -hfz, hrz = hfx, headFrame = false;
    var moving = m.path && m.path.length > 0 && !dazed;
    var sw = Math.sin(ph) * (moving ? 0.55 : 0.1), bob = Math.abs(Math.sin(ph)) * (moving ? (chasing ? 0.075 : 0.045) : 0.015);
    var hunch = dazed ? -0.3 * S : (waiting ? -0.05 * S : 0);
    var open = dazed ? 0.12 : (chasing ? 0.78 + 0.22 * Math.sin(m.anim * 21) : (waiting ? 0.5 + 0.28 * Math.sin(m.anim * 2.6) : 0.3 + 0.15 * Math.sin(ph * 0.7)));
    var GORE = [0.45, 0.04, 0.04], BONE = [0.82, 0.76, 0.62], STEEL = [0.48, 0.50, 0.54], DARK = [0.05, 0.045, 0.045], ti;

    function part(ox, oy, oz, sx, sy, sz, tint, pitch, emissive, pool, roll) {
      var ufx = headFrame ? hfx : fx, ufz = headFrame ? hfz : fz, urx = headFrame ? hrx : rx, urz = headFrame ? hrz : rz;
      dyn.push({ pool: pool == null ? 0 : pool, roll: roll || 0,
        x: m.x + (urx * ox + ufx * oz) * S, y: (oy + bob) * S * MON_TALL + hunch, z: m.z + (urz * ox + ufz * oz) * S,
        yaw: headFrame ? hyaw : yaw, pitch: (pitch || 0) + (dazed ? 0.14 : 0), sx: sx * S, sy: sy * S * MON_TALL, sz: sz * S, tint: tint, emissive: emissive || 0 });
    }
    // A box strung between two local points: the building block for splayed legs, pipes and bones.
    function beam(ax, ay, az, bx, by, bz, th, tint, pool, em, dep) {
      var dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz) || 0.001;
      dx /= L; dy /= L; dz /= L;
      part((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, th, L, dep == null ? th : dep, tint,
        Math.atan2(dz, dy), em || 0, pool, Math.asin(clamp(-dx, -1, 1)));
    }
    // One bulging eye: dark socket, glowing iris, black slit pupil.
    function eyeBall(ex0, ey0, ez0, ew, eh, ep) {
      part(ex0, ey0, ez0, ew * 1.6, eh * 1.65, 0.06, [0.03, 0.012, 0.01], ep || 0, 0, 0);
      part(ex0, ey0, ez0 + 0.03, ew, eh, 0.06, eye, ep || 0, 1, 0);
      part(ex0, ey0, ez0 + 0.065, ew * 0.22, eh * 0.66, 0.03, [0.03, 0, 0], ep || 0, 0, 0);
      part(ex0, ey0 + eh * 0.12, ez0 + 0.075, ew * 0.26, eh * 0.26, 0.02, [1, 0.97, 0.9], 0, 1, 0);
    }
    function frac(v) { return v - Math.floor(v); }
    // Long real-hair strand cards growing out of a clump root, fanned along pitch `th` (alpha-cut in HAIRP).
    function hairCard(ox, oy, oz, hH, hW, th, seed, sway) {
      var c = Math.cos(th), s = Math.sin(th), tints = [0.78, 0.9, 1.02, 1.14];
      for (var j = 0; j < 5; j++) {
        var fr = frac(Math.sin(seed * 91.7 + j * 37.3) * 43758.5), rr = frac(Math.sin(seed * 53.1 + j * 71.9) * 24634.6);
        var L = hH * (1.1 + 0.34 * rr), off = hH * 0.3 + L * 0.5;
        var x0 = ox + hW * (0.34 * (j - 2) + (fr - 0.5) * 0.2), y0 = oy + c * off, z0 = oz + s * off + (fr - 0.5) * hW * 0.3;
        var tint = shade(fur, tints[(seed + j) % 4]), p = th + (fr - 0.5) * 0.3 + (sway || 0);
        if (j === 1) part(x0, y0, z0, 0.022, L, hW * 0.72, tint, p, 0, HAIRP);
        else if (j === 2) part(x0, y0, z0, hW * 0.5, L, 0.022, tint, p, 0, HAIRP);
        else if (j === 3) part(x0, y0, z0, hW * 0.46, L * 0.86, 0.022, tint, p + 1.05, 0, HAIRP);
        else if (j === 4) part(x0, y0, z0, 0.022, L * 0.8, hW * 0.6, tint, p + 1.57, 0, HAIRP);
        else part(x0, y0, z0, 0.022, L * 0.92, hW * 0.62, tint, p - 0.8, 0, HAIRP);
      }
    }

    // 1. The Dockhand — a hunched, shaggy biped in a factory cap, its chest torn open to the ribs.
    function buildBrute() {
      var fangK = look.fangs || 1, TK = look.tufts || 1, ao = chasing ? 0.42 : (waiting ? 0.22 : 0), ci;
      part(-0.21, 0.44, 0, 0.28, 0.9, 0.32, shade(fur, 0.84), sw, 0, FURP);
      part(0.21, 0.44, 0, 0.28, 0.9, 0.32, shade(fur, 0.84), -sw, 0, FURP);
      part(-0.21, 0.05, 0.07, 0.3, 0.12, 0.44, shade(fur, 0.55), 0, 0, FURP);
      part(0.21, 0.05, 0.07, 0.3, 0.12, 0.44, shade(fur, 0.55), 0, 0, FURP);
      part(0, 1.16, 0, 0.86, 0.98, 0.58, suit, 0, 0, 0);
      part(0, 1.12, 0.3, 0.52, 0.62, 0.07, shade(fur, 1.06), 0, 0, FURP);
      // Torn-open chest: a black cavity with pale ribs and wet gore showing through the suit.
      part(-0.16, 1.22, 0.33, 0.34, 0.5, 0.03, [0.08, 0.015, 0.015], 0.03, 0.02, 0);
      for (ti = 0; ti < 5; ti++) part(-0.16, 1.0 + ti * 0.11, 0.35, 0.36, 0.035, 0.045, shade(BONE, 0.9 + (ti % 2) * 0.12), 0.03 + (ti % 2 ? 0.2 : -0.2), 0.06, TEETHP);
      part(-0.05, 1.12, 0.35, 0.06, 0.34, 0.04, GORE, 0.06, 0.3, 0);
      part(-0.24, 0.98, 0.35, 0.05, 0.26, 0.04, GORE, -0.07, 0.3, 0);
      // A crooked spine of bone knobs bursting out along its back.
      for (ti = 0; ti < 7; ti++) part(ti % 2 ? 0.05 : -0.05, 0.98 + ti * 0.14, -0.3, 0.08, 0.32 + (ti === 3 || ti === 4 ? 0.07 : 0), 0.07, shade(BONE, 0.95), -1.25 + Math.sin(ph + ti) * 0.05, 0.05, TEETHP);
      // Shreds of suit hanging off the waist and shoulders, trailing as it moves.
      var trSway = Math.sin(ph * 0.9) * 0.14, trSw2 = Math.sin(ph * 1.3 + 1) * 0.12;
      var trails = [[-0.3, 0.62, -0.26, 0.16, 0.5, 0.5 + trSway], [0.28, 0.58, -0.28, 0.14, 0.44, 0.45 - trSway], [0, 0.5, -0.24, 0.2, 0.56, 0.5 + trSw2],
        [-0.46, 1.1, -0.2, 0.14, 0.5, 0.2 + trSway], [0.46, 1.05, -0.2, 0.14, 0.46, 0.2 - trSway]];
      for (ti = 0; ti < trails.length; ti++) part(trails[ti][0], trails[ti][1], trails[ti][2], trails[ti][3], trails[ti][4], 0.035, shade(suit, 0.6), trails[ti][5], 0, 0);
      // Arms: long, jointed, wrapped in ragged fur; the hands end in hooked talons.
      var reach = chasing ? -1.15 : (waiting ? -0.32 : 0), armP = [reach + sw * 0.5, reach - sw * 0.5];
      for (ti = 0; ti < 2; ti++) {
        var sd = ti ? 1 : -1, ap = armP[ti], ay = 1.4, az = 0.1 + ao;
        part(sd * 0.56, ay, az, 0.24, 0.98, 0.26, fur, ap, 0, FURP);
        part(sd * 0.58, ay - 0.28, az, 0.2, 0.12, 0.2, shade(fur, 0.6), ap, 0, FURP);
        var hyC = ay - 0.47 * Math.cos(ap), hzC = az - 0.47 * Math.sin(ap);
        part(sd * 0.56, hyC, hzC, 0.26, 0.16, 0.2, shade(fur, 0.55), ap, 0, FURP);
        for (ci = -1; ci <= 1; ci++) part(sd * 0.56 + ci * 0.085, hyC - 0.05 * Math.cos(ap), hzC - 0.05 * Math.sin(ap), 0.05, 0.3 * Math.max(0.9, fangK * 0.85), 0.055, shade(BONE, 0.92), ap + ci * 0.18, 0.08, TEETHP);
      }
      // Head: hunched low when it is hunting you.
      headFrame = true;
      var lean = chasing ? 0.2 : (waiting ? 0.06 : 0), hz = 0.02 + lean;
      part(0, 1.86, hz, 0.64, 0.58, 0.6, fur, chasing ? 0.2 : 0.02, 0, FURP);
      part(0, 2.03, 0.26 + lean, 0.54, 0.09, 0.24, shade(fur, 0.55), 0.34, 0, FURP);
      part(0, 1.8, 0.34 + lean, 0.36, 0.26, 0.32, shade(fur, 0.9), 0, 0, FURP);
      part(-0.25, 2.2, -0.02 + lean, 0.2, 0.24, 0.16, shade(fur, 0.78), 0, 0, FURP);
      part(0.25, 2.2, -0.02 + lean, 0.2, 0.24, 0.16, shade(fur, 0.78), 0, 0, FURP);
      eyeBall(-0.145, 1.94, 0.33 + lean, 0.13, 0.085, 0.12);
      eyeBall(0.145, 1.94, 0.33 + lean, 0.13, 0.085, -0.12);
      // Maw: wet gullet, hinged jaw, needle teeth, long canines and drool.
      var mz = 0.47 + lean, my = 1.7, jawY = 1.66 - open * 0.12, jawZ = 0.36 + lean;
      part(0, my + 0.01, mz - 0.08, 0.26, 0.05 + open * 0.12, 0.2, [0.05, 0.02, 0.02], 0, 0, 0);
      part(0, my - 0.01, mz - 0.16, 0.2, 0.1 + open * 0.14, 0.1, [0.32, 0.03, 0.03], 0.2, 0.18, 0);
      part(0, jawY, jawZ + 0.04, 0.3, 0.08, 0.3, shade(fur, 0.7), 0.12 + open * 0.25, 0, FURP);
      part(0, my + 0.03, mz + 0.01, 0.3, 0.06, 0.09, GORE, 0.05, 0.3, 0);
      part(0, jawY + 0.05 + open * 0.05, jawZ + 0.2, 0.28, 0.05, 0.06, GORE, -0.05 - open * 0.2, 0.3, 0);
      for (ti = 0; ti < 7; ti++) part(-0.15 + ti * 0.05, my + 0.04, mz + 0.02, 0.036, (0.07 + (ti % 2) * 0.025 + (ti === 3 ? 0.02 : 0)) * fangK, 0.036, ti % 3 === 1 ? [0.62, 0.16, 0.12] : [0.96, 0.92, 0.78], Math.PI + 0.12, 0.12, TEETHP);
      for (ti = 0; ti < 12; ti++) part(-0.17 + ti * 0.031, my + 0.05, mz + 0.04, 0.014, (0.05 + (ti % 2) * 0.02) * fangK, 0.016, [0.9, 0.86, 0.72], Math.PI + 0.16, 0.1, TEETHP);
      for (ti = 0; ti < 6; ti++) part(-0.13 + ti * 0.052, jawY + 0.06 + open * 0.05, jawZ + 0.16, 0.032, (0.05 + (ti % 2) * 0.02) * fangK, 0.032, [0.93, 0.88, 0.72], -0.12 - open * 0.2, 0.08, TEETHP);
      part(-0.115, my - 0.03, mz + 0.03, 0.055 * fangK, 0.22 * fangK, 0.05, [1.0, 0.96, 0.84], Math.PI + 0.08, 0.16, TEETHP);
      part(0.115, my - 0.03, mz + 0.03, 0.055 * fangK, 0.22 * fangK, 0.05, [1.0, 0.96, 0.84], Math.PI + 0.08, 0.16, TEETHP);
      part(-0.07, jawY + 0.05, jawZ + 0.2, 0.045 * fangK, 0.15 * fangK, 0.04, [0.98, 0.93, 0.8], 0.05, 0.12, TEETHP);
      part(0.07, jawY + 0.05, jawZ + 0.2, 0.045 * fangK, 0.15 * fangK, 0.04, [0.98, 0.93, 0.8], 0.05, 0.12, TEETHP);
      part(-0.15, jawY + 0.02, jawZ + 0.2, 0.05 * fangK, 0.2 * fangK, 0.045, [0.95, 0.9, 0.76], 0.1, 0.1, TEETHP);
      part(0.15, jawY + 0.02, jawZ + 0.2, 0.05 * fangK, 0.2 * fangK, 0.045, [0.95, 0.9, 0.76], 0.1, 0.1, TEETHP);
      var droolK = dazed ? 0.2 : (chasing ? 1 : (waiting ? 0.85 : 0.45)), droolSw = Math.sin(m.anim * 3.1) * 0.08;
      part(-0.09, jawY - 0.05 - 0.11 * droolK, jawZ + 0.21, 0.022, 0.2 * droolK + 0.04, 0.022, [0.52, 0.06, 0.06], droolSw, 0.35, 0);
      part(0.1, jawY - 0.05 - 0.15 * droolK, jawZ + 0.19, 0.018, 0.26 * droolK + 0.04, 0.018, [0.5, 0.05, 0.05], -droolSw, 0.35, 0);
      part(0.115, my - 0.16 - 0.08 * droolK, mz + 0.05, 0.016, 0.14 * droolK + 0.02, 0.016, [0.55, 0.06, 0.06], -droolSw * 0.6, 0.3, 0);
      headFrame = false;
      // Fur fringe: long tufts spilling off the silhouette, each sprouting real-hair strand cards.
      var sway = Math.sin(ph * 0.9) * 0.14, sw2 = Math.sin(ph * 1.3 + 1) * 0.12, q, hq;
      var tufts = [
        [-0.5, 1.7, 0.02, 0.34, 0.11, 0.95, 0.5 + sway], [0.5, 1.7, 0.02, 0.34, 0.11, 0.95, 0.5 - sway],
        [-0.38, 1.66, -0.2, 0.3, 0.1, 0.85, -0.6 + sway], [0.38, 1.66, -0.2, 0.3, 0.1, 0.85, -0.6 - sway],
        [0, 1.68, -0.32, 0.36, 0.12, 0.8, -0.8 + sw2],
        [-0.34, 2.1, -0.05, 0.26, 0.09, 1.0, 0.7 + sway], [0.34, 2.1, -0.05, 0.26, 0.09, 1.0, 0.7 - sway],
        [0, 2.2, -0.05, 0.3, 0.11, 1.05, -0.3 + sw2], [-0.16, 2.16, 0.1, 0.22, 0.08, 1.0, 0.6 + sway], [0.16, 2.16, 0.1, 0.22, 0.08, 1.0, 0.6 - sway],
        [-0.5, 1.9, 0.08, 0.24, 0.08, 0.9, 1.0 + sway], [0.5, 1.9, 0.08, 0.24, 0.08, 0.9, 1.0 - sway],
        [-0.66, 1.1, 0.1 + ao, 0.24, 0.09, 0.9, -0.4 + sway], [0.66, 1.1, 0.1 + ao, 0.24, 0.09, 0.9, -0.4 - sway],
        [-0.66, 0.8, 0.1 + ao, 0.2, 0.08, 0.8, -0.5 + sw2], [0.66, 0.8, 0.1 + ao, 0.2, 0.08, 0.8, -0.5 - sw2],
        [-0.22, 0.5, -0.1, 0.2, 0.08, 0.78, -0.7 + sway], [0.22, 0.5, -0.1, 0.2, 0.08, 0.78, -0.7 - sway],
        [0, 1.35, -0.3, 0.32, 0.05, 0.85, -0.9 + sway], [0, 1.05, -0.3, 0.34, 0.05, 0.85, -0.9 - sway],
        [0, 0.75, -0.28, 0.3, 0.14, 0.8, -0.9 + sway]
      ];
      for (ti = 0; ti < tufts.length; ti++) {
        q = tufts[ti]; headFrame = ti >= 5 && ti <= 11;
        part(q[0], q[1], q[2], q[4] * TK, q[3] * TK, q[4] * TK, shade(fur, q[5]), q[6], 0, FURP);
        hairCard(q[0], q[1], q[2], q[3] * TK, q[4] * TK, q[6], ti);
      }
      headFrame = false;
      // A shaggy mane down the spine that sweeps as it runs.
      for (ti = 0; ti < 8; ti++) part(-0.28 + (ti % 4) * 0.19, 1.62 - Math.floor(ti / 4) * 0.46 - 0.28, -0.27, 0.17, 0.62, 0.02, shade(fur, 0.85 + (ti % 3) * 0.08), Math.sin(ph * 0.9 + ti) * 0.12, 0, HAIRP);
      // A factory cap pulled low over its brow.
      headFrame = true;
      part(0, 2.21, 0.02, 0.68, 0.13, 0.64, suit, 0, 0, 0);
      part(0, 2.15, 0.36, 0.5, 0.04, 0.26, shade(suit, 0.8), 0.14, 0, 0);
      headFrame = false;
    }

    // 2. The Moulder — a legless, bloated crawling mass that drags itself on two huge arms; glowing cracks split its hide.
    function buildBloat() {
      var sd, ci, i, sway = Math.sin(ph * 0.7) * 0.06;
      // The bulk: a wet mound of fur and fat folded over four trailing rolls.
      part(0, 0.62, 0, 1.12, 0.9, 1.12, shade(fur, 0.86), 0, 0, FURP);
      part(0, 0.34, 0.14, 0.96, 0.56, 1.02, shade(fur, 0.7), 0, 0, FURP);
      part(0, 0.9, -0.4, 0.86, 0.64, 0.74, shade(fur, 0.8), 0, 0, FURP);
      part(-0.6, 0.78, 0.16, 0.5, 0.56, 0.66, shade(fur, 0.78), 0, 0, FURP);
      part(0.6, 0.78, 0.16, 0.5, 0.56, 0.66, shade(fur, 0.78), 0, 0, FURP);
      for (i = 0; i < 5; i++) part(-0.56 + i * 0.28, 0.14, -0.5 - (i % 2) * 0.1, 0.34, 0.26, 0.6, shade(fur, 0.5 + (i % 2) * 0.08), -0.15 + (i % 2) * 0.2, 0, FURP);
      // Its head is a small sunken thing swallowed by the shoulders.
      headFrame = true;
      part(0, 1.08, 0.42, 0.5, 0.4, 0.42, shade(fur, 0.95), 0, 0, FURP);
      part(0, 1.24, 0.58, 0.54, 0.08, 0.16, shade(fur, 0.55), 0.3, 0, FURP);
      eyeBall(-0.115, 1.13, 0.62, 0.075, 0.06, 0.16);
      eyeBall(0.115, 1.13, 0.62, 0.075, 0.06, -0.16);
      var jy = 0.94 - open * 0.08, jz = 0.56;
      part(0, 1.04, 0.66, 0.3, 0.05 + open * 0.06, 0.16, [0.04, 0.015, 0.015], 0, 0, 0);
      part(0, jy, jz + 0.05, 0.42, 0.1, 0.34, shade(fur, 0.62), 0.1 + open * 0.32, 0, FURP);
      for (i = 0; i < 8; i++) part(-0.17 + i * 0.049, 1.05, 0.72, 0.03, (0.06 + (i % 2) * 0.03) * 1.5 * (look.fangs || 1), 0.03, BONE, Math.PI + 0.1, 0.08, TEETHP);
      for (i = 0; i < 7; i++) part(-0.15 + i * 0.05, jy + 0.07, jz + 0.26, 0.03, (0.05 + (i % 2) * 0.025) * 1.4 * (look.fangs || 1), 0.03, BONE, -0.1 - open * 0.25, 0.08, TEETHP);
      headFrame = false;
      // Smouldering cracks and boils split the mound.
      part(-0.2, 0.98, 0.5, 0.05, 0.42, 0.05, [1.0, 0.45, 0.08], 0.28, 1, 0);
      part(0.16, 0.8, 0.6, 0.045, 0.34, 0.05, [1.0, 0.5, 0.1], -0.3, 1, 0);
      part(0.02, 0.46, 0.62, 0.36, 0.045, 0.05, [1.0, 0.42, 0.06], 0, 1, 0);
      part(-0.5, 0.72, 0.46, 0.05, 0.4, 0.05, [1.0, 0.48, 0.09], 0.42, 1, 0);
      part(0.52, 0.66, 0.4, 0.04, 0.34, 0.05, [1.0, 0.5, 0.1], -0.4, 1, 0);
      part(0.42, 1.02, 0.36, 0.3, 0.045, 0.05, [1.0, 0.45, 0.08], 0.2, 1, 0);
      part(-0.46, 1.08, -0.3, 0.3, 0.05, 0.05, [1.0, 0.4, 0.06], -0.3, 1, 0);
      part(-0.34, 1.24, -0.1, 0.18, 0.1, 0.18, [0.95, 0.5, 0.16], 0, 0.35, FURP);
      part(0.36, 1.18, -0.26, 0.22, 0.12, 0.22, [0.95, 0.48, 0.14], 0, 0.35, FURP);
      part(0.12, 1.32, -0.5, 0.16, 0.1, 0.16, [0.95, 0.5, 0.16], 0, 0.3, FURP);
      // Melting strands sagging from its belly.
      for (i = 0; i < 6; i++) part(-0.5 + i * 0.2, 0.2 + (i % 2) * 0.05, 0.5 - (i % 3) * 0.24, 0.06, 0.34 + (i % 2) * 0.12, 0.06, shade(fur, 0.5), Math.sin(ph * 0.5 + i) * 0.18, 0.15, 0);
      // Two massive dragging arms haul it forward, claws scraping the floor in turn.
      for (ti = 0; ti < 2; ti++) {
        sd = ti ? 1 : -1;
        var ap = (ti ? -sw : sw) * 1.1 - (chasing ? 0.3 : 0), shx = sd * 0.78, shy = 0.95, shz = 0.2;
        var elx = sd * 0.9, ely = shy - 0.58 * Math.cos(ap), elz = shz - 0.58 * Math.sin(ap);
        beam(shx, shy, shz, elx, ely, elz, 0.32, shade(fur, 0.9), FURP, 0, 0.34);
        var htx = elx + sd * 0.1, hty = Math.max(0.16, ely - 0.42 * Math.cos(ap * 0.6)), htz = Math.max(0.2, elz - 0.42 * Math.sin(ap * 0.6) + 0.16);
        beam(elx, ely, elz, htx, hty, htz, 0.27, shade(fur, 0.78), FURP, 0, 0.3);
        part(htx, hty, htz + 0.08, 0.42, 0.22, 0.44, shade(fur, 0.52), 0, 0, FURP);
        for (ci = -1; ci <= 1; ci++) beam(htx + ci * 0.13, hty, htz + 0.22, htx + ci * 0.22, 0.02, htz + 0.52 - Math.abs(ci) * 0.1, 0.07, shade(BONE, 0.9), TEETHP, 0.08);
      }
      // Matted clumps of hair clinging to the hump.
      for (i = 0; i < 5; i++) hairCard(-0.4 + i * 0.2, 1.22 - (i % 2) * 0.08, -0.5 + (i % 3) * 0.26, 0.24, 0.08, Math.PI * 0.82 + sway, i * 3 + 1, sway);
    }

    // 3. The Assembler — an emaciated stilt-legged thing twice your height, four arms, a welding mask split by a burning slit.
    function buildStilt() {
      var sd, ci, i;
      // Two long back-bending legs striding on steel-soled feet.
      for (ti = 0; ti < 2; ti++) {
        sd = ti ? 1 : -1;
        var phase = ph + (ti ? Math.PI : 0), fzT = (moving ? 0.44 : 0.04) * Math.sin(phase), lift = moving ? Math.max(0, Math.cos(phase)) * 0.2 : 0;
        var hx0 = sd * 0.24, hy0 = 1.24, hz0 = 0, fx2 = sd * 0.28, fy2 = 0.07 + lift, fz2 = fzT + (chasing ? -0.12 : 0);
        var kx = (hx0 + fx2) / 2 + sd * 0.05, ky = (hy0 + fy2) / 2 + 0.08, kz = (hz0 + fz2) / 2 + 0.28;
        beam(hx0, hy0, hz0, kx, ky, kz, 0.15, shade(fur, 0.86), FURP);
        part(kx, ky, kz, 0.2, 0.2, 0.2, STEEL, 0, 0.04, TEETHP);
        beam(kx, ky, kz, fx2, fy2, fz2, 0.11, shade(fur, 0.7), FURP);
        part(fx2, fy2 - 0.02, fz2 + 0.09, 0.24, 0.09, 0.46, STEEL, 0, 0.03, 0);
      }
      // Hips, a bare knotted spine, and a cage of exposed ribs.
      part(0, 1.3, 0, 0.6, 0.22, 0.36, suit, 0, 0, 0);
      for (i = 0; i < 5; i++) part(0, 1.46 + i * 0.15, -0.06, 0.17, 0.15, 0.2, shade(BONE, 0.82 + (i % 2) * 0.08), 0, 0.03, TEETHP);
      for (i = 0; i < 4; i++) for (sd = -1; sd <= 1; sd += 2) beam(sd * 0.05, 1.56 + i * 0.13, -0.02, sd * 0.34, 1.6 + i * 0.13, 0.14, 0.05, BONE, TEETHP, 0.03);
      part(0, 1.88, 0, 0.44, 0.5, 0.34, shade(fur, 0.92), 0, 0, FURP);
      part(0, 1.84, 0.15, 0.4, 0.32, 0.08, shade(suit, 1.15), 0, 0, 0);
      part(0, 1.86, 0.2, 0.2, 0.14, 0.03, [1.0, 0.5, 0.12], 0, 0.7, 0);   // furnace glow in the chest
      part(-0.42, 1.98, 0.02, 0.24, 0.24, 0.26, STEEL, 0, 0.04, 0);
      part(0.42, 1.98, 0.02, 0.24, 0.24, 0.26, STEEL, 0, 0.04, 0);
      // Four arms: a long pair from the shoulders and a shorter pair folded under the ribs.
      for (ti = 0; ti < 4; ti++) {
        sd = ti % 2 ? 1 : -1;
        var pair = ti < 2 ? 0 : 1, swing = (pair ? -sw : sw) * sd;
        var sx0 = sd * (pair ? 0.34 : 0.5), sy0 = pair ? 1.62 : 2.0, sz0 = 0.04;
        var rz = chasing ? (pair ? 0.45 : 0.95) : (waiting ? 0.3 : 0.14), ry = chasing ? (pair ? 0.85 : 0.6) : (pair ? 0.95 : 0.55);
        var hx2 = sx0 + sd * (pair ? 0.1 : 0.24), hy2 = ry + swing * 0.22, hz2 = rz + swing * 0.34;
        var elx = (sx0 + hx2) / 2 + sd * 0.14, ely = (sy0 + hy2) / 2 + 0.08, elz = (sz0 + hz2) / 2 - 0.2;
        beam(sx0, sy0, sz0, elx, ely, elz, 0.085, shade(fur, 0.84), FURP);
        part(elx, ely, elz, 0.14, 0.14, 0.14, STEEL, 0, 0.04, TEETHP);
        beam(elx, ely, elz, hx2, hy2, hz2, 0.075, shade(fur, 0.95), FURP);
        part(hx2, hy2 - 0.04, hz2 + 0.02, 0.14, 0.09, 0.2, shade(fur, 0.5), 0, 0, FURP);
        for (ci = -1; ci <= 1; ci++) beam(hx2 + ci * 0.045, hy2 - 0.06, hz2 + 0.1, hx2 + ci * 0.08, hy2 - 0.3, hz2 + 0.2, 0.03, STEEL, TEETHP, 0.05);
      }
      // A wired neck and a small skull behind a welding mask, its slit burning.
      beam(0, 2.04, 0, 0, 2.17, 0.02, 0.12, shade(fur, 0.72), FURP);
      beam(-0.16, 2.0, -0.1, -0.1, 2.2, -0.12, 0.035, [0.12, 0.12, 0.14], 0);
      beam(0.16, 2.0, -0.1, 0.1, 2.2, -0.12, 0.035, [0.12, 0.12, 0.14], 0);
      headFrame = true;
      part(0, 2.26, 0.04, 0.42, 0.44, 0.4, shade(fur, 0.96), 0, 0, FURP);
      part(0, 2.24, 0.25, 0.5, 0.48, 0.07, [0.10, 0.11, 0.13], 0, 0.05, 0);
      part(0, 2.28, 0.295, 0.38, 0.1, 0.03, [0.04, 0.04, 0.05], 0, 0, 0);
      part(-0.1, 2.28, 0.31, 0.14, 0.05, 0.03, eye, 0, 1, 0);
      part(0.1, 2.28, 0.31, 0.14, 0.05, 0.03, eye, 0, 1, 0);
      for (ci = 0; ci < 4; ci++) part(ci < 2 ? -0.2 : 0.2, ci % 2 ? 2.08 : 2.42, 0.29, 0.05, 0.05, 0.04, STEEL, 0, 0.06, 0);
      for (ci = -1; ci <= 1; ci++) part(ci * 0.075, 2.08, 0.29, 0.03, 0.11, 0.03, [0.05, 0.05, 0.06], 0, 0, 0);
      headFrame = false;
      // A ragged ruff of strand cards on the shoulders and spine.
      for (i = 0; i < 4; i++) hairCard(i < 2 ? -0.44 : 0.44, 1.96, -0.14 + (i % 2) * 0.18, 0.3, 0.07, 1.15, i * 7 + 2, Math.sin(ph * 0.9 + i) * 0.12);
      for (i = 0; i < 3; i++) hairCard(-0.12 + i * 0.12, 1.86 - i * 0.2, -0.24, 0.26, 0.06, -1.1, i * 5 + 4);
    }

    // 4. The Painter — a hovering, legless wraith in a paint-smeared smock with a blank porcelain face and a giant brush.
    function buildWraith() {
      var sd, i, ci;
      bob += dazed ? -0.12 : (0.1 + 0.05 * Math.sin(ph * 0.8));
      var drift = Math.sin(m.anim * 1.1) * 0.08, tailK = moving ? 0.5 : 0.14;
      // Smock: narrow shoulders, a cinched waist, then a flare of coat-tails that trails behind it.
      part(0, 1.56, 0, 0.6, 0.52, 0.42, shade(suit, 0.92), 0.06, 0, 0);
      part(0, 1.8, 0.02, 0.88, 0.2, 0.44, shade(suit, 1.0), 0.04, 0, 0);
      part(0, 1.3, 0.02, 0.72, 0.1, 0.46, [0.32, 0.2, 0.14], 0.04, 0, 0);   // sash
      part(0, 1.08, -0.04, 0.84, 0.4, 0.54, shade(suit, 0.82), tailK * 0.4, 0, 0);
      part(0, 0.86, -0.1, 1.0, 0.28, 0.62, shade(suit, 0.7), tailK * 0.7, 0, 0);
      // Tattered cloth strips where legs should be, swaying like kelp.
      for (i = 0; i < 9; i++) {
        var tx = -0.42 + (i % 5) * 0.21, tz = i < 5 ? 0.16 : -0.2, tl = 0.5 + (i % 3) * 0.13;
        part(tx + drift, 0.66 - tl * 0.5 + (i < 5 ? 0.04 : -0.04), tz, 0.16, tl, 0.045, shade(suit, 0.55 + (i % 3) * 0.1), tailK + Math.sin(ph * 1.2 + i) * 0.14, 0, 0);
      }
      // A paint-smeared apron strapped over the smock.
      part(0, 1.4, 0.23, 0.44, 0.66, 0.045, [0.9, 0.88, 0.82], 0.02, 0.05, 0);
      beam(-0.18, 1.72, 0.18, -0.14, 1.88, 0.02, 0.03, [0.9, 0.88, 0.82], 0);
      beam(0.18, 1.72, 0.18, 0.14, 1.88, 0.02, 0.03, [0.9, 0.88, 0.82], 0);
      part(-0.12, 1.5, 0.26, 0.13, 0.12, 0.025, [0.9, 0.14, 0.16], 0, 0.2, 0);
      part(0.1, 1.32, 0.26, 0.15, 0.1, 0.025, [0.16, 0.36, 0.86], 0, 0.2, 0);
      part(-0.04, 1.17, 0.26, 0.11, 0.14, 0.025, [0.92, 0.8, 0.12], 0, 0.2, 0);
      part(0.12, 1.6, 0.27, 0.1, 0.08, 0.025, [0.2, 0.62, 0.26], 0, 0.2, 0);
      // Head: a smooth white mask over a pale skull, eye holes glowing red, paint tears and a stitched mouth.
      headFrame = true;
      part(0, 1.98, 0.04, 0.44, 0.5, 0.42, shade(fur, 0.82), 0, 0, 0);
      part(0, 1.96, 0.27, 0.36, 0.48, 0.08, [0.96, 0.94, 0.9], 0, 0.12, 0);
      part(0.07, 2.04, 0.32, 0.025, 0.22, 0.02, [0.18, 0.16, 0.15], 0.32, 0, 0);
      part(-0.09, 2.0, 0.3, 0.15, 0.19, 0.03, [0.02, 0.015, 0.015], 0, 0, 0);
      part(0.09, 2.0, 0.3, 0.15, 0.19, 0.03, [0.02, 0.015, 0.015], 0, 0, 0);
      eyeBall(-0.09, 2.0, 0.32, 0.06, 0.05, 0.14);
      eyeBall(0.09, 2.0, 0.32, 0.06, 0.05, -0.14);
      part(-0.09, 1.86, 0.31, 0.035, 0.2, 0.022, [0.78, 0.06, 0.08], 0, 0.18, 0);
      part(0.09, 1.88, 0.31, 0.03, 0.16, 0.022, [0.78, 0.06, 0.08], 0, 0.18, 0);
      part(0, 1.79, 0.31, 0.2, 0.02, 0.022, [0.12, 0.06, 0.06], 0, 0, 0);
      for (ci = -2; ci <= 2; ci++) part(ci * 0.036, 1.79, 0.32, 0.012, 0.07, 0.02, [0.12, 0.06, 0.06], 0, 0, 0);
      headFrame = false;
      // Wispy white hair streaming back off the crown.
      for (i = 0; i < 7; i++) hairCard(-0.18 + i * 0.06, 2.18 - (i % 2) * 0.05, 0.02 - (i % 3) * 0.1, 0.46, 0.07, 2.05 + (i % 3) * 0.22 + Math.sin(ph * 0.8 + i) * 0.1, i * 11 + 3, drift);
      // Long, spindly arms; one hand trails a huge sodden paintbrush.
      for (ti = 0; ti < 2; ti++) {
        sd = ti ? 1 : -1;
        var ap = (chasing ? -1.05 : (waiting ? -0.36 : -0.08)) + (ti ? -sw * 0.4 : sw * 0.4) - drift * 0.6 * sd;
        var shy = 1.7, shz = 0.04, cx = sd * 0.46, cy = shy - 0.38 * Math.cos(ap), cz = shz - 0.38 * Math.sin(ap);
        part(cx, cy, cz, 0.11, 0.76, 0.12, shade(suit, 0.88), ap, 0, 0);
        var hx = sd * 0.46 + sd * 0.04, hy = shy - 0.78 * Math.cos(ap), hz = shz - 0.78 * Math.sin(ap);
        part(hx, hy, hz, 0.15, 0.2, 0.1, [0.86, 0.82, 0.76], ap, 0.05, 0);
        for (ci = -1; ci <= 1; ci++) beam(hx + ci * 0.045, hy - 0.08 * Math.cos(ap), hz - 0.08 * Math.sin(ap), hx + ci * 0.06, hy - 0.3 * Math.cos(ap), hz - 0.3 * Math.sin(ap) + 0.04, 0.03, [0.9, 0.86, 0.8], TEETHP, 0.05);
        if (sd > 0) {   // the brush: long handle, steel ferrule, bristles glowing wet with red paint
          var bdx = hx + 0.1, bdy = hy - 0.34 * Math.cos(ap * 0.5) + 0.2, bdz = hz + 0.42;
          beam(hx, hy, hz, bdx, bdy, bdz, 0.06, [0.46, 0.32, 0.18], 0);
          beam(bdx, bdy, bdz, bdx + 0.03, bdy - 0.13, bdz + 0.1, 0.075, STEEL, 0, 0.05);
          for (ci = -2; ci <= 2; ci++) beam(bdx + 0.03, bdy - 0.12, bdz + 0.1, bdx + 0.03 + ci * 0.035, bdy - 0.36, bdz + 0.2 + ci * 0.02, 0.05, ci === 0 ? [0.86, 0.16, 0.18] : [0.82, 0.78, 0.7], 0, ci === 0 ? 0.35 : 0.05);
        }
      }
    }

    // 5. The Inspector — a giant spider: bulbous abdomen, six splayed legs, four cold eyes and a monocle lens.
    function buildSpider() {
      var sd, i, ci, li;
      // Bulbous abdomen and tail spinnerets.
      part(0, 1.04, -0.52, 0.94, 0.9, 0.96, shade(fur, 0.7), 0, 0, FURP);
      part(0, 1.06, -1.0, 0.62, 0.6, 0.54, shade(fur, 0.58), 0, 0, FURP);
      part(-0.14, 0.86, -1.24, 0.12, 0.14, 0.2, shade(fur, 0.9), 0.2, 0, 0);
      part(0.14, 0.86, -1.24, 0.12, 0.14, 0.2, shade(fur, 0.9), 0.2, 0, 0);
      // Pale markings down the abdomen.
      part(0, 1.46, -0.5, 0.1, 0.08, 0.8, shade(fur, 1.3), 0, 0.05, 0);
      for (i = 0; i < 3; i++) { part(-0.28, 1.42 - i * 0.02, -0.3 - i * 0.26, 0.36, 0.08, 0.08, shade(fur, 1.25), 0.3, 0.05, 0); part(0.28, 1.42 - i * 0.02, -0.3 - i * 0.26, 0.36, 0.08, 0.08, shade(fur, 1.25), -0.3, 0.05, 0); }
      // Cephalothorax, collar and the low clustered face.
      part(0, 0.98, 0.12, 0.7, 0.62, 0.8, shade(fur, 0.9), 0, 0, FURP);
      part(0, 1.2, 0.28, 0.54, 0.24, 0.34, shade(fur, 0.74), 0, 0, FURP);
      headFrame = true;
      part(0, 1.14, 0.42, 0.54, 0.34, 0.34, shade(fur, 0.82), 0, 0, FURP);
      eyeBall(-0.13, 1.17, 0.58, 0.085, 0.075, 0.15);
      eyeBall(0.13, 1.17, 0.58, 0.085, 0.075, -0.15);
      eyeBall(-0.24, 1.23, 0.53, 0.05, 0.042, 0.22);
      eyeBall(0.24, 1.23, 0.53, 0.05, 0.042, -0.22);
      // A brass monocle screwed over its right eye, a chain trailing down to the thorax.
      part(0.13, 1.285, 0.635, 0.27, 0.035, 0.035, [0.78, 0.72, 0.5], 0, 0.3, 0);
      part(0.13, 1.055, 0.635, 0.27, 0.035, 0.035, [0.78, 0.72, 0.5], 0, 0.3, 0);
      part(0.015, 1.17, 0.635, 0.035, 0.26, 0.035, [0.78, 0.72, 0.5], 0, 0.3, 0);
      part(0.245, 1.17, 0.635, 0.035, 0.26, 0.035, [0.78, 0.72, 0.5], 0, 0.3, 0);
      part(0.13, 1.17, 0.66, 0.18, 0.17, 0.02, [0.5, 0.86, 1.0], 0, 0.22, 0);
      for (ci = 0; ci < 6; ci++) part(0.27 + Math.sin(ci * 0.9) * 0.05, 1.1 - ci * 0.06, 0.6 - ci * 0.04, 0.03, 0.03, 0.03, [0.7, 0.66, 0.46], 0, 0.15, 0);
      // Chelicerae: two hooked fangs that fold down under the eyes, and feelers.
      part(-0.1, 0.94, 0.52, 0.18, 0.22, 0.18, shade(fur, 0.6), 0, 0, FURP);
      part(0.1, 0.94, 0.52, 0.18, 0.22, 0.18, shade(fur, 0.6), 0, 0, FURP);
      var fk = look.fangs || 1, fy = 0.86 - open * 0.1, fz = 0.58 + open * 0.06;
      for (ti = 0; ti < 2; ti++) {
        sd = ti ? 1 : -1;
        part(sd * 0.08, fy - 0.08 * fk, fz + 0.06, 0.09 * fk, 0.26 * fk, 0.09 * fk, [0.94, 0.9, 0.78], 0.7 + open * 0.3, 0.1, TEETHP);
        part(sd * 0.05, fy - 0.25 * fk, fz + 0.22, 0.06 * fk, 0.18 * fk, 0.06 * fk, [0.86, 0.82, 0.7], 1.5 + open * 0.3, 0.06, TEETHP);
        part(sd * 0.2, 0.88, 0.62, 0.06, 0.2, 0.07, shade(fur, 0.7), -0.5 + (moving ? Math.sin(ph + ti) * 0.3 : 0), 0, FURP);
      }
      headFrame = false;
      // Six long jointed legs, knees high above its back, walking in alternating tripods.
      for (ti = 0; ti < 6; ti++) {
        sd = ti % 2 ? 1 : -1; li = Math.floor(ti / 2) - 1;
        var lz = 0.34 + li * -0.34, phase = ph + ((li + (sd > 0 ? 1 : 0) + 2) % 2 ? Math.PI : 0);
        var stride = moving ? Math.sin(phase) : 0, lift = moving ? Math.max(0, Math.cos(phase)) * 0.2 : 0;
        var hipx = sd * 0.34, hipy = 0.98, hipz = lz, kneex = sd * (0.92 + li * 0.06), kneey = 1.56 + lift * 0.4 - (li === 1 ? 0.24 : 0), kneez = lz - 0.06 + stride * 0.14;
        var footx = sd * (1.16 + li * 0.08), footy = 0.05 + lift, footz = lz + stride * (li === 1 ? 0.42 : 0.62) + (li === 1 ? 0.1 : 0);
        beam(hipx, hipy, hipz, kneex, kneey, kneez, 0.13, shade(fur, 0.82), FURP);
        part(kneex, kneey, kneez, 0.17, 0.17, 0.17, shade(BONE, 0.85), 0, 0.05, TEETHP);
        beam(kneex, kneey, kneez, footx, footy, footz, 0.09, shade(fur, 0.58), FURP);
        part(footx, footy, footz + 0.03, 0.14, 0.08, 0.2, [0.1, 0.09, 0.09], 0, 0, 0);
        hairCard(kneex, kneey - 0.02, kneez, 0.18, 0.05, 0.9 * sd + Math.PI * 0.5, ti * 5 + 9);
      }
      // Coarse bristles sticking up off the abdomen.
      for (i = 0; i < 6; i++) hairCard(-0.3 + i * 0.12, 1.44 - (i % 2) * 0.06, -0.24 - (i % 3) * 0.26, 0.22, 0.06, 0.25 + (i % 2) * 0.5, i * 7 + 2, Math.sin(ph * 0.7 + i) * 0.06);
    }

    // 6. The Packager — a mountain of a porter buried under a bulging sack and crates, its face a stitched burlap hood.
    function buildHulk() {
      var sd, ci, i, sack = [0.56, 0.46, 0.3], rope = [0.32, 0.24, 0.14], leather = [0.26, 0.24, 0.2];
      // Short pillars of legs.
      for (ti = 0; ti < 2; ti++) {
        sd = ti ? 1 : -1;
        part(sd * 0.32, 0.36, 0, 0.42, 0.62, 0.46, shade(fur, 0.82), (ti ? -sw : sw) * 0.45, 0, FURP);
        part(sd * 0.32, 0.08, 0.08, 0.46, 0.16, 0.62, shade(fur, 0.55), 0, 0, FURP);
        part(sd * 0.32, 0.4, 0.06, 0.45, 0.07, 0.5, shade(suit, 0.85), 0, 0, 0);
      }
      // Waist, barrel torso, leather apron.
      part(0, 0.7, 0, 0.94, 0.34, 0.6, shade(suit, 0.9), 0, 0, 0);
      part(0, 0.84, 0.02, 1.0, 0.1, 0.64, rope, 0, 0, 0);
      part(0, 0.84, 0.34, 0.14, 0.12, 0.04, STEEL, 0, 0.08, 0);
      part(0, 1.16, 0, 1.12, 0.84, 0.74, shade(suit, 0.98), 0, 0, 0);
      part(0, 1.08, 0.4, 0.72, 0.62, 0.05, leather, 0, 0, 0);
      part(-0.18, 0.98, 0.43, 0.24, 0.2, 0.03, [0.2, 0.18, 0.15], 0, 0, 0);
      part(0.12, 1.06, 0.44, 0.06, 0.24, 0.03, STEEL, 0.15, 0.06, 0);
      beam(-0.4, 1.5, 0.24, 0.4, 0.88, 0.4, 0.06, rope, 0);
      beam(0.4, 1.5, 0.24, -0.4, 0.88, 0.4, 0.06, rope, 0);
      // Shoulder slabs and a fur collar.
      part(-0.66, 1.46, 0.02, 0.5, 0.38, 0.62, shade(suit, 0.82), 0, 0, 0);
      part(0.66, 1.46, 0.02, 0.5, 0.38, 0.62, shade(suit, 0.82), 0, 0, 0);
      part(0, 1.5, -0.04, 0.82, 0.2, 0.68, fur, 0, 0, FURP);
      // A burlap hood pulled over its head, knotted on top, eye holes glowing through stitches.
      headFrame = true;
      part(0, 1.72, 0.1, 0.6, 0.56, 0.58, [0.62, 0.52, 0.34], 0.08, 0.02, 0);
      part(0, 1.99, 0.02, 0.2, 0.16, 0.2, [0.56, 0.47, 0.3], 0.3, 0.02, 0);
      part(0, 1.5, 0.1, 0.56, 0.09, 0.52, rope, 0.04, 0, 0);
      part(-0.15, 1.76, 0.38, 0.2, 0.16, 0.03, [0.05, 0.035, 0.02], 0, 0, 0);
      part(0.15, 1.76, 0.38, 0.2, 0.16, 0.03, [0.05, 0.035, 0.02], 0, 0, 0);
      eyeBall(-0.15, 1.76, 0.4, 0.075, 0.05, 0.14);
      eyeBall(0.15, 1.76, 0.4, 0.075, 0.05, -0.14);
      part(0, 1.61, 0.37, 0.32, 0.025, 0.03, [0.1, 0.07, 0.05], 0, 0, 0);
      for (i = 0; i < 5; i++) part(-0.13 + i * 0.065, 1.61, 0.385, 0.022, 0.1, 0.03, [0.1, 0.07, 0.05], i % 2 ? 0.5 : -0.5, 0, 0);
      part(0.17, 1.6, 0.36, 0.14, 0.12, 0.035, [0.48, 0.4, 0.26], -0.2, 0, 0);
      headFrame = false;
      // The load on its back: a fat sack, a smaller one, a crate, all lashed down with rope.
      part(0, 1.3, -0.62, 1.0, 0.9, 0.7, sack, 0.06, 0.02, 0);
      part(0.2, 1.58, -0.62, 0.6, 0.44, 0.6, [0.52, 0.43, 0.28], -0.1, 0.02, 0);
      beam(0, 1.7, -0.62, 0, 1.95, -0.74, 0.16, [0.5, 0.42, 0.28], 0);
      part(-0.4, 1.46, -0.72, 0.42, 0.46, 0.46, [0.5, 0.41, 0.27], 0.2, 0.02, 0);
      part(0.3, 0.98, -0.78, 0.44, 0.36, 0.36, [0.48, 0.34, 0.2], -0.1, 0.02, 0);
      part(0.3, 0.98, -0.97, 0.1, 0.36, 0.03, STEEL, 0, 0.05, 0);
      beam(-0.42, 1.52, 0.14, -0.42, 1.5, -0.42, 0.07, rope, 0);
      beam(0.42, 1.52, 0.14, 0.42, 1.5, -0.42, 0.07, rope, 0);
      beam(-0.4, 1.54, -0.24, 0.44, 1.4, -0.98, 0.06, rope, 0);
      beam(0.4, 1.54, -0.24, -0.44, 1.4, -0.98, 0.06, rope, 0);
      // Arms like tree trunks; the left fist drags a chain and a rail hook, the right is bare knuckles.
      for (ti = 0; ti < 2; ti++) {
        sd = ti ? 1 : -1;
        var ap = (chasing ? -0.72 : (waiting ? -0.22 : -0.04)) + (ti ? -sw * 0.32 : sw * 0.32);
        part(sd * 0.82, 1.42 - 0.56 * Math.cos(ap), 0.04 - 0.56 * Math.sin(ap), 0.36, 1.12, 0.38, shade(fur, 0.86), ap, 0, FURP);
        part(sd * 0.84, 1.42 - 1.0 * Math.cos(ap), 0.04 - 1.0 * Math.sin(ap), 0.41, 0.1, 0.43, shade(suit, 0.8), ap, 0, 0);
        var fxx = sd * 0.84, fyy = Math.max(0.24, 1.42 - 1.28 * Math.cos(ap)), fzz = 0.04 - 1.28 * Math.sin(ap);
        part(fxx, fyy, fzz, 0.46, 0.44, 0.48, shade(fur, 0.58), ap * 0.5, 0, FURP);
        for (ci = -1; ci <= 1; ci++) part(fxx + ci * 0.14, fyy + 0.16, fzz + 0.2, 0.1, 0.08, 0.07, STEEL, 0.2, 0.06, 0);
        if (sd < 0) {   // chain: links drag forward along the floor, ending in a curling rail hook
          for (ci = 0; ci < 6; ci++) part(fxx, 0.06, fzz + 0.3 + ci * 0.14, 0.09, 0.09, 0.16, STEEL, 0, 0.03, 0, ci % 2 ? 0.4 : -0.4);
          var hkz = fzz + 0.3 + 5 * 0.14 + 0.08;
          beam(fxx, 0.06, hkz, fxx, 0.3, hkz + 0.18, 0.09, STEEL, 0, 0.04);
          beam(fxx, 0.3, hkz + 0.18, fxx + 0.16, 0.46, hkz + 0.06, 0.075, STEEL, 0, 0.04);
        }
      }
      for (i = 0; i < 4; i++) hairCard(i < 2 ? -0.62 : 0.62, 1.62, -0.1 + (i % 2) * 0.2, 0.24, 0.08, 1.05, i * 9 + 3, sw * 0.1);
    }

    // 7. The Frozen One — a gaunt, frost-armoured hound on four legs with a spine of ice shards and smoking breath.
    function buildHound() {
      var sd, ci, i, ICE = [0.78, 0.92, 1.0];
      // Body: deep chest, tucked ribs, heavy haunches.
      part(0, 0.86, 0.34, 0.62, 0.64, 0.62, shade(fur, 0.92), 0, 0, FURP);
      part(0, 0.9, -0.12, 0.54, 0.56, 0.74, shade(fur, 0.8), 0, 0, FURP);
      part(0, 0.86, -0.52, 0.62, 0.6, 0.54, shade(fur, 0.74), 0, 0, FURP);
      part(-0.31, 0.88, -0.14, 0.05, 0.44, 0.62, ICE, 0.05, 0.18, 0);
      part(0.31, 0.88, -0.14, 0.05, 0.44, 0.62, ICE, -0.05, 0.18, 0);
      // A ridge of blue ice crystals bursting out along its back.
      for (i = 0; i < 7; i++) {
        var ix = (i % 3 - 1) * 0.2, iz = 0.2 - i * 0.12;
        part(ix, 1.1 + (i % 2) * 0.05, iz, 0.075, 0.3 + (i % 3) * 0.06, 0.075, ICE, -0.5 + (i % 3 - 1) * 0.55, 0.35, 0);
      }
      part(0, 1.14, 0.14, 0.16, 0.14, 0.2, ICE, 0, 0.3, 0);
      // Four long legs in a trot; the rear pair bends backward at the hock.
      for (ti = 0; ti < 4; ti++) {
        sd = ti % 2 ? 1 : -1;
        var rear = ti >= 2, z0 = rear ? -0.5 : 0.38;
        var phase = ph + (ti % 2 ? 0 : Math.PI) + (rear ? Math.PI : 0);
        var stride = moving ? Math.sin(phase) * 0.32 : 0, lift = moving ? Math.max(0, Math.cos(phase)) * 0.16 : 0;
        var hx = sd * (rear ? 0.3 : 0.27), hy = 0.82, hz = z0, kx = sd * 0.33, ky = 0.44 + lift * 0.5, kz = z0 + (rear ? -0.16 : 0.06) + stride * 0.4;
        var fxx = sd * 0.3, fyy = 0.07 + lift, fzz = z0 + stride;
        beam(hx, hy, hz, kx, ky, kz, 0.16, shade(fur, 0.85), FURP);
        beam(kx, ky, kz, fxx, fyy, fzz, 0.1, shade(fur, 0.68), FURP);
        part(fxx, fyy - 0.01, fzz + 0.06, 0.22, 0.12, 0.3, shade(fur, 0.5), 0, 0, FURP);
      }
      // Tail: three shivering segments with an icy tip.
      var tsw = Math.sin(ph * 0.5), p0x = 0, p0y = 0.98, p0z = -0.76, p1x = tsw * 0.1, p1y = 0.92, p1z = -1.02, p2x = Math.sin(ph * 0.5 + 0.6) * 0.16, p2y = 0.74, p2z = -1.22, p3x = Math.sin(ph * 0.5 + 1.2) * 0.2, p3y = 0.56, p3z = -1.3;
      beam(p0x, p0y, p0z, p1x, p1y, p1z, 0.13, shade(fur, 0.72), FURP);
      beam(p1x, p1y, p1z, p2x, p2y, p2z, 0.1, shade(fur, 0.64), FURP);
      beam(p2x, p2y, p2z, p3x, p3y, p3z, 0.075, shade(fur, 0.56), FURP);
      part(p3x, p3y - 0.06, p3z - 0.04, 0.08, 0.14, 0.08, ICE, 0.4, 0.3, 0);
      // Neck, skull and long muzzle.
      beam(0, 0.98, 0.4, 0, 1.14, 0.68, 0.38, shade(fur, 0.95), FURP);
      headFrame = true;
      part(0, 1.14, 0.82, 0.46, 0.4, 0.46, shade(fur, 0.94), 0.06, 0, FURP);
      part(0, 1.05, 1.1, 0.27, 0.22, 0.42, shade(fur, 0.9), 0.06, 0, FURP);
      part(0, 1.08, 1.31, 0.11, 0.09, 0.06, [0.06, 0.05, 0.06], 0, 0, 0);
      part(0, 1.15, 1.22, 0.3, 0.06, 0.16, ICE, 0.06, 0.25, 0);
      // Ears: pointed and half frozen.
      part(-0.18, 1.36, 0.68, 0.13, 0.26, 0.1, shade(fur, 0.8), 0.22, 0, FURP);
      part(0.18, 1.36, 0.68, 0.13, 0.26, 0.1, shade(fur, 0.8), 0.22, 0, FURP);
      part(-0.18, 1.38, 0.73, 0.07, 0.16, 0.03, [0.2, 0.3, 0.4], 0.22, 0, 0);
      part(0.18, 1.38, 0.73, 0.07, 0.16, 0.03, [0.2, 0.3, 0.4], 0.22, 0, 0);
      eyeBall(-0.13, 1.2, 0.98, 0.07, 0.05, 0.16);
      eyeBall(0.13, 1.2, 0.98, 0.07, 0.05, -0.16);
      // Jaws full of icy needles, longer than the rest of its face.
      var fk = look.fangs || 1, jy = 0.95 - open * 0.1;
      part(0, 0.99, 1.08, 0.21, 0.06 + open * 0.14, 0.34, [0.24, 0.03, 0.05], 0, 0.14, 0);
      part(0, jy, 1.1, 0.25, 0.09, 0.4, shade(fur, 0.76), 0.1 + open * 0.45, 0, FURP);
      for (ci = -2; ci <= 2; ci++) {
        part(ci * 0.05, 0.97, 1.17 + (2 - Math.abs(ci)) * 0.025, 0.035, (0.13 + (Math.abs(ci) === 2 ? 0.09 : 0)) * fk, 0.035, [0.86, 0.96, 1.0], Math.PI, 0.12, TEETHP);
        part(ci * 0.055, jy + 0.07, 1.12 + (2 - Math.abs(ci)) * 0.03, 0.032, (0.09 + (Math.abs(ci) === 2 ? 0.06 : 0)) * fk, 0.032, [0.86, 0.96, 1.0], 0, 0.12, TEETHP);
      }
      part(0, 0.96, 1.38, 0.16 + 0.06 * Math.sin(m.anim * 3), 0.1, 0.06, [0.75, 0.9, 1.0], 0, 0.45, 0);
      headFrame = false;
            // A thick frost-covered mane hanging back off the neck.
      for (i = 0; i < 6; i++) hairCard(-0.22 + i * 0.088, 1.12 - (i % 2) * 0.05, 0.36 - (i % 3) * 0.1, 0.36, 0.09, 3.3 + (i % 3) * 0.2, i * 13 + 5, Math.sin(ph * 0.6 + i) * 0.1);
    }

    // 8. The Mechanic — a walking boiler on piston legs, exhaust horns curling off its shoulders, a spinning saw blade for a right hand.
    function buildMetal() {
      var sd, ci, i;
      // Piston legs with flat steel feet.
      for (ti = 0; ti < 2; ti++) {
        sd = ti ? 1 : -1;
        part(sd * 0.3, 0.44, 0, 0.36, 0.78, 0.4, shade(fur, 0.76), (ti ? -sw : sw) * 0.42, 0.02, FURP);
        part(sd * 0.3, 0.44, 0.05, 0.42, 0.1, 0.46, STEEL, 0, 0.04, 0);
        part(sd * 0.32, 0.08, 0.08, 0.44, 0.16, 0.58, [0.18, 0.17, 0.17], 0, 0, 0);
        part(sd * 0.32, 0.1, 0.33, 0.4, 0.1, 0.08, STEEL, 0, 0.05, 0);
      }
      // Hips, boiler barrel, iron bands and rivets.
      part(0, 0.84, 0, 0.7, 0.26, 0.46, shade(suit, 0.85), 0, 0, 0);
      part(0, 1.3, 0, 0.86, 0.82, 0.74, shade(suit, 0.72), 0, 0.02, 0);
      part(0, 1.02, 0, 0.91, 0.08, 0.79, [0.2, 0.18, 0.17], 0, 0, 0);
      part(0, 1.58, 0, 0.91, 0.08, 0.79, [0.2, 0.18, 0.17], 0, 0, 0);
      part(0, 1.24, -0.4, 0.5, 0.54, 0.1, shade(suit, 1.25), 0, 0.02, 0);
      for (i = 0; i < 6; i++) {
        part(-0.3 + i * 0.12, 1.1, 0.39, 0.05, 0.05, 0.03, STEEL, 0, 0.06, 0);
        part(-0.3 + i * 0.12, 1.5, 0.39, 0.05, 0.05, 0.03, STEEL, 0, 0.06, 0);
      }
      // Furnace door in its chest, glowing through the grate.
      part(0, 1.3, 0.38, 0.48, 0.48, 0.06, [0.14, 0.13, 0.12], 0, 0.02, 0);
      part(0, 1.3, 0.415, 0.38, 0.36, 0.03, [1.0, 0.42, 0.08], 0, 0.9, 0);
      for (i = 0; i < 4; i++) part(0, 1.18 + i * 0.08, 0.435, 0.42, 0.045, 0.03, [0.1, 0.08, 0.07], 0, 0, 0);
      part(0.24, 1.3, 0.43, 0.05, 0.16, 0.04, STEEL, 0, 0.06, 0);
      beam(-0.42, 1.64, -0.14, -0.56, 1.86, -0.16, 0.09, [0.32, 0.2, 0.12], 0, 0.02);
      beam(0.44, 1.1, -0.2, 0.54, 0.9, -0.3, 0.08, shade(suit, 1.25), 0);
      // Shoulder plates with exhaust-stack horns curling up and forward, their tips smouldering.
      for (sd = -1; sd <= 1; sd += 2) {
        part(sd * 0.62, 1.62, 0.02, 0.52, 0.32, 0.62, shade(suit, 0.84), 0, 0.02, 0);
        part(sd * 0.62, 1.48, 0.02, 0.56, 0.06, 0.66, STEEL, 0, 0.04, 0);
        part(sd * 0.62, 1.84, -0.12, 0.16, 0.26, 0.16, [0.22, 0.2, 0.19], 0, 0.02, 0);
        beam(sd * 0.62, 1.92, -0.12, sd * 0.86, 2.06, -0.04, 0.1, STEEL, 0, 0.04);
        beam(sd * 0.86, 2.06, -0.04, sd * 0.98, 1.98, 0.12, 0.07, STEEL, 0, 0.04);
        part(sd * 0.98, 1.99, 0.14, 0.06, 0.06, 0.04, [1.0, 0.4, 0.08], 0, 0.8, 0);
      }
      // Bucket head on a short neck: twin lamp eyes, grille mouth.
      part(0, 1.74, 0.04, 0.34, 0.16, 0.34, [0.2, 0.18, 0.17], 0, 0.02, 0);
      headFrame = true;
      part(0, 1.94, 0.08, 0.46, 0.4, 0.46, shade(fur, 0.92), 0, 0.02, FURP);
      part(0, 1.92, 0.32, 0.44, 0.34, 0.06, [0.16, 0.15, 0.15], 0, 0.03, 0);
      part(-0.24, 1.94, 0.08, 0.05, 0.3, 0.3, STEEL, 0, 0.05, 0);
      part(0.24, 1.94, 0.08, 0.05, 0.3, 0.3, STEEL, 0, 0.05, 0);
      part(-0.12, 1.98, 0.36, 0.17, 0.15, 0.04, [0.06, 0.05, 0.05], 0, 0, 0);
      part(0.12, 1.98, 0.36, 0.17, 0.15, 0.04, [0.06, 0.05, 0.05], 0, 0, 0);
      eyeBall(-0.12, 1.98, 0.38, 0.07, 0.06, 0.14);
      eyeBall(0.12, 1.98, 0.38, 0.07, 0.06, -0.14);
      part(0, 1.78, 0.35, 0.34, 0.14, 0.05, [0.05, 0.04, 0.04], 0, 0, 0);
      for (ci = -2; ci <= 2; ci++) part(ci * 0.065, 1.78, 0.385, 0.03, 0.15, 0.03, STEEL, 0, 0.05, 0);
      part(0, 1.7 - open * 0.03, 0.34, 0.32, 0.06 + open * 0.14, 0.06, [0.1, 0.09, 0.08], 0.1 + open * 0.4, 0, 0);
      headFrame = false;
      // Arms: the right ends in a spinning saw blade, the left in a steel pincer.
      for (ti = 0; ti < 2; ti++) {
        sd = ti ? 1 : -1;
        var ap = (chasing ? -0.62 : (waiting ? -0.18 : -0.03)) + (ti ? -sw * 0.28 : sw * 0.28);
        part(sd * 0.7, 1.5 - 0.5 * Math.cos(ap), 0.06 - 0.5 * Math.sin(ap), 0.3, 0.92, 0.32, shade(fur, 0.86), ap, 0.02, FURP);
        part(sd * 0.72, 1.5 - 0.98 * Math.cos(ap), 0.06 - 0.98 * Math.sin(ap), 0.35, 0.2, 0.35, STEEL, ap, 0.05, 0);
        var hx = sd * 0.72, hy = Math.max(0.42, 1.5 - 1.3 * Math.cos(ap)), hz = 0.06 - 1.3 * Math.sin(ap);
        if (sd > 0) {   // saw blade spinning about its axle
          var br = m.anim * (chasing ? 17 : 3), bc = Math.cos(br), bs = Math.sin(br);
          part(hx, hy, hz, 0.6, 0.6, 0.07, [0.62, 0.64, 0.68], 0, 0.06, 0, br);
          part(hx, hy, hz + 0.05, 0.17, 0.17, 0.05, [0.14, 0.13, 0.12], 0, 0.03, 0, br);
          for (ci = 0; ci < 4; ci++) {
            var tdx = (ci === 0 ? 0.34 : ci === 2 ? -0.34 : 0), tdy = (ci === 1 ? 0.34 : ci === 3 ? -0.34 : 0);
            part(hx + tdx * bc - tdy * bs, hy + tdx * bs + tdy * bc, hz, 0.12, 0.12, 0.06, [0.7, 0.72, 0.76], 0, 0.08, 0, br + 0.78);
          }
        } else {       // two curved steel jaws
          beam(hx, hy + 0.1, hz + 0.08, hx, hy + 0.08, hz + 0.42, 0.1, STEEL, 0, 0.05);
          beam(hx, hy + 0.08, hz + 0.42, hx, hy - 0.1, hz + 0.58, 0.075, [0.6, 0.62, 0.66], 0, 0.05);
          beam(hx, hy - 0.1, hz + 0.08, hx, hy - 0.08, hz + 0.42, 0.1, STEEL, 0, 0.05);
          beam(hx, hy - 0.08, hz + 0.42, hx, hy + 0.1, hz + 0.58, 0.075, [0.6, 0.62, 0.66], 0, 0.05);
        }
      }
    }

    // 9. The Doll — a porcelain plaything in a lace dress, far too small and far too fast, with braided yarn hair and a crooked tin crown.
    function buildDoll() {
      var sd, ci, i, PORC = [0.95, 0.93, 0.9], HAIRC = [0.2, 0.13, 0.08];
      // Porcelain legs, white socks and buckled shoes.
      for (ti = 0; ti < 2; ti++) {
        sd = ti ? 1 : -1;
        part(sd * 0.16, 0.44, 0, 0.15, 0.78, 0.17, PORC, (ti ? -sw : sw) * 0.45, 0.04, 0, 0.02);
        part(sd * 0.16, 0.28, 0.01, 0.18, 0.3, 0.2, [0.93, 0.91, 0.88], 0, 0.04, 0);
        part(sd * 0.17, 0.06, 0.08, 0.2, 0.12, 0.4, [0.08, 0.06, 0.07], 0, 0.04, 0);
        part(sd * 0.17, 0.12, 0.17, 0.08, 0.05, 0.04, [0.85, 0.72, 0.3], 0, 0.1, 0);
      }
      // Bell skirt of the dress, lace hem, apron and a bow tied at the back.
      part(0, 0.66, 0, 0.78, 0.52, 0.72, suit, 0, 0.03, 0);
      part(0, 0.42, 0, 0.85, 0.09, 0.79, [0.93, 0.91, 0.88], 0, 0.04, 0);
      part(0, 0.6, 0.38, 0.36, 0.4, 0.04, [0.96, 0.94, 0.92], 0, 0.05, 0);
      part(-0.1, 0.74, -0.37, 0.17, 0.16, 0.08, shade(suit, 1.1), 0, 0.03, 0, 0.3);
      part(0.1, 0.74, -0.37, 0.17, 0.16, 0.08, shade(suit, 1.1), 0, 0.03, 0, -0.3);
      part(0, 0.74, -0.38, 0.08, 0.08, 0.08, shade(suit, 0.9), 0, 0.03, 0);
      // Bodice, lace collar, puff sleeves.
      part(0, 1.08, 0, 0.46, 0.42, 0.34, suit, 0, 0.03, 0);
      part(0, 1.31, 0, 0.58, 0.08, 0.42, [0.95, 0.93, 0.9], 0, 0.05, 0);
      part(-0.3, 1.2, 0.02, 0.25, 0.26, 0.27, suit, 0, 0.03, 0);
      part(0.3, 1.2, 0.02, 0.25, 0.26, 0.27, suit, 0, 0.03, 0);
      // Porcelain arms with long thin fingers, spread as it reaches for you.
      for (ti = 0; ti < 2; ti++) {
        sd = ti ? 1 : -1;
        var ap = (chasing ? -1.05 : (waiting ? -0.3 : -0.06)) + (ti ? -sw * 0.42 : sw * 0.42);
        part(sd * 0.32, 1.18 - 0.3 * Math.cos(ap), 0.04 - 0.3 * Math.sin(ap), 0.11, 0.6, 0.12, PORC, ap, 0.05, 0);
        part(sd * 0.32, 1.18 - 0.56 * Math.cos(ap), 0.04 - 0.56 * Math.sin(ap), 0.09, 0.07, 0.1, [0.9, 0.88, 0.86], ap, 0.05, 0);
        var hy = 1.18 - 0.64 * Math.cos(ap), hz = 0.04 - 0.64 * Math.sin(ap);
        part(sd * 0.32, hy, hz, 0.14, 0.18, 0.1, PORC, ap, 0.05, 0);
        for (ci = -1; ci <= 1; ci++) beam(sd * 0.32 + ci * 0.045, hy - 0.06 * Math.cos(ap), hz - 0.06 * Math.sin(ap), sd * 0.32 + ci * 0.065, hy - 0.28 * Math.cos(ap), hz - 0.28 * Math.sin(ap) + 0.04, 0.03, PORC, 0, 0.05);
      }
      // Oversized uncanny head: cracked porcelain, huge glass eyes, hinge jaw with needle teeth.
      headFrame = true;
      part(0, 1.72, 0.06, 0.64, 0.62, 0.58, PORC, 0, 0.06, 0);
      part(0, 1.91, 0, 0.66, 0.32, 0.6, HAIRC, 0.05, 0, 0);
      part(0, 1.91, 0.29, 0.6, 0.14, 0.08, HAIRC, 0.2, 0, 0);
      part(-0.21, 1.74, 0.355, 0.03, 0.28, 0.02, [0.2, 0.18, 0.16], 0.45, 0, 0, 0.3);
      part(-0.14, 1.62, 0.355, 0.16, 0.025, 0.02, [0.2, 0.18, 0.16], 0, 0, 0);
      part(0.22, 1.87, 0.34, 0.09, 0.11, 0.02, [0.25, 0.2, 0.18], 0, 0, 0);
      part(-0.16, 1.74, 0.35, 0.27, 0.25, 0.04, [0.03, 0.02, 0.02], 0, 0, 0);
      part(0.16, 1.74, 0.35, 0.27, 0.25, 0.04, [0.03, 0.02, 0.02], 0, 0, 0);
      eyeBall(-0.16, 1.74, 0.37, 0.115, 0.115, 0.16);
      eyeBall(0.16, 1.74, 0.37, 0.115, 0.115, -0.16);
      part(-0.16, 1.9, 0.36, 0.2, 0.03, 0.02, HAIRC, -0.22, 0, 0);
      part(0.16, 1.9, 0.36, 0.2, 0.03, 0.02, HAIRC, 0.22, 0, 0);
      part(0, 1.65, 0.37, 0.06, 0.06, 0.05, PORC, 0, 0.05, 0);
      part(-0.24, 1.6, 0.33, 0.12, 0.1, 0.02, [0.86, 0.5, 0.5], 0, 0.05, 0);
      part(0.24, 1.6, 0.33, 0.12, 0.1, 0.02, [0.86, 0.5, 0.5], 0, 0.05, 0);
      var jy = 1.47 - open * 0.04, fk = look.fangs || 0.5;
      part(0, 1.53, 0.355, 0.28, 0.045 + open * 0.09, 0.04, [0.12, 0.03, 0.04], 0, 0, 0);
      part(0, jy, 0.3, 0.3, 0.08, 0.26, [0.94, 0.92, 0.88], 0.08 + open * 0.42, 0.04, 0);
      for (ci = -2; ci <= 2; ci++) {
        part(ci * 0.05, 1.51, 0.37, 0.024, 0.09 * fk, 0.02, [0.94, 0.92, 0.84], Math.PI, 0.08, TEETHP);
        if (ci < 2) part(ci * 0.055 + 0.03, jy + 0.06, 0.39 - Math.abs(ci + 0.5) * 0.02, 0.022, 0.08 * fk, 0.02, [0.94, 0.92, 0.84], 0, 0.08, TEETHP);
      }
      // Yarn braids hanging either side with red ribbons.
      for (sd = -1; sd <= 1; sd += 2) {
        beam(sd * 0.34, 1.86, 0.06, sd * 0.46, 1.38, 0.16, 0.14, HAIRC, 0);
        beam(sd * 0.46, 1.38, 0.16, sd * 0.42, 1.14, 0.22, 0.09, HAIRC, 0);
        part(sd * 0.45, 1.36, 0.18, 0.16, 0.06, 0.12, [0.8, 0.2, 0.3], 0, 0.08, 0);
      }
      // A crooked tin crown on the head (extra: 'crown').
      part(0, 2.07, 0.03, 0.36, 0.06, 0.34, [0.85, 0.72, 0.3], 0.14, 0.08, 0, 0.1);
      for (i = 0; i < 4; i++) {
        part(-0.12 + i * 0.08, 2.17, 0.03 + (i - 1.5) * 0.008, 0.05, 0.17, 0.05, [0.88, 0.75, 0.32], 0.14, 0.1, 0, 0.1);
        part(-0.12 + i * 0.08, 2.26, 0.045, 0.045, 0.045, 0.045, [0.9, 0.2, 0.3], 0.14, 0.4, 0);
      }
      headFrame = false;
      // Sparse pale strands escaped from the yarn (tufts 0.4).
      for (i = 0; i < 3; i++) hairCard(i < 2 ? -0.3 : 0.3, 1.3, -0.04, 0.2, 0.06, 3.1, i * 5 + 6, Math.sin(ph + i) * 0.1);
    }

    var kind = look.kind || 'brute';
    if (kind === 'bloat') buildBloat();
    else if (kind === 'stilt') buildStilt();
    else if (kind === 'wraith') buildWraith();
    else if (kind === 'spider') buildSpider();
    else if (kind === 'hulk') buildHulk();
    else if (kind === 'hound') buildHound();
    else if (kind === 'metal') buildMetal();
    else if (kind === 'doll') buildDoll();
    else buildBrute();
  }

  // The hanging wall slab: upright (hung from the ceiling) while 'up', swinging down flat on impact.
  function drawHang(dyn, pt) {
    var h = world.hang; if (!h) return;
    var p = G.player;
    if (Math.hypot(h.x - p.x, h.z - p.z) > 26) return;
    var fall = h.state === 'falling' ? clamp(h.t / (h.fallDur || HANG_FALL_DUR), 0, 1) : (h.state === 'down' ? 1 : 0);
    var f = fall * fall;   // accelerates all the way down
    var pitch = h.state === 'up' ? (-Math.PI / 2 + Math.sin(pt * 1.1) * 0.025) : -Math.PI / 2 * (1 - f);
    var hangY = HANG_HANG_Y, downY = h.t / 2 + 0.03;
    var cy = hangY + (downY - hangY) * f;
    var cyw = Math.cos(h.yaw), syw = Math.sin(h.yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    function part(pool, ox, oy, oz, sx, sy, sz, tint, em) {
      var wx = h.x + cyw * ox + syw * sp * oy + syw * cp * oz;
      var wy = cy + cp * oy - sp * oz;
      var wz = h.z - syw * ox + cyw * sp * oy + cyw * cp * oz;
      dyn.push({ pool: pool, x: wx, y: wy, z: wz, yaw: h.yaw, pitch: pitch, sx: sx, sy: sy, sz: sz, tint: tint, emissive: em || 0 });
    }
    // Concrete slab, steel edge ribs, hazard stripes and two amber warning lamps.
    part(0, 0, 0, 0, h.w, h.t, h.h, [0.56, 0.54, 0.5], 0.04);
    part(4, 0, 0, -h.h * 0.31, h.w * 0.95, h.t + 0.03, 0.3, [1, 0.72, 0.16], 0.12);
    part(4, 0, 0, h.h * 0.39, h.w * 0.95, h.t + 0.03, 0.12, [1, 0.72, 0.16], 0.12);
    part(0, 0, h.t / 2 + 0.02, h.h * 0.08, h.w * 0.98, 0.06, 0.14, [0.26, 0.26, 0.28], 0);
    part(0, 0, -h.t / 2 - 0.02, h.h * 0.08, h.w * 0.98, 0.06, 0.14, [0.26, 0.26, 0.28], 0);
    part(0, 0, h.t / 2 + 0.03, -h.h * 0.08, 0.16, 0.04, 0.16, [1, 0.32, 0.08], 1.4);
    part(0, 0, -h.t / 2 - 0.03, -h.h * 0.08, 0.16, 0.04, 0.16, [1, 0.32, 0.08], 1.4);
    // Chains at the four top corners while it hangs; snapped stubs once it has dropped.
    for (var sx = -1; sx <= 1; sx += 2) for (var sz = -1; sz <= 1; sz += 2) {
      var ox = sx * h.w * 0.36, dx = cyw * ox, dz = -syw * ox;
      if (h.state === 'up') {
        dyn.push({ pool: 9, x: h.x + dx, y: 4.46, z: h.z + dz, yaw: h.yaw, pitch: 0, sx: 0.07, sy: 0.24, sz: 0.07, tint: [0.3, 0.3, 0.32], emissive: 0 });
      } else if (sz > 0) {
        dyn.push({ pool: 9, x: h.x + dx, y: 4.24, z: h.z + dz, yaw: h.yaw, pitch: 0, sx: 0.06, sy: 0.6, sz: 0.06, tint: [0.3, 0.3, 0.32], emissive: 0 });
      }
    }
    // Dust kicked out from under the slab as it slams down.
    if (h.state === 'down' && h.t < 1.3) {
      for (var d = 0; d < 14; d++) {
        var a = d * 0.9, dr = 0.8 + h.t * (1.2 + (d % 3) * 0.4);
        var ds = 0.04 + h.t * 0.09;
        var exx = (h.yaw ? h.h / 2 : h.w / 2) * 0.7, ezz = (h.yaw ? h.w / 2 : h.h / 2) * 0.7;
        dyn.push({ pool: 0, dust: 1, x: h.x + Math.cos(a) * dr * exx, y: 0.12 + h.t * 0.35 + (d % 4) * 0.05, z: h.z + Math.sin(a) * dr * ezz,
          yaw: d, pitch: 0, sx: ds, sy: ds, sz: ds, tint: [0.72, 0.68, 0.58], emissive: 0.04 });
      }
    }
  }

  // Multi-task fittings: wall breaker stations and the relay crate with its floor socket.
  function drawTasks(dyn, pt) {
    var i, b, sy, cy;
    for (i = 0; i < (world.breakers || []).length; i++) {
      b = world.breakers[i]; sy = Math.sin(b.yaw); cy = Math.cos(b.yaw);
      var bx = b.x + sy * 0.16, bz = b.z + cy * 0.16;
      var pulse = 0.75 + 0.25 * Math.sin(pt * (b.active ? 7 : 3) + i * 1.7);
      var hc = b.pulled ? [0.32, 0.85, 0.42] : (b.active ? [1.3 * pulse, 0.34 * pulse, 0.16 * pulse] : [0.72, 0.2, 0.12]);
      var tint = b.pulled ? [0.72, 0.82, 0.76] : [0.92, 0.78, 0.74];
      dyn.push({ pool: 0, x: bx, y: 1.46, z: bz, yaw: b.yaw, pitch: 0, sx: 0.48, sy: 0.66, sz: 0.15, tint: tint, emissive: b.pulled ? 0.1 : 0.04 });
      // Hazard-striped handle: down when idle, thrown up once pulled.
      var hy = b.pulled ? 1.62 : 1.35;
      dyn.push({ pool: 4, x: b.x + sy * (0.27 + (b.pulled ? 0.08 : 0)) , y: hy, z: b.z + cy * (0.27 + (b.pulled ? 0.08 : 0)), yaw: b.yaw, pitch: b.pulled ? -0.55 : 0.5, sx: 0.2, sy: 0.11, sz: 0.12, tint: b.pulled ? [0.62, 1.0, 0.72] : [1.2, 0.82, 0.55], emissive: b.pulled ? 0.35 : 0.08 });
      // Status lamp above the box.
      dyn.push({ pool: 0, x: b.x + sy * 0.26, y: 1.89, z: b.z + cy * 0.26, yaw: b.yaw, pitch: 0, sx: 0.12, sy: 0.1, sz: 0.09, tint: hc, emissive: 1.0 });
      // Conduit pipe running up the wall from the station.
      dyn.push({ pool: 9, x: b.x + sy * 0.09, y: 2.5, z: b.z + cy * 0.09, yaw: b.yaw, pitch: 0, sx: 0.09, sy: 1.25, sz: 0.09, tint: [0.42, 0.46, 0.5], emissive: 0 });
    }
    if (!world.haul) return;
    var h = world.haul, tx = h.sx, tz = h.sz, cx = h.x, cz = h.z;
    // Floor socket: a dark recessed cradle with a hazard rim.
    dyn.push({ pool: 4, x: tx, y: 0.03, z: tz, yaw: 0, pitch: 0, sx: 0.86, sy: 0.06, sz: 0.86, tint: [1.05, 0.8, 0.42], emissive: 0.16 + (G.haul ? 0.12 * Math.sin(pt * 6) : 0) });
    dyn.push({ pool: 0, x: tx, y: 0.055, z: tz, yaw: 0, pitch: 0, sx: 0.62, sy: 0.07, sz: 0.62, tint: [0.3, 0.33, 0.38], emissive: 0.05 });
    // Socket posts at the four corners so the target reads as a dock from a distance.
    for (var k = 0; k < 4; k++) {
      var pa = k * Math.PI / 2 + Math.PI / 4;
      dyn.push({ pool: 0, x: tx + Math.cos(pa) * 0.44, y: 0.12, z: tz + Math.sin(pa) * 0.44, yaw: pa, pitch: 0, sx: 0.09, sy: 0.2, sz: 0.09, tint: [0.85, 0.55, 0.22], emissive: 0.35 });
    }
    if (G.haul) { cx = G.haul.x; cz = G.haul.z; }
    var seated = G.haul && G.haul.seated;
    var cTint = seated ? [0.72, 1.0, 0.78] : [0.96, 0.9, 0.8];
    // Relay crate: strapped wooden crate with a steel cap and hazard straps.
    dyn.push({ pool: 10, x: cx, y: 0.36, z: cz, yaw: G.haul ? G.haul.yaw : 0.18, pitch: 0, sx: 0.6, sy: 0.72, sz: 0.6, tint: cTint, emissive: seated ? 0.32 : 0.04 });
    dyn.push({ pool: 4, x: cx, y: 0.73, z: cz, yaw: G.haul ? G.haul.yaw : 0.18, pitch: 0, sx: 0.66, sy: 0.07, sz: 0.66, tint: G.haul ? [1.25, 0.82, 0.34] : [0.86, 0.64, 0.32], emissive: G.haul ? 0.24 : 0.08 });
    dyn.push({ pool: 0, x: cx, y: 0.79, z: cz, yaw: G.haul ? G.haul.yaw : 0.18, pitch: 0, sx: 0.36, sy: 0.07, sz: 0.36, tint: [0.64, 0.68, 0.74], emissive: 0.06 });
    // Beacon on top so the crate is findable in the dark.
    dyn.push({ pool: 0, x: cx, y: 0.88, z: cz, yaw: 0, pitch: 0, sx: 0.1, sy: 0.1, sz: 0.1, tint: G.haul ? [1.5, 0.42, 0.18] : [1.2, 0.8, 0.3], emissive: 1.0 });
  }

  function render() {
    if (!engine || !world || world.zone < 0) return;
    engine.resize();
    var p = G.player, L = world.look, m = G.mon;
    var ex = p.x, ey = p.eyeH + Math.sin(p.bob) * (p.crouch ? 0.02 : 0.035) + Math.sin(world.time * 1.7) * 0.012, ez = p.z, yaw = p.yaw, pitch = p.pitch;
    if (p.shakeT > 0) { ex += (Math.random() - 0.5) * 0.14 * p.shakeT; ey += (Math.random() - 0.5) * 0.12 * p.shakeT; }
    var lit = p.torch && p.battery > 0 && !G.hide.on;
    var extra = [{ x: ex, y: ey - 0.07, z: ez, r: 0.6, g: 0.56, b: 0.5, intensity: lit ? 0.8 : 0.5, radius: lit ? 8.5 : 6.0 }];
    if (lit) {
      var sy = Math.sin(yaw), cy = Math.cos(yaw);
      extra.push({ x: ex + sy * 1.2, y: ey - 0.07 + Math.sin(pitch) * 1.2, z: ez + cy * 1.2, r: 1.0, g: 0.9, b: 0.72, intensity: 2.4, radius: 14.5 });
      extra.push({ x: ex + sy * 3.4, y: ey - 0.12 + Math.sin(pitch) * 3.4, z: ez + cy * 3.4, r: 1.0, g: 0.93, b: 0.8, intensity: 1.7, radius: 18 });
    }
    var dyn = [];
    if (m && !m.dead) {
      var lk = m.look, eye = lk.eye, msc = lk.scale || 1, dazed = m.stun > 0;
      var headDrop = dazed ? -0.4 * msc : (m.state === 'wait' ? -0.08 * msc : 0);
      var hyw = m.yaw + (m.headYaw || 0), hyY = (lk.eyeY != null ? lk.eyeY : 1.92) * msc * MON_TALL + headDrop;
      var eyeOff = (lk.eyeZ != null ? lk.eyeZ : 0.42) * msc;
      extra.push({ x: m.x + Math.sin(hyw) * eyeOff, y: hyY, z: m.z + Math.cos(hyw) * eyeOff, r: eye[0], g: eye[1], b: eye[2],
        intensity: dazed ? 0.15 : (m.state === 'wait' ? 1.85 : (m.state === 'chase' ? 1.45 : 0.65)), radius: 5.2 + msc });
      // While it stalks you, a second light glows from inside its body (furnace, glowing cracks or torn-open chest).
      var chY = (lk.chestY != null ? lk.chestY : 1.2) * msc * MON_TALL, chZ = (lk.chestZ != null ? lk.chestZ : 0.3) * msc;
      if (!dazed && m.state !== 'patrol') extra.push({ x: m.x + Math.sin(m.yaw) * chZ, y: chY, z: m.z + Math.cos(m.yaw) * chZ, r: 0.75, g: 0.05, b: 0.03, intensity: 0.55, radius: 3.0 });
      buildMonsterDyn(m, dyn);
    }
    // Floor tools glint in the dark so you can spot them; a thrown one tumbles through the air.
    var pt = world.time;
    for (var pi = 0; pi < world.pickups.length; pi++) {
      var pk = world.pickups[pi]; if (pk.taken) continue;
      var pcol = TOOLS[pk.kind] ? TOOLS[pk.kind].c : [0.7, 0.7, 0.7];
      drawTool(dyn, pk.kind, pk.x, 0.02 + 0.025 * Math.sin(pt * 2.4 + pi * 1.7), pk.z, pk.yaw, pcol, 0.5);
    }
    // Power cells: one lying loose on the floor (unless it is in your hands), one seated in its cradle.
    for (var cci = 0; cci < world.cells.length; cci++) {
      var ccl = world.cells[cci], ccol = cellTint(ccl.kind);
      if (ccl.done) drawCell(dyn, ccl.sx + Math.sin(ccl.syaw) * 0.05, 1.32, ccl.sz + Math.cos(ccl.syaw) * 0.05, ccl.syaw, ccol, 0.92);
      else if (G.carryCell !== ccl) drawCell(dyn, ccl.x, 0.19, ccl.z, ccl.yaw, ccol, 0.5 + 0.18 * Math.sin(pt * 4.5 + cci * 2.1));
    }
    if (G.proj && !(G.proj.delay > 0)) drawTool(dyn, G.proj.kind, G.proj.x, G.proj.y, G.proj.z, G.proj.spin * 0.6, TOOLS[G.proj.kind].c, 0.35, G.proj.spin);

    // Dust motes hanging in the air, anchored to a 3 m grid around you so they catch the torch and lamps.
    var gcx = Math.floor(p.x / 3 + 0.5) * 3, gcz = Math.floor(p.z / 3 + 0.5) * 3;
    for (var di = 0; di < 40; di++) {
      var dxx = gcx + ((di * 73.13) % 9) - 4.5 + 0.3 * Math.sin(pt * 0.31 + di * 1.9);
      var dyy = 0.2 + ((di * 37.7) % 100) / 100 * 2.9 + 0.16 * Math.sin(pt * 0.23 + di * 2.3);
      var dzz = gcz + ((di * 51.7) % 9) - 4.5 + 0.3 * Math.cos(pt * 0.27 + di * 2.7);
      var dsz = 0.011 + (di % 3) * 0.005;
      dyn.push({ pool: 0, dust: 1, x: dxx, y: dyy, z: dzz, yaw: di, pitch: 0, sx: dsz, sy: dsz, sz: dsz, tint: [0.82, 0.78, 0.66], emissive: 0.05 });
    }
    // Collapsed ceilings (dynamic, see world.lowParts) — the stalker shoves them down as it crosses.
    var lows = world.lowDefs || [];
    for (var ci = 0; ci < lows.length; ci++) {
      var ld = lows[ci], pu = ld.push || 0;
      for (var cj = 0; cj < ld.parts.length; cj++) {
        var cp = ld.parts[cj];
        if (Math.hypot(cp.x - ex, cp.z - ez) > 22) continue;
        dyn.push({ pool: cp.pool, x: cp.x, y: cp.y - cp.sink * pu, z: cp.z, yaw: cp.yaw + cp.tilt * pu, pitch: 0,
          sx: cp.sx, sy: cp.sy, sz: cp.sz, tint: [1, 1, 1], emissive: 0 });
      }
      // Dust kicked off the beams as they drop.
      if (ld.pushed && ld.pushAge < 1.1) {
        for (var dj = 0; dj < 9; dj++) {
          var da = dj * 0.7 + ci * 1.3, dr = 0.25 + ld.pushAge * (0.5 + (dj % 3) * 0.22);
          var ds = 0.03 + ld.pushAge * 0.06;
          dyn.push({ pool: 0, dust: 1, x: ld.x + Math.cos(da) * dr * ld.hx, y: 0.9 - ld.pushAge * 0.45 + (dj % 4) * 0.05, z: ld.z + Math.sin(da) * dr * ld.hz,
            yaw: dj, pitch: 0, sx: ds, sy: ds, sz: ds, tint: [0.7, 0.66, 0.56], emissive: 0.04 });
        }
      }
    }
    drawTasks(dyn, pt);
    drawHang(dyn, pt);
    buildHandsDyn(p, dyn, ex, ey, ez, yaw, pitch, pt);

    engine.renderView({
      vp: { x: ex, y: ey, z: ez, yaw: yaw, pitch: pitch, fov: G.fov || S.fov },
      fog: L.fog, fogDensity: L.density, gamma: S.gamma, threat: G.threat || 0,
      lights: world.collectLights(world.time, extra), dyn: dyn
    }, { x: 0, y: 0, w: engine.width, h: engine.height });
  }

  // ---- Per-frame simulation ----------------------------------------------------
  function step(dt) {
    var p = G.player, m = G.mon;
    if (G.sayT > 0) { G.sayT -= dt; if (G.sayT <= 0) els.subtitle.textContent = ''; }
    if (G.toastT > 0) { G.toastT -= dt; if (G.toastT <= 0) els.toast.classList.remove('on'); }
    if (G.hintT > 0) { G.hintT -= dt; if (G.hintT <= 0) els.hintLine.classList.add('gone'); }

    var dist = m ? Math.hypot(m.x - p.x, m.z - p.z) : 99;
    var active = G.state === 'playing' || G.state === 'puzzle' || G.state === 'paused';
    var chasing = !!(m && m.state === 'chase');
    var target = 0;
    if (G.state === 'playing' || G.state === 'puzzle') {
      target = chasing ? clamp(1 - dist / 16, 0.35, 1) : clamp(1 - dist / 12, 0, 0.5);
      if (G.hide.on) target = Math.max(target, clamp(1 - dist / 8, 0, 0.9));
    }
    G.threat = (G.threat || 0) + (target - (G.threat || 0)) * Math.min(1, dt * (active ? 4 : 1.5));

    // FOV kicks open when you sprint or when it is chasing you — the classic panic-rush stretch.
    var fovT = S.fov + (chasing && G.state === 'playing' ? 5 : 0) + (p.sprinting ? 3 : 0);
    if (G.fov == null) G.fov = fovT;
    G.fov += (fovT - G.fov) * Math.min(1, dt * 6);

    var pan = 0;
    if (m) { var a = normAng(Math.atan2(m.x - p.x, m.z - p.z) - p.yaw); pan = clamp(-Math.sin(a), -1, 1); }
    sound.tick(dt, {
      hidden: G.hide.on, paused: G.state === 'paused' || G.state === 'caught' || G.state === 'win' || G.state === 'puzzle',
      threat: G.threat, monsterDist: dist, monsterVisible: G.state === 'playing' || G.state === 'paused', chasing: chasing, monsterPan: pan
    });

    if (G.state === 'playing' || G.state === 'puzzle') {
      world.update(dt);
      if (G.state === 'playing') {
        G.time += dt; updatePlayer(dt); updateProjectile(dt);
        if (G.multi && G.multi.active) stalkerKnows(G.player.x, G.player.z, false);
        // Distant screams of other workers being caught: only while you are actually walking around.
        if (!G.hide.on && G.player.moving) {
          G.ambient.screamT -= dt;
          if (G.ambient.screamT <= 0) { G.ambient.screamT = 9 + Math.random() * 9; triggerScream(); }
        }
      }
      if (m && (G.state === 'playing' || G.state === 'puzzle')) updateMonster(dt);
      updateCollapses(dt);
      updateHang(dt);
      if (G.state === 'puzzle' && G.puz) {
        G.puz.drawT = (G.puz.drawT || 0) - dt;
        if (G.puz.extraDraw && G.puz.drawT <= 0) { G.puz.drawT = 0.07; G.puz.extraDraw(); }
      }
      if (G.state === 'playing') updateInteract();
      updateBars();
    }
    els.threat.classList.toggle('on', !!chasing && G.state === 'playing');
    // Let the silhouetted stalker show through the puzzle overlay while it stands there waiting.
    els.puzzle.classList.toggle('loom', !!(m && m.state === 'wait' && G.state === 'puzzle'));
  }

  var lastT = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (!lastT) lastT = now;
    var dt = Math.min(0.05, Math.max(0, (now - lastT) / 1000)); lastT = now;
    step(dt);
    render();
  }

  // ---- Input & UI wiring ---------------------------------------------------------
  function applySettings() {
    els.setSens.value = S.sens; els.setFov.value = S.fov; els.setVol.value = S.vol; els.setGamma.value = S.gamma;
    els.setGore.checked = S.gore; els.setInvert.checked = S.invert;
    els.sensOut.textContent = Number(S.sens).toFixed(1);
    els.fovOut.textContent = String(Math.round(S.fov));
    els.volOut.textContent = String(Math.round(S.vol));
    els.gammaOut.textContent = Number(S.gamma).toFixed(1);
    if (sound) { sound.setVolume(S.vol / 100); sound.setIntense(S.gore); }
  }
  function openHow() { if (G.state === 'how') return; G.howFrom = G.state; G.state = 'how'; show(els.how, true); }
  function closeHow() {
    if (G.state !== 'how') return;
    show(els.how, false); G.state = 'menu'; show(els.menu, true);
  }
  function giveHint() {
    var pz = G.puz; if (!pz || pz.answered) return;
    els.pzHintText.textContent = 'HINT · ' + pz.p.hint;
    if (!pz.hintUsed) { pz.hintUsed = true; G.hints++; writeSave(); }
    sound.click();
  }

  function wireUI() {
    function on(el, ev, fn) { if (el) el.addEventListener(ev, fn); }
    // Menu
    on(els.btnNew, 'click', function () { sound.init(); startGame(false); });
    on(els.btnContinue, 'click', function () { sound.init(); startGame(true); });
    on(els.btnHow, 'click', function () { sound.click(); openHow(); });
    on(els.btnHowClose, 'click', function () { sound.click(); closeHow(); });
    Array.prototype.forEach.call(els.difficulty.querySelectorAll('button'), function (b) {
      on(b, 'click', function () { setDifficulty(b.getAttribute('data-diff')); sound.select(); });
    });
    // Pause
    on(els.btnResume, 'click', function () { sound.click(); resumeGame(); });
    on(els.btnRestart, 'click', function () { sound.click(); sectorRestart(); });
    on(els.btnQuit, 'click', function () { sound.click(); toMenu(); });
    // Caught / win
    on(els.btnRetry, 'click', function () { sound.click(); sectorRestart(); });
    on(els.btnCaughtMenu, 'click', function () { sound.click(); toMenu(); });
    on(els.btnAgain, 'click', function () { sound.click(); startGame(false); });
    on(els.btnWinMenu, 'click', function () { sound.click(); toMenu(); });
    // Puzzle
    on(els.pzClose, 'click', function () { sound.click(); closePuzzleByPlayer(); });
    on(els.pzHintBtn, 'click', giveHint);
    on(els.pzSubmit, 'click', function () { submitAnswer(); });
    // Settings
    on(els.setSens, 'input', function () { S.sens = Number(els.setSens.value) || 1; saveSettings(); applySettings(); });
    on(els.setFov, 'input', function () { S.fov = Number(els.setFov.value) || 76; saveSettings(); applySettings(); });
    on(els.setGamma, 'input', function () { S.gamma = Number(els.setGamma.value) || 1; saveSettings(); applySettings(); });
    on(els.setVol, 'input', function () { S.vol = Number(els.setVol.value); saveSettings(); applySettings(); });
    on(els.setGore, 'change', function () { S.gore = els.setGore.checked; saveSettings(); applySettings(); });
    on(els.setInvert, 'change', function () { S.invert = els.setInvert.checked; saveSettings(); applySettings(); });

    // Pointer lock
    document.addEventListener('pointerlockchange', function () {
      G.locked = document.pointerLockElement === els.canvas;
      if (G.locked) { G.wantLock = false; flash(); }
      else if (G.state === 'playing' && !G.wantLock) pauseGame();
      updateLockOverlay();
    });
    document.addEventListener('pointerlockerror', function () { G.wantLock = true; updateLockOverlay(); });

    // Left click while playing: hands are empty → stretch out and grab; holding tools → throw.
    document.addEventListener('mousedown', function (ev) {
      if (ev.button !== 0 || G.state !== 'playing' || !G.locked) return;
      var t = ev.target;
      if (t && t.closest && t.closest('button, input, .screen, #puzzle')) return;
      useHands();
    });

    // Click to (re)capture the mouse while playing.
    document.addEventListener('click', function (ev) {
      if (G.state === 'playing' && !G.locked) {
        var t = ev.target;
        if (t && t.closest && t.closest('button, input, .screen, #puzzle')) return;
        G.wantLock = true; requestLock();
      }
    });

    document.addEventListener('mousemove', function (ev) {
      if (G.state !== 'playing' || !G.locked) return;
      var p = G.player, mx = ev.movementX || 0, my = (ev.movementY || 0) * (S.invert ? -1 : 1);
      var k = 0.0021 * S.sens;
      if (G.hide.on && G.hide.locker) {
        var lk = G.hide.locker;
        p.yaw = lk.yaw + clamp(normAng(p.yaw - lk.yaw) + mx * k, -0.55, 0.55);
        p.pitch = clamp(p.pitch - my * k, -0.3, 0.3);
      } else {
        p.yaw = normAng(p.yaw - mx * k);
        p.pitch = clamp(p.pitch - my * k, -1.3, 1.3);
      }
    });

    var KEYMAP = { w: 'w', ArrowUp: 'w', s: 's', ArrowDown: 's', a: 'a', ArrowLeft: 'a', d: 'd', ArrowRight: 'd', shift: 'shift' };
    // Browsers report Shift as 'Shift' (or only via ev.code) and letters as uppercase while Shift is held.
    function keyOf(ev) {
      var key = ev.key || '';
      if (key === 'Shift' || ev.code === 'ShiftLeft' || ev.code === 'ShiftRight') return 'shift';
      return key.length === 1 ? key.toLowerCase() : key;
    }
    window.addEventListener('keydown', function (ev) {
      var key = keyOf(ev);
      if (key === 'Escape') {
        if (G.state === 'puzzle') { ev.preventDefault(); closePuzzleByPlayer(); }
        else if (G.state === 'how') { closeHow(); }
        else if (G.state === 'paused' && !ev.repeat) { resumeGame(); }
        else if (G.state === 'playing') { ev.preventDefault(); pauseGame(); if (document.pointerLockElement) document.exitPointerLock(); }
        return;
      }
      if (G.state === 'how') { if (!ev.repeat) closeHow(); return; }
      if (G.state === 'puzzle') {
        if (key === 'Enter' && !ev.repeat) {
          var t = ev.target;
          if (t && t.tagName === 'BUTTON') return;     // a focused button handles its own Enter
          ev.preventDefault(); submitAnswer();
        }
        return;
      }
      if (G.state !== 'playing') return;
      var k = KEYMAP[key];
      if (k) { G.keys[k] = true; if (key.indexOf('Arrow') === 0) ev.preventDefault(); return; }
      if (ev.repeat) return;
      if (key === 'e') interact();
      else if (key === 'f') toggleTorch();
      else if (key === 'c') toggleCrouch();
      else if (key === ' ') ev.preventDefault();
    });
    window.addEventListener('keyup', function (ev) {
      var key = keyOf(ev);
      var k = KEYMAP[key]; if (k) G.keys[k] = false;
    });
    window.addEventListener('blur', function () { G.keys = {}; });
    window.addEventListener('resize', function () { if (engine) engine.resize(); });
  }

  // ---- Boot ------------------------------------------------------------------------
  function boot() {
    try { engine = new window.Engine(els.canvas); }
    catch (err) {
      var mc = els.menu.querySelector('.menu-actions');
      if (mc) { clear(mc); mc.appendChild(makeEl('p', 'fineprint', 'This browser could not start WebGL, which the 3D factory needs. Try current Chrome, Firefox, Edge or Safari with hardware acceleration on.')); }
      return;
    }
    world = new window.World(engine);
    sound = new window.Sound();
    engine.resize();
    setDifficulty(G.diffName);
    applySettings();
    wireUI();
    els.btnContinue.classList.toggle('hidden', !readSave());
    show(els.menu, true); show(els.hud, false);
    window.__AW = {
      G: G, S: S, els: els, makeEl: makeEl, clear: clear, show: show, say: say, flash: flash, hitFlash: hitFlash,
      updateHUD: updateHUD, updateBars: updateBars, writeSave: writeSave, setDifficulty: setDifficulty, nextTermInZone: nextTermInZone,
      requestLock: requestLock, updateLockOverlay: updateLockOverlay, DIFFS: DIFFS,
      TOOLS: TOOLS, SKIN: SKIN, SLEEVE: SLEEVE, CUFF: CUFF, BLOOD: BLOOD, BLOOD_D: BLOOD_D,
      get engine() { return engine; }, get world() { return world; }, get sound() { return sound; },
      set engine(v) { engine = v; }, set world(v) { world = v; }, set sound(v) { sound = v; },
      startGame: startGame, loadSector: loadSector, openPuzzle: openPuzzle, buildGrid: buildGrid, step: step
    };
    requestAnimationFrame(frame);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
