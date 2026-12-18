// 首屏水墨粒子：缓慢漂浮的墨点与流动的笔意曲线，尊重减少动态效果偏好。

interface InkDot {
  x: number;
  y: number;
  radius: number;
  vx: number;
  vy: number;
  hue: 'accent' | 'jade' | 'gold';
  alpha: number;
  phase: number;
}

const canvas = document.querySelector<HTMLCanvasElement>('[data-ink-canvas]');
if (canvas) {
  const ctx = canvas.getContext('2d');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let width = 0;
  let height = 0;
  let dots: InkDot[] = [];
  let palette = { accent: '181, 58, 42', jade: '45, 107, 93', gold: '150, 104, 27' };
  let rafId = 0;
  let visible = true;

  function readPalette() {
    const styles = getComputedStyle(document.documentElement);
    const dark = document.documentElement.dataset.theme === 'dark';
    const toRgb = (value: string, fallback: string) => {
      const hex = value.trim();
      if (!hex.startsWith('#')) return fallback;
      const clean = hex.length === 4 ? hex.slice(1).split('').map((ch) => ch + ch).join('') : hex.slice(1, 7);
      const num = Number.parseInt(clean, 16);
      if (Number.isNaN(num)) return fallback;
      return `${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}`;
    };
    palette = {
      accent: toRgb(styles.getPropertyValue('--accent'), dark ? '226, 96, 74' : '181, 58, 42'),
      jade: toRgb(styles.getPropertyValue('--jade'), dark ? '116, 189, 168' : '45, 107, 93'),
      gold: toRgb(styles.getPropertyValue('--gold'), dark ? '218, 167, 80' : '150, 104, 27'),
    };
  }

  function seedDots() {
    const count = width < 720 ? 16 : 30;
    dots = Array.from({ length: count }, (_, index) => {
      const hue = (['accent', 'jade', 'gold'] as const)[index % 3];
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        radius: 60 + Math.random() * 190,
        vx: (Math.random() - 0.5) * 0.14,
        vy: (Math.random() - 0.5) * 0.12,
        hue,
        alpha: 0.035 + Math.random() * 0.06,
        phase: Math.random() * Math.PI * 2,
      };
    });
  }

  function resize() {
    const rect = canvas!.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(rect.width, 1);
    height = Math.max(rect.height, 1);
    canvas!.width = Math.round(width * dpr);
    canvas!.height = Math.round(height * dpr);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    seedDots();
    if (reduceMotion) draw(0);
  }

  function draw(time: number) {
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    if (reduceMotion) {
      // 静态构图：只保留几团柔和的墨晕。
      dots.slice(0, 8).forEach((dot) => {
        const rgb = palette[dot.hue];
        const gradient = ctx!.createRadialGradient(dot.x, dot.y, 0, dot.x, dot.y, dot.radius);
        gradient.addColorStop(0, `rgba(${rgb}, ${dot.alpha * 1.4})`);
        gradient.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx!.fillStyle = gradient;
        ctx!.beginPath();
        ctx!.arc(dot.x, dot.y, dot.radius, 0, Math.PI * 2);
        ctx!.fill();
      });
      return;
    }
    const t = time / 1000;
    dots.forEach((dot) => {
      dot.x += dot.vx;
      dot.y += dot.vy;
      if (dot.x < -dot.radius) dot.x = width + dot.radius;
      if (dot.x > width + dot.radius) dot.x = -dot.radius;
      if (dot.y < -dot.radius) dot.y = height + dot.radius;
      if (dot.y > height + dot.radius) dot.y = -dot.radius;
      const wobbleX = Math.sin(t * 0.22 + dot.phase) * 26;
      const wobbleY = Math.cos(t * 0.18 + dot.phase) * 20;
      const cx = dot.x + wobbleX;
      const cy = dot.y + wobbleY;
      const rgb = palette[dot.hue];
      const gradient = ctx!.createRadialGradient(cx, cy, 0, cx, cy, dot.radius);
      gradient.addColorStop(0, `rgba(${rgb}, ${dot.alpha})`);
      gradient.addColorStop(0.55, `rgba(${rgb}, ${dot.alpha * 0.4})`);
      gradient.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx!.fillStyle = gradient;
      ctx!.beginPath();
      ctx!.arc(cx, cy, dot.radius, 0, Math.PI * 2);
      ctx!.fill();
    });

    // 一条缓慢呼吸的笔意曲线。
    const accent = palette.accent;
    ctx.beginPath();
    const baseY = height * 0.74;
    for (let x = 0; x <= width; x += 24) {
      const y = baseY
        + Math.sin(x / 280 + t * 0.32) * 26
        + Math.sin(x / 132 - t * 0.21) * 10;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = `rgba(${accent}, 0.075)`;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    if (visible) rafId = window.requestAnimationFrame(draw);
  }

  function start() {
    readPalette();
    resize();
    if (!reduceMotion) {
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(draw);
    }
  }

  start();
  window.addEventListener('resize', () => {
    window.clearTimeout((window as any).__inkResizeTimer);
    (window as any).__inkResizeTimer = window.setTimeout(start, 180);
  });
  window.addEventListener('yayan:themechange', readPalette);
  document.addEventListener('visibilitychange', () => {
    visible = !document.hidden;
    if (visible && !reduceMotion) {
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(draw);
    }
  });
}

export {};
