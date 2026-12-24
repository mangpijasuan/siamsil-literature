import type { Metadata } from "next";
import Link from "next/link";
import InfoPage from "@/components/InfoPage";
import { COMPANY_EMAIL, COMPANY_NAME, POLICIES_UPDATED } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms of use",
  description: "The rules for using siamsil.org, Siamsil Literature and Church Hub, and what to expect from them.",
  alternates: { canonical: "/terms" },
};

// The owner approves the wording of this page.
export default function TermsPage() {
  const email = <a href={`mailto:${COMPANY_EMAIL}`}>{COMPANY_EMAIL}</a>;
  return (
    <InfoPage eyebrow="Terms" title="Terms of use" intro="The rules for using Siamsil, in plain language.">
      <section>
        <p>Last updated: {POLICIES_UPDATED}. These terms cover siamsil.org, including Siamsil Literature and Church Hub, run by {COMPANY_NAME} (“Siamsil”, “we”). By using the site you agree to them. If you do not agree, please do not use it.</p>
        <p>They do not cover our restaurant ordering system or website services.</p>
      </section>
      <section>
        <h2>Using the site</h2>
        <p>The tools available today are free and need no account. You may use them for personal, church, school and community purposes. Please do not:</p>
        <ul>
          <li>break the law or harm other people with the site</li>
          <li>try to get into private areas, or disrupt or overload the service</li>
          <li>copy large parts of the dictionary, Bible or other collections with automated tools without written permission</li>
          <li>present unreviewed or machine-made text as approved by Siamsil</li>
        </ul>
      </section>
      <section>
        <h2>Translations and language help</h2>
        <p>Dictionary entries, translations and chat answers can be wrong or incomplete. Labels show what has been reviewed. Do not rely on them alone for medical, legal, immigration, safety or other important decisions; ask a qualified translator.</p>
        <p>The citizenship lessons are study help, not legal advice. Check the official USCIS materials before your test.</p>
      </section>
      <section>
        <h2>Church Hub</h2>
        <p>Church Hub keeps records only in your browser. You are responsible for keeping backups, protecting your members’ information and checking that giving statements are correct and meet tax rules. We cannot restore lost records. Church Hub does not give tax or accounting advice.</p>
      </section>
      <section>
        <h2>Who owns what</h2>
        <ul>
          <li><strong>Language content, Bible versions and songs</strong> belong to their own rights holders. Being able to read something here does not give you permission to republish it. See <Link href="/resources">Resources</Link> for sources.</li>
          <li><strong>The Siamsil name and logos</strong> are ours. Please ask before using them.</li>
          <li><strong>The website’s source code</strong> is available under the MIT license on <a href="https://github.com/mangpijasuan/siamsil-literature">GitHub</a>. That license does not cover the content or logos.</li>
        </ul>
        <p>If you believe something here uses your work without permission, email {email} with a link to the page and what you own. We will review it promptly.</p>
      </section>
      <section>
        <h2>Feedback you send</h2>
        <p>When you suggest a translation, you keep any rights you have in it. You allow us to store it, review it and use it to improve Siamsil’s translations, without payment. We do not use it to train AI models. Send only what you have the right to share. Our <Link href="/privacy">privacy policy</Link> explains what is stored.</p>
      </section>
      <section>
        <h2>Changes to the service</h2>
        <p>We may add, change or stop features, and may block use that breaks these terms. Paid plans are not active. If they begin, you will see the price and terms before you pay.</p>
      </section>
      <section>
        <h2>No guarantees</h2>
        <p>The site is provided “as is”. We work to keep it accurate and available but cannot promise that it always will be. As far as the law allows, Siamsil is not responsible for losses that come from using the site, from relying on its content or from lost data. Nothing here limits rights that the law does not allow to be limited.</p>
      </section>
      <section>
        <h2>Changes and contact</h2>
        <p>If we change these terms, we will update this page and its date. Questions: {email}.</p>
      </section>
    </InfoPage>
  );
}
