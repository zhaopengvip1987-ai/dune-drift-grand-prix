// Everything the player sees: the three circuits drawn as layered ribbons
// with curbs, chequered start lines and seeded scenery; eight distinct karts
// with drivers, drift sparks and shield bubbles; and the HUD — position, lap
// counter, item slot, minimap, standings and banners — plus menu and results.

import { SAMPLES, TRACK_WIDTH } from './tracks.js';
import { ITEMS, formatTime, ordinal, standings } from './race.js';

const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = 'rgba(13,16,32,0.72)') {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = '#fff', align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function trackPath(ctx, track) {
  ctx.beginPath();
  track.points.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
}

function drawGround(ctx, race, view) {
  const pal = race.def.palette;
  const b = race.track.bounds;
  ctx.fillStyle = pal.ground;
  ctx.fillRect(view.x, view.y, view.w, view.h);
  // Mown / raked stripes across the whole world, clipped to the camera.
  ctx.save();
  ctx.beginPath();
  ctx.rect(view.x, view.y, view.w, view.h);
  ctx.clip();
  ctx.fillStyle = pal.groundAlt;
  ctx.globalAlpha = 0.45;
  const stripe = 150;
  const startX = Math.floor((view.x - b.minY) / stripe) * stripe;
  for (let x = startX; x < view.x + view.w + view.h; x += stripe * 2) {
    ctx.beginPath();
    ctx.moveTo(x, view.y + view.h);
    ctx.lineTo(x + stripe, view.y + view.h);
    ctx.lineTo(x + stripe + view.h, view.y);
    ctx.lineTo(x + view.h, view.y);
    ctx.closePath();
    ctx.fill();
  }
  // The infield the circuit wraps around.
  ctx.globalAlpha = 1;
  trackPath(ctx, race.track);
  ctx.fillStyle = pal.infield;
  ctx.fill();
  ctx.restore();
  // A lake / plaza blob inside the loop, placed off the racing line.
  const c = centroid(race.track);
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(0.4);
  ctx.fillStyle = pal.water;
  ctx.beginPath();
  ctx.ellipse(0, 0, 460, 260, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.ellipse(-110, -60, 260, 110, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function centroid(track) {
  let x = 0; let y = 0;
  for (const p of track.points) { x += p.x; y += p.y; }
  return { x: x / SAMPLES, y: y / SAMPLES };
}

function drawShortcut(ctx, race) {
  const pal = race.def.palette;
  const pts = race.track.shortcut.pts;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.strokeStyle = pal.dirt;
  ctx.lineWidth = 118;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.16)';
  ctx.lineWidth = 118;
  ctx.setLineDash([4, 26]);
  ctx.stroke();
  ctx.setLineDash([]);
  // A hand-painted sign so the cut reads as a choice, not a glitch.
  const mid = pts[4];
  ctx.translate(mid.x, mid.y - 86);
  ctx.rotate(-0.08);
  ctx.fillStyle = '#6b4a2b';
  ctx.fillRect(-4, 0, 8, 44);
  roundRect(ctx, -86, -46, 172, 48, 8);
  ctx.fillStyle = '#8a5a33';
  ctx.fill();
  ctx.strokeStyle = '#5d3c20';
  ctx.lineWidth = 3;
  ctx.stroke();
  text(ctx, 'SHORTCUT →', 0, -21, 24, '#ffe9c9', 'center', 900);
  ctx.restore();
}

function drawRoad(ctx, race) {
  const pal = race.def.palette;
  const track = race.track;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Kerbs: a wide white ribbon, then red dashes over it.
  trackPath(ctx, track);
  ctx.strokeStyle = pal.curbA;
  ctx.lineWidth = TRACK_WIDTH + 30;
  ctx.stroke();
  trackPath(ctx, track);
  ctx.strokeStyle = pal.curbB;
  ctx.lineWidth = TRACK_WIDTH + 30;
  ctx.setLineDash([46, 46]);
  ctx.stroke();
  ctx.setLineDash([]);
  // Asphalt, with a slightly darker racing groove.
  trackPath(ctx, track);
  ctx.strokeStyle = pal.asphalt;
  ctx.lineWidth = TRACK_WIDTH;
  ctx.stroke();
  trackPath(ctx, track);
  ctx.strokeStyle = pal.asphaltAlt;
  ctx.lineWidth = TRACK_WIDTH * 0.62;
  ctx.stroke();
  // Edge lines and the dashed centre line.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    track.points.forEach((p, i) => {
      const x = p.x + p.nx * side * (TRACK_WIDTH / 2 - 7);
      const y = p.y + p.ny * side * (TRACK_WIDTH / 2 - 7);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.strokeStyle = pal.line;
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  trackPath(ctx, track);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 4;
  ctx.setLineDash([30, 42]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  drawStartLine(ctx, race);
}

function drawStartLine(ctx, race) {
  const p = race.track.points[0];
  const angle = Math.atan2(p.ty, p.tx);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(angle);
  const cols = 8;
  const cellW = TRACK_WIDTH / cols;
  for (let r = 0; r < 2; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 ? '#14161f' : '#f7f3df';
      ctx.fillRect(-13 + r * 13, -TRACK_WIDTH / 2 + c * cellW, 13, cellW);
    }
  }
  // Start gantry: two posts and the race banner over the line.
  ctx.fillStyle = '#2b2f42';
  ctx.fillRect(-8, -TRACK_WIDTH / 2 - 66, 16, 66);
  ctx.fillRect(-8, TRACK_WIDTH / 2, 16, 66);
  roundRect(ctx, -17, -TRACK_WIDTH / 2 - 66, 34, TRACK_WIDTH + 132, 10);
  ctx.fillStyle = 'rgba(20,22,38,0.82)';
  ctx.fill();
  ctx.save();
  ctx.rotate(Math.PI / 2);
  text(ctx, 'DUNE DRIFT GP', 0, 0, 21, race.def.palette.accent, 'center', 900);
  ctx.restore();
  ctx.restore();
}

function drawPadsAndCrates(ctx, race, time) {
  for (const pad of race.track.pads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    const pulse = 0.75 + 0.25 * Math.sin(time * 6 + pad.id * 2);
    ctx.fillStyle = `rgba(76,201,240,${0.35 * pulse})`;
    roundRect(ctx, -42, -40, 84, 80, 12);
    ctx.fill();
    ctx.fillStyle = '#b8f1ff';
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      const x = -26 + i * 24;
      ctx.moveTo(x, -26);
      ctx.lineTo(x + 18, 0);
      ctx.lineTo(x, 26);
      ctx.lineTo(x + 9, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  for (const crate of race.track.crates) {
    if (crate.taken > 0) continue;
    const bob = Math.sin(time * 3.2 + crate.x * 0.01) * 5;
    ctx.save();
    ctx.translate(crate.x, crate.y + bob);
    ctx.rotate(Math.sin(time * 2 + crate.y * 0.01) * 0.16);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 30 - bob, 26, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    const grad = ctx.createLinearGradient(-26, -26, 26, 26);
    grad.addColorStop(0, '#ffe29a');
    grad.addColorStop(0.5, race.def.palette.accent);
    grad.addColorStop(1, '#fb8500');
    roundRect(ctx, -27, -27, 54, 54, 11);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.stroke();
    text(ctx, '?', 0, 2, 38, '#5d3200', 'center', 900);
    ctx.restore();
  }
}

function drawDecor(ctx, race, view, time) {
  for (const d of race.track.decor) {
    if (d.x < view.x - 120 || d.x > view.x + view.w + 120 || d.y < view.y - 120 || d.y > view.y + view.h + 120) continue;
    ctx.save();
    ctx.translate(d.x, d.y);
    if (d.kind === 'palm') {
      ctx.fillStyle = 'rgba(0,0,0,0.20)';
      ctx.beginPath();
      ctx.ellipse(14, 16, 44 * d.scale, 15 * d.scale, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8a5a33';
      ctx.lineWidth = 9 * d.scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 10);
      ctx.quadraticCurveTo(10 * d.scale, -26 * d.scale, 20 * d.scale, -44 * d.scale);
      ctx.stroke();
      ctx.translate(20 * d.scale, -44 * d.scale);
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * Math.PI * 2 + d.rot + Math.sin(time * 1.4 + d.x) * 0.04;
        ctx.strokeStyle = i % 2 ? '#3e8914' : '#55a630';
        ctx.lineWidth = 7 * d.scale;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(
          Math.cos(a) * 34 * d.scale, Math.sin(a) * 30 * d.scale - 12,
          Math.cos(a) * 58 * d.scale, Math.sin(a) * 50 * d.scale + 14,
        );
        ctx.stroke();
      }
      ctx.fillStyle = '#6b4a2b';
      ctx.beginPath();
      ctx.arc(0, 0, 8 * d.scale, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'rock') {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.ellipse(10, 14, 46 * d.scale, 16 * d.scale, 0.4, 0, Math.PI * 2);
      ctx.fill();
      const tones = ['#b56545', '#a05238', '#c4734f'];
      ctx.fillStyle = tones[Math.floor(d.tone * 3) % 3];
      ctx.beginPath();
      for (let i = 0; i < 7; i += 1) {
        const a = d.rot + (i / 7) * Math.PI * 2;
        const r = (30 + ((i * 37) % 17)) * d.scale;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r * 0.78 - 8;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,220,190,0.35)';
      ctx.beginPath();
      ctx.ellipse(-8 * d.scale, -18 * d.scale, 20 * d.scale, 10 * d.scale, -0.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'lamp') {
      const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 110 * d.scale);
      glow.addColorStop(0, 'rgba(140,220,255,0.5)');
      glow.addColorStop(1, 'rgba(140,220,255,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 110 * d.scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#39406b';
      ctx.fillRect(-4, -6, 8, 30);
      ctx.fillStyle = d.tone > 0.5 ? '#19c2d8' : '#ff4ecd';
      ctx.beginPath();
      ctx.arc(0, -12, 9 * d.scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, -12, 4 * d.scale, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'tires') {
      ctx.rotate(d.rot);
      for (let i = -1; i <= 1; i += 1) {
        ctx.fillStyle = i === 0 ? '#f4f1e6' : '#d64541';
        ctx.beginPath();
        ctx.arc(i * 21, 0, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#22242e';
        ctx.beginPath();
        ctx.arc(i * 21, 0, 6.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

function drawKart(ctx, kart, time) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Soft shadow, offset like late sun.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(7, 12, 34, 20, kart.heading, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(kart.heading);
  const squash = kart.drifting ? 1.05 : 1;
  ctx.scale(squash, 2 - squash > 1 ? 1 : 0.97);
  // Wheels.
  ctx.fillStyle = '#191b24';
  for (const [wx, wy] of [[17, -22], [17, 22], [-18, -23], [-18, 23]]) {
    roundRect(ctx, wx - 10, wy - 6, 20, 12, 5);
    ctx.fill();
    ctx.fillStyle = '#3a3f52';
    ctx.beginPath();
    ctx.arc(wx, wy, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#191b24';
  }
  // Body: nose cone, side pods, seat and rear wing in team colours.
  ctx.fillStyle = kart.color;
  ctx.beginPath();
  ctx.moveTo(34, 0);
  ctx.quadraticCurveTo(30, -15, 12, -17);
  ctx.lineTo(-20, -19);
  ctx.quadraticCurveTo(-32, -16, -32, 0);
  ctx.quadraticCurveTo(-32, 16, -20, 19);
  ctx.lineTo(12, 17);
  ctx.quadraticCurveTo(30, 15, 34, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = kart.accent;
  roundRect(ctx, -8, -20, 26, 8, 4); ctx.fill();
  roundRect(ctx, -8, 12, 26, 8, 4); ctx.fill();
  ctx.beginPath(); // nose stripe
  ctx.moveTo(34, 0);
  ctx.lineTo(12, -6);
  ctx.lineTo(12, 6);
  ctx.closePath();
  ctx.fill();
  // Rear wing + exhausts.
  ctx.fillStyle = kart.accent;
  roundRect(ctx, -38, -24, 9, 48, 3);
  ctx.fill();
  ctx.fillStyle = '#c9ced6';
  ctx.fillRect(-34, -9, 6, 5);
  ctx.fillRect(-34, 4, 6, 5);
  // Seat, driver suit and helmet with visor.
  ctx.fillStyle = '#22242e';
  roundRect(ctx, -20, -13, 24, 26, 8);
  ctx.fill();
  ctx.fillStyle = kart.accent;
  ctx.beginPath();
  ctx.arc(-6, 0, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = kart.helmet;
  ctx.beginPath();
  ctx.arc(-4, 0, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = kart.color;
  ctx.beginPath();
  ctx.arc(-4, 0, 10.5, -0.7, 0.7);
  ctx.lineTo(-4, 0);
  ctx.fill();
  ctx.fillStyle = '#14161f';
  roundRect(ctx, 1, -7, 7, 14, 3);
  ctx.fill();
  // Steering wheel.
  ctx.strokeStyle = '#14161f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(10, 0, 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Golden Falcon aura: a pulsing sun-ring no one wants to touch.
  if (kart.falconT > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    const r = 52 + Math.sin(time * 9 + kart.id) * 5;
    const grad = ctx.createRadialGradient(0, 0, 18, 0, 0, r);
    grad.addColorStop(0, 'rgba(255,215,0,0.05)');
    grad.addColorStop(0.75, 'rgba(255,190,0,0.28)');
    grad.addColorStop(1, 'rgba(255,215,0,0.65)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffd700';
    ctx.lineWidth = 3;
    ctx.stroke();
    text(ctx, '☀', 0, -58, 26, '#ffd700', 'center', 900);
    ctx.restore();
  }
  // Slipstream streaks while riding a rival's wake.
  if (kart.slipT > 0 && kart.speed > 300) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.rotate(kart.heading);
    ctx.strokeStyle = 'rgba(174,233,255,0.85)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (const off of [-26, 0, 26]) {
      ctx.beginPath();
      ctx.moveTo(58, off);
      ctx.lineTo(58 + 34 + Math.sin(time * 22 + off) * 8, off);
      ctx.stroke();
    }
    ctx.restore();
  }
  // Shield bubble and spin stars live in world space.
  if (kart.shieldT > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    const r = 46 + Math.sin(time * 5 + kart.id) * 3;
    const grad = ctx.createRadialGradient(-12, -14, 6, 0, 0, r);
    grad.addColorStop(0, 'rgba(190,245,255,0.10)');
    grad.addColorStop(0.8, 'rgba(110,220,255,0.20)');
    grad.addColorStop(1, 'rgba(110,220,255,0.55)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(190,245,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }
  if (kart.spinT > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y - 44);
    for (let i = 0; i < 3; i += 1) {
      const a = time * 7 + (i / 3) * Math.PI * 2;
      text(ctx, '✦', Math.cos(a) * 20, Math.sin(a) * 7, 19, '#ffd166', 'center', 900);
    }
    ctx.restore();
  }
  if (kart.isPlayer) {
    // A bouncing marker so the player never loses their own kart.
    const bob = Math.sin(time * 4.5) * 4;
    ctx.save();
    ctx.translate(kart.x, kart.y - 62 + bob);
    ctx.fillStyle = '#ffcf3f';
    ctx.strokeStyle = '#5d3200';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 14);
    ctx.lineTo(-11, -4);
    ctx.lineTo(11, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawTrapsAndLanterns(ctx, race, time) {
  for (const trap of race.traps) {
    ctx.save();
    ctx.translate(trap.x, trap.y);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(3, 6, 17, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7a3b12';
    ctx.beginPath();
    ctx.ellipse(0, 0, 15, 11, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a85b1e';
    ctx.beginPath();
    ctx.ellipse(-3, -3, 8, 5, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3e8914';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(6, -7);
    ctx.quadraticCurveTo(13, -16, 19, -15);
    ctx.stroke();
    ctx.restore();
  }
  for (const lamp of race.lanterns) {
    ctx.save();
    ctx.translate(lamp.x, lamp.y + Math.sin(time * 9) * 3);
    const glow = ctx.createRadialGradient(0, 0, 3, 0, 0, 58);
    glow.addColorStop(0, 'rgba(255,209,102,0.85)');
    glow.addColorStop(1, 'rgba(255,140,66,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff8c42';
    roundRect(ctx, -13, -16, 26, 32, 9);
    ctx.fill();
    ctx.strokeStyle = '#8a3b06';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawParticles(ctx, race) {
  for (const p of race.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Draw the world from the player's camera. Returns the view rectangle. */
export function drawWorld(ctx, race, w, h, time) {
  const player = race.karts[0];
  const zoom = Math.max(0.62, Math.min(0.92, 1.02 - player.speed / 2400)) * (w < 900 ? 0.82 : 1);
  const lookX = player.x + player.vx * 0.32;
  const lookY = player.y + player.vy * 0.32;
  const view = { x: lookX - w / (2 * zoom), y: lookY - h / (2 * zoom), w: w / zoom, h: h / zoom };
  ctx.save();
  ctx.fillStyle = race.def.palette.sky;
  ctx.fillRect(0, 0, w, h);
  ctx.scale(zoom, zoom);
  ctx.translate(-view.x, -view.y);
  drawGround(ctx, race, view);
  drawShortcut(ctx, race);
  drawRoad(ctx, race);
  drawDecor(ctx, race, view, time);
  drawPadsAndCrates(ctx, race, time);
  drawTrapsAndLanterns(ctx, race, time);
  const order = [...race.karts].sort((a, b) => a.y - b.y);
  for (const kart of order) drawKart(ctx, kart, time);
  drawParticles(ctx, race);
  ctx.restore();
  if (race.def.id === 'harbor') {
    const grad = ctx.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, h * 0.95);
    grad.addColorStop(0, 'rgba(6,8,24,0)');
    grad.addColorStop(1, 'rgba(6,8,24,0.42)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
  return view;
}

function drawMinimap(ctx, race, x, y, w, h) {
  panel(ctx, x, y, w, h, 'rgba(13,16,32,0.62)');
  const b = race.track.bounds;
  const sx = (w - 26) / (b.maxX - b.minX);
  const sy = (h - 26) / (b.maxY - b.minY);
  const s = Math.min(sx, sy);
  const ox = x + w / 2 - ((b.minX + b.maxX) / 2) * s;
  const oy = y + h / 2 - ((b.minY + b.maxY) / 2) * s;
  ctx.save();
  ctx.beginPath();
  race.track.points.forEach((p, i) => {
    const px = ox + p.x * s;
    const py = oy + p.y * s;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#3a3f52';
  ctx.lineWidth = 4;
  ctx.stroke();
  // Start tick.
  const s0 = race.track.points[0];
  ctx.fillStyle = '#fff';
  ctx.fillRect(ox + s0.x * s - 2, oy + s0.y * s - 6, 4, 12);
  for (const kart of race.karts) {
    ctx.fillStyle = kart.color;
    ctx.strokeStyle = kart.isPlayer ? '#fff' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = kart.isPlayer ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.arc(ox + kart.x * s, oy + kart.y * s, kart.isPlayer ? 6.5 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawHud(ctx, race, w, h, time, cupLabel = '') {
  const player = race.karts[0];
  const lapShown = Math.min(race.def.laps, Math.max(1, player.lap));
  // Position + lap, top left.
  panel(ctx, 18, 18, 218, 96);
  text(ctx, ordinal(player.position), 36, 52, 52, '#ffcf3f', 'left', 900);
  text(ctx, 'of 8', 150, 62, 21, 'rgba(255,255,255,0.75)');
  text(ctx, `LAP ${lapShown}/${race.def.laps}`, 36, 94, 25, '#fff', 'left', 900);
  // Race clock + laps, top centre.
  panel(ctx, w / 2 - 150, 18, 300, 62);
  text(ctx, formatTime(race.time), w / 2, 42, 30, '#fff', 'center', 900);
  const lapText = cupLabel || (player.bestLap
    ? `best ${formatTime(player.bestLap)} · last ${formatTime(player.lastLap)}`
    : race.def.name);
  text(ctx, lapText, w / 2, 66, 15, 'rgba(255,255,255,0.72)', 'center', 700);
  // Item slot, top right.
  panel(ctx, w - 196, 18, 178, 96);
  text(ctx, 'ITEM  [Space]', w - 107, 36, 14, 'rgba(255,255,255,0.7)', 'center', 800);
  if (player.roulette > 0) {
    text(ctx, ITEMS[player.rouletteFace].icon, w - 107, 72, 40, '#ffd166', 'center', 900);
  } else if (player.item) {
    text(ctx, ITEMS[player.item].icon, w - 107, 66, 38, '#ffd166', 'center', 900);
    const label = player.item === 'triple' ? `${ITEMS.triple.name} ×${player.itemCharges}` : ITEMS[player.item].name;
    text(ctx, label, w - 107, 98, 15, '#fff', 'center', 800);
  } else {
    text(ctx, '—', w - 107, 72, 34, 'rgba(255,255,255,0.4)', 'center', 900);
    text(ctx, 'grab a ? crate', w - 107, 98, 14, 'rgba(255,255,255,0.6)', 'center', 700);
  }
  // Slipstream / Falcon meter, right under the item slot.
  if (player.falconT > 0 || player.slipCharge > 0.05) {
    panel(ctx, w - 196, 126, 178, 44);
    const falcon = player.falconT > 0;
    const frac = falcon ? player.falconT / 5 : Math.min(1, player.slipCharge / 1.15);
    roundRect(ctx, w - 188, 152, 162 * frac, 10, 5);
    ctx.fillStyle = falcon ? '#ffd700' : '#aee9ff';
    ctx.fill();
    text(ctx, falcon ? '☀ GOLDEN FALCON' : 'SLIPSTREAM…', w - 107, 142, 14, falcon ? '#ffd700' : '#aee9ff', 'center', 900);
  }
  // Standings strip, left under the position panel.
  const order = standings(race);
  panel(ctx, 18, 126, 218, 8 * 27 + 16, 'rgba(13,16,32,0.55)');
  order.forEach((kart, i) => {
    const y = 146 + i * 27;
    ctx.fillStyle = kart.color;
    ctx.beginPath();
    ctx.arc(40, y, 8, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, `${i + 1}`, 58, y, 16, 'rgba(255,255,255,0.75)', 'left', 800);
    text(ctx, kart.name, 80, y, 17, kart.isPlayer ? '#ffcf3f' : '#fff', 'left', kart.isPlayer ? 900 : 700);
    if (kart.finished) text(ctx, '🏁', 214, y, 15, '#fff', 'right', 700);
  });
  // Minimap + speed, bottom right.
  drawMinimap(ctx, race, w - 252, h - 196, 234, 178);
  const kmh = Math.round(player.speed * 0.36);
  panel(ctx, w - 252, h - 262, 234, 54);
  text(ctx, `${kmh}`, w - 160, h - 234, 36, player.boostT > 0 ? '#ffb703' : '#fff', 'right', 900);
  text(ctx, 'km/h', w - 146, h - 226, 16, 'rgba(255,255,255,0.7)');
  // Drift charge, bottom centre.
  if (player.drifting || player.driftCharge > 0) {
    const bw = 280;
    panel(ctx, w / 2 - bw / 2, h - 64, bw, 34);
    const frac = Math.min(1, player.driftCharge / 1.5);
    roundRect(ctx, w / 2 - bw / 2 + 8, h - 54, (bw - 16) * frac, 14, 7);
    ctx.fillStyle = player.driftTier >= 2 ? '#ff8c42' : player.driftTier >= 1 ? '#4cc9f0' : '#e8e8e8';
    ctx.fill();
    text(ctx, player.driftTier >= 2 ? 'DRIFT BOOST ×2 — release!' : 'DRIFTING…', w / 2, h - 47, 14, '#14161f', 'center', 900);
  }
  // Controls reminder, bottom left.
  panel(ctx, 18, h - 58, 430, 40, 'rgba(13,16,32,0.5)');
  text(ctx, 'WASD / arrows drive · Shift drift · Space item · Esc pause', 34, h - 37, 15, 'rgba(255,255,255,0.85)', 'left', 700);
  // Banners and warnings.
  if (race.phase === 'countdown') {
    const n = Math.ceil(race.countdown);
    const label = n >= 4 ? 'READY?' : String(Math.max(1, n));
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 18;
    text(ctx, label, w / 2, h * 0.23, 96, '#ffcf3f', 'center', 900);
    ctx.restore();
    // Start lights.
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = race.countdown < 3 - i ? '#06d6a0' : '#3a3f52';
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(w / 2 - 56 + i * 56, h * 0.23 + 76, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    text(ctx, `${race.def.name} — ${race.def.laps} laps, 8 karts. Finish first!`, w / 2, h * 0.23 + 126, 23, '#fff', 'center', 800);
  } else if (race.bannerT > 0 && race.banner) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, race.bannerT);
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 16;
    text(ctx, race.banner, w / 2, h * 0.26, 64, '#ffcf3f', 'center', 900);
    ctx.restore();
  }
  if (player.wrongWay && race.phase === 'racing') {
    const blink = Math.sin(time * 8) > 0;
    if (blink) text(ctx, '⚠ WRONG WAY ⚠', w / 2, h * 0.62, 40, '#ff5964', 'center', 900);
  }
  if (player.offroad && race.phase === 'racing' && player.speed > 90) {
    text(ctx, 'off-road — grip gone!', w / 2, h - 92, 18, 'rgba(255,255,255,0.9)', 'center', 800);
  }
}

/** Menu buttons for a canvas of w×h; main.js hit-tests clicks against these. */
export function menuLayout(w, h) {
  const cardW = Math.min(330, (w - 120) / 3);
  const gap = 22;
  const total = cardW * 3 + gap * 2;
  const x0 = (w - total) / 2;
  const y = h * 0.46;
  return {
    cards: [0, 1, 2].map((i) => ({ x: x0 + i * (cardW + gap), y, w: cardW, h: 196, track: i })),
    start: { x: w / 2 - 352, y: y + 228, w: 340, h: 68 },
    cup: { x: w / 2 + 12, y: y + 228, w: 340, h: 68 },
  };
}

export function drawMenu(ctx, race, w, h, time, selected, hover) {
  drawWorld(ctx, race, w, h, time);
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(10,12,28,0.55)');
  grad.addColorStop(0.55, 'rgba(10,12,28,0.28)');
  grad.addColorStop(1, 'rgba(10,12,28,0.72)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 22;
  text(ctx, 'DUNE DRIFT', w / 2, h * 0.16, 92, '#ffcf3f', 'center', 900);
  text(ctx, 'GRAND PRIX', w / 2, h * 0.16 + 76, 54, '#ffffff', 'center', 900);
  ctx.restore();
  text(ctx, 'Eight karts · three laps · drift, slipstream, Golden Falcon — or take the Cup', w / 2, h * 0.16 + 132, 22, 'rgba(255,255,255,0.92)', 'center', 700);
  const layout = menuLayout(w, h);
  const names = ['Palm Oasis Circuit', 'Canyon Switchbacks', 'Neon Harbor Nights'];
  const tags = [
    'Fast sweepers, a lake hairpin,\na dirt cut through the palms.',
    'Tight S-bends between red rocks.\nDrift early or meet the scenery.',
    'Floodlit dockside loop with\ncranes, containers, glowing cut.',
  ];
  const swatches = [['#7fb069', '#e8cf9a', '#3fa7c4'], ['#d99a63', '#b56545', '#f6c177'], ['#232946', '#19c2d8', '#ff4ecd']];
  layout.cards.forEach((card, i) => {
    const active = i === selected;
    const lift = hover === i ? -6 : 0;
    panel(ctx, card.x, card.y + lift, card.w, card.h, active ? 'rgba(255,207,63,0.94)' : 'rgba(13,16,32,0.78)');
    swatches[i].forEach((color, j) => {
      ctx.fillStyle = color;
      roundRect(ctx, card.x + 18 + j * 44, card.y + lift + 18, 36, 36, 9);
      ctx.fill();
    });
    text(ctx, `TRACK ${i + 1}`, card.x + card.w - 18, card.y + lift + 36, 15, active ? '#5d3200' : 'rgba(255,255,255,0.65)', 'right', 900);
    text(ctx, names[i], card.x + 18, card.y + lift + 86, 24, active ? '#20160a' : '#fff', 'left', 900);
    tags[i].split('\n').forEach((line, j) => {
      text(ctx, line, card.x + 18, card.y + lift + 118 + j * 24, 16, active ? '#4a3608' : 'rgba(255,255,255,0.8)', 'left', 700);
    });
    text(ctx, active ? '● selected' : 'click to select', card.x + 18, card.y + lift + card.h - 24, 15, active ? '#5d3200' : 'rgba(255,255,255,0.55)', 'left', 800);
  });
  const s = layout.start;
  roundRect(ctx, s.x, s.y, s.w, s.h, 18);
  ctx.fillStyle = hover === 3 ? '#ffd95e' : '#ffcf3f';
  ctx.fill();
  ctx.strokeStyle = '#8a5a00';
  ctx.lineWidth = 3;
  ctx.stroke();
  text(ctx, '🏁  START RACE', s.x + s.w / 2, s.y + s.h / 2 + 1, 30, '#20160a', 'center', 900);
  const c = layout.cup;
  roundRect(ctx, c.x, c.y, c.w, c.h, 18);
  ctx.fillStyle = hover === 4 ? '#2a2f4a' : 'rgba(13,16,32,0.92)';
  ctx.fill();
  ctx.strokeStyle = '#ffcf3f';
  ctx.lineWidth = 3;
  ctx.stroke();
  text(ctx, '🏆  GRAND PRIX CUP', c.x + c.w / 2, c.y + c.h / 2 - 8, 27, '#ffcf3f', 'center', 900);
  text(ctx, 'all 3 tracks · points decide', c.x + c.w / 2, c.y + c.h / 2 + 20, 15, 'rgba(255,255,255,0.8)', 'center', 700);
  text(ctx, 'WASD / arrows drive · Shift drift (release for boost) · Space item · mouse: hold to accelerate, move to steer · M mute',
    w / 2, s.y + s.h + 34, 16, 'rgba(255,255,255,0.88)', 'center', 700);
  return layout;
}

export function drawResults(ctx, race, w, h, cup = null) {
  const order = standings(race);
  const player = race.karts[0];
  ctx.fillStyle = 'rgba(10,12,28,0.45)';
  ctx.fillRect(0, 0, w, h);
  const pw = 560;
  const ph = 560;
  const x = (w - pw) / 2;
  const y = (h - ph) / 2;
  panel(ctx, x, y, pw, ph, 'rgba(13,16,32,0.92)');
  const headline = cup && cup.final
    ? (cup.champion ? '🏆 CUP CHAMPION!' : `Cup: you finished ${ordinal(cup.playerRank)}`)
    : player.position === 1 ? '🏆 YOU WIN!' : `You finished ${ordinal(player.position)}`;
  text(ctx, headline, w / 2, y + 52, 46, '#ffcf3f', 'center', 900);
  text(ctx, `${race.def.name} · your time ${formatTime(player.finishTime)} · best lap ${formatTime(player.bestLap)}`,
    w / 2, y + 94, 17, 'rgba(255,255,255,0.85)', 'center', 700);
  order.forEach((kart, i) => {
    const rowY = y + 142 + i * 42;
    if (kart.isPlayer) {
      roundRect(ctx, x + 22, rowY - 19, pw - 44, 38, 10);
      ctx.fillStyle = 'rgba(255,207,63,0.20)';
      ctx.fill();
    }
    text(ctx, `${i + 1}`, x + 52, rowY, 24, i === 0 ? '#ffcf3f' : '#fff', 'center', 900);
    ctx.fillStyle = kart.color;
    ctx.beginPath();
    ctx.arc(x + 92, rowY, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, kart.name, x + 120, rowY, 22, kart.isPlayer ? '#ffcf3f' : '#fff', 'left', kart.isPlayer ? 900 : 700);
    const result = cup
      ? `+${cup.earned[kart.id]} pts · ${cup.points[kart.id]} total`
      : kart.finished ? formatTime(kart.finishTime) : `lap ${Math.min(race.def.laps, kart.lap)} · racing`;
    text(ctx, result, x + pw - 40, rowY, 19, 'rgba(255,255,255,0.85)', 'right', 700);
  });
  text(ctx, cup
    ? (cup.final ? 'Enter for the menu · R to run the Cup again' : `Enter: next race (${cup.nextName}) · R restart Cup`)
    : 'Press R to race again · Enter for the menu', w / 2, y + ph - 34, 18, 'rgba(255,255,255,0.85)', 'center', 800);
}

export function drawPause(ctx, w, h) {
  ctx.fillStyle = 'rgba(10,12,28,0.55)';
  ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 240, h / 2 - 150, 480, 300, 'rgba(13,16,32,0.94)');
  text(ctx, 'PAUSED', w / 2, h / 2 - 96, 44, '#ffcf3f', 'center', 900);
  const lines = [
    'WASD / arrows — drive',
    'Shift + steer — drift, release for boost',
    'Space — use item · ? crates hold items',
    'Blue chevrons — boost pads',
    'Dirt cut — slower, but shorter',
    'Esc resume · R restart · M mute',
  ];
  lines.forEach((line, i) => text(ctx, line, w / 2, h / 2 - 40 + i * 32, 18, '#fff', 'center', 700));
}
