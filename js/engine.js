/* Bloodshift: Facility 09 — small dependency-free WebGL 1 renderer. */
(function (root) {
  'use strict';

  var IDENT = new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
  function mat4() { return new Float32Array(IDENT); }
  function perspective(out, fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    out[0] = f / aspect; out[5] = f; out[10] = (far + near) * nf; out[11] = -1;
    out[14] = 2 * far * near * nf; out[1] = out[2] = out[3] = out[4] = out[6] = out[7] = out[8] = out[9] = out[12] = out[13] = out[15] = 0;
    return out;
  }
  function lookAt(out, ex, ey, ez, tx, ty, tz) {
    var zx = ex - tx, zy = ey - ty, zz = ez - tz, l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
    var xx = zz, xy = 0, xz = -zx, xl = Math.hypot(xx, xy, xz) || 1; xx /= xl; xz /= xl;
    var yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
    out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
    out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
    out[12] = -(xx * ex + xy * ey + xz * ez);
    out[13] = -(yx * ex + yy * ey + yz * ez);
    out[14] = -(zx * ex + zy * ey + zz * ez); out[15] = 1;
    return out;
  }
  // Translation * pitch * yaw * scale, written directly for speed.
  // yaw (about world Y), pitch (about local X), roll (about local Z): roll lets a part lean sideways, e.g. splayed limbs.
  function modelFrom(out, x, y, z, yaw, pitch, sx, sy, sz, roll) {
    var cy = Math.cos(yaw), sy_ = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    var cr = Math.cos(roll || 0), sr = Math.sin(roll || 0);
    out[0] = (cr * cy + sr * sp * sy_) * sx; out[1] = sr * cp * sx; out[2] = (-cr * sy_ + sr * sp * cy) * sx; out[3] = 0;
    out[4] = (-sr * cy + cr * sp * sy_) * sy; out[5] = cr * cp * sy; out[6] = (sr * sy_ + cr * sp * cy) * sy; out[7] = 0;
    out[8] = cp * sy_ * sz; out[9] = -sp * sz; out[10] = cp * cy * sz; out[11] = 0;
    out[12] = x; out[13] = y; out[14] = z; out[15] = 1;
    return out;
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function makeTextureFromCanvas(c) {
    var gl = this.gl, t = gl.createTexture();
    var pot = (c.width & (c.width - 1)) === 0 && (c.height & (c.height - 1)) === 0;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    // WebGL1 only allows REPEAT + mipmaps on power-of-two textures (signs are 768x192).
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, pot ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, pot ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, pot ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (pot) gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }

  Engine.prototype._makeProgram = function (vsSrc, fsSrc) {
    var gl = this.gl;
    function sh(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Shader compile: ' + gl.getShaderInfoLog(s));
      return s;
    }
    var p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vsSrc)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Program link: ' + gl.getProgramInfoLog(p));
    return p;
  };
  Engine.prototype._locs = function (p) {
    var gl = this.gl, out = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) {
      var info = gl.getActiveUniform(p, i), name = info.name.replace(/\[0\]$/, '');
      out[name] = gl.getUniformLocation(p, name);
    }
    n = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES);
    out.attr = {};
    for (i = 0; i < n; i++) { var a = gl.getActiveAttrib(p, i); out.attr[a.name] = gl.getAttribLocation(p, a.name); }
    return out;
  };

  var MAX_LIGHTS = 14;
  var WORLD_VS = [
    'attribute vec3 aPos; attribute vec3 aNorm; attribute vec2 aUv;',
    'uniform mat4 uProj, uView, uModel;',
    'varying vec3 vWorld; varying vec3 vNorm; varying vec2 vUv;',
    'void main(){ vec4 w = uModel * vec4(aPos, 1.0); vWorld = w.xyz;',
    '  vNorm = normalize(mat3(uModel) * aNorm); vUv = aUv; gl_Position = uProj * uView * w; }'
  ].join('\n');
  var WORLD_FS = [
    'precision mediump float;',
    'uniform sampler2D uTex; uniform vec3 uTint; uniform vec3 uCam; uniform vec3 uFog; uniform float uFogDensity; uniform float uEmissive; uniform float uTime; uniform vec2 uRes; uniform float uGamma; uniform float uThreat; uniform float uHair; uniform float uCut;',
    'uniform vec4 uLightPos[' + MAX_LIGHTS + ']; uniform vec4 uLightCol[' + MAX_LIGHTS + '];',
    'varying vec3 vWorld; varying vec3 vNorm; varying vec2 vUv;',
    'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
    'void main(){',
    '  vec4 tex = texture2D(uTex, vUv);',
    '  // Hair shells are cut from transparent cards: alpha test turns each box into ragged clumps of strands.',
    '  if ((uHair > 0.5 || uCut > 0.5) && tex.a < 0.42) discard;',
    '  vec3 albedo = tex.rgb * uTint;',
    '  // fine surface grain so flat procedural panels read as a real material up close',
    '  float grain = hash(floor(vWorld.xz * 24.0) + floor(vWorld.y * 24.0));',
    '  albedo *= 0.92 + 0.08 * grain;',
    '  vec3 N = normalize(vNorm);',
    '  vec3 V = normalize(uCam - vWorld);',
    '  // Hemisphere fill: cold overhead skylight, dirty bounce from the floor.',
    '  float hemi = N.y * 0.5 + 0.5;',
    '  vec3 col = albedo * mix(vec3(0.16, 0.17, 0.20), vec3(0.42, 0.43, 0.46), hemi);',
    '  vec3 TS = vec3(0.0, -1.0, 0.0); // hair strands hang straight down',
    '  for (int i = 0; i < ' + MAX_LIGHTS + '; i++) {',
    '    vec4 lp = uLightPos[i]; vec4 lc = uLightCol[i];',
    '    if (lc.w <= 0.0 || lp.w <= 0.0) continue;',
    '    vec3 d = lp.xyz - vWorld; float dist = length(d); vec3 L = d / max(dist, 0.0001);',
    '    float att = clamp(1.0 - dist / lp.w, 0.0, 1.0); att *= att;',
    '    float nl = max(dot(N, L), 0.0);',
    '    col += albedo * lc.rgb * (nl * 0.85 + 0.15 + nl * 0.2 * uHair) * att * lc.w;',
    '    // Blinn-Phong highlight + grazing sheen: wet concrete and painted steel catch the lamps.',
    '    vec3 H = normalize(L + V);',
    '    float sp = pow(max(dot(N, H), 0.0), 40.0);',
    '    float fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);',
    '    // Hair: a Kajiya-Kay style band of light where strands (world-up tangent) face the lamp edge-on.',
    '    float tL = dot(TS, L), tV = dot(TS, V);',
    '    float hs = sqrt(max(0.0, 1.0 - tL * tL) * max(0.0, 1.0 - tV * tV)) - tL * tV;',
    '    float sheen = pow(max(hs, 0.0), 14.0) * uHair;',
    '    float iso = 1.0 - 0.85 * uHair;',
    '    col += lc.rgb * ((sp * 0.55 + fres * 0.16 * nl) * iso + sheen * (0.5 + 0.5 * fres)) * att * lc.w;',
    '  }',
    '  col = mix(col, albedo * 1.55, uEmissive);',
    '  float dist = length(vWorld - uCam);',
    '  float f = 1.0 - exp(-dist * uFogDensity);',
    '  col = mix(col, uFog, clamp(f, 0.0, 1.0));',
    '  // player brightness (gamma) slider, then ACES filmic tone curve and sRGB gamma',
    '  col *= uGamma;',
    '  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);',
    '  col = pow(clamp(col, 0.0, 1.0), vec3(0.4545));',
    '  vec2 sc = gl_FragCoord.xy / max(uRes, vec2(1.0));',
    '  float r = length(sc - 0.5) * 1.3;',
    '  float thr = clamp(uThreat, 0.0, 1.0);',
    '  float pulse = 0.7 + 0.3 * sin(uTime * 6.5);',
    '  float vig = 1.0 - (0.34 + 0.44 * thr * pulse) * pow(clamp(r, 0.0, 1.0), 2.6);',
    '  col *= vig;',
    '  // blood-red rim creeping in from the edges and colour draining away as the stalker closes in',
    '  col += vec3(0.85, 0.10, 0.06) * thr * pulse * pow(clamp(r, 0.0, 1.4), 2.4) * 0.22;',
    '  col = mix(col, vec3(dot(col, vec3(0.3, 0.5, 0.2))), thr * 0.18);',
    '  col += (hash(gl_FragCoord.xy + fract(uTime * 0.37) * 91.0) - 0.5) * (0.028 + 0.03 * thr);',
    '  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);',
    '}'
  ].join('\n');

  function Engine(canvas) {
    this.canvas = canvas;
    var gl = this.gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' }) ||
      canvas.getContext('experimental-webgl');
    if (!gl) throw new Error('WebGL is not available in this browser.');
    this.progWorld = this._makeProgram(WORLD_VS, WORLD_FS);
    this.loc = this._locs(this.progWorld);
    this.proj = mat4(); this.view = mat4(); this.model = mat4();
    this.identity = IDENT;
    this._lp = new Float32Array(MAX_LIGHTS * 4); this._lc = new Float32Array(MAX_LIGHTS * 4);
    this.lights = []; this.quadVerts = null; this.cam = [0, 1.6, 0];
    this.fog = [0.035, 0.03, 0.028]; this.clear = [0.015, 0.013, 0.012];
    this.hairPool = -1;   // pool index rendered as alpha-cut hair cards (set by World)
    this.cutPools = {};   // additional pool indices rendered alpha-cut (blood and wall-rupture decals)
    this.resolution = 1;
    this._buildQuad(); this._ensureMeshBuffers(); this._ensureDynMesh();
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(this.clear[0], this.clear[1], this.clear[2], 1);
    gl.enable(gl.SCISSOR_TEST); // scissor is enabled only when split-screen is drawn
    gl.disable(gl.SCISSOR_TEST);
  }

  Engine.prototype._ensureMeshBuffers = function () {
    var gl = this.gl;
    if (!this.vbo) {
      this.vbo = gl.createBuffer(); this.ibo = gl.createBuffer();
      this.vboCap = 0; this.iboCap = 0; this.indexCount = 0;
    }
  };

  // Upload a mesh built by World: {v: Float32Array (pos3,norm3,uv2), i: Uint16Array|Uint32Array}.
  Engine.prototype.setMesh = function (mesh) {
    var gl = this.gl; this._ensureMeshBuffers();
    this.indexCount = 0;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.v, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.i, gl.DYNAMIC_DRAW);
    // Dyn draws (monster, torch beam) use their own small VBO + IBO bound right after the static ones.
    this.indexType = mesh.i instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
    if (this.indexType === gl.UNSIGNED_INT && !gl.getExtension('OES_element_index_uint')) {
      throw new Error('Mesh needs uint indices, which this browser cannot supply.');
    }
    this.pools = mesh.pools; this.indexOffsets = mesh.indexOffsets; this.vertexCount = mesh.v.length / 8;
  };

  // Unit cube (1x1x1, centred) for dynamic objects such as the stalker's body parts.
  Engine.prototype._ensureDynMesh = function () {
    var gl = this.gl;
    var v = [], i = [];
    var faces = [
      { n: [1, 0, 0], u: [0, 0, 1], w: [0, 1, 0] }, { n: [-1, 0, 0], u: [0, 0, -1], w: [0, 1, 0] },
      { n: [0, 1, 0], u: [1, 0, 0], w: [0, 0, -1] }, { n: [0, -1, 0], u: [1, 0, 0], w: [0, 0, 1] },
      { n: [0, 0, 1], u: [-1, 0, 0], w: [0, 1, 0] }, { n: [0, 0, -1], u: [1, 0, 0], w: [0, 1, 0] }
    ];
    faces.forEach(function (f) {
      var base = v.length / 8;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) {
        v.push(f.n[0] * 0.5 + f.u[0] * c[0] * 0.5 + f.w[0] * c[1] * 0.5,
               f.n[1] * 0.5 + f.u[1] * c[0] * 0.5 + f.w[1] * c[1] * 0.5,
               f.n[2] * 0.5 + f.u[2] * c[0] * 0.5 + f.w[2] * c[1] * 0.5,
               f.n[0], f.n[1], f.n[2], c[0] * 0.5 + 0.5, c[1] * 0.5 + 0.5);
      });
      i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    });
    this._dynVbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this._dynVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    this._dynIbo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._dynIbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(i), gl.STATIC_DRAW);
    this._dynCount = i.length;
  };

  Engine.prototype._buildQuad = function () {
    var gl = this.gl, p = this._makeProgram(
      'attribute vec2 aP; varying vec2 vUv; void main(){ vUv = aP * 0.5 + 0.5; gl_Position = vec4(aP, 0.0, 1.0); }',
      'precision mediump float; uniform sampler2D uTex; uniform vec4 uCol; varying vec2 vUv; void main(){ gl_FragColor = texture2D(uTex, vUv) * uCol; }'
    );
    var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, -1,1, 1,-1, 1,1]), gl.STATIC_DRAW);
    var a = gl.getAttribLocation(p, 'aP'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    this.quad = { p: p, a: a, tex: gl.getUniformLocation(p, 'uTex'), col: gl.getUniformLocation(p, 'uCol') };
  };

  Engine.prototype.resize = function () {
    var c = this.canvas, dpr = Math.min(root.devicePixelRatio || 1, 1.75) * this.resolution;
    var w = Math.max(2, Math.round((c.clientWidth || root.innerWidth) * dpr));
    var h = Math.max(2, Math.round((c.clientHeight || root.innerHeight) * dpr));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    this.width = w; this.height = h;
  };

  Engine.prototype.setResolution = function (q) {
    this.resolution = Math.max(0.45, Math.min(1, q || 1));
    this.resize();
  };

  Engine.prototype.setCamera = function (vp, aspect) {
    this.cam = [vp.x, vp.y, vp.z];
    perspective(this.proj, (vp.fov || 74) * Math.PI / 180, aspect, 0.06, 70);
    lookAt(this.view, vp.x, vp.y, vp.z, vp.x + Math.sin(vp.yaw) * Math.cos(vp.pitch), vp.y + Math.sin(vp.pitch), vp.z + Math.cos(vp.yaw) * Math.cos(vp.pitch));
  };

  Engine.prototype.setLights = function (list) {
    var cam = this.cam, arr = [];
    for (var i = 0; i < list.length; i++) {
      var L = list[i];
      var dx = L.x - cam[0], dy = L.y - cam[1], dz = L.z - cam[2];
      arr.push({ L: L, d: dx * dx + dy * dy + dz * dz - L.radius * L.radius });
    }
    arr.sort(function (a, b) { return a.d - b.d; });
    var n = Math.min(arr.length, MAX_LIGHTS), lp = this._lp, lc = this._lc;
    for (var k = 0; k < n; k++) {
      var q = arr[k].L;
      lp[k * 4] = q.x; lp[k * 4 + 1] = q.y; lp[k * 4 + 2] = q.z; lp[k * 4 + 3] = q.radius;
      lc[k * 4] = q.r; lc[k * 4 + 1] = q.g; lc[k * 4 + 2] = q.b;
      lc[k * 4 + 3] = q.intensity == null ? 1 : q.intensity;
    }
    this.lightCount = n;
  };

  Engine.prototype._useWorld = function (scene) {
    var gl = this.gl, loc = this.loc;
    gl.useProgram(this.progWorld);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    if (loc.attr.aPos != null) { gl.enableVertexAttribArray(loc.attr.aPos); gl.vertexAttribPointer(loc.attr.aPos, 3, gl.FLOAT, false, 32, 0); }
    if (loc.attr.aNorm != null) { gl.enableVertexAttribArray(loc.attr.aNorm); gl.vertexAttribPointer(loc.attr.aNorm, 3, gl.FLOAT, false, 32, 12); }
    if (loc.attr.aUv != null) { gl.enableVertexAttribArray(loc.attr.aUv); gl.vertexAttribPointer(loc.attr.aUv, 2, gl.FLOAT, false, 32, 24); }
    gl.uniformMatrix4fv(loc.uProj, false, this.proj);
    gl.uniformMatrix4fv(loc.uView, false, this.view);
    gl.uniform3f(loc.uCam, this.cam[0], this.cam[1], this.cam[2]);
    gl.uniform3f(loc.uFog, scene.fog ? scene.fog[0] : this.fog[0], scene.fog ? scene.fog[1] : this.fog[1], scene.fog ? scene.fog[2] : this.fog[2]);
    gl.uniform1f(loc.uFogDensity, scene.fogDensity == null ? 0.075 : scene.fogDensity);
    gl.uniform4fv(loc.uLightPos, this._lp);
    gl.uniform4fv(loc.uLightCol, this._lc);
    gl.uniform1f(loc.uTime, this._time || 0);
    gl.uniform2f(loc.uRes, this._vw || 1, this._vh || 1);
    gl.uniform1f(loc.uGamma, scene.gamma == null ? 1 : scene.gamma);
    gl.uniform1f(loc.uThreat, scene.threat == null ? 0 : scene.threat);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND);
  };

  Engine.prototype._drawPools = function (pools, tint, emissive) {
    var gl = this.gl, loc = this.loc;
    for (var i = 0; i < pools.length; i++) {
      var p = pools[i];
      gl.bindTexture(gl.TEXTURE_2D, p.tex);
      gl.uniform1f(loc.uHair, i === this.hairPool ? 1 : 0);
      gl.uniform1f(loc.uCut, this.cutPools && this.cutPools[i] ? 1 : 0);
      gl.uniform3f(loc.uTint, p.tint ? p.tint[0] * tint[0] : tint[0], p.tint ? p.tint[1] * tint[1] : tint[1], p.tint ? p.tint[2] * tint[2] : tint[2]);
      gl.uniform1f(loc.uEmissive, p.emissive != null ? p.emissive : emissive);
      gl.uniformMatrix4fv(loc.uModel, false, this.identity);
      gl.drawElements(gl.TRIANGLES, p.count, this.indexType, p.start * (this.indexType === gl.UNSIGNED_INT ? 4 : 2));
    }
  };

  // scene: { vp, fog, fogDensity, lights, staticTint?, dyn:[...], pools? }
  Engine.prototype.renderView = function (scene, viewport) {
    var gl = this.gl;
    this._vw = viewport.w; this._vh = viewport.h; this._time = (this._time || 0) + 0.016;
    gl.viewport(viewport.x, viewport.y, viewport.w, viewport.h);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(this.clear[0], this.clear[1], this.clear[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!this.pools || !scene) return;
    this.setCamera(scene.vp, viewport.w / Math.max(1, viewport.h));
    this.setLights(scene.lights || []);
    this._useWorld(scene);
    this._drawPools(this.pools, [1, 1, 1], 0);
    var dyn = scene.dyn || [], model = this.model, loc = this.loc;
    if (dyn.length) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this._dynVbo);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._dynIbo);
      if (loc.attr.aPos != null) { gl.enableVertexAttribArray(loc.attr.aPos); gl.vertexAttribPointer(loc.attr.aPos, 3, gl.FLOAT, false, 32, 0); }
      if (loc.attr.aNorm != null) { gl.enableVertexAttribArray(loc.attr.aNorm); gl.vertexAttribPointer(loc.attr.aNorm, 3, gl.FLOAT, false, 32, 12); }
      if (loc.attr.aUv != null) { gl.enableVertexAttribArray(loc.attr.aUv); gl.vertexAttribPointer(loc.attr.aUv, 2, gl.FLOAT, false, 32, 24); }
    }
    for (var i = 0; i < dyn.length; i++) {
      var d = dyn[i], pool = this.pools[d.pool == null ? 0 : d.pool];
      if (!pool) continue;
      gl.bindTexture(gl.TEXTURE_2D, pool.tex);
      gl.uniform1f(loc.uHair, (d.pool == null ? 0 : d.pool) === this.hairPool ? 1 : 0);
      gl.uniform1f(loc.uCut, this.cutPools && this.cutPools[d.pool == null ? 0 : d.pool] ? 1 : 0);
      if (d.model) gl.uniformMatrix4fv(loc.uModel, false, d.model);
      else { modelFrom(model, d.x, d.y, d.z, d.yaw || 0, d.pitch || 0, d.sx == null ? 1 : d.sx, d.sy == null ? 1 : d.sy, d.sz == null ? 1 : d.sz, d.roll || 0); gl.uniformMatrix4fv(loc.uModel, false, model); }
      var t = d.tint || [1, 1, 1];
      gl.uniform3f(loc.uTint, t[0], t[1], t[2]);
      gl.uniform1f(loc.uEmissive, d.emissive == null ? 0 : d.emissive);
      gl.drawElements(gl.TRIANGLES, this._dynCount, gl.UNSIGNED_SHORT, 0);
    }
  };

  // Fullscreen textured rect in device pixels (bottom-left origin), alpha blended on top.
  Engine.prototype.drawRect = function (tex, x, y, w, h, alpha, color) {
    var gl = this.gl, q = this.quad;
    if (alpha <= 0.002 || w < 1 || h < 1) return;
    gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    gl.viewport(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(q.p); gl.bindBuffer(gl.ARRAY_BUFFER, this._quadBuf || null);
    if (!this._quadBuf) {
      this._quadBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this._quadBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, -1,1, 1,-1, 1,1]), gl.STATIC_DRAW);
    }
    gl.enableVertexAttribArray(q.a); gl.vertexAttribPointer(q.a, 2, gl.FLOAT, false, 0, 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(q.tex, 0);
    var c = color || [1, 1, 1, 1];
    gl.uniform4f(q.col, c[0], c[1], c[2], alpha * (c[3] == null ? 1 : c[3]));
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);
  };

  Engine.prototype.makeTexture = makeTextureFromCanvas;
  Engine.mat4 = mat4; Engine.perspective = perspective; Engine.lookAt = lookAt; Engine.modelFrom = modelFrom;
  Engine.clamp = clamp; Engine.lerp = lerp;
  root.Engine = Engine;
})(typeof window !== 'undefined' ? window : globalThis);

