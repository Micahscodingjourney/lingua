import type { ReactNode } from "react";

const Icon = ({ children, size = 22, fill = "none" }: { children: ReactNode; size?: number; fill?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
    {children}
  </svg>
);
type P = { size?: number };

export const MicIcon = ({ size }: P) => (
  <Icon size={size}>
    <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" stroke="none" />
    <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M8.5 21h7" />
  </Icon>
);
export const MicOffIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M9 9.5V6a3 3 0 0 1 5.9-.8M15 10.5v.5a3 3 0 0 1-4.4 2.6M5.5 11.5a6.5 6.5 0 0 0 9.8 5.6M18.5 11.5a6.4 6.4 0 0 1-.6 2.7M12 18v3M8.5 21h7M4 4l16 16" />
  </Icon>
);
export const PlayIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M8 5.2v13.6a.6.6 0 0 0 .92.5l10.4-6.8a.6.6 0 0 0 0-1L8.92 4.7A.6.6 0 0 0 8 5.2Z" fill="currentColor" stroke="none" />
  </Icon>
);
export const PauseIcon = ({ size }: P) => (
  <Icon size={size}>
    <rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none" />
    <rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none" />
  </Icon>
);
export const AgainIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5L4 9M4 4.5V9h4.5" />
  </Icon>
);
export const HintIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M9.5 18h5M10.5 21h3M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3Z" />
  </Icon>
);
export const SettingsIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
    <circle cx="15" cy="7" r="2" />
    <circle cx="9" cy="17" r="2" />
  </Icon>
);
export const CloseIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Icon>
);
export const PencilIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M4.5 19.5l1-4.2L16.2 4.6a1.6 1.6 0 0 1 2.3 0l.9.9a1.6 1.6 0 0 1 0 2.3L8.7 18.5z M14.4 6.6l3 3" />
  </Icon>
);
export const PasteIcon = ({ size }: P) => (
  <Icon size={size}>
    <rect x="5" y="4.5" width="14" height="16" rx="2.5" />
    <path d="M9 4.5V4a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 4v.5a1.5 1.5 0 0 1-1.5 1.5h-3A1.5 1.5 0 0 1 9 4.5ZM9 11.5h6M9 15.5h4" />
  </Icon>
);
export const UpIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M12 20V4.5M5.5 11 12 4.5 18.5 11" />
  </Icon>
);
export const ScriptIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M5 6h14M5 12h14M5 18h8" />
  </Icon>
);
export const SpeakerIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" fill="currentColor" />
    <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
  </Icon>
);
export const EyeIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="2.6" />
  </Icon>
);
export const BubbleIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M20 11.5c0 3.9-3.6 7-8 7-1 0-2-.2-2.9-.5L4.5 20l1.3-3.6A6.4 6.4 0 0 1 4 11.5c0-3.9 3.6-7 8-7s8 3.1 8 7Z" />
    <path d="M8.8 11.5h.01M12 11.5h.01M15.2 11.5h.01" strokeWidth="2.6" />
  </Icon>
);
export const TicketIcon = ({ size }: P) => (
  <Icon size={size}>
    <path d="M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4V7ZM14.5 7.5v1.5M14.5 11.3v1.4M14.5 15v1.5" />
  </Icon>
);

/** A film reel. Spins while something is being prepared. */
export function ReelIcon({ size = 22, spin = false }: P & { spin?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className={`shrink-0 ${spin ? "animate-spin [animation-duration:2.4s]" : ""}`}>
      <circle cx="12" cy="12" r="9.2" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
      {[0, 72, 144, 216, 288].map((a) => (
        <circle key={a} cx={12 + 5.2 * Math.sin((a * Math.PI) / 180)} cy={12 - 5.2 * Math.cos((a * Math.PI) / 180)} r="1.9" />
      ))}
    </svg>
  );
}
