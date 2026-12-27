import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";

export const metadata: Metadata = { title: "Privacy policy · Lingua" };

const ISSUES_URL = "https://github.com/Micahscodingjourney/lingua/issues";

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" updated="December 27, 2026">
      <p>
        Lingua helps you learn to read and write Japanese. This page explains what we store about you, why, and how
        to delete it. It covers the website and the iOS app.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Account details</strong>{" "}from Google or Apple when you sign in: your email address (or Apple&apos;s
          private relay address if you chose to hide it), your name if you shared it, and an account id.
        </li>
        <li>
          <strong>Learning progress</strong>: the characters and phrases you practice, your traced strokes and
          scores, review schedules, answers in quizzes, XP, streak and time zone. Your phone keeps a copy of your
          phrase cards, so a lost connection never costs you an answer.
        </li>
        <li>
          <strong>Films you watch in Lingua</strong>: which videos you opened and where you stopped, the words you
          met and said, transcripts you paste and subtitles you correct. Your device keeps a copy of these too.
        </li>
      </ul>
      <p>
        Daily reminder settings in the iOS app stay on your phone. We don&apos;t collect your location, contacts,
        photos, advertising identifier or device contents.
      </p>

      <h2>Speaking practice</h2>
      <p>
        Lingua listens when you tap the microphone, and stops when you finish the phrase. In a film, the microphone
        also opens by itself each time the film stops for you to say a word, and closes when you have said it. You
        can turn that off on the ticket and during the film. Your browser or phone turns your voice into text. To do
        that, Chrome sends the audio to Google and Apple devices may send it to Apple. Lingua never receives or
        stores the recording. We use the text to check your answer and don&apos;t keep it.
      </p>

      <h2>Watching videos</h2>
      <p>
        Lingua uses YouTube API Services to play videos in YouTube&apos;s own player. By watching one here you agree
        to <a href="https://www.youtube.com/t/terms">YouTube&apos;s Terms of Service</a>. As on YouTube itself, the
        player may show ads and use cookies or similar technology on your device, and Google handles that data under
        the <a href="https://policies.google.com/privacy">Google Privacy Policy</a>.
      </p>
      <p>
        To write subtitles, we send the video&apos;s public link to Google&apos;s Gemini, which listens to it. To
        explain the words, we send the lines, including ones you paste or correct, to Claude, made by Anthropic. We
        don&apos;t tell either of them who is watching. We keep what they answer, without your name on it, so the
        next person who opens the same video doesn&apos;t have to wait.
      </p>

      <h2>How we use it</h2>
      <p>
        Only to run Lingua: to sign you in, save your progress, schedule reviews and unlock lessons. We don&apos;t
        show ads, we don&apos;t track you across other apps or websites, and we don&apos;t sell or share your data
        for marketing.
      </p>

      <h2>Who processes it</h2>
      <ul>
        <li>Supabase stores your account and progress.</li>
        <li>Our web host serves the site and app.</li>
        <li>Google or Apple handle sign-in and speech recognition, under their own privacy policies.</li>
        <li>Google also plays YouTube videos and writes down what is said in them.</li>
        <li>Anthropic explains the words in subtitles.</li>
      </ul>

      <h2>Deleting your data</h2>
      <p>
        Open <strong>Dashboard › Account › Delete account</strong>. This permanently deletes your account and all
        learning progress right away. You can also ask us to delete it via the contact link below.
      </p>

      <h2>Children</h2>
      <p>Lingua isn&apos;t directed at children under 13, and we don&apos;t knowingly collect their data.</p>

      <h2>Contact</h2>
      <p>
        Questions or requests: <a href={ISSUES_URL}>open an issue on GitHub</a>. We&apos;ll update this page if
        anything changes and note the date above.
      </p>
    </LegalPage>
  );
}
