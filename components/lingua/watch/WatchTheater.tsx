"use client";

import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { splitMora } from "@/lib/speech/kana";
import { cardFor } from "@/lib/lingua/watch/cards";
import { choicesFor, cluesFor } from "@/lib/lingua/watch/clues";
import { fitOf } from "@/lib/lingua/watch/fit";
import { rungOf } from "@/lib/lingua/watch/ladder";
import { coachOnce, getPrefs, type Prefs } from "@/lib/lingua/watch/memory";
import type { PlayerScreen, Show, ShowOptions } from "@/lib/lingua/watch/show";
import type { TheaterState } from "@/lib/lingua/watch/theater";
import type { WatchWord } from "@/lib/lingua/watch/types";
import { kanaOf } from "@/lib/lingua/watch/weave";
import { askFor, cheerFor, NO_CAPTIONS, SO_PICK } from "@/lib/lingua/watch/words";
import { Audience, type Company, type Mood } from "./Audience";
import { Note, PickControls, PlayControls, SpeakControls, WaysOut } from "./Controls";
import { Credits } from "./Credits";
import { CloseIcon, PlayIcon, ReelIcon, ScriptIcon, SettingsIcon, UpIcon } from "./icons";
import { LineView } from "./Line";
import { Lobby } from "./Lobby";
import { MicCheck } from "./MicCheck";
import { NightButton, Sheet } from "./parts";
import { Room } from "./Room";
import { ScriptPaste } from "./ScriptPaste";
import { FixSheet, ScriptList, SettingsSheet, WordSheet } from "./Sheets";
import { Squares, type SquaresState } from "./Squares";
import { PlayerTrouble, ScriptTrouble } from "./Trouble";
import { useShow, useStore } from "./useShow";

export interface WatchTheaterProps {
  id: string;
  makeScreen: (box: HTMLElement) => PlayerScreen;
  options?: ShowOptions;
  /** Drawn on the screen for Lingua's own scenes. YouTube videos bring their own player. */
  picture?: (show: Show | null) => ReactNode;
  /** Who sits in front of you. The others come when あ and い are on the stage themselves. */
  company?: Company;
  /** Where the credits lead. */
  next?: { href: string; label: string };
  /** Who else the credits name. */
  thanks?: string;
}

const HEADER_BUTTON = "grid h-10 w-10 shrink-0 place-items-center rounded-full text-[#a9bab0] transition-colors hover:bg-night-3 hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-300";

/** The cinema: a screen, its audience, the line being said, and the microphone. */
export function WatchTheater({ id, makeScreen, options = {}, picture, company, next, thanks }: WatchTheaterProps) {
  const box = useRef<HTMLDivElement>(null);
  const show = useShow(box, id, makeScreen, options);
  const [mood, setMood] = useState<Mood>("greeting");
  /** The film is on. Before and after it, a big window has nothing to put beside the video. */
  const [inside, setInside] = useState(false);
  const [sheet, setSheet] = useState<OpenSheet | null>(null);

  return (
    <div data-focus data-wide className="relative text-paper">
      <div aria-hidden="true" className="night-sky fixed inset-0" />
      <div className={`relative mx-auto flex h-[calc(100dvh-env(safe-area-inset-top))] w-full max-w-md flex-col sm:max-w-2xl lg:px-8 lg:split:gap-x-6 split:grid split:max-w-[96rem] split:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] split:grid-rows-[auto_1fr] roomy:grid roomy:max-w-7xl roomy:grid-rows-[auto_auto_1fr] roomy:transition-[grid-template-columns] roomy:duration-700 roomy:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${inside ? "roomy:grid-cols-[minmax(0,1fr)_26rem]" : "roomy:grid-cols-[minmax(0,1fr)_0rem]"}`}>
        <div className="z-20 flex h-13 shrink-0 items-center gap-1 px-3 lg:h-16 lg:px-0 short:h-10 split:col-span-2 roomy:col-span-2">{show ? <Header show={show} onSheet={setSheet} /> : <BackLink />}</div>
        <div className="shrink-0 split:col-start-1 split:row-start-2 split:self-center roomy:col-start-1 roomy:row-start-2">
          {/* As big as it can get while a line of two rows still has its place. */}
          <div className="relative mx-auto max-w-[calc(40dvh*16/9)] split:max-w-[calc((100dvh-7.5rem)*16/9)] split:short:max-w-[calc((100dvh-5rem)*16/9)] roomy:max-w-[calc(min(46dvh,100dvh-29rem)*16/9)]">
            <div aria-hidden="true" className="absolute inset-x-6 top-1/2 -bottom-8 bg-forest-300/20 blur-2xl" />
            {/* YouTube asks for 200 pixels each way, also on the narrowest phones. */}
            <div className="relative aspect-video min-h-[200px] w-full bg-night [&_iframe]:absolute [&_iframe]:inset-0 [&_iframe]:h-full [&_iframe]:w-full">
              <div ref={box} className="absolute inset-0" />
              {picture?.(show)}
            </div>
          </div>
          <Audience mood={mood} company={company} />
        </div>
        {show ? <House {...{ show, next, thanks, sheet, setSheet }} youtube={!picture} onMood={setMood} onInside={setInside} /> : <div className="flex-1" />}
      </div>
    </div>
  );
}

function BackLink() {
  return (
    <Link href="/dashboard/watch" aria-label="Leave the cinema" className={HEADER_BUTTON}>
      <CloseIcon size={20} />
    </Link>
  );
}

type Open = { kind: "word"; line: number; word: number } | { kind: "fix"; line: number } | { kind: "settings" } | { kind: "script" } | { kind: "paste" };
/** `resume`: the film was rolling, so closing the panel lets it roll again. */
type OpenSheet = Open & { resume: boolean };

/** Open a panel, holding the film while it is up. */
function withFilmHeld({ theater }: Show, s: Open): OpenSheet {
  const resume = theater.getState().stage === "rolling";
  if (resume) theater.pause();
  return { ...s, resume };
}

function Header({ show, onSheet }: { show: Show; onSheet: (s: OpenSheet) => void }) {
  const { stage } = useStore(show.theater);
  const { title } = useStore(show);
  const inside = stage !== "lobby" && stage !== "credits";
  return (
    <>
      <BackLink />
      <p className="min-w-0 flex-1 truncate px-1 text-center text-[13px] font-medium text-[#a9bab0]">{inside ? title : ""}</p>
      {inside && (
        <div className="flex shrink-0 roomy:hidden">
          <button type="button" aria-label="Script so far" onClick={() => onSheet(withFilmHeld(show, { kind: "script" }))} className={HEADER_BUTTON}>
            <ScriptIcon size={20} />
          </button>
          <button type="button" aria-label="How you watch" onClick={() => onSheet(withFilmHeld(show, { kind: "settings" }))} className={HEADER_BUTTON}>
            <SettingsIcon size={20} />
          </button>
        </div>
      )}
    </>
  );
}

/** Everything below the screen. */
function House({ show, youtube, next, thanks, onMood, onInside, sheet, setSheet }: { show: Show; youtube: boolean; next?: { href: string; label: string }; thanks?: string; onMood: (m: Mood) => void; onInside: (inside: boolean) => void; sheet: OpenSheet | null; setSheet: (s: OpenSheet | null) => void }) {
  const still = useReducedMotion();
  const { theater, ear, screen } = show;
  const state = useStore(show);
  const film = useStore(theater);
  const hearing = useStore(ear);
  const [info, setInfo] = useState(screen.info());
  useEffect(() => screen.onInfo(() => setInfo(screen.info())), [screen]);

  const [prefs, setPrefs] = useState<Prefs>(getPrefs);
  const changePrefs = (patch: Partial<Prefs>) => setPrefs(show.setPrefs(patch));
  const [peek, setPeek] = useState(-1);
  const [begun, setBegun] = useState<"no" | "mic" | "yes">("no");
  const [wrong, setWrong] = useState<{ line: number; words: ReadonlySet<string> }>({ line: -1, words: new Set() });

  const { stage, lines, plans, line, ask, done } = film;
  const cardOf = (word: WatchWord, from: number) => cardFor(word, lines[from], { id: show.id, title: state.title, nudge: film.nudge });
  const asking = stage === "asking" && !!ask;
  const now = lines[line];
  const fit = useMemo(() => (youtube && stage === "lobby" ? fitOf(lines, film.ladder, { studying: show.studying, knows: state.knows }) : null), [youtube, stage, lines, film.ladder, show, state.knows]);

  // ---------- the blank ----------
  const plan = plans[line];
  const blankAt = plan ? plan.treatments.indexOf("say") : -1;
  const blankWord = blankAt >= 0 ? now.words[blankAt] : null;
  const beats = useMemo(() => (blankWord ? splitMora(kanaOf(blankWord) ?? blankWord.text) : []), [blankWord]);
  const open = asking && ask.status !== "right" && ask.status !== "shown";
  const lineBeats = useMemo(() => (now ? now.words.reduce((n, w) => n + splitMora(kanaOf(w) ?? "").length, 0) : 0), [now]);
  const wanted = askFor({ beats: beats.length, lineBeats, tries: ask?.tries ?? 0 });
  const clues = blankWord ? cluesFor(plan.support, ask ? ask.hints + ask.tries : 0, beats.length) : null;
  const picking = open && ear.picking;
  const choices = useMemo(() => (picking && blankAt >= 0 ? choicesFor(lines, line, blankAt) : []), [picking, lines, line, blankAt]);
  const waitingForWord = blankAt >= 0 && !done.has(line) && (!asking || open);
  const squares: SquaresState = !asking ? "ahead" : hearing.mic === "listening" ? "listening" : ask.status !== "open" && hearing.mic === "off" && !ask.replaying ? "wrong" : "live";

  // ---------- the audience ----------
  const mood: Mood =
    begun === "mic"
      ? "yourTurn"
      : stage === "lobby" || stage === "held"
        ? "greeting"
        : stage === "waiting"
          ? "dozing"
          : stage === "credits"
            ? "cheering"
            : !asking || ask.replaying
              ? "watching"
              : ask.status === "right"
                ? "cheering"
                : squares === "wrong" && !picking
                  ? "puzzled"
                  : "yourTurn";
  useEffect(() => onMood(mood), [mood, onMood]);
  const inside = stage !== "lobby" && stage !== "credits" && !info.problem && !info.needsTap;
  useEffect(() => onInside(inside), [inside, onInside]);
  useEffect(() => show.setReading(!!sheet), [show, sheet]);

  // ---------- what the learner can do ----------
  const toggle = () => (stage === "rolling" ? theater.pause() : theater.play());
  const openSheet = (s: Open) => setSheet(withFilmHeld(show, s));
  const closeSheet = () => {
    if (sheet?.resume && theater.getState().stage === "held") theater.play();
    else theater.endClip();
    setSheet(null);
  };
  const start = () => {
    screen.prime?.();
    const speaks = ear.speaking && prefs.pace !== "watch";
    if (speaks && coachOnce("mic-check")) return setBegun("mic");
    setBegun("yes");
    theater.play();
  };
  const pick = (w: WatchWord) => {
    const right = w.text === blankWord?.text;
    if (!right) setWrong((before) => ({ line, words: new Set([...(before.line === line ? before.words : []), w.text]) }));
    theater.pick(right);
  };
  const canHint = !!clues && (!clues.meaning || clues.beats < beats.length - 1);

  // ---------- keyboard ----------
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keys.current = (e) => {
      const el = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || el.closest("input, textarea")) return;
      if (sheet) return void (e.key === "Escape" && closeSheet());
      if (stage === "lobby" || stage === "credits") return;
      // A button reached with the keyboard keeps its own space bar.
      if (e.key === " " && el.closest("button, a")?.matches(":focus-visible")) return;
      const action = {
        " ": () => (!asking ? toggle() : picking ? undefined : ear.tap()),
        r: () => theater.again(),
        ArrowLeft: () => theater.again(),
        h: () => canHint && theater.hint(),
        e: () => setPeek(peek === line ? -1 : line),
        s: () => theater.skip(),
        ...Object.fromEntries(choices.map((c, i) => [String(i + 1), () => pick(c)])),
      }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (!action) return;
      e.preventDefault();
      action();
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", onKey);
    // A click on the player moves the keyboard into it. Take it back once the film runs.
    const off = screen.on((e) => {
      if (e === "playing" && document.activeElement instanceof HTMLIFrameElement) document.activeElement.blur();
    });
    return () => {
      window.removeEventListener("keydown", onKey);
      off();
    };
  }, [screen]);

  const slot = "relative min-h-0 flex-1 split:col-start-2 split:row-start-2 roomy:col-start-1 roomy:row-start-3";

  // ---------- before and after ----------
  if (info.problem) return <PlayerTrouble problem={info.problem} className={`${slot} px-8`} />;
  if (stage === "lobby")
    return (
      <div className={`${slot} overflow-y-auto`}>
        {begun === "mic" ? (
          <MicCheck
            onMood={onMood}
            onDone={() => {
              setBegun("yes");
              theater.play();
            }}
            onQuiet={() => {
              changePrefs({ quiet: true });
              setBegun("yes");
              theater.play();
            }}
          />
        ) : (
          <Lobby show={show} state={state} fit={fit} rate={film.rate} prefs={prefs} cannot={hearing.cannot} torn={begun === "yes"} onPrefs={changePrefs} onStart={start} />
        )}
      </div>
    );
  if (stage === "credits")
    return (
      <div className={slot}>
        <div className="mx-auto h-full max-w-lg">
          <Credits state={film} xp={state.xp} next={next} thanks={thanks} cardOf={cardOf} onClip={(i) => (i === null ? theater.endClip() : theater.playClip(i))} onAgain={() => theater.jump(0)} />
        </div>
      </div>
    );

  if (info.needsTap) return <OneMoreTap className={slot} onPlay={youtube ? undefined : () => (asking ? theater.again() : theater.play())} />;

  // ---------- the film ----------
  const before = lines[line - 1];
  const settled = asking && !open;
  const said = film.turns.filter((t) => t.event === "said" || t.event === "helped").length;

  const meaning = <b className="font-semibold text-kin-light">{blankWord?.meaning}</b>;
  // After an answer the whole line makes sense, so say what it means.
  const english = now?.en && <span className={`text-[#c3d0c8] ${now.en.length > 56 ? "text-[13.5px] sm:text-[15px]" : ""}`}>{now.en}</span>;
  const peeked = peek === line && english;
  let note: { text: ReactNode; tone?: "good" | "gold" } | null = null;
  if (asking && ask.status === "right")
    note = {
      text: (
        <>
          <span lang="ja" className="font-jp mr-2 text-xl leading-none font-semibold">
            {cheerFor(said)}
          </span>
          {english}
        </>
      ),
      tone: "good",
    };
  else if (asking && ask.status === "shown") note = { text: english ? <>Here it is. {english}</> : "Here it is. Listen once more.", tone: "gold" };
  else if (open && ask.replaying) note = { text: peeked || (ask.replays > 1 ? "A little slower this time…" : "Listen for it…") };
  else if (open && !picking && hearing.note?.kind === "heard")
    note = {
      text: (
        <>
          {hearing.note.close ? "So close! " : ""}I heard <span lang="ja" className="font-jp font-semibold text-paper">「{hearing.note.text}」</span> Try {wanted === "line" ? "the whole line" : "more of the line"}.
        </>
      ),
    };
  else if (open && picking && hearing.cannot && hearing.note?.kind === "cannot") note = { text: SO_PICK[hearing.cannot] };
  else if (open && !picking && hearing.note?.kind === "silence") note = { text: "I didn't hear anything. Tap the microphone when you're ready." };
  else if (peeked) note = { text: peeked };
  else if (open && picking) note = { text: clues?.meaning ? <>Which word was {meaning}?</> : "Which word was missing?" };
  else if (open)
    note = {
      text: !clues?.meaning ? (
        wanted === "word" ? "Say the missing word" : wanted === "line" ? "Say the whole line, with the missing word" : "Say the missing word, with the words around it"
      ) : wanted === "word" ? (
        <>Say the word for {meaning}</>
      ) : wanted === "line" ? (
        <>Say the whole line, with the word for {meaning} in it</>
      ) : (
        <>Say the word for {meaning}, with the words around it</>
      ),
    };

  return (
    <>
      <div className={`${slot} flex flex-col`}>
        <Room line={line}>
          {/* A big window has the whole script beside the film. */}
          <div className={`flex min-h-13 items-end justify-center group-not-data-[tight=0]/room:hidden roomy:hidden ${now ? "" : "hidden"}`}>
            <AnimatePresence mode="popLayout" initial={false}>
              {before && (
                <motion.button
                  key={before.start}
                  type="button"
                  aria-label="Hear the line before"
                  onClick={() => theater.jump(line - 1)}
                  // It glides up from where it was just said.
                  initial={still ? false : { opacity: 0.8, y: 42, scale: 1.4 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.12 } }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  className="mb-2.5 rounded-xl px-3 transition-colors hover:bg-night-3/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-300"
                >
                  <LineView line={before} plan={plans[line - 1]} look="past" over furigana={prefs.furigana} />
                </motion.button>
              )}
            </AnimatePresence>
          </div>
          {now ? (
            <motion.div key={now.start} data-testid="line" initial={still ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }} className="group-data-[tight=2]/room:[zoom:0.87] group-data-[tight=3]/room:[zoom:0.76] group-data-[tight=4]/room:[zoom:0.67]">
              <LineView
                line={now}
                plan={plan}
                over={done.has(line)}
                furigana={prefs.furigana}
                cheer={settled && ask.status === "right"}
                blank={waitingForWord ? <Squares beats={beats} printed={clues?.beats ?? 0} hits={asking ? hearing.hits : []} state={squares} /> : undefined}
                onWord={(word) => openSheet({ kind: "word", line, word })}
              />
            </motion.div>
          ) : (
            <div className="flex flex-col gap-1.5 py-4 text-balance text-[#a9bab0]">
              <p className="text-[15px]">The first words are coming up…</p>
              {youtube && <p className="text-[13px] leading-snug">{NO_CAPTIONS}</p>}
            </div>
          )}
        </Room>

        <div className="shrink-0 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] short:pb-[calc(0.375rem+env(safe-area-inset-bottom))]">
          {stage === "waiting" ? (
            <div className="flex min-h-[172px] flex-col items-center justify-center">
              {state.trouble ? <ScriptTrouble code={state.trouble} onRetry={() => show.retry()} onPaste={() => openSheet({ kind: "paste" })} /> : <ChangingReels />}
            </div>
          ) : (
            <>
              <div className="flex min-h-12 items-center justify-center pb-2 sm:min-h-14 short:min-h-7 short:pb-1">{note && <Note tone={note.tone}>{note.text}</Note>}</div>
              {open ? (
                picking ? (
                  <>
                    <PickControls choices={choices} wrong={wrong.line === line ? wrong.words : new Set()} onPick={pick} />
                    <WaysOut
                      onShow={() => theater.reveal()}
                      onSkip={() => theater.skip()}
                      extra={
                        prefs.quiet || (hearing.cannot && hearing.cannot !== "silent")
                          ? { label: "Hear it again", onClick: () => theater.again() }
                          : { label: hearing.cannot ? "Try speaking" : "Say it instead", onClick: () => ear.choose("say") }
                      }
                    />
                  </>
                ) : (
                  <>
                    <SpeakControls ask={ask} ear={hearing} canHint={canHint} onAgain={() => theater.again()} onMic={() => ear.tap()} onHint={() => theater.hint()} />
                    <WaysOut onShow={() => theater.reveal()} onSkip={() => theater.skip()} extra={{ label: "Pick it instead", onClick: () => ear.choose("pick") }} />
                  </>
                )
              ) : (
                <>
                  <PlayControls playing={stage === "rolling" || settled} peeking={peek === line} canPeek={!!now?.en} onAgain={() => theater.again()} onToggle={() => (settled ? theater.onward() : toggle())} onPeek={() => setPeek(peek === line ? -1 : line)} />
                  <div className="mt-2 h-10 short:mt-0.5 short:h-8" />
                </>
              )}
            </>
          )}
        </div>

        <AnimatePresence>
          {sheet?.kind === "word" && (
            <WordSheet
              key="word"
              word={lines[sheet.line].words[sheet.word]}
              rung={rungOf(film.ladder, lines[sheet.line].words[sheet.word].base ?? "")}
              card={cardOf(lines[sheet.line].words[sheet.word], sheet.line)}
              onClose={closeSheet}
              onKnow={() => theater.know(sheet.line, sheet.word)}
              onFix={show.canFix ? () => setSheet({ kind: "fix", line: sheet.line, resume: sheet.resume }) : undefined}
              onHearLine={() => {
                setSheet(null);
                theater.jump(sheet.line);
              }}
            />
          )}
          {sheet?.kind === "fix" && (
            <FixSheet
              key="fix"
              line={lines[sheet.line]}
              onClose={closeSheet}
              onHear={() => theater.playClip(sheet.line)}
              onSave={(text) => {
                void show.fixLine(sheet.line, text);
                closeSheet();
              }}
            />
          )}
          {sheet?.kind === "settings" && (
            <SettingsSheet
              key="settings"
              prefs={prefs}
              speaks={hearing.cannot !== "unsupported"}
              rate={film.rate}
              nudge={film.nudge}
              knows={state.knows}
              heard={state.heard}
              youtube={youtube}
              onPrefs={changePrefs}
              onRate={(r) => theater.setRate(r)}
              onNudge={(n) => show.setNudge(n)}
              onFinish={() => {
                setSheet(null);
                theater.finish();
              }}
              onClose={closeSheet}
            />
          )}
          {sheet?.kind === "script" && (
            <Sheet key="script" title="The script so far" onClose={closeSheet}>
              <ScriptList
                {...{ lines, plans, done }}
                upTo={line}
                current={line}
                furigana={prefs.furigana}
                onJump={(i) => {
                  setSheet(null);
                  theater.jump(i);
                }}
                onFix={show.canFix ? (i) => setSheet({ kind: "fix", line: i, resume: sheet.resume }) : undefined}
              />
            </Sheet>
          )}
          {sheet?.kind === "paste" && (
            <Sheet key="paste" title="Use a transcript" onClose={closeSheet}>
              <ScriptPaste
                videoId={show.id}
                intro="Paste the transcript and the film goes on from here."
                onScript={(raw) => {
                  setSheet(null);
                  void show.useScript(raw);
                }}
              />
            </Sheet>
          )}
        </AnimatePresence>
      </div>

      <Notebook film={film} prefs={prefs} said={said} onJump={(i) => theater.jump(i)} onFix={show.canFix ? (i) => openSheet({ kind: "fix", line: i }) : undefined} onSettings={() => openSheet({ kind: "settings" })} />
    </>
  );
}

/** Some browsers want one more tap before anything plays. For a YouTube video, only a tap on the video itself will do. */
function OneMoreTap({ className, onPlay }: { className: string; onPlay?: () => void }) {
  const still = useReducedMotion();
  if (onPlay)
    return (
      <div role="status" className={`${className} flex flex-col items-center gap-3 px-5 pt-10 text-center`}>
        <p className="font-display text-xl">One more tap</p>
        <p className="mb-2 max-w-xs text-sm leading-snug text-balance text-[#a9bab0]">Your browser is holding the sound back.</p>
        <NightButton onClick={onPlay}>
          <PlayIcon size={22} />
          Play the film
        </NightButton>
      </div>
    );
  return (
    <div role="status" className={`${className} flex flex-col items-center gap-3 px-5 pt-10 text-center`}>
      <motion.span aria-hidden="true" className="text-kin-light" animate={still ? {} : { y: [0, -8, 0] }} transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}>
        <UpIcon size={40} />
      </motion.span>
      <p className="font-display text-xl">Tap the video to begin</p>
      <p className="max-w-xs text-sm leading-snug text-balance text-[#a9bab0]">Your browser wants the first tap to be on the video itself.</p>
    </div>
  );
}

/** Between reels: the next stretch of subtitles is still being written. */
const ChangingReels = () => (
  <div role="status" className="flex flex-col items-center gap-3 text-center">
    <span className="text-kin-light">
      <ReelIcon size={44} spin />
    </span>
    <p className="font-display text-xl">Changing reels…</p>
    <p className="text-sm text-[#a9bab0]">Lingua is listening to the next minute.</p>
  </div>
);

/** In a big window the script sits beside the film. */
function Notebook({ film, prefs, said, onJump, onFix, onSettings }: { film: TheaterState; prefs: Prefs; said: number; onJump: (i: number) => void; onFix?: (i: number) => void; onSettings: () => void }) {
  const still = useReducedMotion();
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [film.line]);
  return (
    <motion.aside
      aria-label="Script so far"
      initial={still ? false : { opacity: 0, x: 40 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.5, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="hidden min-h-0 flex-col overflow-hidden rounded-3xl border border-night-3 bg-night-2 roomy:col-start-2 roomy:row-span-2 roomy:row-start-2 roomy:mb-8 roomy:ml-8 roomy:flex"
    >
      <div className="flex items-center justify-between border-b border-night-3 py-3 pr-3 pl-5">
        <div>
          <h2 className="font-display text-xl">The script so far</h2>
          <p className="text-[13px] text-[#a9bab0]">{said ? `${said} said out loud` : "Tap a line to hear it again"}</p>
        </div>
        <button type="button" aria-label="How you watch" onClick={onSettings} className={HEADER_BUTTON}>
          <SettingsIcon size={20} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        <ScriptList lines={film.lines} plans={film.plans} done={film.done} upTo={film.line} current={film.line} furigana={prefs.furigana} onJump={onJump} onFix={onFix} />
        <div ref={end} />
      </div>
    </motion.aside>
  );
}
