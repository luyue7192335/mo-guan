// 示例作品：用代码在画布上画几张抽象画，先代替真正的图片（M3 才能上传）。
// mediaId 是 demo_1 ~ demo_4 时用这里的画。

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
};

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
