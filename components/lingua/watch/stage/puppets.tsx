/**
 * The company of the paper theatre. Every puppet is cut from paper with a
 * white edge and held up on a bamboo stick, feet at 0,0. Parts that move carry
 * a data-part, and Stage.tsx moves them.
 */
import type { ReactNode } from "react";

export const INK = "#1c2420";
export const CUT = "#fffaf0";
export const KANA = { fontFamily: "var(--font-noto-serif-jp), serif", fontWeight: 700 } as const;

export const Stick = ({ x = 0, top = -40 }: { x?: number; top?: number }) => (
  <g>
    <rect x={x - 7} y={top} width="14" height="2200" fill="#c39a5b" />
    <rect x={x - 7} y={top} width="4" height="2200" fill="#e2c48c" />
  </g>
);

/** A thing cut out of paper: a white edge around it, and a soft shadow on whatever is behind. */
export const Raised = ({ shape, edge = 16, children }: { shape: ReactNode; edge?: number; children: ReactNode }) => (
  <>
    <g transform={`translate(${edge * 0.56} ${edge * 0.68})`} fill="#0b1811" stroke="#0b1811" strokeWidth={edge - 2} strokeLinejoin="round" opacity="0.2">
      {shape}
    </g>
    <g fill={CUT} stroke={CUT} strokeWidth={edge} strokeLinejoin="round">
      {shape}
    </g>
    {children}
  </>
);

function Arm({ name, colour }: { name: string; colour: string }) {
  return (
    <g data-part={name}>
      <path fill="none" stroke={CUT} strokeWidth="33" strokeLinecap="round" />
      <path fill="none" stroke={colour} strokeWidth="18" strokeLinecap="round" />
      <circle r="16" fill={colour} />
    </g>
  );
}

const LEGS = (
  <>
    <path d="M-42 -44L-48 -8M42 -44L48 -8" strokeWidth="19" strokeLinecap="round" fill="none" />
    <ellipse cx="-55" cy="-6" rx="24" ry="12" stroke="none" />
    <ellipse cx="55" cy="-6" rx="24" ry="12" stroke="none" />
  </>
);

interface KanaPuppetProps {
  name: "a" | "i";
  kana: string;
  paper: string;
  ink: string;
  limbs: string;
  light: boolean;
  /** What they carry, drawn in their own space so that it moves with them. */
  children?: ReactNode;
}

/** あっちゃん and いっちゃん: a kana with arms, legs and opinions. */
function KanaPuppet({ name, kana, paper, ink, limbs, light, children }: KanaPuppetProps) {
  const face = light ? "#fff" : INK;
  const tile = <rect x="-100" y="-238" width="200" height="200" rx="46" />;
  return (
    <g data-part={name}>
      <g data-part={`${name}-stick`}>
        <Stick />
      </g>
      <g data-part={`${name}-body`}>
        <Raised
          shape={
            <>
              {tile}
              <ellipse cx="-55" cy="-6" rx="24" ry="12" />
              <ellipse cx="55" cy="-6" rx="24" ry="12" />
            </>
          }
        >
          <g stroke={limbs} fill={limbs}>
            {LEGS}
          </g>
          <g fill={paper} stroke={INK} strokeWidth="7">
            {tile}
          </g>
          <text x="0" y="-66" textAnchor="middle" fontSize="118" fill={ink} style={KANA}>
            {kana}
          </text>
          <g data-part={`${name}-face`}>
            <g data-part={`${name}-eyes`}>
              <circle cx="-40" cy="-204" r="8.5" fill={face} />
              <circle cx="40" cy="-204" r="8.5" fill={face} />
            </g>
            <path data-part={`${name}-lids`} d="M-52 -204Q-40 -194 -28 -204M28 -204Q40 -194 52 -204" stroke={face} strokeWidth="6" strokeLinecap="round" fill="none" />
            {!light && (
              <>
                <ellipse cx="-68" cy="-184" rx="12" ry="7" fill="#c8553d" opacity="0.35" />
                <ellipse cx="68" cy="-184" rx="12" ry="7" fill="#c8553d" opacity="0.35" />
              </>
            )}
            <path data-part={`${name}-smile`} d="M-14 -194Q0 -181 14 -194" stroke={face} strokeWidth="6" strokeLinecap="round" fill="none" />
            <g data-part={`${name}-mouth`}>
              <ellipse cx="0" cy="-186" rx="14" ry="13" fill={light ? "#5b1d12" : INK} />
              <ellipse cx="0" cy="-180" rx="8" ry="5" fill="#e58a74" />
            </g>
          </g>
        </Raised>
        <Arm name={`${name}-left`} colour={limbs} />
        <Arm name={`${name}-right`} colour={limbs} />
        {children}
      </g>
    </g>
  );
}
type Carrying = { children?: ReactNode };
export const Acchan = ({ children }: Carrying) => (
  <KanaPuppet name="a" kana="あ" paper="#fffdf6" ink="#1f4d3a" limbs="#1f4d3a" light={false}>
    {children}
  </KanaPuppet>
);
export const Icchan = ({ children }: Carrying) => (
  <KanaPuppet name="i" kana="い" paper="#c8553d" ink="#fff" limbs="#12301f" light>
    {children}
  </KanaPuppet>
);

const DARUMA = "M0 -244C70 -244 114 -186 114 -110C114 -40 70 -4 0 -4C-70 -4 -114 -40 -114 -110C-114 -186 -70 -244 0 -244Z";

/** The daruma, who has a job wherever the others go. */
export function DarumaPuppet({ hat }: { hat: "shop" | "station" }) {
  const cap =
    hat === "shop"
      ? { top: "M-74 -206C-70 -266 70 -266 74 -206Z", brim: "M-104 -204C-60 -222 60 -222 104 -204C70 -190 -70 -190 -104 -204Z", fill: "#2f6b4f", band: "#e3c581" }
      : { top: "M-86 -212C-104 -268 104 -268 86 -212Z", brim: "M-72 -206C-40 -218 40 -218 72 -206C50 -184 -50 -184 -72 -206Z", fill: "#12301f", band: "#e3c581" };
  return (
    <g data-part="d">
      <Stick />
      <g data-part="d-body">
        <Raised
          shape={
            <>
              <path d={DARUMA} />
              <path d={cap.top} />
              <path d={cap.brim} />
            </>
          }
        >
          <path d={DARUMA} fill="#c8553d" stroke={INK} strokeWidth="7" />
          <path d="M-86 -52C-56 -24 56 -24 86 -52" stroke="#e3c581" strokeWidth="7" strokeLinecap="round" fill="none" />
          <text x="0" y="-52" textAnchor="middle" fontSize="50" fill="#e3c581" style={KANA}>
            福
          </text>
          <g data-part="d-face">
            <ellipse cx="0" cy="-150" rx="70" ry="56" fill="#fffdf6" stroke={INK} strokeWidth="6" />
            <path d="M-50 -172Q-32 -192 -14 -176M14 -176Q32 -192 50 -172" stroke={INK} strokeWidth="9" strokeLinecap="round" fill="none" />
            <g data-part="d-eyes">
              <circle cx="-28" cy="-152" r="12" fill={INK} />
              <circle cx="28" cy="-152" r="12" fill={INK} />
              <circle cx="-24" cy="-156" r="4" fill="#fff" />
              <circle cx="32" cy="-156" r="4" fill="#fff" />
            </g>
            <path data-part="d-lids" d="M-42 -152Q-28 -140 -14 -152M14 -152Q28 -140 42 -152" stroke={INK} strokeWidth="6" strokeLinecap="round" fill="none" />
            <path data-part="d-smile" d="M-16 -122Q0 -110 16 -122" stroke={INK} strokeWidth="6" strokeLinecap="round" fill="none" />
            <g data-part="d-mouth">
              <ellipse cx="0" cy="-118" rx="15" ry="12" fill={INK} />
              <ellipse cx="0" cy="-112" rx="8" ry="5" fill="#e58a74" />
            </g>
          </g>
          <path d={cap.top} fill={cap.fill} stroke={INK} strokeWidth="6" />
          <path d="M-79 -214Q0 -232 79 -214" stroke={cap.band} strokeWidth="11" fill="none" />
          <path d={cap.brim} fill={cap.fill} stroke={INK} strokeWidth="6" />
          {hat === "station" ? (
            <circle cx="0" cy="-244" r="10" fill={cap.band} stroke={INK} strokeWidth="4" />
          ) : (
            <text x="0" y="-232" textAnchor="middle" fontSize="26" fill="#fffdf6" style={KANA}>
              カ
            </text>
          )}
        </Raised>
      </g>
    </g>
  );
}

/** A shiba, looking left, where the others are. */
export function Dog() {
  const body = "M-62 -98C-62 -122 -30 -130 12 -128C64 -126 98 -112 98 -76C98 -54 88 -44 86 -36L-58 -36C-68 -58 -64 -82 -62 -98Z";
  const head = "M-126 -136C-128 -176 -104 -196 -76 -196C-44 -196 -24 -174 -26 -140C-28 -108 -50 -92 -78 -92C-106 -92 -124 -108 -126 -136Z";
  const ears = "M-120 -166L-122 -214L-86 -192ZM-34 -168L-28 -214L-66 -194Z";
  const legs = "M-54 -46h24v44h-24ZM-22 -46h22v44h-22ZM40 -46h22v44h-22ZM68 -46h24v44h-24Z";
  return (
    <g data-part="dog">
      <Stick x={14} />
      <g data-part="dog-body">
        <g data-part="dog-tail">
          <path d="M84 -102C122 -110 136 -150 108 -164C88 -172 72 -152 88 -142" stroke={CUT} strokeWidth="42" strokeLinecap="round" fill="none" />
          <path d="M84 -102C122 -110 136 -150 108 -164C88 -172 72 -152 88 -142" stroke="#d99a4e" strokeWidth="26" strokeLinecap="round" fill="none" />
        </g>
        <Raised
          shape={
            <>
              <path d={body} />
              <path d={head} />
              <path d={ears} />
              <path d={legs} />
            </>
          }
        >
          <path d={legs} fill="#fff3dc" />
          <path d={body} fill="#d99a4e" />
          <path d="M-58 -36C-30 -58 44 -58 86 -36Z" fill="#fff3dc" />
          <path d={ears} fill="#c5853a" />
          <path d={head} fill="#d99a4e" />
          <path d="M-126 -134C-122 -104 -104 -92 -78 -92C-50 -92 -30 -106 -26 -134C-44 -146 -60 -128 -78 -128C-94 -128 -110 -146 -126 -134Z" fill="#fff3dc" />
          <path d="M-64 -100C-52 -86 -52 -70 -60 -58C-40 -58 -30 -84 -36 -104Z" fill="#fff3dc" />
          <path d="M-116 -100C-90 -84 -58 -84 -36 -100" stroke="#2f6b4f" strokeWidth="11" strokeLinecap="round" fill="none" />
          <circle cx="-76" cy="-80" r="9" fill="#e3c581" stroke={INK} strokeWidth="3" />
          <ellipse cx="-100" cy="-166" rx="8" ry="5" fill="#fff3dc" />
          <ellipse cx="-52" cy="-166" rx="8" ry="5" fill="#fff3dc" />
          <g data-part="dog-eyes">
            <circle cx="-100" cy="-150" r="7" fill={INK} />
            <circle cx="-54" cy="-150" r="7" fill={INK} />
          </g>
          <path data-part="dog-lids" d="M-110 -148Q-100 -158 -90 -148M-64 -148Q-54 -158 -44 -148" stroke={INK} strokeWidth="5.5" strokeLinecap="round" fill="none" />
          <ellipse cx="-78" cy="-134" rx="10" ry="7" fill={INK} />
          <path data-part="dog-smile" d="M-94 -120Q-86 -112 -78 -121Q-70 -112 -62 -120" stroke={INK} strokeWidth="4.5" strokeLinecap="round" fill="none" />
          <g data-part="dog-mouth">
            <path d="M-94 -122Q-78 -114 -62 -122Q-66 -98 -78 -98Q-90 -98 -94 -122Z" fill="#5b1d12" />
            <ellipse cx="-78" cy="-106" rx="8" ry="6" fill="#e58a74" />
          </g>
        </Raised>
      </g>
    </g>
  );
}
