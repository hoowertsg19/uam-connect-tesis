"use client";

import { gsap } from "gsap";
import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

interface CrowdCanvasProps {
  src: string;
  /** Número de celdas horizontales en la hoja original de Skiper39. */
  rows?: number;
  /** Número de celdas verticales en la hoja original de Skiper39. */
  cols?: number;
  paused?: boolean;
}

interface Walker {
  frame: number;
  depth: number;
  progress: number;
  duration: number;
  direction: 1 | -1;
}

export function CrowdCanvas({ src, rows = 15, cols = 7, paused = false }: CrowdCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const setPlaybackRef = useRef<((paused: boolean) => void) | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !Number.isInteger(rows) || !Number.isInteger(cols) || rows < 1 || cols < 1) return;

    const image = new Image();
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let walkers: Walker[] = [];
    let width = 0;
    let height = 0;
    let visible = false;
    let loaded = false;
    let manuallyPaused = false;
    let running = false;

    function paint(delta: number) {
      if (!loaded || !width || !height || !ctx) return;
      const cellWidth = image.naturalWidth / rows;
      const cellHeight = image.naturalHeight / cols;
      const ratio = cellWidth / cellHeight;
      ctx.clearRect(0, 0, width, height);

      for (const walker of walkers) {
        walker.progress = (walker.progress + delta / walker.duration) % 1;
        const spriteHeight = Math.min(185, height * (0.42 + walker.depth * 0.33));
        const spriteWidth = spriteHeight * ratio;
        const x = walker.progress * (width + spriteWidth);
        const bounce = Math.sin(walker.progress * Math.PI * 20) * 2;
        const y = height - spriteHeight + 8 - (1 - walker.depth) * 18 - bounce;

        ctx.save();
        ctx.translate(walker.direction === 1 ? x - spriteWidth : width - x + spriteWidth, y);
        ctx.scale(walker.direction, 1);
        ctx.drawImage(
          image,
          (walker.frame % rows) * cellWidth,
          Math.floor(walker.frame / rows) * cellHeight,
          cellWidth,
          cellHeight,
          0,
          0,
          spriteWidth,
          spriteHeight,
        );
        ctx.restore();
      }
    }

    function tick(_: number, deltaTime: number) {
      paint(Math.min(deltaTime, 50) / 1000);
    }

    function sync() {
      const canPlay = loaded && visible && !manuallyPaused && !media.matches && !document.hidden;
      if (canPlay === running) return;
      running = canPlay;
      if (running) gsap.ticker.add(tick);
      else gsap.ticker.remove(tick);
    }

    function resize() {
      if (!canvas || !ctx) return;
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = Math.min(rows * cols, width < 640 ? 8 : 18);
      if (walkers.length !== count) {
        walkers = Array.from({ length: count }, (_, i): Walker => ({
          frame: Math.floor(Math.random() * rows * cols),
          depth: (i + 1) / count,
          progress: (i + 0.5) / count,
          duration: 9 + Math.random() * 7,
          direction: i % 2 === 0 ? 1 : -1,
        }));
      }
      paint(0);
    }

    image.onload = () => {
      loaded = true;
      resize();
      sync();
    };
    image.src = src;
    setPlaybackRef.current = (value) => {
      manuallyPaused = value;
      sync();
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    const visibilityObserver = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting === true;
      sync();
    });
    visibilityObserver.observe(canvas);
    document.addEventListener("visibilitychange", sync);
    media.addEventListener("change", sync);

    return () => {
      image.onload = null;
      setPlaybackRef.current = null;
      gsap.ticker.remove(tick);
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
      document.removeEventListener("visibilitychange", sync);
      media.removeEventListener("change", sync);
    };
  }, [src, rows, cols]);

  useEffect(() => {
    setPlaybackRef.current?.(paused);
  }, [src, rows, cols, paused]);

  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" />;
}

export function Skiper39() {
  const [paused, setPaused] = useState(false);

  return (
    <div className="relative isolate min-h-64 w-full overflow-hidden bg-white">
      <CrowdCanvas src="/assets/landing/open-peeps-teal.webp" paused={paused} />
      <div className="relative flex items-center justify-between gap-3 px-4 py-2 text-xs text-[#004d60]">
        <p>Ilustraciones: Open Peeps · Animación adaptada de Skiper UI</p>
        <button
          type="button"
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md px-2 font-semibold motion-reduce:hidden"
          onClick={() => setPaused((value) => !value)}
        >
          {paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
          {paused ? "Reanudar" : "Pausar"}
        </button>
      </div>
    </div>
  );
}

export default Skiper39;

/**
 * Adaptado de Skiper 39 Canvas_Landing_004 de Skiper UI (@gurvinder-singh02).
 * Inspirado en https://codepen.io/zadvorsky/pen/xxwbBQV.
 * Ilustraciones de Open Peeps (https://www.openpeeps.com/).
 */
