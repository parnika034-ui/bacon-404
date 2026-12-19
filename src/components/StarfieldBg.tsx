import { useEffect, useRef } from 'react';
import type { StarSpeed } from '../game/types';

interface StarfieldBgProps {
  starSpeed: StarSpeed;
}

interface Star {
  x: number;
  y: number;
  z: number;
  color: string;
  size: number;
}

const STAR_COLORS = ['#e0f2fe', '#38bdf8', '#c084fc', '#fde68a', '#fda4af'];

export function StarfieldBg({ starSpeed }: StarfieldBgProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const speedRef = useRef<StarSpeed>(starSpeed);

  useEffect(() => {
    speedRef.current = starSpeed;
  }, [starSpeed]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let W = (canvas.width = window.innerWidth);
    let H = (canvas.height = window.innerHeight);

    const stars: Star[] = Array.from({ length: 140 }, (_, i) => ({
      x: (Math.random() - 0.5) * W * 2,
      y: (Math.random() - 0.5) * H * 2,
      z: Math.random() * 900 + 80,
      color: STAR_COLORS[i % STAR_COLORS.length],
      size: 1.5 + (i % 3) * 0.9,
    }));

    const onResize = () => {
      W = canvas.width = window.innerWidth;
      H = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      const mode = speedRef.current;
      const mult = mode === 'Hyper' ? 420 : mode === 'Cruise' ? 110 : 0;

      // Deep cosmic synth gradient
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#05030e');
      bg.addColorStop(0.55, '#120826');
      bg.addColorStop(1, '#06111e');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Subtle horizon perspective grid
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.06)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < W; gx += 80) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
      }
      for (let gy = 0; gy < H; gy += 80) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }

      // Soft radial nebula glow behind title
      const glow = ctx.createRadialGradient(W * 0.5, H * 0.42, 40, W * 0.5, H * 0.42, Math.max(W, H) * 0.45);
      glow.addColorStop(0, 'rgba(139, 92, 246, 0.22)');
      glow.addColorStop(0.5, 'rgba(56, 189, 248, 0.08)');
      glow.addColorStop(1, 'rgba(5, 3, 14, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);

      const cx = W / 2;
      const cy = H / 2;
      for (const s of stars) {
        if (mult > 0) {
          s.z -= mult * dt;
          if (s.z <= 20) {
            s.x = (Math.random() - 0.5) * W * 2;
            s.y = (Math.random() - 0.5) * H * 2;
            s.z = 920;
          }
        }
        const scale = 320 / s.z;
        const px = cx + s.x * scale;
        const py = cy + s.y * scale;
        if (px < -10 || px > W + 10 || py < -10 || py > H + 10) continue;

        const r = Math.max(1.2, s.size * scale * 0.85);
        ctx.fillStyle = s.color;
        ctx.globalAlpha = Math.min(1, (1 - s.z / 960) * 1.15);

        if (mode === 'Hyper') {
          const prevScale = 320 / (s.z + 24);
          ctx.strokeStyle = s.color;
          ctx.lineWidth = Math.max(1, r * 0.65);
          ctx.beginPath();
          ctx.moveTo(cx + s.x * prevScale, cy + s.y * prevScale);
          ctx.lineTo(px, py);
          ctx.stroke();
        } else {
          ctx.fillRect(Math.round(px), Math.round(py), Math.ceil(r), Math.ceil(r));
        }
      }
      ctx.globalAlpha = 1;

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return <canvas ref={canvasRef} id="bg-canvas" className="fixed inset-0 w-full h-full z-0" />;
}
