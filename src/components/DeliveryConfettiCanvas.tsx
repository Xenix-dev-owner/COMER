import { useEffect, useRef } from 'react';

interface DeliveryConfettiCanvasProps {
  /** Incrementing numeric trigger key; whenever > 0 and changed, launches a confetti burst */
  triggerKey: number;
}

type ConfettiShape = 'rect' | 'ribbon' | 'circle';

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  aspect: number;
  color: string;
  shape: ConfettiShape;
  rotation: number;
  rotationSpeed: number;
  tiltAngle: number;
  tiltSpeed: number;
  wobblePhase: number;
  wobbleSpeed: number;
  alpha: number;
  fadeRate: number;
}

const CONFETTI_COLORS = [
  '#ea580c', // COMER accent orange
  '#ff731d', // vibrant orange
  '#f59e0b', // amber gold
  '#facc15', // bright yellow
  '#10b981', // emerald green
  '#38bdf8', // sky blue
  '#f43f5e', // coral rose
  '#fff7ed', // warm cream highlight
];

function createParticle(
  originX: number,
  originY: number,
  angleRad: number,
  speed: number
): ConfettiParticle {
  const shapes: ConfettiShape[] = ['rect', 'rect', 'ribbon', 'circle'];
  const shape = shapes[Math.floor(Math.random() * shapes.length)];
  return {
    x: originX + (Math.random() - 0.5) * 24,
    y: originY + (Math.random() - 0.5) * 16,
    vx: Math.cos(angleRad) * speed + (Math.random() - 0.5) * 2.2,
    vy: Math.sin(angleRad) * speed + (Math.random() - 0.5) * 1.8,
    size: shape === 'ribbon' ? 8 + Math.random() * 6 : 6 + Math.random() * 5,
    aspect: shape === 'ribbon' ? 0.36 : 0.55 + Math.random() * 0.35,
    color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
    shape,
    rotation: Math.random() * Math.PI * 2,
    rotationSpeed: (Math.random() - 0.5) * 0.18,
    tiltAngle: Math.random() * Math.PI * 2,
    tiltSpeed: 0.08 + Math.random() * 0.12,
    wobblePhase: Math.random() * Math.PI * 2,
    wobbleSpeed: 0.05 + Math.random() * 0.06,
    alpha: 1,
    fadeRate: 0.0045 + Math.random() * 0.0035,
  };
}

export function DeliveryConfettiCanvas({ triggerKey }: DeliveryConfettiCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const particlesRef = useRef<ConfettiParticle[]>([]);

  useEffect(() => {
    if (triggerKey <= 0) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;

    const syncCanvasSize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    syncCanvasSize();
    window.addEventListener('resize', syncCanvasSize);

    // Spawn 3 coordinated celebratory bursts (left cannon, right cannon, upper-center shower)
    const nextBatch: ConfettiParticle[] = [];
    const sideCount = prefersReducedMotion ? 16 : 46;
    const topCount = prefersReducedMotion ? 18 : 54;

    for (let i = 0; i < sideCount; i++) {
      // Left cannon firing up & right
      const angleL = -Math.PI / 3 + (Math.random() - 0.5) * 0.65;
      const speedL = prefersReducedMotion ? 4 + Math.random() * 3 : 11 + Math.random() * 8;
      nextBatch.push(createParticle(width * 0.14, height * 0.72, angleL, speedL));

      // Right cannon firing up & left
      const angleR = (-2 * Math.PI) / 3 + (Math.random() - 0.5) * 0.65;
      const speedR = prefersReducedMotion ? 4 + Math.random() * 3 : 11 + Math.random() * 8;
      nextBatch.push(createParticle(width * 0.86, height * 0.72, angleR, speedR));
    }

    for (let i = 0; i < topCount; i++) {
      const originX = width * (0.2 + Math.random() * 0.6);
      const originY = height * (0.08 + Math.random() * 0.14);
      const angleTop = Math.PI / 2 + (Math.random() - 0.5) * 1.1;
      const speedTop = prefersReducedMotion ? 1.5 + Math.random() * 2 : 3.5 + Math.random() * 6.5;
      nextBatch.push(createParticle(originX, originY, angleTop, speedTop));
    }

    particlesRef.current = [...particlesRef.current, ...nextBatch].slice(-260);

    let lastTime = performance.now();

    const renderFrame = (now: number) => {
      const dt = Math.min(2.2, Math.max(0.4, (now - lastTime) / 16.6667));
      lastTime = now;

      ctx.clearRect(0, 0, width, height);

      const alive: ConfettiParticle[] = [];
      const gravity = prefersReducedMotion ? 0.08 : 0.28;
      const drag = prefersReducedMotion ? 0.94 : 0.985;

      for (const p of particlesRef.current) {
        p.vx *= Math.pow(drag, dt);
        p.vy = p.vy * Math.pow(drag, dt) + gravity * dt;
        p.wobblePhase += p.wobbleSpeed * dt;
        p.x += (p.vx + Math.sin(p.wobblePhase) * (prefersReducedMotion ? 0.3 : 1.15)) * dt;
        p.y += p.vy * dt;
        p.rotation += p.rotationSpeed * dt;
        p.tiltAngle += p.tiltSpeed * dt;

        // Fade smoothly as particles descend past the lower half or age out
        if (p.y > height * 0.65 || p.alpha < 0.95) {
          p.alpha -= p.fadeRate * (prefersReducedMotion ? 2.2 : 1.1) * dt;
        } else {
          p.alpha -= p.fadeRate * 0.35 * dt;
        }

        if (p.alpha <= 0.02 || p.y > height + 40) {
          continue;
        }

        alive.push(p);

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);

        const flipScaleY = prefersReducedMotion ? 1 : Math.cos(p.tiltAngle);
        ctx.scale(1, Math.abs(flipScaleY) < 0.18 ? 0.18 : flipScaleY);
        ctx.fillStyle = p.color;

        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const w = p.size;
          const h = p.size * p.aspect;
          ctx.fillRect(-w / 2, -h / 2, w, h);
        }

        ctx.restore();
      }

      particlesRef.current = alive;

      if (alive.length > 0) {
        rafRef.current = window.requestAnimationFrame(renderFrame);
      } else {
        ctx.clearRect(0, 0, width, height);
        rafRef.current = null;
      }
    };

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = window.requestAnimationFrame(renderFrame);

    return () => {
      window.removeEventListener('resize', syncCanvasSize);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [triggerKey]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[80]"
    />
  );
}
