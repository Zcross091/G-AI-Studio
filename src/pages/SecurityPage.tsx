import LegalLayout, { LegalList, Section, linkClass } from './LegalLayout';

const REPO_URL = 'https://github.com/Zcross091/G-AI-Studio';

const toc = [
  { id: 'accounts', label: 'How accounts are protected' },
  { id: 'access', label: 'How access is controlled' },
  { id: 'keys', label: 'API keys and tokens' },
  { id: 'workspace', label: 'Workspace actions' },
  { id: 'reporting', label: 'Reporting a vulnerability' },
  { id: 'scope', label: 'Scope and support' },
];

export default function SecurityPage() {
  return (
    <LegalLayout
      active="security"
      title="Security"
      lede="This page summarizes how G AI Studio protects accounts and data, and how to report a vulnerability you find. It describes the controls in the current codebase rather than a future roadmap."
      toc={toc}
    >
      <Section id="accounts" index={1} title="How accounts are protected">
        <p>
          Sign-in uses Google through Firebase Authentication, so passwords are verified by
          Google and never touch G AI Studio servers. The server verifies the Firebase ID token
          on every protected API request and rejects requests with a missing or invalid token.
        </p>
      </Section>

      <Section id="access" index={2} title="How access is controlled">
        <LegalList>
          <li>
            Database queries are scoped to the signed-in user. Sessions, runs, images, and
            shortcut profiles are read and written only for the verified account ID.
          </li>
          <li>
            Cloud Firestore rules default to deny. Templates, Workspace pins, and Keep notes
            are readable only by their owner, and only signed-in accounts with a verified email
            can reach them.
          </li>
          <li>
            Firestore rules also validate every document: field lists are restricted to known
            keys, text fields have size limits, and category and model fields accept only
            allowed values.
          </li>
        </LegalList>
      </Section>

      <Section id="keys" index={3} title="API keys and tokens">
        <LegalList>
          <li>
            The Gemini API key lives on the server in an environment variable. It is never
            bundled into the web or desktop app.
          </li>
          <li>
            Your Google Workspace access token is held in memory only, never written to
            localStorage or sessionStorage, and is cleared when you sign out.
          </li>
          <li>
            The Express server reads its Firebase Admin credentials from server-side
            configuration, separate from the public Firebase config used by the browser app.
          </li>
        </LegalList>
      </Section>

      <Section id="workspace" index={4} title="Workspace actions">
        <p>
          Read-only Workspace browsing needs no confirmation. Actions that change your
          Workspace data, such as creating a Gmail draft, a Google Doc, a task, or a Drive
          file, require an explicit confirmation step in the app before anything is sent.
        </p>
      </Section>

      <Section id="reporting" index={5} title="Reporting a vulnerability">
        <p>
          If you find a security issue, please report it privately through GitHub&apos;s
          private vulnerability reporting for this repository when it is available:
        </p>
        <p>
          <a href={`${REPO_URL}/security`} target="_blank" rel="noreferrer" className={linkClass}>
            github.com/Zcross091/G-AI-Studio/security
          </a>
        </p>
        <p>
          If private reporting is unavailable, open a regular issue describing the problem in
          general terms, without exploit details or other people&apos;s data, and mention that
          you would like to share details privately. Please do not publish proof-of-concept
          exploits or access anyone else&apos;s data while testing. We review reports as
          quickly as we can and will follow up on this repo.
        </p>
        <p>
          The same guidance lives in the repository&apos;s{' '}
          <code className="font-mono text-[13px] text-white">SECURITY.md</code> file for people
          working from the source.
        </p>
      </Section>

      <Section id="scope" index={6} title="Scope and support">
        <p>
          Security fixes land on the main branch of the repository first and ship in the next
          release. Fixes are not guaranteed for old versions or forks. Reports about Google
          services themselves (Firebase, Gemini, Workspace APIs) belong with Google; reports
          about how G AI Studio uses those services belong here.
        </p>
      </Section>
    </LegalLayout>
  );
}
