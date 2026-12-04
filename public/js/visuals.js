/* ------------------------------------------------------------------ *
 * visuals.js — neural constellation background + reward confetti
 * Both respect prefers-reduced-motion and pause when the tab is hidden.
 * ------------------------------------------------------------------ */
(function () {
  'use strict';

  const NSP = (window.NSP = window.NSP || {});
  const reduce = () => NSP.prefersReducedMotion();

  /* ------------------------- neural canvas ------------------------ */

  const neuralCanvas = document.getElementById('neural-canvas');
  let particles = [];
  let neuralCtx = null;
  let neuralWidth = 0;
  let neuralHeight = 0;
  let neuralRaf = null;
  let neuralRunning = false;

  function neuralResize() {
    if (!neuralCanvas) return;
    neuralCtx = neuralCanvas.getContext('2d');
    if (!neuralCtx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    neuralWidth = window.innerWidth;
    neuralHeight = window.innerHeight;
    neuralCanvas.width = Math.round(neuralWidth * dpr);
    neuralCanvas.height = Math.round(neuralHeight * dpr);
    neuralCanvas.style.width = neuralWidth + 'px';
    neuralCanvas.style.height = neuralHeight + 'px';
    neuralCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const count = NSP.clamp(Math.round((neuralWidth * neuralHeight) / 30000), 26, 94);
    particles = Array.from({ length: count }, () => ({
      x: Math.random() * neuralWidth,
      y: Math.random() * neuralHeight,
      vx: NSP.rand(-0.16, 0.16),
      vy: NSP.rand(-0.16, 0.16),
      r: NSP.rand(0.7, 1.9),
      phase: Math.random() * Math.PI * 2,
    }));

    drawNeural(0);
  }

  function drawNeural(time) {
    if (!neuralCtx) return;
    const ctx = neuralCtx;
    ctx.clearRect(0, 0, neuralWidth, neuralHeight);

    const linkDistance = Math.min(150, Math.max(105, neuralWidth / 11));

    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      if (!reduce()) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < -20) p.x = neuralWidth + 20;
        if (p.x > neuralWidth + 20) p.x = -20;
        if (p.y < -20) p.y = neuralHeight + 20;
        if (p.y > neuralHeight + 20) p.y = -20;
      }

      for (let j = i + 1; j < particles.length; j += 1) {
        const q = particles[j];
        const dx = p.x - q.x;
        const dy = p.y - q.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < linkDistance) {
          const alpha = (1 - dist / linkDistance) * 0.14;
          ctx.strokeStyle = 'rgba(124, 245, 200, ' + alpha.toFixed(3) + ')';
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.stroke();
        }
      }
    }

    for (const p of particles) {
      const shimmer = reduce() ? 0.5 : 0.42 + Math.sin(time / 900 + p.phase) * 0.18;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(198, 255, 236, ' + shimmer.toFixed(3) + ')';
      ctx.fill();
    }
  }

  function neuralLoop() {
    if (!neuralRunning || reduce()) return;
    neuralRaf = window.requestAnimationFrame(neuralLoop);
    drawNeural(performance.now());
  }

  function startNeural() {
    if (!neuralCanvas || neuralRunning) return;
    neuralRunning = true;
    if (reduce()) {
      drawNeural(0);
      return;
    }
    neuralLoop();
  }

  function stopNeural() {
    neuralRunning = false;
    if (neuralRaf !== null) {
      window.cancelAnimationFrame(neuralRaf);
      neuralRaf = null;
    }
  }

  if (neuralCanvas) {
    neuralResize();
    window.addEventListener('resize', neuralResize, { passive: true });
    startNeural();
  }

  /* -------------------------- confetti --------------------------- */

  const confettiCanvas = document.getElementById('confetti-canvas');
  let confettiCtx = null;
  let confettiPieces = [];
  let confettiRaf = null;
  let confettiWidth = 0;
  let confettiHeight = 0;

  function confettiResize() {
    if (!confettiCanvas) return;
    confettiCtx = confettiCanvas.getContext('2d');
    if (!confettiCtx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    confettiWidth = window.innerWidth;
    confettiHeight = window.innerHeight;
    confettiCanvas.width = Math.round(confettiWidth * dpr);
    confettiCanvas.height = Math.round(confettiHeight * dpr);
    confettiCanvas.style.width = confettiWidth + 'px';
    confettiCanvas.style.height = confettiHeight + 'px';
    confettiCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function confettiLoop() {
    if (!confettiCtx) return;
    confettiCtx.clearRect(0, 0, confettiWidth, confettiHeight);

    confettiPieces = confettiPieces.filter(
      (piece) => piece.y < confettiHeight + 60 && piece.life > 0
    );

    for (const piece of confettiPieces) {
      piece.life -= 1;
      piece.vy += piece.gravity;
      piece.vx *= piece.drag;
      piece.vy *= piece.drag;
      piece.x += piece.vx;
      piece.y += piece.vy;
      piece.rotation += piece.spin;

      confettiCtx.save();
      confettiCtx.translate(piece.x, piece.y);
      confettiCtx.rotate(piece.rotation);
      confettiCtx.fillStyle = piece.color;
      confettiCtx.globalAlpha = Math.max(0, Math.min(1, piece.life / 40));
      if (piece.shape === 'circle') {
        confettiCtx.beginPath();
        confettiCtx.arc(0, 0, piece.size / 2, 0, Math.PI * 2);
        confettiCtx.fill();
      } else {
        confettiCtx.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
      }
      confettiCtx.restore();
    }

    if (confettiPieces.length > 0) {
      confettiRaf = window.requestAnimationFrame(confettiLoop);
    } else {
      confettiRaf = null;
    }
  }

  function burst(x, y, options) {
    const opts = options || {};
    if (!confettiCanvas || !confettiCtx || reduce()) return;
    confettiResize();
    const colors = opts.colors || ['#7cf5c8', '#ffd166', '#a78bfa', '#6bd5ff', '#ff7a66', '#f2efe9'];
    const count = opts.count || 80;
    const power = opts.power || 11;

    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = NSP.rand(2, power);
      confettiPieces.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - NSP.rand(1, 5),
        gravity: NSP.rand(0.09, 0.22),
        drag: NSP.rand(0.965, 0.992),
        size: NSP.rand(4, 11),
        color: colors[Math.floor(Math.random() * colors.length)],
        rotation: Math.random() * Math.PI,
        spin: NSP.rand(-0.18, 0.18),
        shape: Math.random() > 0.55 ? 'circle' : 'rect',
        life: NSP.rand(70, 150),
      });
    }

    if (confettiRaf === null) confettiRaf = window.requestAnimationFrame(confettiLoop);
  }

  function burstAtCenter() {
    burst(window.innerWidth / 2, window.innerHeight * 0.42, { count: 110, power: 13 });
  }

  if (confettiCanvas) {
    confettiResize();
    window.addEventListener('resize', confettiResize, { passive: true });
  }

  /* ------------------------ visibility loop ---------------------- */

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      stopNeural();
      if (confettiRaf !== null) {
        window.cancelAnimationFrame(confettiRaf);
        confettiRaf = null;
      }
    } else {
      startNeural();
    }
  });

  NSP.visuals = {
    burst: burst,
    burstAtCenter: burstAtCenter,
    startNeural: startNeural,
    stopNeural: stopNeural,
  };
})();
