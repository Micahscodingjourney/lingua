import { SCRIPTS } from "@/lib/lingua/watch/scenes/scripts";
import { sceneTiming } from "@/lib/lingua/watch/scenes";
import { Choreography } from "./choreography";
import { Acchan, CUT, DarumaPuppet, Icchan, INK, KANA, Raised } from "./puppets";
import { curtains, look, THEATRE, type Play } from "./Stage";
import { Bottle, RiceBall, Sheet, Thought } from "./things";

const GROUND = 780;
/** いっちゃん is the small one. */
const SMALL = 0.86;
const COUNTER = 622;
const SHELF = { a: 690, i: 396 };
const TILL = { a: 902, i: 690 };
/** Where a thing on a raised hand is, from the feet. */
const HAND = { x: 152, y: -286 };
const OVEN = { x: 1226, y: 424 };
const SALMON = { x: 374, y: 474 };
const WATER = { x: 796, y: 470 };

const inHand = (x: number, side: -1 | 1, size: number) => ({ x: x + side * HAND.x * size, y: GROUND + HAND.y * size, scale: size });

function direct(): Choreography {
  const plan = new Choreography(
    {
      ...THEATRE,
      room: {},
      glass: {},
      i: { x: -330, y: GROUND, scale: SMALL, look: 1 },
      a: { x: -130, y: GROUND, look: 1 },
      d: { x: 1432, y: 716, sleep: 1, tilt: 5 },
      hungry: { x: SHELF.i + 66, y: 560, scale: 0.01, show: 0 },
      worried: { x: TILL.i - 96, y: 560, scale: 0.01, show: 0 },
      rice: { ...SALMON },
      water: { ...WATER },
      iRice: { x: -HAND.x, y: HAND.y, show: 0 },
      iWater: { x: HAND.x, y: HAND.y, show: 0 },
      aWater: { x: HAND.x, y: HAND.y, show: 0 },
      oven: { show: 0 },
      steam: { show: 0 },
      zero: {},
      one: { show: 0 },
      all: { show: 0 },
      bag: { x: 1390, y: 700, scale: 0.5, show: 0 },
    },
    SCRIPTS.konbini,
    sceneTiming("konbini"),
  );
  const { start, end } = plan;

  curtains(plan, 1500);

  // The bell wakes the daruma.
  plan.move("glass", start("konbini-01", -900), 450, { x: -176, y: 82 });
  plan.walk("a", start("konbini-01", -500), 1900, SHELF.a).walk("i", start("konbini-01", -350), 1900, SHELF.i);
  plan.move("d", start("konbini-01", -850), 60, { sleep: 0 }).move("d", start("konbini-01", -850), 260, { tilt: 0 }, "back").jump("d", start("konbini-01", -850), 320, 34);
  plan.bow("d", start("konbini-01", 100), 700, 9).move("d", end("konbini-01"), 300, { look: -1 });
  plan.move("glass", end("konbini-01", 100), 600, { x: 0, y: 0 });
  look(plan, "room", end("konbini-01"), 1100, 640, 520, 1.2);

  // Hungry.
  for (const at of [-900, -620, -340]) plan.move("i", start("konbini-02", at), 90, { squash: 0.9 }).move("i", start("konbini-02", at + 90), 170, { squash: 1 }, "back");
  plan.move("i", start("konbini-02"), 240, { tilt: -5 }).pop("hungry", start("konbini-02", 700)).move("i", end("konbini-02"), 240, { tilt: 0 }).gone("hungry", end("konbini-02", 350));
  plan.move("a", start("konbini-03"), 240, { look: -1 }).move("a", start("konbini-03", 500), 280, { left: 0.8 }).move("a", end("konbini-03", 300), 300, { left: 0 });
  plan.jump("i", start("konbini-04"), 330, 40).move("i", start("konbini-04", 1300), 260, { left: 0.85 });
  const salmon = end("konbini-04", 150);
  plan.toss("rice", salmon, 520, inHand(SHELF.i, -1, SMALL), 70).swap("rice", "iRice", salmon + 520).squash("i", salmon + 520, 0.92);

  // Thirsty.
  plan.move("a", start("konbini-05"), 240, { look: 1 }).move("a", start("konbini-05", 300), 280, { right: 0.7 }).move("a", end("konbini-05", 200), 300, { right: 0 });
  plan.move("i", end("konbini-05"), 260, { right: 0.85 });
  const water = end("konbini-05", 250);
  plan.toss("water", water, 480, inHand(SHELF.i, 1, SMALL), 80).swap("water", "iWater", water + 480);
  plan.shake("i", start("konbini-06", -500), 12, 3.4, 60).move("i", start("konbini-06"), 200, { squash: 0.94 }).move("i", end("konbini-06"), 260, { squash: 1 });
  plan.move("a", start("konbini-06", -300), 240, { look: -1 });

  // To the till.
  const off = end("konbini-06", 250);
  look(plan, "room", off, 1300, 960, 520, 1.2);
  plan.move("a", off - 100, 200, { look: 1 }).walk("a", off, 950, TILL.a).walk("i", off + 80, 950, TILL.i);
  const down = start("konbini-07", -250);
  plan.move("rice", down - 1, 1, inHand(TILL.i, -1, SMALL), "linear").swap("iRice", "rice", down).toss("rice", down, 460, { x: 1054, y: COUNTER, scale: 1 }, 60);
  plan.move("water", down - 1, 1, inHand(TILL.i, 1, SMALL), "linear").swap("iWater", "water", down + 160).toss("water", down + 160, 420, { x: 1126, y: COUNTER, scale: 1 }, 50);
  plan.move("i", down + 500, 300, { left: 0, right: 0 }).bow("a", start("konbini-07", 200), 700, 8);

  // Beep. Beep.
  const beep = end("konbini-07", 350);
  plan.jump("rice", beep, 260, 34).swap("zero", "one", beep + 80).jump("water", beep + 500, 260, 34).swap("one", "all", beep + 580);
  plan.move("d", beep - 200, 200, { squash: 0.95 }).move("d", beep + 700, 200, { squash: 1 });
  plan.jump("i", start("konbini-09", 900), 340, 60).move("i", start("konbini-09", 1500), 200, { left: 0.9, right: 0.9 }).jump("i", start("konbini-09", 1700), 360, 70).move("i", end("konbini-09", 200), 300, { left: 0, right: 0 });
  // The daruma puts a bag on the counter, and takes it away again.
  const offer = start("konbini-10", 200);
  plan.move("bag", offer, 1, { show: 1 }).toss("bag", offer, 420, { x: 1234, y: COUNTER, scale: 1 }, 90).squash("bag", offer + 420, 0.94);
  plan.move("a", start("konbini-11"), 200, { tilt: -5 });
  plan.move("a", start("konbini-11", 260), 240, { tilt: 5 }).move("a", start("konbini-11", 520), 240, { tilt: -5 }).move("a", start("konbini-11", 780), 240, { tilt: 0 });
  plan.toss("bag", end("konbini-11", 150), 420, { x: 1390, y: 700, scale: 0.5 }, 90).move("bag", end("konbini-11", 570), 1, { show: 0 });

  // Shall I heat it up?
  plan.move("d", start("konbini-12"), 240, { tilt: -7 }).move("d", end("konbini-12", 200), 240, { tilt: 0 });
  plan.jump("i", start("konbini-13", -350), 340, 74).move("i", start("konbini-13", -100), 160, { left: 0.95, right: 0.95 }).pop("worried", start("konbini-13", 250));
  plan.move("i", start("konbini-13", -10), 10, { tilt: 0 }).shake("i", start("konbini-13", 100), 18, 4, 100);
  plan.move("a", start("konbini-13", 200), 220, { look: -1 });
  plan.gone("worried", start("konbini-14", 100)).jump("rice", start("konbini-14", 900), 420, 80).move("d", start("konbini-14"), 200, { tilt: 5 }).move("d", start("konbini-14", 200), 200, { tilt: -5 }).move("d", start("konbini-14", 400), 200, { tilt: 0 });
  const cook = end("konbini-14", 60);
  plan.toss("rice", cook, 480, { ...OVEN, scale: 0.62 }, 40).swap("rice", "oven", cook + 480);
  plan.move("i", start("konbini-15"), 300, { left: 0.2, right: 0.2, squash: 0.86 }).move("i", end("konbini-15"), 300, { squash: 1, left: 0 }).move("a", start("konbini-15", 500), 260, { look: 1 });

  // Ping.
  const ping = end("konbini-15", 500);
  plan.swap("oven", "rice", ping + 120).move("i", ping, 260, { left: 0.85, right: 0 });
  plan.toss("rice", ping + 160, 560, inHand(TILL.i, -1, SMALL), 60).swap("rice", "iRice", ping + 720).move("steam", ping + 720, 200, { show: 1 });
  plan.move("a", ping + 300, 260, { right: 0.85 }).toss("water", ping + 420, 460, inHand(TILL.a, 1, 1), 50).swap("water", "aWater", ping + 880);
  plan.bow("d", start("konbini-16"), 1100, 15);
  look(plan, "room", start("konbini-16", 200), 1200, 800, 450, 1);
  plan.move("i", start("konbini-16", 500), 200, { look: -1 }).move("a", start("konbini-16", 600), 200, { look: -1 });
  plan.move("glass", end("konbini-16", 420), 400, { x: -176, y: 82 }).walk("i", end("konbini-16", -250), 1900, -330).walk("a", end("konbini-16", -150), 2000, -160);
  return plan;
}

const GOODS = ["#e3c581", "#8cc39f", "#d98a6f", "#f2efe2", "#5d9a76", "#c8553d"];
const TEA = { drink: "#b9c777", label: "#5d9a76" };
const JUICE = { drink: "#f0b35c", label: "#c8553d" };
const MILK = { drink: "#fffdf6", label: "#8cb7c9" };
const at = (x: number, y: number, s = 1) => `translate(${x} ${y}) scale(${s})`;

function Shelf() {
  const box = <rect x="286" y="262" width="430" height="452" rx="10" />;
  return (
    <Raised shape={box}>
      <g fill="#f2ead4">{box}</g>
      <path d="M286 272Q286 262 296 262H706Q716 262 716 272V328H286Z" fill="#c8553d" />
      <text x="501" y="312" textAnchor="middle" fontSize="46" fill="#fff" style={KANA}>
        おにぎり
      </text>
      <rect x="302" y="340" width="398" height="360" fill="#35564a" />
      {["鮭", "梅", "ツナ"].map((name, n) => (
        <g key={name}>
          {n > 0 && (
            <g transform={at(374 + n * 127, 474)}>
              <RiceBall label={name} />
            </g>
          )}
          <rect x={374 + n * 127 - 48} y="480" width="96" height="36" rx="5" fill="#fffdf6" />
          <text x={374 + n * 127} y="508" textAnchor="middle" fontSize="26" fill={INK} style={KANA}>
            {name}
          </text>
        </g>
      ))}
      <path d="M302 474H700M302 604H700" stroke="#f2ead4" strokeWidth="9" />
      {[0, 1, 2, 3, 4, 5].map((n) => (
        <g key={n}>
          <rect x={312 + n * 65} y={542 - (n % 2) * 8} width="54" height={58 + (n % 2) * 8} rx="7" fill={GOODS[n]} />
          <rect x={320 + n * 65} y="562" width="38" height="16" rx="4" fill="#fffdf6" opacity="0.8" />
          <path d={`M${314 + n * 65} 630H${364 + n * 65}L${356 + n * 65} 696H${322 + n * 65}Z`} fill={GOODS[(n + 2) % 6]} />
          <path d={`M${311 + n * 65} 626H${367 + n * 65}`} stroke="#fffdf6" strokeWidth="8" strokeLinecap="round" />
        </g>
      ))}
    </Raised>
  );
}

function Fridge() {
  const box = <rect x="746" y="262" width="252" height="452" rx="10" />;
  const row = (y: number, bottles: { drink?: string; label?: string }[], from = 0) =>
    bottles.map((b, n) =>
      n < from ? null : (
        <g key={`${y} ${n}`} transform={at(796 + n * 38 + (n > 2 ? 10 : 0), y, 0.86)}>
          <Bottle {...b} />
        </g>
      ),
    );
  return (
    <Raised shape={box}>
      <g fill="#3b6f86">{box}</g>
      <text x="872" y="312" textAnchor="middle" fontSize="44" fill="#fff" style={KANA}>
        飲み物
      </text>
      <rect x="762" y="332" width="220" height="368" rx="4" fill="#e4f5f1" />
      {row(470, [{}, {}, {}, TEA, TEA], 1)}
      {row(586, [TEA, TEA, JUICE, JUICE, JUICE])}
      {row(696, [MILK, MILK, MILK, JUICE, TEA])}
      <path d="M762 474H982M762 590H982" stroke="#8cb7c9" strokeWidth="8" />
      <path d="M872 332V700" stroke="#3b6f86" strokeWidth="9" />
      <path d="M776 520L856 366M886 660L970 470" stroke="#fff" strokeWidth="16" strokeLinecap="round" opacity="0.5" />
      <path d="M858 500V560M886 500V560" stroke="#2b4a5e" strokeWidth="6" strokeLinecap="round" />
    </Raised>
  );
}

function Microwave() {
  const box = <rect x="1142" y="322" width="196" height="126" rx="14" />;
  const window = "M1158 338H1282V432H1158Z";
  return (
    <>
      <Raised edge={10} shape={<rect x="1118" y="448" width="244" height="16" rx="4" />}>
        <rect x="1118" y="448" width="244" height="16" rx="4" fill="#8a5a3a" />
      </Raised>
      <Raised edge={10} shape={box}>
        <g fill="#e9e2cc">{box}</g>
        <path d={window} fill="#24332d" />
        <g data-part="oven">
          <path d={window} fill="#ffd27a" />
          <circle cx="1220" cy="385" r="64" fill="#fff3cf" opacity="0.6" />
          <g transform={at(OVEN.x - 6, OVEN.y, 0.62)}>
            <RiceBall label="鮭" />
          </g>
        </g>
        <path d="M1170 420L1204 350" stroke="#fff" strokeWidth="7" strokeLinecap="round" opacity="0.28" />
        <circle cx="1310" cy="362" r="12" fill="#55605a" />
        <circle cx="1310" cy="394" r="8" fill="#c8553d" />
        <circle cx="1310" cy="418" r="8" fill="#5d9a76" />
      </Raised>
    </>
  );
}

const Price = ({ name, yen }: { name: string; yen: string }) => (
  <g data-part={name}>
    <text x="1244" y="552" textAnchor="middle" fontSize="50" fill="#b8f5c0" style={KANA}>
      {yen}
    </text>
  </g>
);

const NIGHT = "M36 262L212 304V716L36 806Z";

function Set() {
  return (
    <g data-part="room">
      <rect width="1600" height="730" fill="#f8efd9" />
      <path d="M-20 712H1640V960H-20Z" fill="#e6dabd" />
      <path d="M-20 742H1640M-20 786H1640M330 712L250 830M560 712L520 830M790 712V830M1020 712L1060 830" stroke="#d3c5a1" strokeWidth="4" />

      {/* The wall with the door, and the night outside. */}
      <path d="M-10 -10H240V712L-10 842Z" fill="#ecdfc0" />
      <path d={NIGHT} fill="#1f3a4c" />
      <circle cx="150" cy="372" r="26" fill="#fff3cf" />
      <path d="M36 560L84 556V500L132 508V590L176 584V540L212 544V716L36 806Z" fill="#14283a" />
      <path d="M98 530h10M98 556h10M56 600h12M146 612h12M190 570h10M186 610h12M60 660h12M112 640h12" stroke="#ffd27a" strokeWidth="11" />
      <g data-part="glass">
        <path d={NIGHT} fill="#cfe8e2" opacity="0.4" stroke="#8fa79a" strokeWidth="9" />
        <path d="M70 640L150 400M112 690L190 480" stroke="#fff" strokeWidth="12" strokeLinecap="round" opacity="0.5" />
      </g>
      <path d="M36 262L212 304V716M36 262V806" stroke="#6d8a7c" strokeWidth="13" fill="none" strokeLinejoin="round" />
      <path d="M20 838L232 734H322L128 838Z" fill="#8a5a3a" />

      {/* The shop's own colours. */}
      <rect x="-10" y="92" width="1620" height="102" fill="#2f6b4f" />
      <rect x="-10" y="194" width="1620" height="11" fill="#e3c581" />
      <rect x="-10" y="213" width="1620" height="7" fill="#c8553d" />
      <text x="800" y="174" textAnchor="middle" fontSize="74" letterSpacing="14" fill="#fffaf0" style={KANA}>
        カナマート
      </text>

      <Shelf />
      <Fridge />
      <Microwave />
      <Raised edge={10} shape={<rect x="1398" y="262" width="124" height="156" rx="6" />}>
        <rect x="1398" y="262" width="124" height="156" rx="6" fill="#fff3cf" />
        <path d="M1418 352C1418 312 1502 312 1502 352C1502 366 1418 366 1418 352Z" fill="#fffdf6" stroke={INK} strokeWidth="4" />
        <path d="M1446 330Q1460 316 1474 330M1460 322V338" stroke={INK} strokeWidth="4" strokeLinecap="round" fill="none" />
        <text x="1460" y="404" textAnchor="middle" fontSize="33" fill="#c8553d" style={KANA}>
          肉まん
        </text>
      </Raised>

      <DarumaPuppet hat="shop" />
      {/* The till. */}
      <Raised shape={<path d="M1012 622H1700V900H1030V654H1012Z" />}>
        <rect x="1030" y="650" width="670" height="300" fill="#5d9a76" />
        <path d="M1030 690H1700" stroke="#e3c581" strokeWidth="9" />
        <path d="M1030 708H1700" stroke="#c8553d" strokeWidth="6" />
        <rect x="1012" y="622" width="700" height="32" rx="6" fill="#d9b98a" />
        <path d="M1244 622V570" stroke="#55605a" strokeWidth="16" />
        <rect x="1160" y="494" width="168" height="80" rx="12" fill="#12301f" stroke="#55605a" strokeWidth="6" />
        <Price name="zero" yen="0円" />
        <Price name="one" yen="160円" />
        <Price name="all" yen="300円" />
      </Raised>

      <g data-part="bag">
        <Raised edge={10} shape={<path d="M-62 -128L-34 -128V-178Q-34 -192 -22 -192T-10 -178V-128H10V-178Q10 -192 22 -192T34 -178V-128H62V0H-62Z" />}>
          <path d="M-62 -128L-34 -128V-178Q-34 -192 -22 -192T-10 -178V-128H10V-178Q10 -192 22 -192T34 -178V-128H62V0H-62Z" fill="#fffdf6" />
          <rect x="-62" y="-92" width="124" height="12" fill="#2f6b4f" />
          <rect x="-62" y="-76" width="124" height="6" fill="#e3c581" />
          <text x="0" y="-26" textAnchor="middle" fontSize="40" fill="#2f6b4f" style={KANA}>
            カナ
          </text>
        </Raised>
      </g>

      <Icchan>
        <g data-part="iRice">
          <g data-part="steam">
            <path d="M-20 -108Q-34 -126 -20 -142T-20 -176M12 -110Q-2 -128 12 -144T12 -180" stroke="#fffdf6" strokeWidth="9" strokeLinecap="round" fill="none" />
          </g>
          <RiceBall label="鮭" />
        </g>
        <g data-part="iWater">
          <Bottle text="水" />
        </g>
      </Icchan>
      <Acchan>
        <g data-part="aWater">
          <Bottle text="水" />
        </g>
      </Acchan>
      <g data-part="rice">
        <RiceBall label="鮭" />
      </g>
      <g data-part="water">
        <Bottle text="水" />
      </g>

      <Thought name="hungry">
        <g transform={at(-4, 50, 1.15)}>
          <RiceBall label="鮭" />
        </g>
      </Thought>
      <Thought name="worried" side={-1}>
        <g transform="translate(6 0)">
          <rect x="-104" y="-50" width="188" height="112" rx="12" fill="#e9e2cc" stroke={INK} strokeWidth="5" />
          <rect x="-90" y="-38" width="124" height="88" rx="6" fill="#ffd27a" />
          <circle cx="60" cy="-16" r="9" fill="#55605a" />
          <circle cx="60" cy="12" r="7" fill="#c8553d" />
          <rect x="-62" y="-26" width="68" height="68" rx="16" fill="#c8553d" stroke={INK} strokeWidth="5" />
          <text x="-28" y="34" textAnchor="middle" fontSize="36" fill="#fff" style={KANA}>
            い
          </text>
          <circle cx="-42" cy="-12" r="3.5" fill="#fff" />
          <circle cx="-14" cy="-12" r="3.5" fill="#fff" />
          <path d="M18 -24Q28 -10 18 -6Q8 -10 18 -24Z" fill="#8cb7c9" />
        </g>
      </Thought>

      <Sheet d="M-40 816H1640V1000H-40Z" fill="#b99e6b" />
      <path d="M-40 838H1640" stroke={CUT} strokeOpacity="0.35" strokeWidth="5" />
    </g>
  );
}

export const konbini: Play = { plan: direct(), Set };
