"use client";

import type { CSSProperties } from "react";
import { useState } from "react";
import Image from "next/image";
import { BriefcaseBusiness, ClipboardCheck, FileCheck2, FileText, Pause, Play } from "lucide-react";

import { cn } from "@/lib/utils";

import { campusActors, scenePhases } from "../content/campus-scene";
import { useCampusMotion } from "../motion/use-campus-motion";
import styles from "../styles/landing.module.css";

const messageIcons = {
  published: BriefcaseBusiness,
  applied: FileText,
  received: ClipboardCheck,
  reviewing: FileCheck2,
};

export function CampusScene() {
  const [paused, setPaused] = useState(false);
  const { stageRef, canvasRef, hubRef, messageRef, actorRefs, message } = useCampusMotion(paused);
  const phase = scenePhases[message.index] ?? scenePhases[0];
  const MessageIcon = messageIcons[phase.id];

  return (
    <figure className={styles.figure}>
      <div ref={stageRef} className={styles.scene} aria-hidden="true">
        <div className={styles.backdrop}>
          <Image
            className={styles.background}
            src="/assets/landing/backgrounds/edificio-m.svg"
            fill
            sizes="100vw"
            alt=""
            loading="eager"
            unoptimized
          />
          <Image
            className={styles.buildingMark}
            src="/assets/logos/uamletras.png"
            width={223}
            height={91}
            sizes="88px"
            alt=""
          />
        </div>
        <div className={styles.sceneWash} />

        <div className={cn(styles.station, styles.stationLeft)}>Talento UAM</div>
        <div className={cn(styles.station, styles.stationRight)}>Empresas</div>

        <canvas ref={canvasRef} className={styles.connections} aria-hidden="true" />
        {campusActors.map((actor, index) => (
          <div
            key={actor.id}
            ref={(element) => { actorRefs.current[index] = element; }}
            className={styles.actor}
            data-audience={actor.audience}
            data-depth={actor.depth}
            data-display={actor.display}
            style={{
              "--actor-x": `${actor.x * 100}%`,
              "--compact-x": `${(actor.compactX ?? actor.x) * 100}%`,
            } as CSSProperties}
          >
            <div className={styles.actorArtwork}>
              <Image
                src={`/assets/landing/characters/${actor.artwork ?? `${actor.id}.webp`}`}
                width={180}
                height={252}
                alt=""
                unoptimized
                draggable={false}
              />
            </div>
          </div>
        ))}

        <div ref={hubRef} className={styles.hub}>
          <div className={styles.hubTile}>
            <Image
              src="/assets/logos/logo.png"
              width={72}
              height={72}
              sizes="72px"
              alt=""
              loading="eager"
            />
          </div>
        </div>

        <div ref={messageRef} className={styles.messageAnchor}>
          <div key={`${message.index}-${message.internship}`} className={styles.message}>
            <span className={styles.messageIcon}><MessageIcon aria-hidden="true" /></span>
            <span>
              <strong>{phase.id === "published" && message.internship ? "Pasantía publicada" : phase.title}</strong>
              <small>{message.internship ? "Ejemplo de pasantía" : "Ejemplo de empleo"}</small>
            </span>
          </div>
        </div>
      </div>

      <figcaption className={styles.caption}>
        <div className={styles.captionInner}>
          <p>
            <strong>Escena ilustrativa.</strong> No muestra vacantes activas.
            <span className="sr-only">
              {" "}El ejemplo muestra cómo una vacante publicada conecta a una empresa con un participante
              que se postula y recibe una actualización cuando su candidatura entra en revisión.
            </span>
            <span className={styles.artCredit}>Ilustraciones: Open Peeps · Skiper UI</span>
          </p>
          <button
            type="button"
            className={styles.playback}
            onClick={() => setPaused((value) => !value)}
            aria-label={paused ? "Reanudar animación del campus" : "Pausar animación del campus"}
          >
            {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
            <span>{paused ? "Reanudar" : "Pausar"}</span>
          </button>
        </div>
      </figcaption>
    </figure>
  );
}
