/* Amber Works: Night Shift — 108 deterministic quick-fire security puzzles.
   Pure data + logic, shared by the browser UI and Node verification tests. */
(function (root) {
  'use strict';

  var PER_ZONE = 12;
  var ZONE_COUNT = 9;
  var TOTAL = PER_ZONE * ZONE_COUNT;

  var SECTORS = [
    { name: 'Loading Bay',     tag: 'DOCK 01 · INBOUND FREIGHT' },
    { name: 'Injection Moulding', tag: 'PRESS HALL · 240°C' },
    { name: 'Assembly Line',   tag: 'LINE 3 · CHASSIS & FACES' },
    { name: 'Paint & Polish',  tag: 'BOOTH 2 · SOLVENT FOG' },
    { name: 'Quality Control', tag: 'INSPECTION · PASS / DESTROY' },
    { name: 'Packaging',       tag: 'WAREHOUSE · SHIPMENT 09' },
    { name: 'Cold Storage',    tag: 'BAY 7 · KEEP CLOSED' },
    { name: 'Maintenance',     tag: 'SUB-LEVEL · LIVE STEAM' },
    { name: 'The Dollhouse',   tag: 'EXECUTIVE FLOOR · EXIT' }
  ];

  var COLORS = [
    { name: 'Red', hex: '#ff4b3e' }, { name: 'Blue', hex: '#3d8bff' },
    { name: 'Yellow', hex: '#ffd23f' }, { name: 'Green', hex: '#47d16c' },
    { name: 'Orange', hex: '#ff8a2b' }, { name: 'Purple', hex: '#9b5cff' },
    { name: 'White', hex: '#f2efe7' }, { name: 'Pink', hex: '#ff7eb6' }
  ];

  function rngFor(runSeed, index) {
    var a = (runSeed ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(r, arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function pick(r, arr) { return arr[Math.floor(r() * arr.length)]; }
  function ri(r, lo, hi) { return lo + Math.floor(r() * (hi - lo + 1)); }
  function asOpt(o) { return typeof o === 'string' ? { label: o } : o; }
  function choose(r, correct, distractors) {
    var right = asOpt(correct), pool = [right];
    shuffle(r, distractors).forEach(function (d) {
      var o = asOpt(d);
      if (o.label !== right.label && !pool.some(function (x) { return x.label === o.label; })) pool.push(o);
    });
    var opts = shuffle(r, pool);
    return { options: opts, answer: opts.indexOf(right) };
  }
  function numberChoice(r, correct, n, spread) {
    n = n || 4; spread = spread || 6;
    var vals = [correct], guard = 0;
    while (vals.length < n && guard++ < 200) {
      var v = correct + ri(r, -spread, spread);
      if (v >= 0 && vals.indexOf(v) === -1) vals.push(v);
    }
    return choose(r, String(correct), vals.slice(1).map(String));
  }
  function gridShape(symbol, count, decoy, r, total) {
    total = total || 16;
    var cells = [];
    for (var i = 0; i < total; i++) cells.push(i < count ? symbol : decoy);
    return shuffle(r, cells);
  }

  // Builders are registered in the order used to pick the puzzle type.
  var GENS = [];
  function reg(type, title, build) { GENS.push({ type: type, title: title, build: build }); }

  reg('odd', 'ODD SIGNAL', function (r) {
    var pairs = [['◆', '●'], ['▲', '■'], ['★', '☆'], ['✚', '✕'], ['☾', '●'], ['☰', '≡']];
    var pair = pick(r, pairs), odd = ri(r, 0, 15), cols = 4;
    var cells = [];
    for (var i = 0; i < 16; i++) cells.push(i === odd ? pair[1] : pair[0]);
    return {
      mode: 'odd', grid: cells, cols: cols, answer: odd,
      prompt: 'One tile does not match the rest. Find the rogue signal.',
      hint: 'Row ' + (Math.floor(odd / cols) + 1) + ', column ' + (odd % cols + 1) + '.'
    };
  });

  reg('math', 'FUSE LOAD', function (r) {
    var kind = ri(r, 0, 3), a, b, answer, prompt;
    if (kind === 0) {
      a = ri(r, 12, 48); b = ri(r, 7, 35); answer = a + b;
      prompt = 'Line A draws ' + a + ' amps. Line B draws ' + b + ' amps. What is the combined load?';
    } else if (kind === 1) {
      b = ri(r, 6, 28); a = b + ri(r, 5, 35); answer = a - b;
      prompt = 'A breaker trips at ' + a + ' amps. It is already carrying ' + b + ' amps. How much headroom is left?';
    } else if (kind === 2) {
      a = ri(r, 7, 24); answer = a * 3;
      prompt = 'Three spot lamps draw ' + a + ' watts each. What is their total draw?';
    } else {
      a = ri(r, 4, 18); answer = a * 4;
      prompt = 'A pallet carries four crates at ' + a + ' kg each. What is the total mass?';
    }
    return Object.assign({
      mode: 'choice', prompt: prompt,
      hint: 'Work it out one step at a time — the wrong answers are close.'
    }, numberChoice(r, answer, 4, Math.max(5, Math.ceil(answer * 0.22))));
  });

  reg('sequence', 'PATTERN LOCK', function (r) {
    var kind = ri(r, 0, 2), seq = [], answer, rule;
    if (kind === 0) {
      var start = ri(r, 2, 9), step = ri(r, 2, 7);
      for (var i = 0; i < 4; i++) seq.push(start + i * step);
      answer = start + 4 * step; rule = 'Add ' + step + ' each time.';
    } else if (kind === 1) {
      var s = ri(r, 2, 5);
      seq = [s, s * 2, s * 4]; answer = s * 8; rule = 'Multiply by 2 each time.';
    } else {
      var n = ri(r, 3, 8);
      seq = [n, n + 3, n + 2, n + 5]; answer = n + 4; rule = 'Alternate +3, then −1.';
    }
    return Object.assign({
      mode: 'choice', seq: seq, prompt: 'The lock cycles ' + seq.join('  →  ') + '  →  ?  Which number comes next?',
      hint: rule
    }, numberChoice(r, answer, 4, Math.max(4, Math.ceil(answer * 0.3))));
  });

  reg('color', 'PIGMENT MIX', function (r) {
    var recipes = [
      { target: 'Orange', pair: ['Red', 'Yellow'] }, { target: 'Green', pair: ['Blue', 'Yellow'] },
      { target: 'Purple', pair: ['Red', 'Blue'] }, { target: 'Pink', pair: ['Red', 'White'] },
      { target: 'Grey', pair: ['Black', 'White'] }, { target: 'Lime', pair: ['Green', 'Yellow'] }
    ];
    var right = pick(r, recipes), others = recipes.filter(function (x) { return x.target !== right.target; });
    var correct = { label: right.pair[0] + ' + ' + right.pair[1] + ' = ' + right.target };
    var wrong = shuffle(r, others).slice(0, 3).map(function (x) {
      return { label: x.pair[0] + ' + ' + x.pair[1] + ' = ' + x.target };
    });
    return Object.assign({
      mode: 'choice', prompt: 'Batch ticket calls for ' + right.target.toUpperCase() + '. Which two pigments make it?',
      hint: 'Picture the colour wheel: ' + right.pair[0].toLowerCase() + ' is one of the two.'
    }, choose(r, correct, wrong));
  });

  reg('count', 'INVENTORY COUNT', function (r) {
    var symbols = ['◆', '▲', '●', '■', '★', '✚'];
    var target = pick(r, symbols), decoy = pick(r, symbols.filter(function (s) { return s !== target; }));
    var count = ri(r, 4, 9), cells = gridShape(target, count, decoy, r, 16);
    return Object.assign({
      mode: 'choice', grid: cells, prompt: 'The scanner needs a count. How many ' + target + ' symbols are in the tray?',
      hint: 'Count them in rows of four, then add the leftovers.'
    }, numberChoice(r, count, 4, 4));
  });

  reg('code', 'FLASH CODE', function (r) {
    var code = '';
    for (var i = 0; i < 4; i++) code += String(ri(r, 0, 9));
    return {
      mode: 'code', code: code, answer: code, time: 2200,
      prompt: 'Memorise the override code. It hides in two seconds.',
      hint: 'It begins with ' + code[0] + ' and ends with ' + code[3] + '.'
    };
  });

  reg('simon', 'REPEAT SEQUENCE', function (r, zone) {
    var buttons = [
      { label: '▲', name: 'Amber', hex: '#ffb21c' }, { label: '◆', name: 'Cyan', hex: '#39d5e6' },
      { label: '●', name: 'Red', hex: '#ff4b3e' }, { label: '■', name: 'Green', hex: '#58e07d' }
    ];
    var len = zone < 3 ? 3 : 4, seq = [];
    for (var i = 0; i < len; i++) {
      var n, guard = 0;
      do { n = ri(r, 0, 3); } while (guard++ < 10 && i > 1 && seq[i - 1] === n && seq[i - 2] === n);
      seq.push(n);
    }
    return {
      mode: 'simon', buttons: buttons, answer: seq, playbackMs: 430,
      prompt: 'Watch the console flash, then repeat the sequence in order. It gets faster.',
      hint: 'It starts with ' + buttons[seq[0]].name + ' ' + buttons[seq[0]].label + '.'
    };
  });

  reg('switches', 'BREAKER BANK', function (r) {
    var target = [], start = [], guard = 0;
    do {
      target = []; start = [];
      for (var i = 0; i < 4; i++) {
        target.push(r() < 0.5);
        start.push(r() < 0.5);
      }
    } while (guard++ < 50 && (target.every(function (v) { return !v; }) || target.every(function (v) { return v; }) || target.every(function (v, k) { return v === start[k]; })));
    return {
      mode: 'toggles', target: target, start: start, answer: target.slice(),
      prompt: 'The green lamps show the charge pattern. Set the four breakers to match, then confirm.',
      hint: 'Breakers ' + target.map(function (v, i) { return v ? (i + 1) : null; }).filter(Boolean).join(' and ') + ' must be DOWN (amber).'
    };
  });

  reg('dials', 'PRESSURE DIALS', function (r) {
    var target = [ri(r, 1, 5), ri(r, 1, 5), ri(r, 0, 5), ri(r, 1, 5)];
    var start = target.map(function () { return ri(r, 0, 3); });
    if (start.every(function (v, i) { return v === target[i]; })) start[0] = (start[0] + 1) % 6;
    return {
      mode: 'dials', target: target, start: start, min: 0, max: 5, labels: ['A', 'B', 'C', 'D'],
      answer: target.slice(),
      prompt: 'Calibrate the four valves to the stamped pressures: ' + target.join(' · ') + '. Use − and +, then confirm.',
      hint: 'Dial ' + (target[1] === start[1] ? 'B is already correct.' : 'D must land on ' + target[3] + '.')
    };
  });

  reg('tuner', 'SIGNAL TUNER', function (r) {
    var target = ri(r, 5, 18) * 5, away = ri(r, 22, 42);
    var start = target > 50 ? target - away : target + away;
    start = Math.max(0, Math.min(100, start));
    return {
      mode: 'tuner', target: target, start: start, min: 0, max: 100, tolerance: 2, answer: target,
      prompt: 'The receiver is drowning in static. Tune the dial until the waveform locks clean, then confirm.',
      hint: 'The clean signal sits between ' + Math.max(0, target - 5) + ' and ' + Math.min(100, target + 5) + ' on the dial.'
    };
  });

  reg('anagram', 'SCRAMBLED LABEL', function (r) {
    var bank = [
      { word: 'SIGNAL', clue: 'a transmitted message' }, { word: 'VALVE', clue: 'it controls flow' },
      { word: 'ALARM', clue: 'a loud warning' }, { word: 'STEAM', clue: 'boiling water vapour' },
      { word: 'LOCKER', clue: 'a place to hide' }, { word: 'ESCAPE', clue: 'what you are trying to do' },
      { word: 'DANGER', clue: 'a red warning sign' }, { word: 'RUSTED', clue: 'eaten by iron oxide' },
      { word: 'CAMERA', clue: 'it watches the corridor' }, { word: 'TOXIC', clue: 'poisonous' },
      { word: 'FACTORY', clue: 'where you are trapped' }, { word: 'MACHINE', clue: 'it has gears and a motor' }
    ];
    var entry = pick(r, bank), letters = entry.word.split(''), scrambled = letters.join(''), guard = 0;
    do { scrambled = shuffle(r, letters).join(''); } while (scrambled === entry.word && guard++ < 20);
    var wrong = shuffle(r, bank.filter(function (x) { return x.word !== entry.word; })).slice(0, 3).map(function (x) { return x.word; });
    return Object.assign({
      mode: 'choice', prompt: 'A stencilled label has flaked apart:  ' + scrambled.split('').join(' ') + '.  Which word was it?',
      hint: 'Clue: ' + entry.clue + '.'
    }, choose(r, entry.word, wrong));
  });

  reg('reverse', 'MIRROR CODE', function (r) {
    var words = ['GEAR', 'LOCK', 'EXIT', 'DOOR', 'VALVE', 'STEAM', 'ALARM', 'GUARD', 'BELL', 'MASK'];
    var word = pick(r, words), answer = word.split('').reverse().join('');
    return {
      mode: 'input', answer: answer, maxLength: word.length, inputMode: 'text', placeholder: 'Type backwards…',
      prompt: 'The mirror lock reads everything in reverse. Enter the word ' + word + ' backwards.',
      hint: 'The first letter is ' + answer[0] + ', the last is ' + answer[answer.length - 1] + '.'
    };
  });

  reg('binary', 'LIVE BULBS', function (r) {
    var bits = [], value = 0;
    do {
      bits = []; value = 0;
      for (var i = 0; i < 4; i++) {
        var bit = r() < 0.5 ? 1 : 0;
        bits.push(bit); value += bit * Math.pow(2, 3 - i);
      }
    } while (value === 0);
    return Object.assign({
      mode: 'choice', bits: bits,
      prompt: 'Read the four live bulbs as a binary number. Weights left to right: 8 · 4 · 2 · 1. What is the value?',
      hint: 'Add the weights of the lit bulbs only.'
    }, numberChoice(r, value, 4, 5));
  });

  reg('order', 'RELEASE ORDER', function (r) {
    var nums = [], guard = 0;
    while (nums.length < 4 && guard++ < 100) {
      var n = ri(r, 3, 96);
      if (nums.indexOf(n) === -1) nums.push(n);
    }
    var items = shuffle(r, nums).map(String);
    var answer = nums.slice().sort(function (a, b) { return a - b; }).map(String);
    return {
      mode: 'order', items: items, answer: answer,
      prompt: 'Vent the four valves from lowest pressure to highest. Click them in ascending order.',
      hint: 'Start with ' + answer[0] + ', then ' + answer[1] + '.'
    };
  });

  reg('pattern', 'GRID LOGIC', function (r) {
    var pool = ['◆', '▲', '●', '■', '★', '✚'], syms = shuffle(r, pool).slice(0, 3);
    var offset = ri(r, 0, 2), grid = [], missing = ri(r, 0, 8), answerSym = null;
    for (var row = 0; row < 3; row++) for (var col = 0; col < 3; col++) {
      var s = syms[(row + col + offset) % 3];
      if (row * 3 + col === missing) { grid.push(''); answerSym = s; } else grid.push(s);
    }
    return Object.assign({
      mode: 'choice', grid: grid, missing: missing, cols: 3,
      prompt: 'The blank tile continues the grid pattern. Which symbol fills it?',
      hint: 'Every row and every column contains each of the three symbols exactly once.'
    }, choose(r, answerSym, syms.filter(function (s) { return s !== answerSym; })));
  });

  reg('password', 'SHIFT CREDENTIAL', function (r) {
    var kind = ri(r, 0, 3), correct, distractors, prompt, hint;
    if (kind === 0) {
      var bank0 = ['DARK', 'IRON', 'NIGHT', 'GATE', 'ALARM', 'MASK', 'STEAM', 'LOCK', 'BELL', 'FACTORY'];
      var ws = shuffle(r, bank0).slice(0, 4);
      correct = ws.map(function (w) { return w[0]; }).join('');
      distractors = [correct.split('').reverse().join(''), correct.slice(0, 2) + 'X', ws[0] + ws[2]];
      prompt = 'The keypad wants the first letter of each word, in order:   ' + ws.join('  /  ');
      hint = 'The first two letters are ' + correct.slice(0, 2) + '.';
    } else if (kind === 1) {
      var bank1 = ['AMBER', 'SIGNAL', 'RAVEN', 'LOCK', 'NIGHT', 'GATE', 'AMBER', 'ALARM', 'MASK'];
      var ws1 = shuffle(r, bank1.filter(function (w, i, a) { return a.indexOf(w) === i; })).slice(0, 4);
      correct = ws1[2];
      distractors = ws1.filter(function (w) { return w !== correct; }).concat(['CIPHER']);
      prompt = 'A note is taped to the terminal: "The supervisor code is the THIRD word."  Sign:  ' + ws1.join('  ·  ');
      hint = 'Count the words from the left: one, two, three.';
    } else if (kind === 2) {
      var groups = [
        { label: 'pigments', good: ['Red', 'Blue', 'Yellow'], bad: ['Wrench'] },
        { label: 'safety gear', good: ['Mask', 'Gloves', 'Goggles'], bad: ['Bell'] },
        { label: 'warnings', good: ['DANGER', 'TOXIC', 'HIGH VOLTAGE'], bad: ['Lunch'] }
      ];
      var g = pick(r, groups);
      correct = g.bad[0]; distractors = g.good.slice();
      prompt = 'Three of these are ' + g.label + '. One does not belong. Which is the odd one out?';
      hint = 'Look for the one that is not ' + (g.label === 'pigments' ? 'a colour.' : g.label === 'safety gear' ? 'worn for protection.' : 'a warning.');
    } else {
      var names = ['MARLA', 'DEVON', 'OKAFOR', 'JUNE'], codes = ['A-417', 'B-209', 'C-638', 'D-154'];
      var order = shuffle(r, [0, 1, 2, 3]).slice(0, 3), chosen = order[ri(r, 0, 2)];
      var table = order.map(function (k) { return { name: names[k], code: codes[k] }; });
      correct = table.filter(function (x) { return x.name === names[chosen]; })[0];
      distractors = table.filter(function (x) { return x !== correct; });
      prompt = 'The night log says: "Use ' + correct.name + '\'s badge."  Which credential is correct?';
      hint = 'Match the name, then copy the code exactly.';
      var cred = choose(r, { label: correct.name + ' — ' + correct.code }, distractors.map(function (x) { return x.name + ' — ' + x.code; }));
      return Object.assign({ mode: 'choice', prompt: prompt, hint: hint }, cred);
    }
    return Object.assign({ mode: 'choice', prompt: prompt, hint: hint }, choose(r, correct, distractors));
  });

  reg('weight', 'COUNTERWEIGHT', function (r) {
    var a = ri(r, 4, 18), b = ri(r, 5, 19), target = a + b;
    return Object.assign({
      mode: 'choice', prompt: 'The lift counterweight must total ' + target + ' kg. One ' + a + ' kg plate is already fitted. Which plate completes the load?',
      hint: target + ' − ' + a + ' = ?'
    }, numberChoice(r, b, 4, 5));
  });

  reg('wires', 'WIRE MATCH', function (r) {
    var colors = ['Red', 'Blue', 'Yellow', 'Green', 'Orange', 'Purple', 'White'];
    var right = pick(r, colors), options = colors.map(function (name) {
      return { label: name, color: COLORS.filter(function (c) { return c.name === name; })[0].hex };
    });
    var correctOpt = options.filter(function (o) { return o.label === right; })[0];
    var wrongOpts = shuffle(r, options.filter(function (o) { return o.label !== right; })).slice(0, 3);
    return Object.assign({
      mode: 'choice', wireColor: correctOpt.color,
      prompt: 'A cut ' + right.toUpperCase() + ' cable is still live. Bridge it to the matching socket.',
      hint: 'Match the colour exactly — some of these are deliberately close.'
    }, choose(r, correctOpt, wrongOpts));
  });

  // ---- Hands-on: pick loose parts up and drop them into the right bin ------------------
  var STOW_PARTS = ['Bolt', 'Gasket', 'Valve', 'Nozzle', 'Piston', 'Bracket', 'O-ring', 'Fuse', 'Cog', 'Washer', 'Spring', 'Lever', 'Motor', 'Dial'];
  var STOW_LETTERS = [
    ['Axle', 'Bearing', 'Cam', 'Drum', 'Fuse', 'Bolt'],
    ['Gasket', 'Housing', 'Idler', 'Jack', 'Knob', 'Lever', 'Motor'],
    ['Nozzle', 'Piston', 'Rotor', 'Valve', 'Washer', 'Rivet', 'Spring']
  ];
  reg('stow', 'BENCH STOW', function (r) {
    var kind = ri(r, 0, 2), bins = [], items = [], prompt, hint;
    if (kind === 0) {
      var cols = shuffle(r, COLORS).slice(0, 3);
      bins = cols.map(function (c) { return { label: c.name.toUpperCase() + ' BIN', color: c.hex, name: c.name }; });
      var names = shuffle(r, STOW_PARTS).slice(0, 5), assigned = [0, 1, 2, ri(r, 0, 2), ri(r, 0, 2)];   // every bin gets at least one part
      shuffle(r, assigned).forEach(function (b, j) {
        items.push({ label: names[j], color: cols[b].hex, bin: b });
      });
      prompt = 'Five parts have rolled off the line. Pick each one up and drop it into the bin of its colour — every part must be stowed.';
      hint = 'The paint dot is the rule: ' + items[0].label + ' goes in the ' + bins[items[0].bin].name + ' bin.';
    } else if (kind === 1) {
      bins = [{ label: 'LIGHT · UNDER 10 kg', color: '#6f8f6a' }, { label: 'HEAVY · 10 kg OR MORE', color: '#c06a2f' }];
      var heavyCount = ri(r, 2, 3), namesW = shuffle(r, STOW_PARTS).slice(0, 5), whichHeavy = shuffle(r, [0, 1, 2, 3, 4]).slice(0, heavyCount);
      namesW.forEach(function (nm, j) {
        var heavy = whichHeavy.indexOf(j) >= 0;
        var w = heavy ? ri(r, 10, 32) : ri(r, 1, 9);
        items.push({ label: nm + ' · ' + w + ' kg', bin: heavy ? 1 : 0 });
      });
      var firstHeavy = items.filter(function (it) { return it.bin === 1; })[0];
      prompt = 'Five crates of parts lie stamped with their weight. Heft each one onto the bench and drop it into the right bin: LIGHT or HEAVY.';
      hint = 'Under 10 kg goes in LIGHT, 10 kg and up in HEAVY — ' + firstHeavy.label + ' is HEAVY.';
    } else {
      bins = [
        { label: 'A – F', color: '#5f7fa8' },
        { label: 'G – M', color: '#8a7a4f' },
        { label: 'N – Z', color: '#7a5f8a' }
      ];
      var chosen = STOW_LETTERS.map(function (list) { return pick(r, list); }), guardL = 0;
      while (chosen.length < 5 && guardL++ < 60) {
        var extra = pick(r, pick(r, STOW_LETTERS));
        if (chosen.indexOf(extra) < 0) chosen.push(extra);
      }
      chosen = shuffle(r, chosen);
      chosen.forEach(function (nm) {
        var ch = nm.charAt(0).toUpperCase();
        var bin = ch <= 'F' ? 0 : ch <= 'M' ? 1 : 2;
        items.push({ label: nm, bin: bin });
      });
      items = shuffle(r, items);
      prompt = 'Loose parts are stencilled with their names. The first letter decides the bin: pick each part up and drop it into its letter range.';
      hint = '"' + items[0].label + '" starts with ' + items[0].label.charAt(0) + ' — that belongs in ' + bins[items[0].bin].label + '.';
    }
    return {
      mode: 'sort', items: items.map(function (it) { return { label: it.label, color: it.color }; }),
      bins: bins, answer: items.map(function (it) { return it.bin; }), prompt: prompt, hint: hint
    };
  });
  // ---- Hands-on: rope the crates with the posts bolted round the floor ------------------
  function rigKey(c) { return c.r + ',' + c.c; }
  function rigFree(p, r, c, crates) {
    if (r < 0 || c < 0 || r >= p.rows || c >= p.cols) return false;
    for (var i = 0; i < p.walls.length; i++) if (p.walls[i].r === r && p.walls[i].c === c) return false;
    for (var a = 0; a < p.anchors.length; a++) if (p.anchors[a].r === r && p.anchors[a].c === c) return false;
    for (var k = 0; k < crates.length; k++) if (crates[k].r === r && crates[k].c === c) return false;
    return true;
  }
  // One haul: hook anchor ai to crate ci and reel it one cell straight toward the post. Null when the rope will not take.
  function rigMove(p, crates, ai, ci) {
    var a = p.anchors[ai], k = crates[ci];
    if (!a || !k) return null;
    var nr = k.r, nc = k.c;
    if (k.r === a.r && k.c !== a.c) nc += a.c > k.c ? 1 : -1;
    else if (k.c === a.c && k.r !== a.r) nr += a.r > k.r ? 1 : -1;
    else return null;
    if (Math.abs(k.r - a.r) + Math.abs(k.c - a.c) < 2) return null;   // reeled flush against the post
    var next = crates.map(function (c) { return { r: c.r, c: c.c }; });
    if (!rigFree(p, nr, nc, next)) return null;
    next[ci] = { r: nr, c: nc };
    return next;
  }
  function rigSolved(p, crates) {
    if (!Array.isArray(crates) || crates.length !== p.targets.length) return false;
    var got = {};
    for (var i = 0; i < crates.length; i++) {
      var c = crates[i];
      if (!c || !isFinite(c.r) || !isFinite(c.c)) return false;
      var k = rigKey(c); got[k] = (got[k] || 0) + 1;
    }
    for (var t = 0; t < p.targets.length; t++) {
      var tk = rigKey(p.targets[t]);
      if (!got[tk]) return false;
      got[tk]--;
    }
    return true;
  }
  function rigSolve(p) {
    var start = p.crates.map(function (c) { return { r: c.r, c: c.c }; });
    function enc(list) { return list.map(rigKey).sort().join('|'); }
    if (rigSolved(p, start)) return [];
    var q = [{ crates: start, path: [] }], seen = {}, guard = 0;
    seen[enc(start)] = 1;
    while (q.length && guard++ < 4000) {
      var cur = q.shift();
      for (var ai = 0; ai < p.anchors.length; ai++) for (var ci = 0; ci < cur.crates.length; ci++) {
        var nx = rigMove(p, cur.crates, ai, ci);
        if (!nx) continue;
        var key = enc(nx);
        if (seen[key]) continue;
        seen[key] = 1;
        var path = cur.path.concat([{ anchor: ai, crate: ci }]);
        if (rigSolved(p, nx)) return path;
        q.push({ crates: nx, path: path });
      }
    }
    return null;
  }
  function buildRig(r, zone) {
    var R = 5, C = 5;
    var perim = [];
    for (var pr = 0; pr < R; pr++) for (var pc = 0; pc < C; pc++) if (pr === 0 || pr === R - 1 || pc === 0 || pc === C - 1) perim.push({ r: pr, c: pc });
    var anchors = shuffle(r, perim).slice(0, r() < 0.55 ? 2 : 3);
    var used = {};
    anchors.forEach(function (a) { used[rigKey(a)] = 1; });
    var crates = [], targets = [], maxSteps = zone < 3 ? 2 : 3;
    for (var ci = 0; ci < 2; ci++) {
      var placed = false, aOrder = shuffle(r, anchors.map(function (_, i) { return i; }));
      for (var oi = 0; oi < aOrder.length && !placed; oi++) {
        var a = anchors[aOrder[oi]], dr = 0, dc = 0, maxDepth;
        if (a.r === 0 || a.r === R - 1) { dr = a.r === 0 ? 1 : -1; maxDepth = R - 1; }
        else { dc = a.c === 0 ? 1 : -1; maxDepth = C - 1; }
        for (var t = 0; t < 8 && !placed; t++) {
          var steps = ri(r, 1, Math.min(maxSteps, maxDepth - 1));
          var dt = ri(r, 1, maxDepth - steps), ds = dt + steps, ok = true;
          for (var d = 1; d <= ds; d++) if (used[a.r + dr * d + ',' + (a.c + dc * d)]) { ok = false; break; }
          if (!ok) continue;
          for (var d2 = 1; d2 <= ds; d2++) used[(a.r + dr * d2) + ',' + (a.c + dc * d2)] = 1;
          targets.push({ r: a.r + dr * dt, c: a.c + dc * dt });
          crates.push({ r: a.r + dr * ds, c: a.c + dc * ds });
          placed = true;
        }
      }
      if (!placed) return null;
    }
    var p = { mode: 'rig', cols: C, rows: R, anchors: anchors, crates: crates, targets: targets, walls: [] };
    var free = [];
    for (var fr = 0; fr < R; fr++) for (var fc = 0; fc < C; fc++) if (!used[rigKey({ r: fr, c: fc })]) free.push({ r: fr, c: fc });
    p.walls = shuffle(r, free).slice(0, ri(r, 0, Math.min(3, free.length)));
    return p;
  }
  reg('rig', 'RIG & HAUL', function (r, zone) {
    var p = null;
    for (var attempt = 0; attempt < 300 && !p; attempt++) {
      var cand = buildRig(r, zone), sol = cand && rigSolve(cand);
      if (cand && sol && sol.length) { p = cand; p.answer = cand.targets.map(function (t) { return { r: t.r, c: t.c }; }); p._sol = sol; }
    }
    if (!p) throw new Error('rig generator could not build a solvable board');
    var sol0 = p._sol; delete p._sol;
    p.prompt = 'Crates were dumped on the floor. Click a winch post, then a crate, to stretch a rope across and reel the crate one step straight toward the post. Get every crate onto a marked plate, then confirm.';
    p.hint = 'Start with post ' + (sol0[0].anchor + 1) + ' and crate ' + String.fromCharCode(65 + sol0[0].crate) + ' — it is lined up for a straight haul.';
    return p;
  });

  // Slot the two hands-on types so every sector's 12 locks include at least one of them
  // (locks sample GENS[(lock - 1 + zone * 7) % 20]): stow lands in 8 sectors, rig in 5.
  var _stowG = GENS.pop(), _rigG = GENS.pop();
  GENS.splice(4, 0, _stowG);
  GENS.splice(12, 0, _rigG);

  // Locks 3, 7 and 11 are "multi-task" interlocks: instead of opening a terminal screen,
  // the room itself is the puzzle and the stalker learns exactly where you are the moment
  // you start. Locks 3 and 11 are pull-the-breakers tasks; lock 7 is a shove-the-crate-haul.
  function multiKind(index) {
    var lock = (Math.max(0, index | 0) % PER_ZONE) + 1;
    if (lock === 3 || lock === 11) return 'pull';
    if (lock === 7) return 'haul';
    return null;
  }

  function generate(runSeed, index) {
    index = Math.max(0, Math.min(TOTAL - 1, index | 0));
    var zone = Math.floor(index / PER_ZONE), lock = index % PER_ZONE + 1;
    var gen = GENS[(lock - 1 + zone * 7) % GENS.length];
    var r = rngFor((runSeed >>> 0), index);
    var p = gen.build(r, zone, index);
    p.index = index; p.zone = zone; p.zoneName = SECTORS[zone].name; p.lock = lock;
    p.id = String(index + 1).padStart(3, '0');
    p.type = gen.type; p.title = gen.title;
    p.multi = multiKind(index);
    return p;
  }

  function norm(v) { return String(v == null ? '' : v).trim().toUpperCase().replace(/\s+/g, ' '); }
  function sameArray(a, b, numeric) {
    if (!Array.isArray(a) || a.length !== b.length) return false;
    for (var i = 0; i < b.length; i++) {
      if (numeric ? Number(a[i]) !== Number(b[i]) : Boolean(a[i]) !== Boolean(b[i])) return false;
    }
    return true;
  }
  function check(p, value) {
    if (!p) return false;
    switch (p.mode) {
      case 'choice': case 'odd': return Number(value) === Number(p.answer) && value !== null && value !== '' && value !== undefined;
      case 'input': case 'code': return /^[0-9A-Z]+$/.test(norm(value)) && norm(value) === norm(p.answer);
      case 'simon': return Array.isArray(value) && value.length === p.answer.length && value.every(function (v, i) { return Number(v) === p.answer[i]; });
      case 'toggles': return sameArray(value, p.answer, false);
      case 'dials': return sameArray(value, p.answer, true);
      case 'order': return Array.isArray(value) && value.length === p.answer.length && value.every(function (v, i) { return String(v) === p.answer[i]; });
      case 'tuner': return typeof value === 'number' && isFinite(value) && Math.abs(value - p.target) <= p.tolerance;
      case 'sort': return Array.isArray(value) && value.length === p.answer.length && value.every(function (v, i) { return v !== null && v !== '' && v !== undefined && Number(v) === p.answer[i]; });
      case 'rig': return rigSolved(p, value);
      default: return false;
    }
  }
  function answerFor(p) {
    if (p.mode === 'tuner') return p.target;
    if (p.mode === 'rig') return p.answer.map(function (t) { return { r: t.r, c: t.c }; });
    if (Array.isArray(p.answer)) return p.answer.slice();
    if (p.mode === 'odd') return p.answer;
    return p.answer;
  }

  var API = {
    PER_ZONE: PER_ZONE, ZONE_COUNT: ZONE_COUNT, TOTAL: TOTAL, SECTORS: SECTORS, GENS: GENS,
    generate: generate, check: check, answerFor: answerFor, rngFor: rngFor, types: GENS.map(function (g) { return g.type; }),
    multiKind: multiKind,
    rigMove: rigMove, rigSolved: rigSolved, rigSolve: rigSolve
  };
  root.PUZZLES = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);


