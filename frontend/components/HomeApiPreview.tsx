import Link from "next/link";

const REPO = "https://github.com/mangpijasuan/siamsil-literature";

/** The real request and response shape of POST /api/v1/translate (backend/routers/translate.py). Values in angle brackets are placeholders: this page never shows made-up Zomi. */
const REQUEST = `curl -X POST https://siamsil.org/api/v1/translate \\
  -H "Content-Type: application/json" \\
  -d '{"text": "water", "direction": "en-ctd"}'`;
const RESPONSE = `{
  "input": "water",
  "direction": "en-ctd",
  "mode": "retrieval",
  "note": "No neural translation model is enabled. Showing retrieved Siamsil data only.",
  "system": "<system name>",
  "system_version": "<version>",
  "language_release": "<release id>",
  "primary": {
    "source": "dictionary",
    "english": "water",
    "zomi": "<Zomi text>",
    "verified": false,
    "label": "Dictionary (unreviewed)"
  },
  "matches": [ "…" ]
}`;

export default function HomeApiPreview() {
  return (
    <section className="sl-section sl-api" id="api" aria-labelledby="sl-api-title">
      <div className="sl-api-copy">
        <p className="sl-kicker">For developers</p>
        <h2 id="sl-api-title">API-first, so Zomi works in your app.</h2>
        <p>Everything on this site is served by the same public JSON API: dictionary lookups, stored translations and Scripture search. Each result carries its source and review label, so your app can show the same honesty this site does.</p>
        <ul className="sl-api-points">
          <li>Plain HTTPS and JSON, with language codes such as <code>ctd</code> and directions <code>en-ctd</code> and <code>ctd-en</code>.</li>
          <li>Machine-made text is marked unreviewed in the response.</li>
          <li>Rate limits apply to the public API.</li>
        </ul>
        <p className="sl-api-links"><a className="sl-btn sl-btn-outline" href={REPO}>View the code on GitHub</a><Link className="sl-text-link" href="/resources">What the data is, and its sources →</Link></p>
      </div>
      <div className="sl-code" role="group" aria-label="Example request and response">
        <div className="sl-code-bar"><span className="sl-code-dot" aria-hidden="true" /><span className="sl-code-dot" aria-hidden="true" /><span className="sl-code-dot" aria-hidden="true" /><span className="sl-code-title">POST /api/v1/translate</span></div>
        <pre tabIndex={0} aria-label="Request"><code>{REQUEST}</code></pre>
        <div className="sl-code-split" aria-hidden="true">Response · 200</div>
        <pre tabIndex={0} aria-label="Response"><code>{RESPONSE}</code></pre>
      </div>
    </section>
  );
}
