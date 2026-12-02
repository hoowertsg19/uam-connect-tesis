import { useEffect, useRef, useState } from "react";

import { campusActors, cycleDuration, scenePhases } from "../content/campus-scene";
import { drawConnection } from "./connection-canvas";

const initialMessage = { index: 0, internship: false };

export function useCampusMotion(paused: boolean) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hubRef = useRef<HTMLDivElement>(null);
  const messageRef = useRef<HTMLDivElement>(null);
  const actorRefs = useRef<(HTMLDivElement | null)[]>([]);
  const playback = useRef<((value: boolean) => void) | null>(null);
  const [message, setMessage] = useState(initialMessage);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const hub = hubRef.current;
    const messageElement = messageRef.current;
    if (!stage || !canvas || !hub || !messageElement) return;

    const context = canvas.getContext("2d");
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let onScreen = false;
    let manuallyPaused = false;
    let frame: number | null = null;
    let previousTime: number | null = null;
    let elapsed = 0;
    let width = 0;
    let height = 0;
    let messageHalfWidth = 0;
    let hubPoint = { x: 0, y: 0 };
    let previousMessage = initialMessage;
    let actors: ReturnType<typeof measureActors> = [];
    let participants: typeof actors = [];
    let companies: typeof actors = [];

    function measureActors() {
      return campusActors.flatMap((actor, index) => {
        const element = actorRefs.current[index];
        if (!element?.offsetHeight) return [];
        return [{
          ...actor,
          index,
          element,
          center: element.offsetLeft,
          footY: element.offsetTop,
          height: element.offsetHeight,
          point: { x: 0, y: 0 },
        }];
      });
    }

    // Se mide únicamente al cambiar el tamaño de la escena, nunca dentro de un fotograma.
    function resize() {
      if (!stage || !canvas || !hub || !messageElement) return;
      width = stage.clientWidth;
      height = stage.clientHeight;
      messageHalfWidth = messageElement.offsetWidth / 2;
      hubPoint = { x: hub.offsetLeft, y: hub.offsetTop };
      actors = measureActors();
      // Las figuras que protagonizan las rutas están presentes en todos los tamaños.
      participants = actors.filter(({ audience, display }) => audience === "participant" && display === "all");
      companies = actors.filter(({ audience, display }) => audience === "company" && display === "all");
      const pixelRatio = Math.min(window.devicePixelRatio || 1, width < 640 ? 1.25 : 1.5);
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      context?.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      draw();
    }

    function draw() {
      if (!messageElement || !hub || !width || !height) return;
      const reduced = motionPreference.matches;
      const sceneTime = reduced ? 0 : elapsed;
      const cycle = Math.floor(sceneTime / cycleDuration);
      let phaseTime = sceneTime % cycleDuration;
      const index = scenePhases.findIndex(({ duration }) => {
        if (phaseTime < duration) return true;
        phaseTime -= duration;
        return false;
      });
      const phase = scenePhases[index] ?? scenePhases[0];
      const progress = phaseTime / phase.duration;
      const internship = cycle % 2 === 1;
      if (previousMessage.index !== index || previousMessage.internship !== internship) {
        previousMessage = { index, internship };
        setMessage(previousMessage);
      }

      const pair = cycle % 2;
      const participant = participants[pair];
      const company = companies[pair];
      const time = sceneTime / 1000;
      for (const actor of actors) {
        const angle = time * (actor.depth === "back" ? 0.37 : 0.29) + actor.index * 1.45;
        const distance = Math.min(width * 0.032, 39) * (actor === participant || actor === company ? 0.66 : 1);
        const drift = reduced ? 0 : Math.sin(angle) * distance;
        const step = reduced ? 0 : -Math.abs(Math.sin(time * 3.8 + actor.index)) * Math.min(3, width / 230);
        actor.element.style.transform = `translate3d(${drift}px, ${step}px, 0)`;
        actor.point.x = actor.center + drift;
        actor.point.y = actor.footY - actor.height + step - 5;
      }

      if (!participant || !company) return;
      const source = phase.from === "participant" ? participant.point : company.point;
      const destination = phase.to === "participant" ? participant.point : company.point;
      const speaker = phase.message === "participant" ? participant.point : company.point;
      const x = Math.max(messageHalfWidth + 12, Math.min(width - messageHalfWidth - 12, speaker.x));
      const y = Math.max(width < 640 ? 94 : 62, Math.min(height * 0.34, speaker.y - 13));
      messageElement.style.transform = `translate3d(${x}px, ${y}px, 0)`;

      const pulse = reduced ? 0 : Math.max(0, 1 - Math.abs(progress - 0.49) * 10);
      hub.style.setProperty("--hub-pulse", String(pulse));
      if (context) {
        context.clearRect(0, 0, width, height);
        drawConnection(context, source, hubPoint, destination, progress, reduced);
      }
    }

    function tick(timestamp: number) {
      frame = null;
      if (previousTime !== null) elapsed += Math.min(timestamp - previousTime, 42);
      previousTime = timestamp;
      draw();
      frame = requestAnimationFrame(tick);
    }

    function syncPlayback() {
      const canPlay = onScreen && !manuallyPaused && !motionPreference.matches && !document.hidden;
      if (canPlay && frame === null) {
        frame = requestAnimationFrame(tick);
      } else if (!canPlay && frame !== null) {
        cancelAnimationFrame(frame);
        frame = null;
        previousTime = null;
      }
    }

    const onMotionPreferenceChange = () => {
      syncPlayback();
      draw();
    };
    playback.current = (value) => {
      manuallyPaused = value;
      syncPlayback();
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(stage);
    const visibilityObserver = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting === true;
      syncPlayback();
    });
    visibilityObserver.observe(stage);
    document.addEventListener("visibilitychange", syncPlayback);
    motionPreference.addEventListener("change", onMotionPreferenceChange);
    resize();

    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      playback.current = null;
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
      document.removeEventListener("visibilitychange", syncPlayback);
      motionPreference.removeEventListener("change", onMotionPreferenceChange);
    };
  }, []);

  useEffect(() => {
    playback.current?.(paused);
  }, [paused]);

  return { stageRef, canvasRef, hubRef, messageRef, actorRefs, message };
}
