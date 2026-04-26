/* ═══════════════════════════════════════════════════════════════
   GLITCH RUNNER: BREAK THE WORLD — GAME ENGINE
   Vanilla JS / Canvas — no external libs
   ═══════════════════════════════════════════════════════════════ */

"use strict";

/* ───────────────────────────────── AUDIO ENGINE ───────────────────── */
const AC = (()=>{
  let ctx = null;
  const init = ()=>{ if(!ctx) ctx = new (window.AudioContext||window.webkitAudioContext)(); };
  const tone = (freq,dur,type='sine',gain=0.3)=>{
    if(!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, ctx.currentTime);
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + dur);
  };
  const glitch = ()=>{
    init();
    [80,160,40,200].forEach((f,i)=>{
      setTimeout(()=>tone(f,.08,'sawtooth',.18), i*40);
    });
  };
  const jump = ()=>{ init(); tone(320,.12,'square',.15); setTimeout(()=>tone(480,.1,'square',.1),60); };
  const slide = ()=>{ init(); tone(180,.15,'sawtooth',.12); };
  const collect = ()=>{ init(); [600,800,1000].forEach((f,i)=>setTimeout(()=>tone(f,.07,'sine',.12),i*40)); };
  const die = ()=>{ init(); [400,300,200,100].forEach((f,i)=>setTimeout(()=>tone(f,.12,'sawtooth',.2),i*80)); };
  const nearMiss = ()=>{ init(); tone(220,.08,'square',.1); };
  const powerUp = ()=>{ init(); [300,400,600,900].forEach((f,i)=>setTimeout(()=>tone(f,.1,'sine',.15),i*60)); };
  return { glitch, jump, slide, collect, die, nearMiss, powerUp };
})();

/* ───────────────────────────────── CANVAS SETUP ───────────────────── */
const canvas = document.getElementById('game-canvas');
const ctx    = canvas.getContext('2d');
let W, H;
function resize(){
  W = canvas.width  = window.innerWidth;
  H = canvas.height = window.innerHeight;
}
resize();
window.addEventListener('resize', resize);

/* ───────────────────────────────── CONSTANTS ──────────────────────── */
const LANE_COUNT   = 3;
const FLOOR_H      = 0.18; // fraction of screen height
const PLAYER_W     = 52;
const PLAYER_H     = 72;
const PLAYER_SLIDE_H = 36;
const JUMP_VEL     = -22;
const GRAVITY      = 0.9;

const GLITCH_MESSAGES = [
  'REALITY BREACH', 'SIGNAL LOST', 'ERR_CORE_NULL',
  'PHASE UNSTABLE', 'WORLD.EXE HAS STOPPED',
  '̶̡̛͓̻̩͚̰̥̠̦̜̖͍̞̥̝͖̺̮̬̠̎̑̿̀̉̒̅̀͗̽̀̐̎͐̒̚͝R̸̡̡̧͔̫͓̘̲͙͙̯̭̲̮̮̖̪̝͐̊̋̂̄̓̍̾̅̋́̐̅̑͗͛̚͝U̸',
  'TIMELINE CORRUPTED', '404: PHYSICS NOT FOUND',
  'LOADING REALITY…', 'MEMORY OVERFLOW'
];

/* ───────────────────────────────── GAME STATE ─────────────────────── */
let G = {};  // game object, reset on each new game

function initGame(){
  G = {
    running:    false,
    over:       false,
    score:      0,
    bestScore:  G.bestScore || 0,
    speed:      5.5,
    frame:      0,
    stability:  100,     // 0–100

    // lane system
    laneX:      [],      // populated after resize
    playerLane: 1,       // 0,1,2
    targetLane: 1,

    // player physics
    px: 0, py: 0,        // current render pos
    vy: 0,
    onGround:   true,
    sliding:    false,
    slideTimer: 0,

    // phase power
    phaseActive:   false,
    phaseCooldown: 0,     // frames
    phaseEnergy:   0,     // 0–100
    phaseTimer:    0,

    // obstacles & collectibles
    obstacles:   [],
    particles:   [],
    trail:       [],

    // glitch system
    glitchTimer:      0,
    nextGlitch:       200,
    activeGlitch:     false,
    glitchDuration:   0,
    glitchType:       '',
    fakeGOShown:      false,
    nextFakeGO:       1800 + Math.random()*1200,

    // camera effects
    shakeX: 0, shakeY: 0,
    zoom:   1,
    targetZoom: 1,
    globalAlpha: 1,
    slowMo:  false,
    lagFreeze: false,
  };
  computeLanes();
  resetPlayerPos();
}

function computeLanes(){
  G.laneX = [];
  const margin = W * 0.15;
  const span   = W - margin * 2;
  for(let i=0;i<LANE_COUNT;i++){
    G.laneX.push(margin + span/(LANE_COUNT-1)*i);
  }
}

function resetPlayerPos(){
  G.px = G.laneX[G.playerLane];
  G.py = floorY() - PLAYER_H;
}

function floorY(){ return H * (1 - FLOOR_H); }
function playerH(){ return G.sliding ? PLAYER_SLIDE_H : PLAYER_H; }

/* ───────────────────────────────── OBSTACLE FACTORY ───────────────── */
const OBS_TYPES = ['wall','beam','orb','fake','phase_gate','invert'];

function spawnObstacle(){
  const type = OBS_TYPES[Math.floor(Math.random()*OBS_TYPES.length)];
  const lane = Math.floor(Math.random()*LANE_COUNT);
  const fakeChance = 0.22 + G.score * 0.00003;

  let w, h, color, isFake = false;

  switch(type){
    case 'wall':
      w=46; h=70+Math.random()*40;
      color='#ff0066'; break;
    case 'beam':
      w=W*0.7; h=18;
      color='#ff00ff'; break;
    case 'orb':
      w=36; h=36;
      color='#ffaa00'; break;
    case 'fake':
      w=44; h=66;
      color='#00ffaa'; isFake=true; break;
    case 'phase_gate':
      w=30; h=90;
      color='#b400ff'; break;
    case 'invert':
      w=W; h=30;
      color='#ff4400'; break;
    default:
      w=44; h=66; color='#ff0066';
  }

  // beam spans all lanes, centred
  const x = (type==='beam'||type==='invert')
    ? W/2
    : G.laneX[lane];

  const isEnergy = Math.random() < 0.18;

  G.obstacles.push({
    type, x, y: -h-20, w, h, color,
    lane, isFake,
    isEnergy,
    opacity: 1,
    revealed: false,  // for phase_gate: becomes passable
    invertDir: type==='invert' ? (Math.random()<.5?1:-1) : 0,
    moveAmp: type==='wall' ? 0 : 0,
    phaseOffset: Math.random()*Math.PI*2,
  });
}

/* ───────────────────────────────── PARTICLES ──────────────────────── */
function burst(x, y, color, count=12){
  for(let i=0;i<count;i++){
    const angle = Math.random()*Math.PI*2;
    const spd   = 3+Math.random()*6;
    G.particles.push({
      x, y,
      vx: Math.cos(angle)*spd,
      vy: Math.sin(angle)*spd - 3,
      color,
      life: 1, decay: 0.025+Math.random()*0.025,
      size: 3+Math.random()*5,
    });
  }
}

/* ───────────────────────────────── GLITCH SYSTEM ──────────────────── */
function triggerGlitch(){
  if(G.activeGlitch) return;
  G.activeGlitch = true;
  G.glitchDuration = 50 + Math.random()*80;
  G.glitchTimer    = G.glitchDuration;
  G.stability      = Math.max(10, G.stability - 8 - Math.random()*10);

  const types = ['shake','rgb','flip_h','flip_v','lag','overlay','zoom'];
  G.glitchType = types[Math.floor(Math.random()*types.length)];

  // DOM effects
  document.getElementById('glitch-overlay').classList.add('active');
  document.getElementById('rgb-split').classList.add('active');
  AC.glitch();

  // type-specific
  switch(G.glitchType){
    case 'shake':
      document.body.classList.add('shake');
      setTimeout(()=>document.body.classList.remove('shake'), 400);
      break;
    case 'flip_h':
      document.body.classList.add('flip-h');
      setTimeout(()=>document.body.classList.remove('flip-h'), 400);
      break;
    case 'flip_v':
      document.body.classList.add('flip-v');
      setTimeout(()=>document.body.classList.remove('flip-v'), 300);
      break;
    case 'lag':
      G.lagFreeze = true;
      setTimeout(()=>G.lagFreeze=false, 180);
      break;
    case 'zoom':
      G.targetZoom = 1.06 + Math.random()*0.06;
      setTimeout(()=>G.targetZoom=1, 500);
      break;
  }

  // random message
  showGlitchMsg(GLITCH_MESSAGES[Math.floor(Math.random()*GLITCH_MESSAGES.length)]);

  // flash
  flash();

  // schedule end
  setTimeout(endGlitch, G.glitchDuration * 16);

  // next glitch interval (decreases with score)
  G.nextGlitch = Math.max(80, 220 - G.score*0.02) + Math.random()*100;
}

function endGlitch(){
  G.activeGlitch = false;
  document.getElementById('glitch-overlay').classList.remove('active');
  document.getElementById('rgb-split').classList.remove('active');
}

function flash(){
  const el = document.getElementById('flash-overlay');
  el.classList.add('flash');
  setTimeout(()=>el.classList.remove('flash'), 100);
}

function showGlitchMsg(msg){
  const el = document.getElementById('glitch-msg');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(()=>el.classList.remove('show'), 900);
}

function triggerFakeGameOver(){
  if(G.fakeGOShown) return;
  G.fakeGOShown = true;
  const el = document.getElementById('fake-gameover');
  el.classList.add('show');
  AC.glitch();
  setTimeout(()=>{
    el.classList.remove('show');
    showGlitchMsg('SIMULATION ERROR — CONTINUING');
    flash();
    G.nextFakeGO = G.frame + 2000 + Math.random()*1500;
    G.fakeGOShown = false;
  }, 900 + Math.random()*400);
}

/* ───────────────────────────────── POWER SYSTEM ───────────────────── */
function activatePower(){
  if(G.phaseActive || G.phaseCooldown > 0 || G.phaseEnergy < 30) return;
  G.phaseActive   = true;
  G.phaseTimer    = 180; // 3 sec at 60fps
  G.phaseCooldown = 0;
  AC.powerUp();
  burst(G.px, G.py + playerH()/2, '#00fff7', 20);
}

function updatePower(){
  if(G.phaseActive){
    G.phaseTimer--;
    G.phaseEnergy = Math.max(0, G.phaseEnergy - 0.55);
    if(G.phaseTimer <= 0 || G.phaseEnergy <= 0){
      G.phaseActive = false;
      G.phaseCooldown = 300; // 5 sec cooldown
    }
  }
  if(G.phaseCooldown > 0) G.phaseCooldown--;

  // HUD
  const arc    = document.getElementById('power-arc');
  const status = document.getElementById('power-status');
  const circumference = 2*Math.PI*26;

  if(G.phaseActive){
    arc.style.stroke = '#00fff7';
    arc.style.strokeDashoffset = circumference * (1 - G.phaseEnergy/100);
    status.textContent = 'ACTIVE';
    status.className = 'hud-power-status active';
  } else if(G.phaseCooldown > 0){
    arc.style.stroke = '#ff00aa';
    arc.style.strokeDashoffset = circumference * (1 - (300-G.phaseCooldown)/300);
    status.textContent = 'COOLDOWN';
    status.className = 'hud-power-status cooldown';
  } else {
    arc.style.stroke = '#b400ff';
    arc.style.strokeDashoffset = circumference * (1 - G.phaseEnergy/100);
    status.textContent = G.phaseEnergy >= 30 ? 'READY' : 'CHARGING';
    status.className = 'hud-power-status';
  }
}

/* ───────────────────────────────── COLLISION ──────────────────────── */
function checkCollisions(){
  const pw = PLAYER_W;
  const ph = playerH();
  const px1 = G.px - pw/2, px2 = G.px + pw/2;
  const py1 = G.py,        py2 = G.py + ph;

  for(let i=G.obstacles.length-1; i>=0; i--){
    const o = G.obstacles[i];
    if(o.isEnergy) continue;

    const ox1 = o.x - o.w/2, ox2 = o.x + o.w/2;
    const oy1 = o.y,          oy2 = o.y + o.h;

    const hit = px2>ox1 && px1<ox2 && py2>oy1 && py1<oy2;
    if(!hit) continue;

    if(o.isFake || G.phaseActive){
      // safe pass — show effect
      if(!o.revealed){
        o.revealed = true;
        o.opacity  = 0.3;
        burst(o.x, o.y + o.h/2, '#00ffaa', 14);
        if(!G.phaseActive) showGlitchMsg('FAKE SIGNAL');
      }
      continue;
    }

    // near-miss glow (almost hit from side)
    const nearMissX = Math.min(Math.abs(px1-ox2), Math.abs(px2-ox1));
    if(nearMissX < 15){
      AC.nearMiss();
      burst(G.px, G.py, '#ff0066', 6);
    }

    // real death
    gameOver();
    return;
  }

  // collect energy orbs
  for(let i=G.obstacles.length-1; i>=0; i--){
    const o = G.obstacles[i];
    if(!o.isEnergy) continue;
    const ox1=o.x-o.w/2, ox2=o.x+o.w/2, oy1=o.y, oy2=o.y+o.h;
    if(G.px+PLAYER_W/2>ox1 && G.px-PLAYER_W/2<ox2 && G.py+playerH()>oy1 && G.py<oy2){
      G.phaseEnergy = Math.min(100, G.phaseEnergy + 30);
      burst(o.x, o.y+o.h/2, '#00fff7', 16);
      AC.collect();
      G.obstacles.splice(i,1);
    }
  }
}

/* ───────────────────────────────── GAME OVER ──────────────────────── */
function gameOver(){
  G.running = false;
  G.over    = true;
  AC.die();
  burst(G.px, G.py+PLAYER_H/2, '#ff0066', 30);
  document.getElementById('final-score').textContent  = Math.floor(G.score);
  document.getElementById('best-score').textContent   = Math.floor(G.bestScore);
  document.getElementById('breach-stability').textContent = Math.floor(G.stability);
  setTimeout(()=>{
    document.getElementById('real-gameover').classList.add('show');
  }, 800);
}

/* ───────────────────────────────── DRAW HELPERS ───────────────────── */
function drawNeonRect(x, y, w, h, color, alpha=1, glowSize=14){
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.shadowColor = color;
  ctx.shadowBlur  = glowSize;
  ctx.strokeStyle = color;
  ctx.lineWidth   = 2;
  ctx.strokeRect(x-w/2, y, w, h);
  ctx.fillStyle = hexToRgba(color, 0.12);
  ctx.fillRect(x-w/2, y, w, h);
  ctx.restore();
}

function hexToRgba(hex, a){
  const r=parseInt(hex.slice(1,3),16),
        g=parseInt(hex.slice(3,5),16),
        b=parseInt(hex.slice(5,7),16);
  return `rgba(${r},${g},${b},${a})`;
}

function drawPlayer(){
  const ph = playerH();
  const x  = G.px;
  const y  = G.sliding ? G.py + PLAYER_H - PLAYER_SLIDE_H : G.py;
  const alpha = G.phaseActive ? 0.45 : 1;

  ctx.save();
  ctx.globalAlpha = alpha;

  // body glow
  ctx.shadowColor = G.phaseActive ? '#00fff7' : '#b400ff';
  ctx.shadowBlur  = G.phaseActive ? 30 : 16;

  // core body
  ctx.strokeStyle = G.phaseActive ? '#00fff7' : '#cc44ff';
  ctx.fillStyle   = G.phaseActive ? 'rgba(0,255,247,0.12)' : 'rgba(150,0,255,0.18)';
  ctx.lineWidth   = 2;

  if(G.sliding){
    // sliding capsule
    ctx.beginPath();
    ctx.ellipse(x, y + ph/2, PLAYER_W/2, ph/2, 0, 0, Math.PI*2);
    ctx.fill(); ctx.stroke();
  } else {
    // upright runner — stylised humanoid
    ctx.beginPath();
    ctx.roundRect(x - PLAYER_W/2, y, PLAYER_W, ph, 6);
    ctx.fill(); ctx.stroke();

    // head
    ctx.beginPath();
    ctx.arc(x, y - 14, 12, 0, Math.PI*2);
    ctx.fill(); ctx.stroke();

    // visor
    ctx.fillStyle   = G.phaseActive ? '#00fff7' : '#ff00ff';
    ctx.shadowColor = G.phaseActive ? '#00fff7' : '#ff00ff';
    ctx.shadowBlur  = 10;
    ctx.fillRect(x-9, y-20, 18, 7);
  }

  ctx.restore();

  // neon trail
  G.trail.push({x, y:y+ph/2, life:1});
  if(G.trail.length > 20) G.trail.shift();
  G.trail.forEach((t,i)=>{
    t.life -= 0.05;
    if(t.life <= 0) return;
    ctx.save();
    ctx.globalAlpha = t.life * 0.35 * alpha;
    ctx.beginPath();
    ctx.arc(t.x, t.y, (i/G.trail.length)*8+2, 0, Math.PI*2);
    ctx.fillStyle = G.phaseActive ? '#00fff7' : '#b400ff';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur  = 12;
    ctx.fill();
    ctx.restore();
  });
}

function drawObstacle(o){
  if(o.opacity <= 0) return;
  ctx.save();
  ctx.globalAlpha = o.opacity;

  const col = o.isEnergy ? '#00fff7' : o.color;

  if(o.isEnergy){
    // energy orb
    const t = G.frame * 0.06 + o.phaseOffset;
    const r = o.w/2 + Math.sin(t)*4;
    ctx.beginPath();
    ctx.arc(o.x, o.y + o.h/2, r, 0, Math.PI*2);
    ctx.fillStyle   = 'rgba(0,255,247,0.2)';
    ctx.strokeStyle = '#00fff7';
    ctx.shadowColor = '#00fff7';
    ctx.shadowBlur  = 20;
    ctx.lineWidth   = 2;
    ctx.fill(); ctx.stroke();
    // inner
    ctx.beginPath();
    ctx.arc(o.x, o.y+o.h/2, r*0.5, 0, Math.PI*2);
    ctx.fillStyle = 'rgba(0,255,247,0.6)'; ctx.fill();
  } else if(o.type==='beam'){
    ctx.fillStyle = hexToRgba(col, 0.15);
    ctx.fillRect(0, o.y, W, o.h);
    ctx.strokeStyle = col;
    ctx.lineWidth   = 2;
    ctx.shadowColor = col; ctx.shadowBlur = 18;
    ctx.strokeRect(0, o.y, W, o.h);
  } else if(o.type==='invert'){
    ctx.fillStyle = `rgba(255,68,0,0.18)`;
    ctx.fillRect(0, o.y, W, o.h);
    ctx.strokeStyle = col; ctx.lineWidth = 2;
    ctx.shadowColor = col; ctx.shadowBlur = 16;
    ctx.strokeRect(0, o.y, W, o.h);
    ctx.fillStyle = col;
    ctx.font = '12px "Share Tech Mono"';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ GRAVITY INVERSION ZONE ⚠', W/2, o.y + o.h/2 + 4);
  } else {
    drawNeonRect(o.x, o.y, o.w, o.h, col, o.opacity, 18);
    if(o.isFake){
      ctx.fillStyle = '#00ffaa'; ctx.font = '11px "Share Tech Mono"';
      ctx.textAlign = 'center'; ctx.globalAlpha = o.opacity * 0.7;
      ctx.fillText('FAKE', o.x, o.y + o.h/2);
    }
    if(o.type==='phase_gate'){
      ctx.strokeStyle = '#ff00ff'; ctx.lineWidth=1; ctx.setLineDash([4,4]);
      ctx.strokeRect(o.x - o.w/2 - 4, o.y - 4, o.w+8, o.h+8);
      ctx.setLineDash([]);
    }
  }
  ctx.restore();
}

function drawBackground(){
  // deep space gradient
  const bg = ctx.createLinearGradient(0,0,0,H);
  bg.addColorStop(0,   '#030310');
  bg.addColorStop(0.6, '#08001a');
  bg.addColorStop(1,   '#0a0020');
  ctx.fillStyle = bg; ctx.fillRect(0,0,W,H);

  // moving grid lines
  const gridAlpha = 0.06 + (G.activeGlitch?0.08:0);
  ctx.save(); ctx.globalAlpha = gridAlpha;
  ctx.strokeStyle = '#00fff7'; ctx.lineWidth = 1;
  const gridSpacing = 80;
  const offsetX = (G.frame * G.speed * 0.5) % gridSpacing;
  const offsetY = (G.frame * G.speed * 0.3) % gridSpacing;
  for(let x=-gridSpacing; x<W+gridSpacing; x+=gridSpacing){
    ctx.beginPath(); ctx.moveTo(x+offsetX,0); ctx.lineTo(x+offsetX,H); ctx.stroke();
  }
  for(let y=-gridSpacing; y<H+gridSpacing; y+=gridSpacing){
    ctx.beginPath(); ctx.moveTo(0,y+offsetY); ctx.lineTo(W,y+offsetY); ctx.stroke();
  }
  ctx.restore();

  // lane markers
  G.laneX.forEach(lx=>{
    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.strokeStyle = '#b400ff'; ctx.lineWidth = 1; ctx.setLineDash([8,16]);
    ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx, floorY()); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  });

  // floor
  ctx.save();
  const floorGrad = ctx.createLinearGradient(0, floorY(), 0, H);
  floorGrad.addColorStop(0, 'rgba(0,255,247,0.35)');
  floorGrad.addColorStop(0.3, 'rgba(180,0,255,0.15)');
  floorGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, floorY(), W, H - floorY());

  ctx.shadowColor = '#00fff7'; ctx.shadowBlur = 18;
  ctx.strokeStyle = '#00fff7'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0,floorY()); ctx.lineTo(W,floorY()); ctx.stroke();
  ctx.restore();

  // stars (static, drawn once conceptually)
  ctx.save(); ctx.globalAlpha = 0.4;
  const starSeed = [.1,.3,.5,.7,.9,.15,.45,.65,.85,.25,.55,.75,.95,.05,.35];
  starSeed.forEach((s,i)=>{
    const sx = W*s, sy = H*0.05 + (i*37%100)/100 * H*0.55;
    const blink = 0.3+0.7*Math.sin(G.frame*0.03+i);
    ctx.globalAlpha = blink * 0.5;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(sx,sy,1+Math.random()*0.5,0,Math.PI*2); ctx.fill();
  });
  ctx.restore();
}

/* ───────────────────────────────── PARTICLES DRAW ─────────────────── */
function updateParticles(){
  for(let i=G.particles.length-1; i>=0; i--){
    const p = G.particles[i];
    p.x += p.vx; p.y += p.vy; p.vy += 0.2;
    p.life -= p.decay;
    if(p.life <= 0){ G.particles.splice(i,1); continue; }
    ctx.save();
    ctx.globalAlpha = p.life;
    ctx.shadowColor = p.color; ctx.shadowBlur = 8;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size*p.life, 0, Math.PI*2); ctx.fill();
    ctx.restore();
  }
}

/* ───────────────────────────────── HUD UPDATE ─────────────────────── */
function updateHUD(){
  // score (corrupted display)
  const s = Math.floor(G.score).toString().padStart(6,'0');
  let corrupted = '';
  const corrupt = ['#','@','!','?','%','&'];
  for(let i=0;i<s.length;i++){
    corrupted += (Math.random()<0.04&&G.activeGlitch)
      ? corrupt[Math.floor(Math.random()*corrupt.length)]
      : s[i];
  }
  document.getElementById('score-display').textContent = corrupted;

  // stability bar
  const pct = G.stability;
  const fill = document.getElementById('stability-fill');
  fill.style.width = pct + '%';
  if(pct>60) fill.style.background = 'linear-gradient(90deg,#b400ff,#00fff7)';
  else if(pct>30) fill.style.background = 'linear-gradient(90deg,#ff8800,#ff00aa)';
  else fill.style.background = 'linear-gradient(90deg,#ff0000,#ff0066)';
  document.getElementById('stability-pct').textContent = Math.round(pct)+'%';
}

/* ───────────────────────────────── SLOW-MO ────────────────────────── */
let lastTimestamp = 0;
let slowMoFactor  = 1;

/* ───────────────────────────────── MAIN LOOP ──────────────────────── */
function loop(ts){
  if(!G.running) return;
  requestAnimationFrame(loop);

  if(G.lagFreeze){ drawFrame(); return; }

  slowMoFactor = G.phaseActive ? 0.4 : 1;
  const dt = Math.min((ts - lastTimestamp)/16.67, 3) * slowMoFactor;
  lastTimestamp = ts;

  G.frame++;

  // speed ramp
  G.speed = 5.5 + G.score * 0.0022;

  // score
  G.score += 0.18 * G.speed * slowMoFactor;
  if(G.score > G.bestScore) G.bestScore = G.score;

  // glitch
  G.glitchTimer++;
  if(G.glitchTimer >= G.nextGlitch){
    G.glitchTimer = 0;
    triggerGlitch();
  }

  // fake game over
  if(G.frame >= G.nextFakeGO && !G.fakeGOShown && G.score > 300){
    triggerFakeGameOver();
  }

  // player lane lerp
  const targetX  = G.laneX[G.playerLane];
  G.px += (targetX - G.px) * 0.18;

  // jump / gravity
  if(!G.onGround){
    G.vy += GRAVITY * dt;
    G.py += G.vy * dt;
    if(G.py >= floorY() - PLAYER_H){
      G.py = floorY() - PLAYER_H;
      G.vy = 0; G.onGround = true;
      burst(G.px, floorY(), '#b400ff', 6);
    }
  }

  // slide timer
  if(G.sliding){
    G.slideTimer -= dt;
    if(G.slideTimer <= 0){ G.sliding = false; }
  }

  // obstacles
  if(G.frame % Math.max(30, Math.floor(70 - G.speed*3)) === 0){
    spawnObstacle();
  }
  for(let i=G.obstacles.length-1; i>=0; i--){
    const o = G.obstacles[i];
    o.y += G.speed * dt;
    // horizontal movement for wall type (oscillate)
    if(o.type==='wall' && !o.isFake){
      o.x = G.laneX[o.lane] + Math.sin(G.frame*0.04 + o.phaseOffset)*30;
    }
    if(o.y > H + 100) G.obstacles.splice(i,1);
  }

  // phase energy passive regen
  if(!G.phaseActive && G.phaseCooldown === 0){
    G.phaseEnergy = Math.min(100, G.phaseEnergy + 0.05);
  }

  // camera zoom lerp
  G.zoom += (G.targetZoom - G.zoom) * 0.08;

  // shake decay
  G.shakeX *= 0.85; G.shakeY *= 0.85;
  if(G.activeGlitch && G.glitchType==='shake'){
    G.shakeX = (Math.random()-0.5)*14;
    G.shakeY = (Math.random()-0.5)*14;
  }

  // collision
  checkCollisions();
  updatePower();
  updateHUD();
  drawFrame();
}

function drawFrame(){
  ctx.save();
  // camera shake + zoom
  ctx.translate(W/2 + G.shakeX, H/2 + G.shakeY);
  ctx.scale(G.zoom, G.zoom);
  ctx.translate(-W/2, -H/2);

  drawBackground();

  G.obstacles.forEach(drawObstacle);
  updateParticles();
  drawPlayer();

  ctx.restore();
}

/* ───────────────────────────────── CONTROLS ───────────────────────── */
function moveLeft (){
  if(G.playerLane > 0){ G.playerLane--; }
}
function moveRight(){
  if(G.playerLane < LANE_COUNT-1){ G.playerLane++; }
}
function doJump(){
  if(G.onGround){ G.vy = JUMP_VEL; G.onGround = false; AC.jump(); burst(G.px, floorY(), '#b400ff', 8); }
}
function doSlide(){
  if(G.onGround && !G.sliding){ G.sliding = true; G.slideTimer = 45; AC.slide(); }
}

document.addEventListener('keydown', e=>{
  if(!G.running) return;
  switch(e.code){
    case 'ArrowLeft':  e.preventDefault(); moveLeft();      break;
    case 'ArrowRight': e.preventDefault(); moveRight();     break;
    case 'ArrowUp':    e.preventDefault(); doJump();        break;
    case 'ArrowDown':  e.preventDefault(); doSlide();       break;
    case 'Space':      e.preventDefault(); activatePower(); break;
  }
});

// Touch / swipe
let touchStartX = 0, touchStartY = 0, touchStartT = 0;
canvas.addEventListener('touchstart', e=>{
  const t = e.touches[0];
  touchStartX = t.clientX; touchStartY = t.clientY;
  touchStartT = Date.now();
}, {passive:true});
canvas.addEventListener('touchend', e=>{
  if(!G.running) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - touchStartX;
  const dy = t.clientY - touchStartY;
  const dt = Date.now() - touchStartT;
  const dist = Math.sqrt(dx*dx+dy*dy);

  if(dist < 15 && dt > 350){ activatePower(); return; } // hold tap
  if(dist < 20){ return; }

  if(Math.abs(dx) > Math.abs(dy)){
    if(dx < 0) moveLeft(); else moveRight();
  } else {
    if(dy < 0) doJump(); else doSlide();
  }
}, {passive:true});

/* ───────────────────────────────── START / RESTART ────────────────── */
document.getElementById('start-btn').addEventListener('click', startGame);
document.getElementById('restart-btn').addEventListener('click', ()=>{
  document.getElementById('real-gameover').classList.remove('show');
  startGame();
});

function startGame(){
  const best = (G && G.bestScore) ? G.bestScore : 0;
  initGame();
  G.bestScore = best;
  document.getElementById('start-screen').classList.add('hidden');
  document.getElementById('real-gameover').classList.remove('show');
  G.running = true;
  lastTimestamp = performance.now();
  requestAnimationFrame(loop);
}

/* ───────────────────────────────── START SCREEN ANIM ──────────────── */
// Animate the stability bar on start screen
(function startScreenIdle(){
  let v = 72;
  setInterval(()=>{
    v = Math.max(20, Math.min(90, v + (Math.random()-0.5)*6));
    const el = document.getElementById('start-stab');
    if(el) el.style.width = v + '%';
  }, 600);
})();

// initial draw so canvas isn't blank behind start screen
(function initialDraw(){
  initGame();
  drawBackground();
  G.running = false;
})();
