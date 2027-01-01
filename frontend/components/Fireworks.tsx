"use client";

import { useEffect, useRef } from "react";

type Spark = { x: number; y: number; vx: number; vy: number; life: number; fade: number; color: string; size: number; confetti: boolean; turn: number };
type Rocket = { x: number; y: number; vy: number; top: number; color: string };

const COLORS = ["#ffd98a", "#ffe9bd", "#f0b95a", "#ffcf73", "#fff3d6"];
const MAX_SPARKS = 900;
const FINALE = 11;
const pick = () => COLORS[Math.floor(Math.random() * COLORS.length)];

/** Decorative fireworks behind the page. `celebrate` adds confetti and a finale of large bursts each time it goes up. Stops when `playing`
 * is false and while the tab is hidden. */
export default function Fireworks({ playing, celebrate, className }: { playing: boolean; celebrate: number; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const party = useRef(0);

  useEffect(() => { if (celebrate > 0) party.current = FINALE; }, [celebrate]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !playing) return;
    let sparks: Spark[] = [];
    let rockets: Rocket[] = [];
    let frame = 0, last = performance.now(), nextRocket = 0, nextBurst = 0, width = 0, height = 0;

    const resize = () => {
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth; height = window.innerHeight;
      canvas.width = width * scale; canvas.height = height * scale;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
    };
    const explode = (x: number, y: number, color: string, size = 1) => {
      const count = Math.min(56, MAX_SPARKS - sparks.length);
      const power = (90 + Math.random() * 90) * size;
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2, speed = power * (.75 + Math.random() * .35);
        sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, fade: .5 + Math.random() * .3, color: Math.random() < .2 ? "#ffffff" : color, size: 1.2 + Math.random() * .5, confetti: false, turn: 0 });
      }
    };
    const confetti = () => {
      for (let i = 0; i < 90 && sparks.length < MAX_SPARKS; i += 1) {
        sparks.push({ x: Math.random() * width, y: -20 - Math.random() * height * .4, vx: (Math.random() - .5) * 60, vy: 90 + Math.random() * 120, life: 1, fade: .17, color: pick(), size: 2 + Math.random() * 3.5, confetti: true, turn: Math.random() * 6 });
      }
    };
    const draw = (now: number) => {
      const dt = Math.min((now - last) / 1000, .05); last = now;
      if (party.current > 0 && now > nextBurst) {
        nextBurst = now + 190;
        if (party.current === FINALE) confetti();
        explode(width * (.15 + Math.random() * .7), height * (.1 + Math.random() * .35), pick(), 1.5);
        party.current -= 1;
      }
      if (now > nextRocket) {
        nextRocket = now + 700 + Math.random() * 1100;
        // Mostly to the left and right, so the lettering in the middle stays clear.
        const side = Math.random();
        rockets.push({ x: width * (side < .45 ? .04 + Math.random() * .2 : side < .9 ? .76 + Math.random() * .2 : .3 + Math.random() * .4), y: height * .6, vy: -height * .5, top: height * (.07 + Math.random() * .3), color: pick() });
      }
      // Fade what is already drawn, which leaves a trail, without covering the sky behind the canvas.
      ctx.globalCompositeOperation = "destination-out"; ctx.globalAlpha = 1; ctx.fillStyle = "rgba(0,0,0,.16)"; ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = "source-over";
      rockets = rockets.filter(rocket => {
        rocket.y += rocket.vy * dt;
        ctx.fillStyle = "#fff3c4"; ctx.fillRect(rocket.x - 1, rocket.y, 2, 8);
        if (rocket.y > rocket.top) return true;
        explode(rocket.x, rocket.y, rocket.color);
        return false;
      });
      sparks = sparks.filter(spark => {
        spark.life -= spark.fade * dt;
        if (spark.life <= 0 || spark.y > height + 20) return false;
        if (!spark.confetti) { spark.vx *= .985; spark.vy = spark.vy * .985 + 55 * dt; }
        spark.x += spark.vx * dt; spark.y += spark.vy * dt;
        ctx.globalAlpha = Math.min(1, spark.life * 1.6); ctx.fillStyle = spark.color;
        if (spark.confetti) {
          spark.turn += dt * 5;
          ctx.fillRect(spark.x + Math.sin(spark.turn) * 8, spark.y, spark.size, spark.size * (.4 + Math.abs(Math.cos(spark.turn))));
        } else { ctx.beginPath(); ctx.arc(spark.x, spark.y, spark.size, 0, Math.PI * 2); ctx.fill(); }
        return true;
      });
      frame = requestAnimationFrame(draw);
    };
    const visibility = () => {
      cancelAnimationFrame(frame);
      if (!document.hidden) { last = performance.now(); frame = requestAnimationFrame(draw); }
    };
    resize();
    visibility();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", visibility);
      ctx.clearRect(0, 0, width, height);
    };
  }, [playing]);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
