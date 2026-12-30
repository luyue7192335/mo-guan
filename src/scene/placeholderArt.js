// 示例作品：用代码在画布上画几张抽象画，先代替真正的图片（M3 才能上传）。
// mediaId 是 demo_1 ~ demo_14 时用这里的画（挂在哪见 demoGallery.js）。

const painters = {
  // 色块与留白：几块柔和边缘的色带
  demo_1(ctx, w, h) {
    ctx.fillStyle = '#c9b8a0';
    ctx.fillRect(0, 0, w, h);
    const bands = [
      { y: 0.08, hgt: 0.42, color: '#7a2e24' },
      { y: 0.56, hgt: 0.34, color: '#d18b3c' },
    ];
    for (const b of bands) {
      ctx.filter = 'blur(6px)';
      ctx.fillStyle = b.color;
      ctx.fillRect(w * 0.08, h * b.y, w * 0.84, h * b.hgt);
    }
    ctx.filter = 'none';
  },

  // 一个圆，几道线
  demo_2(ctx, w, h) {
    ctx.fillStyle = '#efe9dc';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#b8402f';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.38, w * 0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e1e1e';
    ctx.lineWidth = w * 0.012;
    for (let i = 0; i < 4; i++) {
      const y = h * (0.66 + i * 0.07);
      ctx.beginPath();
      ctx.moveTo(w * 0.15, y);
      ctx.lineTo(w * (0.85 - i * 0.12), y);
      ctx.stroke();
    }
  },

  // 层层叠叠的山（水墨感）
  demo_3(ctx, w, h) {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#e9e4d8');
    sky.addColorStop(1, '#d8d2c2');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    const layers = ['#b9b6ac', '#8f8f88', '#5f6461', '#33393a'];
    layers.forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, h);
      const base = h * (0.42 + i * 0.13);
      for (let x = 0; x <= w; x += w / 60) {
        const t = x / w;
        const y = base
          - Math.sin(t * (3 + i) + i * 1.7) * h * 0.07
          - Math.sin(t * (9 + i * 2) + i) * h * 0.025;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    });
  },

  // 方格：几何构成
  demo_4(ctx, w, h) {
    ctx.fillStyle = '#f2f0ea';
    ctx.fillRect(0, 0, w, h);
    const colors = ['#2c4a6e', '#e3b23c', '#c2422f', '#1e1e1e', '#f2f0ea', '#f2f0ea'];
    const n = 5;
    let seed = 7;
    const rand = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
        ctx.fillRect((i / n) * w, (j / n) * h, w / n, h / n);
      }
    }
    ctx.strokeStyle = '#1e1e1e';
    ctx.lineWidth = w * 0.015;
    for (let i = 1; i < n; i++) {
      ctx.beginPath(); ctx.moveTo((i / n) * w, 0); ctx.lineTo((i / n) * w, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, (i / n) * h); ctx.lineTo(w, (i / n) * h); ctx.stroke();
    }
  },

  // 门里还有门：一层套一层，往深处变暗，最里面透出光
  demo_5(ctx, w, h) {
    const colors = ['#e6ddcb', '#cbb89a', '#a5764f', '#7a3b2c', '#43231f', '#f1c56a'];
    colors.forEach((color, i) => {
      const k = i / colors.length;
      const dw = w * (1 - k * 0.92);
      const dh = h * (1 - k * 0.85);
      ctx.fillStyle = color;
      ctx.fillRect((w - dw) / 2 + w * 0.03 * i, h - dh, dw, dh); // 底边对齐，像站在地上的门
    });
  },

  // 潮汐：从上到下，直线慢慢变成浪
  demo_6(ctx, w, h) {
    ctx.fillStyle = '#ece7da';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#1f3a4d';
    ctx.lineWidth = h * 0.007;
    const lines = 26;
    for (let i = 0; i < lines; i++) {
      const k = i / (lines - 1);
      ctx.beginPath();
      for (let x = 0; x <= w; x += w / 160) {
        const t = x / w;
        const y = h * (0.08 + k * 0.84)
          + Math.sin(t * 9 + k * 5) * h * 0.045 * k * k
          + Math.sin(t * 21 - k * 8) * h * 0.018 * k * k;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  },

  // 网点：点的大小按一个被光照着的球来定
  demo_7(ctx, w, h) {
    ctx.fillStyle = '#f0ece2';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#20232a';
    const n = 34;
    const step = w / n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < Math.ceil(h / step); j++) {
        const x = (i + 0.5) * step;
        const y = (j + 0.5) * step;
        const dx = (x - w / 2) / (w * 0.38);
        const dy = (y - h / 2) / (w * 0.38);
        const d2 = dx * dx + dy * dy;
        let dark = 0.12;
        if (d2 < 1) {
          const light = (-0.5 * dx - 0.6 * dy + 0.62 * Math.sqrt(1 - d2));
          dark = 0.95 - Math.max(0, light) * 0.85;
        }
        ctx.beginPath();
        ctx.arc(x, y, step * 0.52 * Math.sqrt(dark), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  },

  // 竹：几笔竖线，一节一节
  demo_8(ctx, w, h) {
    ctx.fillStyle = '#e8e2d0';
    ctx.fillRect(0, 0, w, h);
    const rand = seeded(23);
    for (let i = 0; i < 7; i++) {
      const x = w * (0.1 + i * 0.125 + rand() * 0.04);
      const width = w * (0.018 + rand() * 0.035);
      ctx.fillStyle = `rgba(38, 58, 44, ${0.35 + rand() * 0.6})`;
      let y = -h * rand() * 0.15;
      while (y < h) {
        const len = h * (0.14 + rand() * 0.1);
        ctx.fillRect(x, y, width, len);
        y += len + h * 0.008;
      }
    }
    ctx.fillStyle = '#b23a2a'; // 右下角一枚印章
    ctx.fillRect(w * 0.84, h * 0.9, w * 0.07, w * 0.07);
  },

  // 夜航：黑暗里的城市灯光，沿着几条路聚集
  demo_9(ctx, w, h) {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0b1224');
    sky.addColorStop(1, '#1b2440');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    const rand = seeded(91);
    for (let r = 0; r < 9; r++) {
      const x0 = rand() * w, y0 = rand() * h;
      const angle = rand() * Math.PI;
      for (let i = 0; i < 190; i++) {
        const along = (rand() - 0.5) * w * 1.3;
        const off = (rand() + rand() + rand() - 1.5) * h * 0.05;
        const x = x0 + Math.cos(angle) * along - Math.sin(angle) * off;
        const y = y0 + Math.sin(angle) * along + Math.cos(angle) * off;
        ctx.fillStyle = rand() < 0.8 ? `rgba(255, 196, 104, ${0.3 + rand() * 0.7})` : 'rgba(214, 230, 255, 0.85)';
        const s = w * (0.0012 + rand() * 0.0024);
        ctx.fillRect(x, y, s, s);
      }
    }
  },

  // 折：半透明的纸叠在一起
  demo_10(ctx, w, h) {
    ctx.fillStyle = '#efeae0';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'multiply';
    const sheets = [
      ['#e9a48b', [[0.08, 0.2], [0.55, 0.08], [0.62, 0.7], [0.2, 0.86]]],
      ['#8fb0bd', [[0.35, 0.14], [0.9, 0.3], [0.74, 0.88], [0.4, 0.66]]],
      ['#e8c877', [[0.22, 0.46], [0.7, 0.4], [0.88, 0.78], [0.34, 0.94]]],
    ];
    for (const [color, points] of sheets) {
      ctx.fillStyle = color;
      ctx.beginPath();
      points.forEach(([x, y], i) => (i ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h)));
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  },

  // 等高线：两座山头，一圈一圈
  demo_11(ctx, w, h) {
    ctx.fillStyle = '#dfe3dc';
    ctx.fillRect(0, 0, w, h);
    const peaks = [[0.38, 0.5, 1], [0.68, 0.42, 0.7]];
    ctx.strokeStyle = '#35564a';
    for (let level = 0; level < 13; level++) {
      ctx.lineWidth = w * (level % 4 === 0 ? 0.0035 : 0.0016);
      for (const [px, py, size] of peaks) {
        const r = w * 0.3 * size * (1 - level / 13);
        ctx.beginPath();
        for (let i = 0; i <= 120; i++) {
          const a = (i / 120) * Math.PI * 2;
          const wobble = 1 + 0.16 * Math.sin(a * 3 + px * 9) + 0.07 * Math.sin(a * 5 + level * 0.25);
          const x = px * w + Math.cos(a) * r * wobble;
          const y = py * h + Math.sin(a) * r * wobble * 0.72;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
  },

  // 弧：同心弧从四个角出发
  demo_12(ctx, w, h) {
    const quarter = [
      [0, 0, '#c65b3c', '#f0dfc6'], [1, 0, '#2f5d62', '#dfeee4'],
      [1, 1, '#e0a63a', '#42302a'], [0, 1, '#3b3a56', '#ecd9d2'],
    ];
    for (const [cx, cy, a, b] of quarter) {
      const x = cx * w / 2, y = cy * h / 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w / 2, h / 2);
      ctx.clip();
      ctx.fillStyle = b;
      ctx.fillRect(x, y, w / 2, h / 2);
      for (let i = 6; i > 0; i--) {
        ctx.fillStyle = i % 2 ? b : a;
        ctx.beginPath();
        ctx.arc(cx * w, cy * h, (w / 2) * (i / 6), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  },

  // 织物：经线和纬线一上一下
  demo_13(ctx, w, h) {
    ctx.fillStyle = '#2b2622';
    ctx.fillRect(0, 0, w, h);
    const n = 22;
    const s = w / n;
    const warp = ['#c9a27c', '#c9a27c', '#8c3b2e', '#c9a27c', '#e7d8bf'];
    const weft = ['#e7d8bf', '#5b6b62', '#e7d8bf', '#c9a27c'];
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < Math.ceil(h / s); j++) {
        const over = (i + j) % 2 === 0;
        ctx.fillStyle = over ? warp[i % warp.length] : weft[j % weft.length];
        if (over) ctx.fillRect((i + 0.1) * s, j * s - s * 0.06, s * 0.8, s * 1.12);
        else ctx.fillRect(i * s - s * 0.06, (j + 0.1) * s, s * 1.12, s * 0.8);
      }
    }
  },

  // 日晷：一圈影子，由浅到深
  demo_14(ctx, w, h) {
    ctx.fillStyle = '#ebe3d2';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    const n = 48;
    for (let i = 0; i < n; i++) {
      const k = i / n;
      ctx.save();
      ctx.rotate(k * Math.PI * 2 - Math.PI / 2);
      ctx.fillStyle = `rgba(32, 30, 38, ${0.08 + k * 0.88})`;
      ctx.fillRect(w * 0.09, -w * 0.011, w * (0.22 + k * 0.14), w * 0.022);
      ctx.restore();
    }
    ctx.fillStyle = '#d2703a';
    ctx.beginPath();
    ctx.arc(0, 0, w * 0.045, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  },
};

// 固定种子的随机数：每次打开画出来都一样
function seeded(seed) {
  let s = seed;
  return () => (s = (s * 9301 + 49297) % 233280) / 233280;
}

export function isPlaceholder(mediaId) {
  return mediaId in painters;
}

// 按作品的长宽比画一张画布，返回 canvas
export function paintPlaceholder(mediaId, aspect) {
  const canvas = document.createElement('canvas');
  const longSide = 1024;
  canvas.width = aspect >= 1 ? longSide : Math.round(longSide * aspect);
  canvas.height = aspect >= 1 ? Math.round(longSide / aspect) : longSide;
  const ctx = canvas.getContext('2d');
  painters[mediaId](ctx, canvas.width, canvas.height);
  return canvas;
}
