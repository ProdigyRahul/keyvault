"use client";

import { useEffect, useRef } from "react";

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";
const CELL_X = 11;
const CELL_Y = 17;

/** Smooth pseudo-noise, so the ciphertext gathers into bands instead of static. */
function density(x: number, y: number) {
  return (
    0.5 +
    0.25 * Math.sin(x * 0.0061 + y * 0.011 + 1.3) +
    0.25 * Math.sin(x * 0.0137 - y * 0.0083 + Math.sin(y * 0.013) * 1.7)
  );
}

/**
 * The ground behind the window. It is clear on the browser side and fills with
 * ciphertext toward the database side. Drawn once, and again on resize.
 */
export function CipherField({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;

    const draw = () => {
      const { width, height } = canvas.getBoundingClientRect();
      const ctx = canvas.getContext("2d");
      if (!ctx || !width || !height) return;

      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      ctx.scale(ratio, ratio);
      ctx.font = `500 12px ${getComputedStyle(canvas).fontFamily}`;
      ctx.textBaseline = "top";
      ctx.fillStyle = "#05150c";

      let seed = 7;
      const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

      for (let y = 4; y < height; y += CELL_Y) {
        for (let x = 4; x < width; x += CELL_X) {
          const glyph = GLYPHS[Math.floor(random() * GLYPHS.length)];
          const side = Math.min(1, Math.max(0, (x / width - 0.42) / 0.5));
          const level = side * (0.45 + density(x, y)) + (random() - 0.5) * 0.25;
          if (level < 0.4) continue;
          ctx.globalAlpha = Math.min(0.55, (level - 0.34) * 0.55);
          ctx.fillText(glyph, x, y);
        }
      }
    };

    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    document.fonts.ready.then(draw);
    return () => observer.disconnect();
  }, []);

  return <canvas ref={ref} aria-hidden className={className} />;
}
