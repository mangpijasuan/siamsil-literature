import type { Metadata } from "next";
import Link from "next/link";
import InfoPage from "@/components/InfoPage";
import { COMPANY_EMAIL, COMPANY_NAME, POLICIES_UPDATED } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "What siamsil.org keeps, what stays on your device, and how to ask for something to be removed.",
  alternates: { canonical: "/privacy" },
};

// Every statement here describes what the code does today. Change this page in the same pull request as any change to what is
// stored, logged or sent to another company. The owner approves the wording.
export default function PrivacyPage() {
  const email = <a href={`mailto:${COMPANY_EMAIL}`}>{COMPANY_EMAIL}</a>;
  return (
    <InfoPage eyebrow="Privacy" title="Privacy policy" intro="You can use Siamsil without an account. Most of what you save stays on your own device.">
      <section>
        <p>Last updated: {POLICIES_UPDATED}. This policy covers siamsil.org, including Siamsil Literature and Church Hub, run by {COMPANY_NAME} (“Siamsil”, “we”). It does not cover our restaurant ordering system or other websites we link to.</p>
      </section>
      <section>
        <h2>In short</h2>
        <ul>
          <li>There are no public accounts, advertisements or visitor-tracking tools on this site.</li>
          <li>We do not sell personal information.</li>
          <li>Saved words, notes and church records are kept in your browser, not on our servers.</li>
          <li>We keep what you choose to send us: translation feedback and email.</li>
        </ul>
      </section>
      <section>
        <h2>What stays on your device</h2>
        <p>Your browser stores these so the site can remember them. We do not receive a copy.</p>
        <ul>
          <li>Saved words and translations, and recent searches</li>
          <li>Bible bookmarks, notes, highlights and recently read chapters</li>
          <li>Learning progress, appearance and reading settings</li>
          <li>Pages saved for reading offline</li>
        </ul>
        <p>You can download or clear your saved items in your <Link href="/workspace">Workspace</Link>. Clearing this site’s data in your browser removes everything.</p>
      </section>
      <section>
        <h2>Church Hub records</h2>
        <p>Member, household, event and giving records entered in <a href="/church-manager/index.html">Church Hub</a> are saved only in the browser where they are entered. They are not sent to Siamsil, so we cannot see or recover them.</p>
        <p>The records and the backup files you download are not encrypted. Anyone who can use that browser or open those files can read them. Use a device your church controls, lock it, and store backups safely. Your church is responsible for its members’ information.</p>
      </section>
      <section>
        <h2>What you search, translate or ask</h2>
        <p>Your text is sent to our server to find an answer. We do not save it in our database, and our application’s own activity log leaves it out. That log records the type of request, the time, the result and how long it took.</p>
        <p>Some searches appear in the page address, so they can also appear in your browser history and in any link you share.</p>
        <p>Your text is not sent to an outside AI company.</p>
      </section>
      <section>
        <h2>Translation feedback</h2>
        <p>If you mark an experimental translation as good or suggest an edit, we store the original text, the translation, your suggestion, the direction, the translation system used and the time. We do not store your name, internet address or device with it.</p>
        <p>We use feedback to review translations. It is not published or used to train AI models. Please leave personal information out of it. Feedback has no automatic deletion date; we keep it until we no longer need it for review.</p>
      </section>
      <section>
        <h2>Internet addresses and email</h2>
        <p>Every website receives its visitors’ internet (IP) addresses. We use them to deliver pages and to limit how many requests one visitor can make. Our hosting systems may also keep technical records for security and to fix problems.</p>
        <p>If you email us, we receive your address and message, and use them to reply and to provide any service you ask for.</p>
      </section>
      <section>
        <h2>Who else is involved</h2>
        <p>The companies that host our servers and deliver our email handle information for us so the site can work. We may also share information when the law requires it, or to protect people or the service. Links to other sites, such as ZomiGPT and GitHub, follow those sites’ own policies.</p>
      </section>
      <section>
        <h2>Your choices</h2>
        <p>Write to {email} to ask what we hold about you, or to correct or delete it. Because feedback is stored without your name, please include the text you sent so we can find it. You may have further rights under the law where you live.</p>
      </section>
      <section>
        <h2>Children</h2>
        <p>The language and Bible tools are for all ages and do not ask for a name or contact details. If you think a child has sent us personal information, tell us and we will delete it.</p>
      </section>
      <section>
        <h2>Changes and contact</h2>
        <p>If we change what we collect, for example when accounts become available, we will update this page and its date first. Questions: {email}. See also our <Link href="/terms">terms of use</Link>.</p>
      </section>
    </InfoPage>
  );
}
