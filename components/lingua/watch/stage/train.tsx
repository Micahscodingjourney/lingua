import { SCRIPTS } from "@/lib/lingua/watch/scenes/scripts";
import { sceneTiming } from "@/lib/lingua/watch/scenes";
import { Choreography } from "./choreography";
import { Acchan, CUT, DarumaPuppet, Icchan, INK, KANA, Raised } from "./puppets";
import { curtains, THEATRE, type Play } from "./Stage";
import { Bird, Cloud, Sheet, Sun } from "./things";

/**
 * Three pictures: the platform, the carriage and the sea. The next picture
 * waits behind the one you see, which is pulled out sideways, the way a
 * kamishibai teller does it.
 */
const GROUND = 780;
const SMALL = 0.86;
const AWAY = -1720;
/** Where a carriage has to be for its door to stand in the middle. */
const STOPPED = -1000;
const DOOR = { x: 590, y: 336, w: 420, h: 378 };
const SEAT = { a: 404, i: 1196, y: 684 };
/** The top of いっちゃん's hands, from the feet. */
const LIFT = -258;

function direct(): Choreography {
  const plan = new Choreography(
    {
      ...THEATRE,
      platform: {},
      platformFront: {},
      inside: {},
      insideMiddle: { show: 0 },
      insideFront: { show: 0 },
      seasideFront: { show: 0 },
      sun: { x: 330, y: 250 },
      cloudA: { x: 980, y: 250 },
      cloudB: { x: 60, y: 200 },
      cloudC: { x: 1060, y: 250 },
      // First picture.
      train: { x: 1750 },
      trainL: {},
      trainR: { x: 210 },
      gateL: { x: -214 },
      gateR: { x: 424 },
      i: { x: 520, y: GROUND, scale: SMALL, look: 1 },
      a: { x: 830, y: GROUND, look: -1 },
      d: { x: 1330, y: GROUND, look: -1 },
      "i-stick": {},
      "a-stick": {},
      iTicket: { x: 156, y: -300, show: 0 },
      aTicket: { x: -156, y: -300, show: 0 },
      ticket: { show: 0 },
      // Second picture.
      hills2: {},
      near2: {},
      tunnel: { x: 760 },
      seaView: { show: 0 },
      fence: { show: 0 },
      arrival: { x: 900 },
      straps: { sway: 5 },
      strapsB: { sway: 5 },
      z0: { show: 0 },
      z1: { show: 0 },
      z2: { show: 0 },
      // Third picture.
      train3: { x: STOPPED },
      train3L: {},
      train3R: { x: 210 },
      gulls: { x: 1500, y: 300, drift: 26 },
      boat: { x: 700, y: 520, sway: 2.5, drift: 10 },
      wave0: { drift: 26 },
      wave1: { drift: 34 },
      wave2: { drift: 22 },
    },
    SCRIPTS.train,
    sceneTiming("train"),
  );
  const { start, end } = plan;

  curtains(plan, 1300);
  for (const [cloud, x] of [["cloudA", 1140], ["cloudB", 260], ["cloudC", 1240]] as const) plan.move(cloud, 0, plan.over, { x }, "linear");

  // ---------- the platform ----------

  plan.jump("i", start("train-01", -400), 340, 60).move("i", start("train-01", 200), 220, { left: 0.8, right: 0.8 }).jump("i", start("train-01", 500), 340, 60).move("i", end("train-01", 200), 260, { left: 0, right: 0 });
  plan.move("a", start("train-02"), 240, { tilt: -4 }).move("a", end("train-02"), 240, { tilt: 0 });

  const give = end("train-03", 150);
  plan.jump("i", start("train-03"), 320, 34).move("i", start("train-03", 900), 260, { right: 0.85 }).move("iTicket", start("train-03", 900), 1, { show: 1 }).pop("iTicket", start("train-03", 901));
  plan.move("a", give - 300, 300, { left: 0.85 }).move("ticket", give - 1, 1, { x: 520 + 156 * SMALL, y: GROUND - 300 * SMALL }, "linear").swap("iTicket", "ticket", give).toss("ticket", give, 420, { x: 830 - 156, y: GROUND - 300 }, 60).swap("ticket", "aTicket", give + 420);
  plan.move("i", give + 300, 260, { right: 0 });

  plan.bow("d", start("train-04", -200), 500, 10).move("a", start("train-04"), 260, { look: 1, left: 0 }).move("aTicket", start("train-04"), 1, { show: 0 });
  const rush = end("train-04", 300);
  plan.move("train", rush, 3300, { x: STOPPED }, "out");
  for (const who of ["i", "a", "d"]) plan.move(who, rush + 700, 260, { tilt: -7 }, "out").move(who, rush + 1500, 700, { tilt: 0 });
  plan.jump("i", start("train-05"), 340, 60).move("i", start("train-05", 300), 200, { left: 0.8, right: 0.8 }).move("i", end("train-05", 100), 260, { left: 0, right: 0 });
  plan.move("trainL", end("train-05", 250), 500, { x: -214 }).move("trainR", end("train-05", 250), 500, { x: 424 });

  // All aboard.
  const board = end("train-06", 250);
  plan.move("a", start("train-06"), 240, { look: -1 }).move("a", start("train-06", 900), 260, { right: 0.75 }).move("a", end("train-06"), 240, { right: 0 });
  plan.walk("i", board, 900, 700).walk("a", board + 60, 900, 890);
  for (const [who, scale] of [["i", 0.78], ["a", 0.9]] as const) plan.move(who, board + 960, 160, { y: 660, scale }, "out").move(who, board + 1120, 180, { y: 700 }, "in").move(`${who}-stick`, board + 960, 1, { show: 0 });
  const shut = end("train-06", 2000);
  plan.move("gateL", shut, 420, { x: 0 }, "in").move("gateR", shut, 420, { x: 210 }, "in").move("d", shut, 400, { y: 1200 }, "in");
  const pull = shut + 460;
  for (const who of ["i", "a"]) plan.move(who, pull - 30, 1, { show: 0 });
  for (const part of ["platform", "platformFront"]) plan.move(part, pull, 760, { x: AWAY }, "inOut").move(part, pull + 780, 1, { show: 0 });

  // ---------- the carriage ----------

  const seated = pull + 800;
  plan.move("insideMiddle", seated - 10, 1, { show: 1 }).move("insideFront", seated - 10, 1, { show: 1 });
  plan.move("a", seated, 1, { x: SEAT.a, y: 1160, scale: 1, look: 1, show: 1 }, "linear").move("a", seated + 20, 520, { y: SEAT.y }, "back").move("a-stick", seated, 1, { show: 1 });
  plan.move("i", seated, 1, { x: SEAT.i, y: 1160, scale: SMALL, look: -1, show: 1 }, "linear").move("i", seated + 160, 520, { y: SEAT.y }, "back").move("i-stick", seated, 1, { show: 1 });
  for (const part of ["inside", "insideMiddle", "insideFront"]) plan.move(part, pull, 1, { rumble: 3 });

  const dark = start("train-09", -2100);
  const sea = start("train-09", -500);
  plan.move("hills2", pull, dark + 500 - pull, { x: -1150 }, "linear").move("near2", pull, dark + 500 - pull, { x: -5600 }, "linear");
  plan.move("d", start("train-07", -500), 1, { x: 1432 }, "linear").move("d", start("train-07", -480), 480, { y: 560 }, "back").move("d", end("train-07", 300), 420, { y: 1200 }, "in");
  plan.move("i", start("train-07"), 260, { look: 1 }).move("i", end("train-07"), 260, { look: -1 });
  plan.move("a", start("train-08", 200), 260, { right: 0.7 }).move("a", end("train-08"), 300, { right: 0 }).move("a", end("train-08", 500), 200, { sleep: 1 }).move("a", end("train-08", 900), 160, { sleep: 0 });

  // Out of a tunnel, and there it is.
  plan.move("tunnel", dark, 520, { x: 0 }, "linear").move("hills2", dark + 520, 1, { show: 0 }).move("near2", dark + 520, 1, { show: 0 }).move("seaView", dark + 520, 1, { show: 1 }).move("fence", dark + 520, 1, { show: 1 });
  plan.move("tunnel", sea, 520, { x: -760 }, "linear").move("tunnel", sea + 540, 1, { show: 0 });
  plan.move("i", start("train-09", -300), 220, { look: -1 }).jump("i", start("train-09"), 360, 46).move("i", start("train-09", 200), 260, { left: 0.7 }).jump("i", start("train-09", 1200), 360, 46).move("i", end("train-09", 200), 300, { left: 0 });
  const arrive = start("train-10", -200);
  plan.move("seaView", sea, arrive - sea, { x: -240 }, "out").move("fence", sea, arrive - sea, { x: -2600 }, "out").move("arrival", arrive - 1500, 1500, { x: 0 }, "out");

  // Somebody can't stay awake.
  plan.move("a", start("train-09", 300), 260, { sleep: 1 }).move("a", start("train-09", 300), 900, { tilt: -7 });
  for (const [snore, zs] of [[end("train-09", 500), 1], [end("train-10", -200), 1], [end("train-11", 200), 0]] as const)
    for (let n = 0; n < 3 * zs; n++) {
      const at = snore + 250 + n * 260;
      plan.move(`z${n}`, at, 1, { x: SEAT.a + 90, y: 430, scale: 0.3, show: 1 }, "linear").move(`z${n}`, at + 2, 1300, { x: SEAT.a + 120 + n * 74, y: 400 - n * 66, scale: 0.7 + n * 0.3 }, "out").move(`z${n}`, at + 1310, 260, { show: 0 });
    }
  for (const part of ["inside", "insideMiddle", "insideFront"]) plan.move(part, arrive - 700, 700, { rumble: 0 });
  for (const part of ["straps", "strapsB"]) plan.move(part, arrive - 700, 2600, { sway: 0 });

  plan.jump("i", start("train-10"), 340, 40).move("i", start("train-10", 200), 240, { left: 0.7 }).move("i", start("train-10", 1300), 240, { left: 0 }).move("i", start("train-10", 1500), 260, { tilt: -8 }).move("i", end("train-10", 100), 200, { tilt: 0 });
  // Across to the other seat.
  const hop = start("train-11", -420);
  plan.move("i", hop, 420, { x: 668 }, "linear").move("i", hop, 200, { y: 520 }, "out").move("i", hop + 200, 220, { y: GROUND }, "in").squash("i", hop + 420, 0.86);
  plan.move("i", start("train-11", 60), 200, { left: 0.5 });
  for (let k = 0; k < 8; k++) plan.move("a", start("train-11", 150 + k * 150), 150, { tilt: k % 2 ? -7 : 6 });
  plan.move("i", end("train-11", 60), 220, { left: 0 });

  // Up we go.
  const lift = start("train-12", -1050);
  plan.move("i", lift, 300, { squash: 0.8 }).move("a-stick", lift + 300, 1, { show: 0 });
  plan.move("a", lift + 300, 420, { x: 668 }, "inOut").move("a", lift + 300, 420, { y: GROUND + LIFT - 40, tilt: 0 }, "out").move("a", lift + 720, 180, { y: GROUND + LIFT }, "in");
  plan.move("i", lift + 300, 300, { squash: 1, left: 1, right: 1 }, "back").squash("i", lift + 900, 0.8);
  for (let k = 0; k < 9; k++) plan.move("i", start("train-12", k * 260), 260, { tilt: k % 2 ? 4 : -4, x: 668 + (k % 2 ? 16 : -16) }).move("a", start("train-12", k * 260), 260, { tilt: k % 2 ? 6 : -9, x: 668 + (k % 2 ? 26 : -26) });
  plan.move("d", start("train-13", -500), 480, { y: 560 }, "back");
  const run = start("train-13", 700);
  plan.move("i", run, 120, { hop: 1, tilt: 6 }).move("i", run, end("train-13", 250) - run, { x: 1800 }, "in").move("a", run, 120, { tilt: 9 }).move("a", run, end("train-13", 250) - run, { x: 1812 }, "in");
  plan.move("d", end("train-13"), 300, { y: 1200 }, "in");

  // ---------- the sea ----------

  const next = end("train-13", 300);
  plan.move("insideMiddle", next - 5, 1, { show: 0 }).move("insideFront", next - 5, 1, { show: 0 });
  plan.move("inside", next, 620, { x: AWAY }, "inOut").move("inside", next + 640, 1, { show: 0 }).move("seasideFront", next + 640, 1, { show: 1 });
  const out = next + 620;
  const thud = end("train-13", 1700);
  plan.move("train3L", out - 60, 160, { x: -214 }).move("train3R", out - 60, 160, { x: 424 });
  plan.move("i", out, 1, { x: 740, y: 700, scale: 0.6, hop: 0, tilt: 0, left: 1, right: 1, show: 1 }, "linear").move("a", out, 1, { x: 860, y: 700, scale: 0.6, tilt: 0, look: 0 }, "linear");
  const fly = thud - out - 10;
  plan.move("i", out + 5, fly, { x: 560, scale: SMALL, tilt: -360 }, "linear").move("i", out + 5, fly * 0.45, { y: 420 }, "out").move("i", out + 5 + fly * 0.45, fly * 0.55, { y: GROUND }, "in");
  plan.move("a", out + 5, fly, { x: 980, scale: 1, tilt: 360 }, "linear").move("a", out + 5, fly * 0.45, { y: 380 }, "out").move("a", out + 5 + fly * 0.45, fly * 0.55, { y: GROUND }, "in");
  for (const who of ["i", "a"]) plan.move(who, thud, 1, { tilt: 0 }).move(`${who}-stick`, thud - 200, 1, { show: 1 }).squash(who, thud, 0.6);
  plan.move("i", thud, 300, { left: 0, right: 0 }).move("train3L", thud + 150, 400, { x: 0 }).move("train3R", thud + 150, 400, { x: 210 });
  plan.move("train3", thud + 700, 2100, { x: -4700 }, "in").move("train3", thud + 2810, 1, { show: 0 });
  for (let k = 0; k < 4; k++) plan.move("i", thud + 700 + k * 460, 230, { squash: 0.9 }).move("i", thud + 930 + k * 460, 230, { squash: 1 });
  plan.move("i", thud + 900, 300, { look: -1 }).move("i", start("train-14", -500), 300, { look: 1 });

  plan.move("a", start("train-14", -500), 100, { sleep: 0 }).move("a", start("train-14", -300), 160, { squash: 0.9 }).move("a", start("train-14", -140), 260, { squash: 1 }, "back");
  plan.move("a", start("train-14"), 260, { look: 1 }).jump("a", start("train-14", 200), 380, 54).move("a", start("train-14", 200), 260, { left: 0.85, right: 0.85 }).move("a", start("train-14", 1300), 260, { look: -1, left: 0.3, right: 0.75 });
  plan.move("i", start("train-15", -200), 200, { squash: 0.9 }).jump("i", start("train-15"), 320, 70).move("i", start("train-15", 50), 160, { left: 0.95, right: 0.95 });
  for (let k = 0; k < 8; k++) plan.move("i", start("train-15", 340 + k * 120), 120, { tilt: k % 2 ? 5 : -5 });
  plan.move("i", end("train-15", 100), 300, { tilt: 0, left: 0.1, right: 0.1 }).move("a", end("train-15", 100), 300, { left: 0, right: 0, cheeks: 1 });
  return plan;
}

// ---------- the train ----------

const CREAM = "#f6e7c3";
const GREEN = "#2f6b4f";
const RED = "#c8553d";

const Passenger = ({ kana, x, fill, ink = "#fff" }: { kana: string; x: number; fill: string; ink?: string }) => (
  <g transform={`translate(${x} 516)`}>
    <rect x="-46" y="-92" width="92" height="92" rx="22" fill={fill} stroke={INK} strokeWidth="5" />
    <text x="0" y="-14" textAnchor="middle" fontSize="54" fill={ink} style={KANA}>
      {kana}
    </text>
    <circle cx="-17" cy="-74" r="4.5" fill={ink} />
    <circle cx="17" cy="-74" r="4.5" fill={ink} />
  </g>
);

/** One half of the door, 210 wide. */
const Pane = ({ left }: { left: boolean }) => (
  <g>
    <rect width="210" height={DOOR.h} fill={CREAM} stroke="#b7a273" strokeWidth="6" />
    <rect y="222" width="210" height="12" fill={RED} />
    <rect y="234" width="210" height="150" fill={GREEN} />
    <rect x="34" y="34" width="142" height="160" rx="16" fill="#35564a" stroke="#fffaf0" strokeWidth="7" />
    <path d="M62 164L112 60" stroke="#fff" strokeWidth="10" strokeLinecap="round" opacity="0.35" />
    <path d={left ? "M196 214V300" : "M14 214V300"} stroke="#e3c581" strokeWidth="9" strokeLinecap="round" />
  </g>
);

/** A country train, longer than the stage. Its door slides into the wall. */
function Carriage({ name, windows }: { name: string; windows?: boolean }) {
  const body = "M0 400C0 318 40 276 130 276H3380V712H40Q0 712 0 672Z";
  return (
    <g data-part={name}>
      <path d="M90 288L130 252H3380V290Z" fill="#55605a" />
      <path d={body} fill={CREAM} stroke={CUT} strokeWidth="8" />
      <path d="M0 560H3380V712H40Q0 712 0 672Z" fill={GREEN} />
      <rect y="548" width="3380" height="14" fill={RED} />
      <path d="M28 420C34 350 64 324 120 324H206V500H28Z" fill="#35564a" stroke="#fffaf0" strokeWidth="8" />
      <circle cx="42" cy="614" r="26" fill="#fff3cf" stroke="#b8913a" strokeWidth="8" />
      {[300, 540, 780, 1090, 1330, 2070, 2310, 2620, 2860, 3100].map((x, n) => (
        <g key={x}>
          <rect x={x} y="352" width="200" height="164" rx="18" fill={n % 2 ? "#3d6354" : "#35564a"} stroke="#fffaf0" strokeWidth="8" />
          <path d={`M${x + 34} 486L${x + 90} 380M${x + 72} 490L${x + 122} 396`} stroke="#fff" strokeWidth="9" strokeLinecap="round" opacity="0.22" />
        </g>
      ))}
      {windows && (
        <>
          <Passenger kana="か" x={1190} fill="#3b5b7a" />
          <Passenger kana="き" x={1430} fill="#e3c581" ink={INK} />
          <Passenger kana="く" x={2400} fill="#8cc39f" ink={INK} />
        </>
      )}
      <rect x="2098" y="288" width="144" height="46" rx="6" fill="#12301f" />
      <text x="2170" y="324" textAnchor="middle" fontSize="34" fill="#ffc35c" style={KANA}>
        海行き
      </text>
      <svg x={DOOR.x - STOPPED} y={DOOR.y} width={DOOR.w} height={DOOR.h}>
        <rect width={DOOR.w} height={DOOR.h} fill="#ffe9b8" />
        <path d="M0 330H420V378H0Z" fill="#c39a5b" />
        <path d="M96 0V330M324 0V330" stroke="#c9b58a" strokeWidth="10" />
        <path d="M210 0V52" stroke="#8a5a3a" strokeWidth="7" />
        <circle cx="210" cy="78" r="24" fill="none" stroke="#8a5a3a" strokeWidth="9" />
        <g data-part={`${name}L`}>
          <Pane left />
        </g>
        <g data-part={`${name}R`}>
          <Pane left={false} />
        </g>
      </svg>
      <rect x={DOOR.x - STOPPED - 5} y={DOOR.y - 5} width={DOOR.w + 10} height={DOOR.h + 6} fill="none" stroke="#b7a273" strokeWidth="10" />
    </g>
  );
}

function Station({ name, kana, from, to }: { name: string; kana: string; from: string; to: string }) {
  const board = <rect x="-160" y="-196" width="320" height="196" rx="10" />;
  return (
    <Raised
      shape={
        <>
          {board}
          <path d="M-126 0V250M126 0V250" strokeWidth="26" />
        </>
      }
    >
      <path d="M-126 0V256M126 0V256" stroke="#55605a" strokeWidth="14" />
      <g fill="#fffdf6">{board}</g>
      <text x="0" y="-104" textAnchor="middle" fontSize="80" fill={INK} style={KANA}>
        {name}
      </text>
      <text x="0" y="-68" textAnchor="middle" fontSize="27" fill="#55605a" style={KANA}>
        {kana}
      </text>
      <rect x="-160" y="-52" width="320" height="42" fill={GREEN} />
      <path d="M-14 -31H14M4 -41L15 -31L4 -21" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <text x="-90" y="-21" textAnchor="middle" fontSize="28" fill="#fff" style={KANA}>
        {from}
      </text>
      <text x="90" y="-21" textAnchor="middle" fontSize="28" fill="#fff" style={KANA}>
        {to}
      </text>
    </Raised>
  );
}

const Ticket = () => (
  <Raised edge={10} shape={<path d="M-62 -34H62V34H-62Z" />}>
    <path d="M-62 -34H62V34H-62Z" fill="#f6dfa4" />
    <path d="M-62 -34H62V-24H-62ZM-62 24H62V34H-62Z" fill={RED} opacity="0.8" />
    <text x="0" y="14" textAnchor="middle" fontSize="37" fill={INK} style={KANA}>
      海行き
    </text>
  </Raised>
);

const Tree = ({ x, y, s = 1, fill = "#5d9a76" }: { x: number; y: number; s?: number; fill?: string }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <rect x="-9" y="-60" width="18" height="62" fill="#7a4e30" />
    <path d="M0 -230C52 -230 78 -176 70 -128C64 -84 36 -58 0 -58C-36 -58 -64 -84 -70 -128C-78 -176 -52 -230 0 -230Z" fill={fill} stroke={CUT} strokeOpacity="0.35" strokeWidth="4" />
  </g>
);

const House = ({ x, y, wall, roof }: { x: number; y: number; wall: string; roof: string }) => (
  <g transform={`translate(${x} ${y})`}>
    <rect x="-70" y="-90" width="140" height="92" fill={wall} />
    <path d="M-92 -84L-50 -140H50L92 -84Z" fill={roof} />
    <rect x="-44" y="-64" width="34" height="34" fill="#fff3cf" />
    <rect x="16" y="-64" width="32" height="66" fill="#8a5a3a" />
  </g>
);

// ---------- first picture ----------

const PlatformFront = () => (
  <>
    <Sheet d="M-40 816H1640V1000H-40Z" fill="#a89a76" />
    <path d="M-40 838H1640" stroke={CUT} strokeOpacity="0.35" strokeWidth="5" />
  </>
);

/** The edge of the platform and its yellow strip, which feet can feel. */
const Edge = () => (
  <>
    <path d="M-40 712H1640V960H-40Z" fill="#d9cfb2" />
    <path d="M-40 712H1640" stroke={CUT} strokeOpacity="0.6" strokeWidth="6" />
    <rect x="-40" y="726" width="1680" height="26" fill="#e7bb4a" />
    <path d="M-30 739H1640" stroke="#b8913a" strokeWidth="8" strokeDasharray="0 24" strokeLinecap="round" />
  </>
);

function Platform() {
  return (
    <>
      <rect width="1600" height="900" fill="#d3e7dc" />
      <Sun />
      <Cloud name="cloudA" s={0.8} />
      <Cloud name="cloudB" s={0.6} />
      <Sheet d="M-20 520C160 380 380 380 560 480C760 350 1000 360 1180 470C1340 390 1500 400 1620 450V900H-20Z" fill="#a4ccb4" />
      <Sheet d="M-20 610C200 530 460 540 700 600C960 540 1300 540 1620 600V900H-20Z" fill="#84b697" />
      {[60, 210, 350, 520, 700, 860, 1030, 1180, 1330, 1480, 1590].map((x, n) => (
        <Tree key={x} x={x} y={690 + (n % 3) * 6} s={0.9 + (n % 4) * 0.12} fill={n % 2 ? "#5d9a76" : "#4f8b68"} />
      ))}
      <path d="M-20 676H1620V730H-20Z" fill="#8f8468" />
      <path d="M-10 700H1620" stroke="#6d6450" strokeWidth="10" strokeDasharray="26 22" />
      <Carriage name="train" windows />
      <Edge />
      <g transform="translate(262 566)">
        <Station name="森の駅" kana="もりのえき" from="やま" to="うみ" />
      </g>
      <path d="M1130 60V128M1430 60V128" stroke="#55605a" strokeWidth="9" />
      <Raised edge={10} shape={<rect x="1090" y="126" width="380" height="92" rx="10" />}>
        <rect x="1090" y="126" width="380" height="92" rx="10" fill="#12301f" />
        <text x="1280" y="190" textAnchor="middle" fontSize="50" fill="#ffc35c" style={KANA}>
          海行き　9:00
        </text>
      </Raised>
    </>
  );
}

// ---------- second picture ----------

const VIEW = { x: 440, y: 176, w: 720, h: 372 };
const NEAR = Array.from({ length: 9 }, (_, n) => 200 + n * 680);

/** What goes by outside. */
function Outside() {
  return (
    <svg x={VIEW.x} y={VIEW.y} width={VIEW.w} height={VIEW.h}>
      <rect width={VIEW.w} height={VIEW.h} fill="#cfe5da" />
      <g data-part="hills2">
        <Sheet d="M-20 230C120 120 300 130 440 220C600 110 800 120 960 220C1100 130 1300 120 1460 210C1620 130 1800 140 2000 230V400H-20Z" fill="#a4ccb4" />
        <Sheet d="M-20 290C200 240 500 250 760 286C1000 244 1300 250 1560 288C1720 262 1860 262 2000 288V400H-20Z" fill="#84b697" />
      </g>
      <g data-part="near2">
        <rect x="-20" y="330" width="6600" height="60" fill="#6aa583" />
        {NEAR.map((x, n) => (
          <g key={x}>
            <Tree x={x} y={340} s={0.86} fill="#4f8b68" />
            {n % 3 === 1 ? <Tree x={x + 150} y={344} s={0.66} fill="#5d9a76" /> : <House x={x + 250} y={344} wall={n % 2 ? "#f3e6c8" : "#e8d2b0"} roof={n % 2 ? "#35564a" : "#a5523c"} />}
            <path d={`M${x + 470} 0V350`} stroke="#6d6a5d" strokeWidth="12" />
          </g>
        ))}
        <path d="M-20 60H6600M-20 88H6600" stroke="#6d6a5d" strokeWidth="4" />
      </g>
      <g data-part="seaView">
        <circle cx="560" cy="92" r="46" fill="#f6dfa4" />
        <path d="M-20 210H1000V400H-20Z" fill="#5fa3a3" />
        <path d="M-20 262H1000V400H-20Z" fill="#4b8f93" />
        <path d="M60 236H130M220 226H270M400 244H480M620 230H680M160 300H260M430 310H540M700 290H780" stroke="#d8efe9" strokeWidth="7" strokeLinecap="round" />
        <path d="M700 212C740 160 820 156 870 212Z" fill="#5d9a76" />
        <path d="M250 214L330 214L316 236H262ZM290 212V150L334 206Z" fill={CUT} />
        <Bird x={440} y={110} />
        <Bird x={360} y={70} />
      </g>
      <g data-part="fence">
        <path d={`M-20 330H3400M-20 360H3400${Array.from({ length: 24 }, (_, n) => `M${n * 140} 312V390`).join("")}`} stroke="#fffaf0" strokeWidth="12" />
      </g>
      <g data-part="arrival">
        <g transform="translate(540 268) scale(0.92)">
          <Station name="海の駅" kana="うみのえき" from="もり" to="しま" />
        </g>
      </g>
      <g data-part="tunnel">
        <rect x="-6" width="772" height="380" fill="#24332d" />
        <path d="M60 90H150M330 90H420M600 90H690" stroke="#ffd27a" strokeWidth="16" strokeLinecap="round" />
      </g>
    </svg>
  );
}

const Backrests = () => (
  <>
    {[214, 1386].map((x) => (
      <g key={x}>
        <Raised shape={<rect x={x - 66} y="452" width="132" height="350" rx="34" />}>
          <rect x={x - 66} y="452" width="132" height="350" rx="34" fill="#35704f" />
          <path d={`M${x - 66} 500V486Q${x - 66} 452 ${x - 32} 452H${x + 32}Q${x + 66} 452 ${x + 66} 486V500Z`} fill="#fffdf6" />
          <path d={`M${x - 58} 512h16M${x - 26} 512h16M${x + 6} 512h16M${x + 38} 512h16`} stroke="#fffdf6" strokeWidth="9" strokeLinecap="round" />
        </Raised>
      </g>
    ))}
  </>
);

const Cushions = () => (
  <>
    {[250, 1000].map((x) => (
      <Raised key={x} shape={<rect x={x} y="652" width="350" height="84" rx="26" />}>
        <rect x={x + 16} y="712" width="318" height="140" fill="#8a5a3a" />
        <rect x={x} y="652" width="350" height="84" rx="26" fill="#3f8560" />
        <path d={`M${x + 24} 676H${x + 326}`} stroke="#6fb08c" strokeWidth="7" strokeLinecap="round" />
      </Raised>
    ))}
    <Sheet d="M-40 816H1640V1000H-40Z" fill="#7a5638" />
    <path d="M-40 838H1640" stroke={CUT} strokeOpacity="0.3" strokeWidth="5" />
  </>
);

const Straps = ({ name, x }: { name: string; x: number }) => (
  <>
    {[0, 1, 2].map((n) => (
      <g key={n} transform={`translate(${x + n * 92} 120)`}>
        <g data-part={n === 1 ? name : undefined}>
          <path d="M0 0V62" stroke="#8a5a3a" strokeWidth="9" />
          <circle cx="0" cy="88" r="25" fill="none" stroke="#fffaf0" strokeWidth="13" />
          <circle cx="0" cy="88" r="25" fill="none" stroke="#c9b58a" strokeWidth="6" />
        </g>
      </g>
    ))}
  </>
);

function Inside() {
  const { x, y, w, h } = VIEW;
  return (
    <>
      <Outside />
      <path fillRule="evenodd" d={`M0 0H1600V900H0ZM${x} ${y}V${y + h}H${x + w}V${y}Z`} fill="#f3e6c8" />
      <path d="M0 600H1600V900H0Z" fill="#c9a26a" />
      <path d="M0 600H1600" stroke="#8a5a3a" strokeWidth="12" />
      <path d="M100 612V816M700 612V816M900 612V816M1500 612V816" stroke="#b18a53" strokeWidth="5" />
      <path d="M0 770H1600V900H0Z" fill="#a98757" />
      <rect x={x - 8} y={y - 8} width={w + 16} height={h + 16} rx="22" fill="none" stroke="#fffaf0" strokeWidth="26" />
      <rect x={x} y={y} width={w} height={h} rx="16" fill="none" stroke="#8a5a3a" strokeWidth="13" />
      <path d={`M800 ${y}V${y + h}`} stroke="#8a5a3a" strokeWidth="13" />
      <path d="M470 520L560 210M850 520L960 210" stroke="#fff" strokeWidth="16" strokeLinecap="round" opacity="0.16" />
      {/* Curtains, tied back. */}
      <path d="M440 166C500 190 500 330 456 392C474 440 470 520 462 556H424V166Z" fill="#c8553d" stroke={CUT} strokeOpacity="0.5" strokeWidth="4" />
      <path d="M1160 166C1100 190 1100 330 1144 392C1126 440 1130 520 1138 556H1176V166Z" fill="#c8553d" stroke={CUT} strokeOpacity="0.5" strokeWidth="4" />
      <path d="M426 392H468M1132 392H1174" stroke="#e3c581" strokeWidth="12" strokeLinecap="round" />
      {/* Everything you need at the sea. */}
      <path d="M96 236H372M1228 236H1504" stroke="#b8913a" strokeWidth="13" strokeLinecap="round" />
      <g transform="translate(214 172)">
        <circle r="50" fill="none" stroke="#fffaf0" strokeWidth="34" />
        <circle r="50" fill="none" stroke={RED} strokeWidth="28" strokeDasharray="39.3 39.3" />
        <circle r="50" fill="none" stroke="#fffdf6" strokeWidth="28" strokeDasharray="39.3 39.3" strokeDashoffset="39.3" />
      </g>
      <Raised edge={10} shape={<rect x="1262" y="150" width="190" height="80" rx="14" />}>
        <rect x="1262" y="150" width="190" height="80" rx="14" fill="#a5683f" />
        <path d="M1296 150V230M1418 150V230" stroke="#e3c581" strokeWidth="12" />
        <path d="M1332 150V134H1382V150" stroke="#7a4a2b" strokeWidth="10" fill="none" />
      </Raised>
      <path d="M0 120H1600" stroke="#c9b58a" strokeWidth="13" />
      <Straps name="straps" x={560} />
      <Straps name="strapsB" x={856} />
      {/* Mandarins, as on every train trip. */}
      <Raised edge={10} shape={<path d="M700 588H900V608H700Z" />}>
        <path d="M700 588H900V608H700Z" fill="#8a5a3a" />
        <path d="M786 606L800 700L814 606Z" fill="#7a4a2b" />
      </Raised>
      {[764, 806, 848].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="566" r="23" fill="#ea9a3e" stroke={CUT} strokeWidth="4" />
          <path d={`M${cx - 4} 546q5 -9 12 -7`} stroke="#2f6b4f" strokeWidth="6" strokeLinecap="round" fill="none" />
        </g>
      ))}
      <Backrests />
      <Cushions />
    </>
  );
}

// ---------- third picture ----------

const wave = (y: number, up: number, step: number) => {
  let d = `M-80 ${y}`;
  for (let x = -80; x < 1700; x += step) d += `q${step / 2} ${-up} ${step} 0`;
  return `${d}V900H-80Z`;
};

function Seaside() {
  return (
    <>
      <rect width="1600" height="900" fill="#d8ebe2" />
      <circle cx="1010" cy="270" r="126" fill="#fff3cf" opacity="0.5" />
      <circle cx="1010" cy="270" r="88" fill="#f6dfa4" />
      <Cloud name="cloudC" s={0.8} />
      <Sheet d="M-20 470C40 420 150 410 210 470H-20ZM470 476C540 392 690 388 770 476Z" fill="#84b697" lift={6} />
      <path d="M-20 468H1620V900H-20Z" fill="#6fb0ae" />
      <path d="M930 490H1090M950 512H1070M970 534H1050" stroke="#fff3cf" strokeWidth="9" strokeLinecap="round" opacity="0.8" />
      <g data-part="boat">
        <path d="M-52 0H52L36 28H-36Z" fill="#c8553d" stroke={CUT} strokeWidth="4" />
        <path d="M-2 -4V-92L46 -14ZM-10 -10V-70L-44 -14Z" fill={CUT} />
      </g>
      <g data-part="wave0">
        <Sheet d={wave(566, 22, 110)} fill="#589c9d" />
      </g>
      {/* A gate that stands in the water. */}
      <Raised shape={<path d="M1262 402H1298V680H1262ZM1402 402H1438V680H1402ZM1236 356Q1350 374 1464 356V390H1236ZM1254 428H1446V450H1254Z" />}>
        <path d="M1262 402H1298V680H1262ZM1402 402H1438V680H1402ZM1254 428H1446V450H1254Z" fill="#c8553d" />
        <path d="M1236 356Q1350 374 1464 356V390Q1350 406 1236 390Z" fill="#a5412c" />
        <path d="M1230 346Q1350 366 1470 346V360Q1350 380 1230 360Z" fill={INK} />
        <rect x="1334" y="392" width="32" height="42" fill="#e3c581" />
      </Raised>
      <g data-part="gulls">
        <Bird x={0} y={0} />
        <Bird x={-150} y={54} />
        <Bird x={-90} y={-74} />
      </g>
      <g data-part="wave1">
        <Sheet d={wave(622, 24, 140)} fill="#4b8f93" />
      </g>
      <g data-part="wave2">
        <Sheet d={wave(682, 20, 100)} fill="#3f8088" />
      </g>
      <Carriage name="train3" />
      <Edge />
      <g transform="translate(262 566)">
        <Station name="海の駅" kana="うみのえき" from="もり" to="しま" />
      </g>
    </>
  );
}

/** A picture on its card, cut off at the edges. */
const Card = ({ name, children }: { name: string; children: React.ReactNode }) => (
  <g data-part={name}>
    <rect x="1600" width="26" height="900" fill="#0b1811" opacity="0.25" />
    <svg width="1600" height="900">
      {children}
    </svg>
    <rect x="1590" width="16" height="900" fill={CUT} />
  </g>
);

const Z = ({ name }: { name: string }) => (
  <g data-part={name}>
    <text textAnchor="middle" fontSize="92" fill="#fffdf6" stroke={INK} strokeWidth="16" paintOrder="stroke" strokeLinejoin="round" style={{ fontFamily: "var(--font-dm-serif), serif" }}>
      z
    </text>
  </g>
);

function Set() {
  return (
    <>
      <svg width="1600" height="900">
        <Seaside />
        <PlatformFront />
      </svg>
      <Card name="inside">
        <Inside />
      </Card>
      <Card name="platform">
        <Platform />
        <PlatformFront />
      </Card>
      <DarumaPuppet hat="station" />
      <g data-part="insideMiddle">
        <Backrests />
      </g>
      <Icchan>
        <g data-part="iTicket">
          <Ticket />
        </g>
      </Icchan>
      <Acchan>
        <g data-part="aTicket">
          <Ticket />
        </g>
      </Acchan>
      <g data-part="ticket">
        <Ticket />
      </g>
      <g data-part="platformFront">
        <svg x={DOOR.x} y={DOOR.y} width={DOOR.w} height={DOOR.h}>
          <g data-part="gateL">
            <Pane left />
          </g>
          <g data-part="gateR">
            <Pane left={false} />
          </g>
        </svg>
        <svg width="1600" height="900">
          <PlatformFront />
        </svg>
      </g>
      <g data-part="insideFront">
        <Cushions />
      </g>
      <g data-part="seasideFront">
        <PlatformFront />
      </g>
      <Z name="z0" />
      <Z name="z1" />
      <Z name="z2" />
    </>
  );
}

export const train: Play = { plan: direct(), Set };
