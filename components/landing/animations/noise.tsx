"use client";

import React, { useRef, useEffect } from "react";

interface NoiseProps {
  patternSize?: number;
  patternAlpha?: number;
  className?: string;
}

const Noise: React.FC<NoiseProps> = ({
  patternSize = 128, // Reduced from 1024 for performance
  patternAlpha = 15,
  className = "",
}) => {
  const grainRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = grainRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    // Set canvas size once
    canvas.width = patternSize;
    canvas.height = patternSize;
    canvas.style.width = "100%";
    canvas.style.height = "100%";

    // Generate noise texture once (static)
    const imageData = ctx.createImageData(patternSize, patternSize);
    const data = imageData.data;

    for (let i = 0; i < data.length; i += 4) {
      const value = Math.random() * 255;
      data[i] = value;
      data[i + 1] = value;
      data[i + 2] = value;
      data[i + 3] = patternAlpha;
    }

    ctx.putImageData(imageData, 0, 0);

    // No animation loop - static noise is performant and still looks great
  }, [patternSize, patternAlpha]);

  return (
    <canvas
      className={`pointer-events-none absolute inset-0 w-full h-full ${className}`}
      ref={grainRef}
      style={{
        imageRendering: "pixelated",
      }}
    />
  );
};

export default Noise;
