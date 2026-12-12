import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Integrity checks between public/stroke-data (what TraceCard draws and
// scores) and supabase/seed.sql (what the server checks mistakesPerStroke
// against). A mismatch makes a character impossible to score correctly.

const root = path.resolve(import.meta.dirname, "../..");
const dataDir = path.join(root, "public/stroke-data");
const files = readdirSync(dataDir).filter((f) => /^[0-9a-f]+\.json$/.test(f));
const load = (f: string) => JSON.parse(readFileSync(path.join(dataDir, f), "utf8")) as { strokes: string[]; medians: number[][][] };

type SeedChar = { id: string; glyph: string; script: string; kind: string; strokeCount: number };
function seedCharacters(): SeedChar[] {
  const sql = readFileSync(path.join(root, "supabase/seed.sql"), "utf8");
  const out: SeedChar[] = [];
  const re = /insert into public\.characters \(([^)]*)\) values \((.*)\)\s*$/gm;
  for (const m of sql.matchAll(re)) {
    const cols = m[1].split(",");
    // Tokenise the values tuple: array[...] literals, quoted strings (with ''
    // escapes and an optional ::cast), null, numbers.
    const vals = [...m[2].matchAll(/array\[(?:'(?:[^']|'')*'|[^\]'])*\](?:::\w+\[\])?|'(?:[^']|'')*'(?:::\w+(?:\[\])?)?|null|-?\d+(?:\.\d+)?/g)].map((t) => t[0]);
    const get = (c: string) => vals[cols.indexOf(c)];
    const str = (v: string) => v.replace(/::\w+(\[\])?$/, "").slice(1, -1).replace(/''/g, "'");
    out.push({ id: str(get("id")), glyph: str(get("glyph")), script: str(get("script")), kind: str(get("kind")), strokeCount: Number(get("stroke_count")) });
  }
  return out;
}

describe("stroke data files", () => {
  it.each(files)("%s has one median per stroke, inside the 1024 box", (f) => {
    const d = load(f);
    expect(d.strokes.length).toBeGreaterThan(0);
    expect(d.medians.length).toBe(d.strokes.length);
    for (const m of d.medians) {
      expect(m.length).toBeGreaterThanOrEqual(2);
      for (const [x, y] of m) {
        expect(x).toBeGreaterThanOrEqual(-50);
        expect(x).toBeLessThanOrEqual(1074);
        expect(y).toBeGreaterThanOrEqual(-174); // Hanzi Writer's box runs y -124..900
        expect(y).toBeLessThanOrEqual(950);
      }
    }
  });
});

describe("seed vs stroke data", () => {
  const seed = seedCharacters();
  const byGlyph = new Map(seed.map((c) => [c.glyph, c]));

  it("parses the seeded characters", () => {
    expect(seed.length).toBeGreaterThan(100);
    expect(byGlyph.get("あ")?.strokeCount).toBe(3);
  });

  it("stroke counts in the seed match the stroke data", () => {
    const mismatches = files
      .map((f) => ({ glyph: String.fromCodePoint(parseInt(f, 16)), n: load(f).strokes.length }))
      .filter(({ glyph }) => byGlyph.has(glyph))
      .filter(({ glyph, n }) => byGlyph.get(glyph)!.strokeCount !== n)
      .map(({ glyph, n }) => `${glyph}: seed ${byGlyph.get(glyph)!.strokeCount}, data ${n}`);
    expect(mismatches).toEqual([]);
  });

  it("every seeded base hiragana and katakana has stroke data (M2/M3)", () => {
    const have = new Set(files.map((f) => String.fromCodePoint(parseInt(f, 16))));
    const missing = seed
      .filter((c) => (c.script === "hiragana" || c.script === "katakana") && c.kind === "base" && [...c.glyph].length === 1)
      .filter((c) => !have.has(c.glyph))
      .map((c) => c.glyph);
    expect(missing).toEqual([]);
  });
});
