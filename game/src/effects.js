/**
 * 60fps HTML5 Canvas visual feedback layer for TYPEWELD:
 * Renders weld spark bursts, molten quench embers, and floating score/mutation
 * callouts directly over the press desk — plus static frozen callout stamps for
 * deterministic screenshot scenes.
 */

export class PressEffects {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.particles = [];
    this.callouts = [];
    this.running = false;
    this.lastTime = 0;
    this.dpr = 1;
    if (this.canvas) {
      this.resize();
      window.addEventListener('resize', () => this.resize());
    }
  }

  resize() {
    if (!this.canvas) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvas.width = Math.max(1, Math.floor(w * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(h * this.dpr));
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
  }

  spawnBurst(x, y, color, count = 20, speedScale = 1) {
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const speed = (90 + Math.random() * 210) * speedScale;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        size: 3 + Math.random() * 5,
        color,
        life: 0.55 + Math.random() * 0.35,
        maxLife: 0.9,
        shape: i % 3 === 0 ? 'diamond' : 'square',
      });
    }
    this.ensureLoop();
  }

  spawnCallout(x, y, title, subtitle = '', color = '#E6A82E') {
    this.callouts.push({
      x,
      y,
      title,
      subtitle,
      color,
      life: 1.25,
      maxLife: 1.25,
      frozen: false,
    });
    this.ensureLoop();
  }

  /**
   * Stage deterministic visual sparks and callout banner for screenshot scenes
   * so peak combo moments look alive and readable at a glance.
   */
  stageFrozenBurst(x, y, title, subtitle, color = '#E6A82E', seed = 7) {
    this.particles = [];
    this.callouts = [];
    let s = seed >>> 0;
    const rand = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
    const palette = [color, '#FFD67A', '#EA6B2C', '#14B89A', '#FBFDFC'];
    for (let i = 0; i < 42; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      const dx = side * (228 + rand() * 135);
      const dy = (rand() - 0.5) * 58;
      const angle = Math.atan2(dy, dx);
      this.particles.push({
        x: x + dx,
        y: y - 14 + dy,
        vx: 0,
        vy: 0,
        size: 5 + rand() * 6,
        color: palette[i % palette.length],
        life: 0.88,
        maxLife: 0.9,
        shape: i % 3 === 0 ? 'streak' : i % 3 === 1 ? 'diamond' : 'square',
        angle,
      });
    }
    this.callouts.push({
      x,
      y: y - 14,
      title,
      subtitle,
      color,
      life: 1.0,
      maxLife: 1.0,
      frozen: true,
    });
    this.render();
  }

  clear() {
    this.particles = [];
    this.callouts = [];
    if (this.ctx && this.canvas) {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }

  ensureLoop() {
    if (this.running || !this.ctx) return;
    this.running = true;
    this.lastTime = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.update(dt);
      this.render();
      if (this.particles.length > 0 || this.callouts.some((c) => !c.frozen)) {
        requestAnimationFrame(tick);
      } else {
        this.running = false;
      }
    };
    requestAnimationFrame(tick);
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += 420 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (let i = this.callouts.length - 1; i >= 0; i -= 1) {
      const c = this.callouts[i];
      if (c.frozen) continue;
      c.life -= dt;
      if (c.life <= 0) {
        this.callouts.splice(i, 1);
        continue;
      }
      c.y -= 42 * dt;
    }
  }

  render() {
    if (!this.ctx || !this.canvas) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width / this.dpr, this.canvas.height / this.dpr);

    for (let i = 0; i < this.particles.length; i += 1) {
      const p = this.particles[i];
      const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.translate(p.x, p.y);
      if (p.shape === 'streak') {
        ctx.rotate(p.angle || 0);
        ctx.fillRect(-p.size * 1.4, -1.6, p.size * 2.8, 3.2);
      } else {
        if (p.shape === 'diamond') ctx.rotate(Math.PI / 4);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      }
      ctx.restore();
    }

    for (let i = 0; i < this.callouts.length; i += 1) {
      const c = this.callouts[i];
      const alpha = c.frozen ? 1 : Math.max(0, Math.min(1, (c.life / c.maxLife) * 1.4));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Crisp stamp pill behind callout so it reads clearly over any board state
      ctx.font = '800 22px "Trebuchet MS", "Segoe UI", sans-serif';
      const titleW = ctx.measureText(c.title).width;
      ctx.font = '700 13px "Trebuchet MS", "Segoe UI", sans-serif';
      const subW = c.subtitle ? ctx.measureText(c.subtitle).width : 0;
      const boxW = Math.max(titleW, subW) + 36;
      const boxH = c.subtitle ? 58 : 40;
      const rx = c.x - boxW / 2;
      const ry = c.y - boxH / 2;

      ctx.fillStyle = 'rgba(11, 31, 29, 0.94)';
      ctx.strokeStyle = c.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(rx, ry, boxW, boxH, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = c.color;
      ctx.font = '800 22px "Trebuchet MS", "Segoe UI", sans-serif';
      ctx.fillText(c.title, c.x, c.subtitle ? c.y - 10 : c.y);

      if (c.subtitle) {
        ctx.fillStyle = '#FBFDFC';
        ctx.font = '700 13px "Trebuchet MS", "Segoe UI", sans-serif';
        ctx.fillText(c.subtitle, c.x, c.y + 13);
      }
      ctx.restore();
    }
    ctx.restore();
  }
}
