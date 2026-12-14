import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/LegalPage";

export const metadata: Metadata = { title: "Support · Lingua" };

const ISSUES_URL = "https://github.com/Micahscodingjourney/lingua/issues";

export default function SupportPage() {
  return (
    <LegalPage title="Support">
      <p>
        Something not working, or an idea for Lingua? <a href={ISSUES_URL}>Open an issue on GitHub</a> and we&apos;ll
        get back to you.
      </p>

      <h2>Common questions</h2>
      <p>
        <strong>My stroke keeps getting rejected.</strong> Start where the faded guide starts and follow its
        direction. After two misses a hint glows over the stroke.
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
