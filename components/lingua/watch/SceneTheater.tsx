"use client";

import { useState } from "react";
import { SceneScreen } from "@/lib/lingua/watch/sceneScreen";
import { getScene, type SceneId } from "@/lib/lingua/watch/scenes";
import { PLAYS } from "./stage/plays";
import { Stage } from "./stage/Stage";
import { WatchTheater } from "./WatchTheater";

/** One of Lingua's own scenes: recorded voices, and a paper theatre that follows them. */
export function SceneTheater({ id, startMs }: { id: SceneId; startMs: number }) {
  const [scene] = useState(() => getScene(id));
  const { title, english, audio, durationMs, film, next } = scene;
  const about = { title: `${title} | ${english}`, channel: "Lingua", durationMs };
  return (
    <WatchTheater
      id={id}
      makeScreen={() => new SceneScreen(audio, about)}
      options={{ lines: film, title: about.title, channel: about.channel, startMs }}
      picture={(show) => <Stage id={id} play={PLAYS[id]} clock={show?.screen.now} />}
      company="vowels"
      thanks="Voices: VOICEVOX Nemo"
      next={next ? { href: `/dashboard/watch/${next}`, label: `Next: ${getScene(next).english.replace(/^The /, "the ")}` } : { href: "/dashboard/watch", label: "Now bring a video of yours" }}
    />
  );
}
