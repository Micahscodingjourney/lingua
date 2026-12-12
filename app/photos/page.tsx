import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Photos in Lingua · Lingua" };

const REMOVAL_URL =
  "https://github.com/Micahscodingjourney/lingua/issues/new?title=" + encodeURIComponent("Photo removal request / 写真の削除依頼");

/** Public page: where Lingua's real-world photos come from, how they are credited, and how to ask for removal. */
export default function PhotosPage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-12 text-ink">
      <Link href="/" className="text-sm text-ink-soft">
        lingua
      </Link>
      <h1 className="mt-6 font-display text-4xl">Photos in Lingua</h1>
      <div className="mt-8 space-y-5 leading-relaxed [&_a]:text-forest-700 [&_a]:underline [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-semibold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
        <p>
          Japan in the Wild uses real photos of menus, signs, station boards and packaging so learners can read Japanese as it
          appears in daily life. We crop and zoom into single words and add highlights.
        </p>

        <h2>Where the photos come from</h2>
        <ul>
          <li>Photos taken by the Lingua team.</li>
          <li>Photos shared by learners, who confirm they took them and agree to our photo terms. Location and camera data are removed.</li>
          <li>
            Wikimedia Commons photos under CC0, public domain, CC BY or CC BY-SA licences. We never use photos with
            non-commercial or no-derivatives licences.
          </li>
        </ul>

        <h2>Credits</h2>
        <p>
          Each photo shows its credit in the quiz: title, author, licence with a link, and the source page. Photos we crop or
          annotate are marked as changed. Cropped versions of CC BY-SA photos are shared under the same licence.
        </p>
        <p>
          Shop names and logos that appear in photos belong to their owners. Showing them does not mean they endorse Lingua.
        </p>

        <h2>Asking for a photo to be removed</h2>
        <p>
          If a photo shows you, your property or your work, or you believe it should not be here, tell us which photo and why
          and we will take it down while we look into it, usually within a few days.
        </p>
        <p>
          <a href={REMOVAL_URL}>Send a removal request</a> (English or Japanese).
        </p>
        <p lang="ja">
          写真に写っている方、または権利をお持ちの方で削除をご希望の場合は、該当する写真と理由をお知らせください。確認中は非公開にし、通常数日以内に対応します。
        </p>
      </div>
    </main>
  );
}
