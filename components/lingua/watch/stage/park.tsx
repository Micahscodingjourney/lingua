import { SCRIPTS } from "@/lib/lingua/watch/scenes/scripts";
import { sceneTiming } from "@/lib/lingua/watch/scenes";
import { Choreography, type Ease } from "./choreography";
import { Acchan, CUT, Dog, Icchan, KANA, Raised } from "./puppets";
import { curtains, THEATRE, type Play } from "./Stage";
import { Bird, Cloud, Sheet, Sun } from "./things";

const GROUND = 780;
/** Where いっちゃん stands on あっちゃん's hands. */
const HANDS = GROUND - 292;
const HERE = { i: 1270, a: 1500, dog: 2056 };
const TREE = 2330;

const LEAVES = [
  { x: 2190, y: 470, delay: 0 },
  { x: 2270, y: 520, delay: 160 },
  { x: 2360, y: 500, delay: 60 },
  { x: 2440, y: 480, delay: 260 },
  { x: 2230, y: 440, delay: 380 },
  { x: 2400, y: 530, delay: 460 },
];

function direct(): Choreography {
  const plan = new Choreography(
    {
      ...THEATRE,
      far: {},
      hills: {},
      world: {},
      front: {},
      dusk: { show: 0 },
      sun: { x: 1210, y: 250 },
      cloudA: { x: 300, y: 230 },
      cloudB: { x: 960, y: 140 },
      cloudC: { x: 1500, y: 330 },
      cloudD: { x: 500, y: -120 },
      cloudE: { x: 1240, y: -60 },
      birds: { x: 1100, y: -640 },
      i: { x: 430, y: GROUND, scale: 0.86, look: 1 },
      a: { x: 790, y: GROUND, look: -1 },
      dog: { x: 2790, y: GROUND + 4, scale: 0.95 },
      "i-stick": {},
      crown: { x: TREE, y: GROUND },
      crownFront: { x: TREE, y: GROUND },
      ...Object.fromEntries(LEAVES.map((l, n) => [`leaf${n}`, { x: l.x, y: l.y, show: 0 }])),
    },
    SCRIPTS.park,
    sceneTiming("park"),
  );
  const { start, end } = plan;
  /** Near things move further than far ones when the view moves. */
  const view = (at: number, ms: number, to: { x?: number; y?: number }, ease: Ease = "inOut") => {
    for (const [layer, share] of [["far", 0.14], ["hills", 0.4], ["world", 1], ["front", 1.2]] as const)
      plan.move(layer, at, ms, { ...(to.x !== undefined ? { x: -to.x * share } : {}), ...(to.y !== undefined ? { y: to.y * share } : {}) }, ease);
  };

  curtains(plan, 1500);
  for (const [cloud, x] of [["cloudA", 520], ["cloudB", 1180], ["cloudC", 1700], ["cloudD", 760], ["cloudE", 1460]] as const) plan.move(cloud, 0, plan.over, { x }, "linear");

  // At home. いっちゃん can't wait.
  plan.jump("i", start("park-01", -380), 330, 60).move("i", start("park-01"), 300, { right: 0.7 }).jump("i", start("park-01", 900), 360, 46);
  plan.move("i", end("park-01", 100), 300, { right: 0 });
  plan.move("a", start("park-02"), 200, { squash: 0.93 }).move("a", start("park-02", 200), 240, { squash: 1 }, "back");
  plan.move("a", start("park-02", 1500), 260, { left: 0.8, right: 0.8 }).jump("a", start("park-02", 1500), 380, 34).move("a", end("park-02"), 260, { left: 0, right: 0, look: 1 });

  // Off they go.
  const off = end("park-02", 350);
  view(off, 2250, { x: 1000 });
  plan.walk("i", off, 2150, HERE.i).walk("a", off + 60, 2150, HERE.a);

  // A dog.
  plan.move("dog", start("park-03", -900), 120, { hop: 1 }).move("dog", start("park-03", -900), 1050, { x: HERE.dog }).move("dog", start("park-03", 50), 160, { hop: 0 });
  plan.jump("i", start("park-03", -420), 380, 64).move("i", start("park-03"), 240, { right: 0.55 }).move("i", end("park-03", 300), 300, { right: 0 });
  plan.move("dog", start("park-04"), 200, { left: 1, sleep: 1 }).jump("dog", start("park-04", 900), 380, 30).move("dog", end("park-04", 500), 200, { left: 0.4, sleep: 0 });
  plan.move("a", start("park-04", 500), 300, { cheeks: 1 }).move("a", end("park-04", 200), 300, { cheeks: 0 });

  // The usual.
  plan.move("a", start("park-05", 200), 240, { look: -1 }).move("i", start("park-05", 300), 220, { tilt: 7 }).move("i", end("park-05"), 220, { tilt: 0 });
  plan.move("a", start("park-06", -650), 300, { left: 1, right: 1, look: 0 });
  plan.move("i", start("park-06", -520), 520, { x: HERE.a }, "linear").move("i", start("park-06", -520), 260, { y: HANDS - 130, left: 0.6, right: 0.6 }, "out").move("i", start("park-06", -260), 260, { y: HANDS }, "in");
  plan.squash("a", start("park-06"), 0.86).squash("i", start("park-06"), 0.86);

  // Up, and down again.
  const first = end("park-06", 260);
  plan.move("a", first - 330, 260, { squash: 0.8 }, "out").move("i", first - 330, 260, { y: HANDS + 52 }, "out");
  plan.move("a", first - 40, 260, { squash: 1 }, "back").move("i", first - 40, 640, { y: 96, left: 0.85, right: 0.85 }, "out");
  view(first - 40, 640, { y: 250 }, "out");
  plan.move("i", first + 600, end("park-07") - first - 560, { y: 78 }, "inOut");
  const back = end("park-07", 60);
  plan.move("i", back, 580, { y: HANDS, tilt: 360 }, "in").move("i", back + 581, 1, { tilt: 0 });
  view(back, 580, { y: 0 }, "in");
  plan.squash("a", back + 580, 0.78).move("i", back + 580, 90, { y: HANDS + 50 }, "out").move("i", back + 670, 320, { y: HANDS }, "back");

  // Higher? Higher.
  plan.move("a", start("park-08"), 200, { tilt: 5 }).move("a", end("park-08", 100), 200, { tilt: 0 });
  plan.move("i", start("park-09"), 200, { left: 1, right: 1 }).move("i", start("park-09", 500), 160, { y: HANDS - 24 }).move("i", start("park-09", 660), 160, { y: HANDS }).move("i", start("park-09", 1100), 160, { y: HANDS - 24 }).move("i", start("park-09", 1260), 160, { y: HANDS });
  const second = end("park-10", 260);
  plan.move("a", start("park-10", 700), second - 60 - start("park-10", 700), { squash: 0.66 }, "inOut").move("i", start("park-10", 700), second - 60 - start("park-10", 700), { y: HANDS + 92 }, "inOut");
  plan.move("a", second - 60, 300, { squash: 1 }, "back").move("i", second - 60, 1250, { y: -470, left: 0.55, right: 0.55 }, "out").move("i", second - 60, 1250, { tilt: 720 }, "out").move("i", second + 1191, 1, { tilt: 0 });
  view(second - 60, 1300, { y: 940 }, "out");
  plan.move("birds", second, end("park-11", 700) - second, { x: 2350, y: -760 }, "linear");
  plan.move("i", start("park-11"), end("park-11", 300) - start("park-11"), { y: -500, tilt: 8, look: -1 }, "inOut");

  // Nobody comes down.
  view(end("park-11", 300), 1150, { y: 0 });
  plan.move("i", end("park-11", 1460), 1, { x: TREE - 26, y: -500, tilt: 0, look: 0 }, "linear").move("i-stick", end("park-11", 1460), 1, { show: 0 }, "linear");
  plan.move("a", end("park-11", 500), 400, { left: 0.6, right: 0.6 }).move("a", start("park-12", 100), 260, { look: 1 }).move("a", start("park-12", 800), 260, { look: -1 }).move("a", end("park-12"), 400, { left: 0, right: 0 });

  // There.
  const crash = start("park-13", -1200);
  plan.move("i", crash - 260, 330, { y: 452 }, "in").move("i", crash + 70, 420, { y: 430, tilt: -9 }, "back");
  for (const tree of ["crown", "crownFront"]) plan.shake(tree, crash + 40, 6, 2.2, 90);
  LEAVES.forEach((l, n) => {
    const at = crash + 100 + l.delay;
    plan.move(`leaf${n}`, at, 90, { show: 1 }).move(`leaf${n}`, at, 2300, { y: GROUND - 6 + (n % 3) * 8, x: l.x + (n % 2 ? 74 : -66), tilt: n % 2 ? 300 : -260 }, "out");
  });
  plan.move("a", crash + 250, 240, { look: 1 });
  plan.move("i", start("park-13", -150), 200, { left: 0.9, right: 0.9 }).move("i", start("park-13"), 110, { tilt: -15 });
  for (let k = 1; k < 13; k++) plan.move("i", start("park-13", k * 130), 130, { tilt: k % 2 ? 0 : -15 });
  plan.move("i", end("park-13", 100), 300, { tilt: -8, left: 0.5, right: 0.5 });

  // Even the dog.
  for (let k = 0; k < 5; k++) plan.move("a", start("park-14", k * 200), 100, { squash: 0.94 }).move("a", start("park-14", k * 200 + 100), 100, { squash: 1 });
  plan.move("dog", start("park-14", 700), 160, { right: 1, left: 1, sleep: 1 }).jump("dog", start("park-14", 900), 380, 46).jump("dog", start("park-14", 1500), 380, 46);

  // Evening, and home soon.
  plan.move("dusk", end("park-14", 100), 3200, { show: 1 }, "linear").move("sun", end("park-14", 100), 6500, { y: 420 }, "out");
  plan.move("dog", end("park-14", 600), 300, { right: 0 }).move("i", start("park-15", -500), 400, { left: 0.2, right: 0.2, tilt: 0, look: -1 });
  plan.move("a", start("park-16", 300), 300, { right: 0.75 }).move("a", end("park-16", 300), 300, { right: 0.2 }).jump("dog", end("park-16", 200), 380, 36);
  return plan;
}

const Tuft = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => <path d="M-22 0Q-20 -22 -30 -36Q-10 -24 -7 -4Q-5 -34 2 -48Q8 -28 8 -4Q14 -24 32 -32Q20 -16 22 0Z" transform={`translate(${x} ${y}) scale(${s})`} />;
const Flower = ({ x, y, c }: { x: number; y: number; c: string }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M0 0V-30" stroke="#1f4d3a" strokeWidth="5" />
    {[0, 72, 144, 216, 288].map((a) => (
      <circle key={a} cx="0" cy="-10" r="8" transform={`translate(0 -36) rotate(${a})`} fill={c} />
    ))}
    <circle cx="0" cy="-36" r="6" fill="#fff3cf" />
  </g>
);

const CROWN = [
  [0, -470, 150],
  [-150, -400, 122],
  [150, -410, 128],
  [-80, -560, 118],
  [90, -565, 116],
  [-210, -480, 84],
  [214, -490, 80],
] as const;
const CROWN_FRONT = [
  [-150, -330, 92],
  [-40, -300, 78],
  [80, -312, 88],
  [176, -350, 80],
] as const;
const circles = (list: readonly (readonly [number, number, number])[]) => list.map(([x, y, r]) => <circle key={`${x} ${y}`} cx={x} cy={y} r={r} />);

function Set() {
  return (
    <>
      <rect y="-10" width="1600" height="920" fill="#cbe2d8" />
      <g data-part="far">
        <Sun />
        <Cloud name="cloudA" s={0.8} />
        <Cloud name="cloudB" s={0.62} />
        <Cloud name="cloudC" s={0.9} />
        <Cloud name="cloudD" />
        <Cloud name="cloudE" s={0.76} />
      </g>
      <g data-part="hills">
        <Sheet d="M-60 640C120 470 300 480 470 570C640 420 860 400 1040 540C1240 430 1480 450 1640 560C1800 480 2000 500 2100 600V1900H-60Z" fill="#a4ccb4" />
        <Sheet d="M-60 730C140 600 420 610 640 690C860 590 1180 600 1400 700C1640 620 1900 640 2100 720V1900H-60Z" fill="#84b697" />
      </g>
      <g data-part="world">
        <g data-part="birds">
          <Bird x={0} y={0} />
          <Bird x={-120} y={54} />
          <Bird x={-90} y={-60} />
        </g>
        {/* The street at home. */}
        <Raised shape={<path d="M-80 700V420H250V700Z" />}>
          <path d="M-80 700V420H250V700Z" fill="#f3e6c8" />
          <rect x="70" y="520" width="104" height="180" rx="6" fill="#8a5a3a" />
          <path d="M122 520V700" stroke="#5a3420" strokeWidth="5" />
          <rect x="-50" y="500" width="84" height="84" rx="6" fill="#fff3cf" stroke="#8a5a3a" strokeWidth="9" />
          <path d="M-8 500V584M-50 542H34" stroke="#8a5a3a" strokeWidth="6" />
        </Raised>
        <Raised shape={<path d="M-130 440C-60 400 -20 330 60 290C150 330 220 400 310 440Z" />}>
          <path d="M-130 440C-60 400 -20 330 60 290C150 330 220 400 310 440Z" fill="#35564a" />
          <path d="M-96 430C-20 400 20 350 60 312C110 350 180 404 270 430" stroke="#5d8472" strokeWidth="7" fill="none" />
        </Raised>
        {/* A pole and its wires. No street in Japan is complete without them. */}
        <path d="M-80 250Q300 330 632 246M-80 288Q300 366 642 282" stroke="#55605a" strokeWidth="4" fill="none" />
        <Raised shape={<path d="M678 180H702V800H678Z" />}>
          <path d="M678 180H702V800H678Z" fill="#9a9584" />
          <path d="M620 246H760M632 282H748" stroke="#6d6a5d" strokeWidth="12" strokeLinecap="round" />
          <rect x="706" y="330" width="46" height="66" rx="8" fill="#6d6a5d" />
        </Raised>
        <Raised
          shape={
            <>
              <path d="M1010 520H1022V800H1010Z" />
              <path d="M900 440H1120L1164 492L1120 544H900Z" />
            </>
          }
        >
          <path d="M1010 520H1022V800H1010Z" fill="#8a5a3a" />
          <path d="M900 440H1120L1164 492L1120 544H900Z" fill="#2f6b4f" />
          <text x="1010" y="516" textAnchor="middle" fontSize="66" fill="#fff" style={KANA}>
            公園
          </text>
        </Raised>
        {/* The slide. */}
        <Raised
          shape={
            <>
              <path d="M1690 470H1770V800H1748V500H1712V800H1690Z" />
              <path d="M1756 482C1810 490 1830 640 1886 724C1906 754 1950 760 1986 760V790C1936 792 1886 780 1858 740C1806 660 1796 530 1756 520Z" />
            </>
          }
        >
          <path d="M1690 470H1770V800H1748V500H1712V800H1690Z" fill="#b8913a" />
          <path d="M1712 560H1748M1712 620H1748M1712 680H1748M1712 740H1748" stroke="#8d6d28" strokeWidth="10" />
          <path d="M1756 482C1810 490 1830 640 1886 724C1906 754 1950 760 1986 760V790C1936 792 1886 780 1858 740C1806 660 1796 530 1756 520Z" fill="#c8553d" />
        </Raised>
        {/* The tree. Its crown is in two parts, so somebody can get stuck between them. */}
        <Raised shape={<path d={`M${TREE - 48} 800C${TREE - 22} 700 ${TREE - 26} 600 ${TREE - 34} 420H${TREE + 34}C${TREE + 28} 600 ${TREE + 26} 700 ${TREE + 56} 800Z`} />}>
          <path d={`M${TREE - 48} 800C${TREE - 22} 700 ${TREE - 26} 600 ${TREE - 34} 420H${TREE + 34}C${TREE + 28} 600 ${TREE + 26} 700 ${TREE + 56} 800Z`} fill="#7a4e30" />
        </Raised>
        <g data-part="crown">
          <Raised shape={circles(CROWN)}>
            <g fill="#3f7d5c">{circles(CROWN)}</g>
            <g fill="#4f9170">
              <circle cx="-60" cy="-560" r="66" />
              <circle cx="110" cy="-560" r="52" />
              <circle cx="-190" cy="-440" r="52" />
            </g>
          </Raised>
        </g>
        <Sheet d="M-200 776C300 752 900 770 1400 762C1900 754 2400 770 2900 760V2000H-200Z" fill="#6aa583" />
        <Icchan />
        <g data-part="crownFront">
          <Raised shape={circles(CROWN_FRONT)}>
            <g fill="#2f6b4f">{circles(CROWN_FRONT)}</g>
            <g fill="#3f7d5c">
              <circle cx="-160" cy="-350" r="46" />
              <circle cx="90" cy="-334" r="42" />
            </g>
          </Raised>
        </g>
        <Acchan />
        <Dog />
        {LEAVES.map((l, n) => (
          <g key={n} data-part={`leaf${n}`}>
            <path d="M-23 0Q0 -23 25 0Q0 18 -23 0Z" fill={n % 2 ? "#8cc39f" : "#5fa57e"} stroke={CUT} strokeWidth="3" />
          </g>
        ))}
      </g>
      <g data-part="front">
        <Sheet d="M-200 832C300 812 900 830 1400 820C1900 812 2600 828 3300 820V2000H-200Z" fill="#2f6b4f" />
        <g fill="#2f6b4f">
          {[40, 330, 610, 880, 1250, 1490, 1760, 2030, 2330, 2600, 2790].map((x, n) => (
            <Tuft key={x} x={x} y={838} s={n % 2 ? 1 : 1.35} />
          ))}
        </g>
        <Flower x={190} y={846} c="#c8553d" />
        <Flower x={720} y={850} c="#e3c581" />
        <Flower x={1360} y={846} c="#fffaf0" />
        <Flower x={1640} y={850} c="#c8553d" />
        <Flower x={2180} y={848} c="#e3c581" />
        <Flower x={2480} y={850} c="#fffaf0" />
      </g>
      <g data-part="dusk" pointerEvents="none">
        <rect y="-10" width="1600" height="920" fill="#e0904f" opacity="0.26" />
      </g>
    </>
  );
}

export const park: Play = { plan: direct(), Set };
