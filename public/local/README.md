# Local-only art

Everything in this folder except this README is git-ignored, so images you put
here stay on your machine and are never committed or pushed.

Mascot (components/lingua/Mascot.tsx):

1. Save your images as `mascot.png` (the body) and/or `mascot-held.png`
   (what it holds over its head). Transparent PNGs look best.
2. Add to `.env.local`:
   ```
   NEXT_PUBLIC_LOCAL_MASCOT=1
   NEXT_PUBLIC_LOCAL_MASCOT_HELD=1
   ```
3. Restart `npm run dev`.

Leave a flag out to keep the default art for that part.
