/** Props and scenery that more than one scene uses. Things stand on 0,0. */
import type { ReactNode } from "react";
import { CUT, INK, KANA, Raised } from "./puppets";

export function Cloud({ name, s = 1 }: { name: string; s?: number }) {
  const shape = <path d="M0 0H250A34 34 0 0 0 250 -68H214A44 44 0 0 0 130 -96A52 52 0 0 0 40 -68H0A34 34 0 0 0 0 0Z" />;
  return (
    <g data-part={name}>
      <g transform={`scale(${s})`}>
        <g transform="translate(8 10)" fill={INK} opacity="0.1">
          {shape}
        </g>
        <g fill={CUT}>{shape}</g>
        <path d="M36 -18H150M180 -18H214" stroke="#cfe0d2" strokeWidth="8" strokeLinecap="round" />
      </g>
    </g>
  );
}

export const Bird = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M-46 -18Q-20 -34 0 0Q20 -34 46 -18Q22 -14 8 12Q0 20 -8 12Q-22 -14 -46 -18Z" fill={CUT} />
    <path d="M8 10L26 16L10 18Z" fill="#e3c581" />
  </g>
);

export const Sun = () => (
  <g data-part="sun">
    <circle r="118" fill="#fff3cf" opacity="0.45" />
    <circle r="84" fill="#f6dfa4" />
  </g>
);

const RICE = "M0 -94C13 -94 19 -86 25 -75L49 -27C57 -11 49 0 32 0H-32C-49 0 -57 -11 -49 -27L-25 -75C-19 -86 -13 -94 0 -94Z";
export const RiceBall = ({ label }: { label: string }) => (
  <Raised edge={10} shape={<path d={RICE} />}>
    <path d={RICE} fill="#fffdf6" stroke={INK} strokeWidth="5" strokeLinejoin="round" />
    <path d="M-22 -47H22V0H-22Z" fill="#1f3a2c" />
    <text x="0" y={label.length > 1 ? -17 : -11} textAnchor="middle" fontSize={label.length > 1 ? 21 : 35} fill="#fff" style={KANA}>
      {label}
    </text>
  </Raised>
);

export function Bottle({ drink = "#d3ecf2", label = "#3b6f86", text }: { drink?: string; label?: string; text?: string }) {
  const shape = <path d="M-9 -118H9V-100C9 -94 20 -90 20 -78V-8Q20 0 12 0H-12Q-20 0 -20 -8V-78C-20 -90 -9 -94 -9 -100Z" />;
  const body = (
    <>
      <g fill={drink}>{shape}</g>
      <rect x="-10" y="-120" width="20" height="13" rx="3" fill={label} />
      <rect x="-20" y="-66" width="40" height="36" fill={label} />
      <path d="M-13 -88V-74M-13 -24V-10" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity="0.8" />
      {text && (
        <text x="0" y="-37" textAnchor="middle" fontSize="29" fill="#fff" style={KANA}>
          {text}
        </text>
      )}
    </>
  );
  return text ? (
    <Raised edge={10} shape={shape}>
      {body}
    </Raised>
  ) : (
    body
  );
}

/** What somebody thinks. The first small circle is at 0,0, next to their head. */
export function Thought({ name, side = 1, children }: { name: string; side?: -1 | 1; children: ReactNode }) {
  const cloud = (
    <>
      <path d="M-120 60C-176 56 -182 -16 -132 -32C-140 -92 -66 -118 -30 -84C0 -124 84 -116 92 -66C150 -72 172 6 124 34C116 72 56 86 24 66C-8 92 -84 92 -120 60Z" transform={`translate(${side * 104} -164)`} />
      <circle cx={side * 34} cy="-56" r="19" />
      <circle cx={side * 6} cy="-14" r="11" />
    </>
  );
  return (
    <g data-part={name}>
      <g transform="translate(7 9)" fill="#0b1811" opacity="0.2">
        {cloud}
      </g>
      <g fill="#fffdf6" stroke={INK} strokeWidth="5">
        {cloud}
      </g>
      <g transform={`translate(${side * 100} -172)`}>{children}</g>
    </g>
  );
}

/** A sheet of coloured paper: its shadow falls on what is behind it, and its edge catches the light. */
export function Sheet({ d, fill, light = 0.35, lift = 12 }: { d: string; fill: string; light?: number; lift?: number }) {
  return (
    <g>
      <path d={d} transform={`translate(${lift * 0.6} ${-lift * 0.5})`} fill="#0b1811" opacity="0.14" />
      <path d={d} fill={fill} stroke={CUT} strokeOpacity={light} strokeWidth="4" />
    </g>
  );
}
