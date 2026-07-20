const canvas = document.getElementById('particles');
let ctx, W, H, bgParticles = [], confetti = [], running = false;

function resize() {
  W = canvas.width = window.innerWidth;
  H = canvas.height = window.innerHeight;
}

export function initBg() {
  canvas.style.display = 'block';
  ctx = canvas.getContext('2d');
  resize();
  window.addEventListener('resize', resize);
  bgParticles = [];
  for (let i = 0; i < 25; i++) {
    bgParticles.push({
      x: Math.random() * W, y: Math.random() * H,
      r: 2 + Math.random() * 4,
      dx: (Math.random() - .5) * .3,
      dy: (Math.random() - .5) * .3,
      o: .08 + Math.random() * .12,
    });
  }
  running = true;
  requestAnimationFrame(loop);
}

function loop() {
  if (!running) return;
  ctx.clearRect(0, 0, W, H);
  bgParticles.forEach(p => {
    p.x += p.dx; p.y += p.dy;
    if (p.x < -20) p.x = W + 20;
    if (p.x > W + 20) p.x = -20;
    if (p.y < -20) p.y = H + 20;
    if (p.y > H + 20) p.y = -20;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(220,38,38,${p.o})`;
    ctx.fill();
  });
  // update confetti
  for (let i = confetti.length - 1; i >= 0; i--) {
    const c = confetti[i];
    c.x += c.dx; c.y += c.dy;
    c.dy += .12;
    c.r += .04;
    if (c.y > H + 20 || c.x < -20 || c.x > W + 20) { confetti.splice(i, 1); continue; }
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.r);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.s / 2, -c.s / 4, c.s, c.s / 2);
    ctx.restore();
  }
  requestAnimationFrame(loop);
}

export function fireConfetti(count = 80) {
  const colors = ['#dc2626','#0891b2','#16a34a','#f59e0b','#8b5cf6','#ec4899','#fff'];
  for (let i = 0; i < count; i++) {
    confetti.push({
      x: W / 2 + (Math.random() - .5) * 200,
      y: H / 2 - 100,
      dx: (Math.random() - .5) * 8,
      dy: -Math.random() * 10 - 4,
      r: Math.random() * Math.PI * 2,
      s: 6 + Math.random() * 8,
      color: colors[Math.floor(Math.random() * colors.length)],
    });
  }
}
