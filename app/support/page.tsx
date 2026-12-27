import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/LegalPage";

export const metadata: Metadata = { title: "Support · Lingua" };

const ISSUES_URL = "https://github.com/Micahscodingjourney/lingua/issues";

export default function SupportPage() {
  return (
    <LegalPage title="Support">
      <p>
        Something not working, or an idea for Lingua? <a href={ISSUES_URL}>Open an issue on GitHub</a>{" "}and we&apos;ll
        get back to you.
      </p>

      <h2>Common questions</h2>
      <p>
        <strong>My stroke keeps getting rejected.</strong> Start where the faded guide starts and follow its
        direction. After two misses a hint glows over the stroke.
      </p>
      <p>
        <strong>A video won&apos;t play in Lingua.</strong>{" "}Its owner may only allow it on YouTube itself. Videos that
        are private or limited by age don&apos;t work either. Ad blockers can stop YouTube&apos;s player, too.
      </p>
      <p>
        <strong>The subtitles of a video are wrong.</strong> Tap a word in the line, then <em>Wrong word? Fix the
        line</em>. If a lot is wrong, open the video on a computer, choose <em>I have the transcript</em>{" "}before you
        start, and paste YouTube&apos;s own.
      </p>
      <p>
        <strong>Lingua doesn&apos;t hear me.</strong> Allow the microphone for Lingua in your browser or phone
        settings. Speaking works in Chrome and Safari. Everywhere else you can pick the answer instead.
      </p>
      <p>
        <strong>How do I turn reminders on or off?</strong> In the iOS app, use the Daily reminder card on the
        dashboard. If iOS blocked notifications, turn them on in Settings › Notifications › Lingua.
      </p>
      <p>
        <strong>How do I delete my account?</strong> Dashboard › Account › Delete account. See the{" "}
        <Link href="/privacy">privacy policy</Link> for what gets deleted.
      </p>
    </LegalPage>
  );
}
