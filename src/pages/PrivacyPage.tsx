import LegalLayout, { LegalList, Section, linkClass } from './LegalLayout';

const REPO_URL = 'https://github.com/Zcross091/G-AI-Studio';

const toc = [
  { id: 'collect', label: 'Information we collect' },
  { id: 'use', label: 'How we use information' },
  { id: 'google', label: 'How information reaches Google' },
  { id: 'sharing', label: 'Sharing' },
  { id: 'retention', label: 'Retention and deletion' },
  { id: 'choices', label: 'Your choices and controls' },
  { id: 'local', label: 'Information stored on your device' },
  { id: 'changes', label: 'Changes to this policy' },
  { id: 'contact', label: 'Contact' },
];

export default function PrivacyPage() {
  return (
    <LegalLayout
      active="privacy"
      title="Privacy Policy"
      lede="This policy explains what G AI Studio collects, where it is stored, and which parts are sent to Google so features like Gemini responses and the Workspace drawer can work. We do not sell personal data, and the app contains no advertising or third-party analytics trackers."
      toc={toc}
    >
      <Section id="collect" index={1} title="Information we collect">
        <p>
          <strong className="font-semibold text-white">Account information.</strong> When you
          sign in with Google, Firebase Authentication verifies your identity. G AI Studio
          stores your user ID, email address, display name, and profile photo URL in its
          PostgreSQL database to recognize your account.
        </p>
        <p>
          <strong className="font-semibold text-white">Content you create.</strong> When you
          are signed in, G AI Studio saves the work you produce in the app:
        </p>
        <LegalList>
          <li>Prompt sessions, including titles, system instructions, and model settings.</li>
          <li>Prompt runs: messages you send, model replies, thought summaries, model used,
            and the items you attached as context.</li>
          <li>Images you generate, when you choose to save them to your history.</li>
          <li>Shortcut settings, prompt templates, pinned Workspace items, and Keep notes.</li>
        </LegalList>
        <p>
          <strong className="font-semibold text-white">Workspace access.</strong> If you open
          the Workspace drawer, G AI Studio requests Google permissions for services such as
          Drive, Gmail, Docs, Sheets, Slides, Calendar, Tasks, Forms, Chat, Meet, and
          Contacts. The access token is kept in memory for the session only. It lives in
          browser memory (never localStorage or sessionStorage) and is cleared when you sign
          out. Items you attach in the drawer are sent to Gemini as context for your prompt.
        </p>
        <p>
          <strong className="font-semibold text-white">Technical request data.</strong> Like
          any web service, our servers and Google&apos;s services process standard request data
          such as IP addresses and timestamps to deliver pages and API responses and to protect
          the service. The web app also loads fonts from Google Fonts, which sends your IP
          address to Google when fonts load.
        </p>
      </Section>

      <Section id="use" index={2} title="How we use information">
        <LegalList>
          <li>To run the workbench, image studio, shortcuts, and Workspace drawer.</li>
          <li>To save and sync your sessions, runs, images, and settings to your account.</li>
          <li>To send your prompts to Google Gemini and return its responses.</li>
          <li>To verify sign-in tokens and keep each account&apos;s data separate.</li>
          <li>To diagnose errors and secure the service.</li>
        </LegalList>
      </Section>

      <Section id="google" index={3} title="How information reaches Google">
        <p>
          G AI Studio is built on Google platform services, so parts of your activity reach
          Google by design:
        </p>
        <LegalList>
          <li>Prompts, attached Workspace context, and inline images go to the Gemini API.</li>
          <li>Sign-in is handled by Firebase Authentication.</li>
          <li>Templates, pins, and notes you save are stored in Cloud Firestore under your
            account.</li>
          <li>Workspace items are read and created through Google Workspace APIs using the
            permissions you granted.</li>
        </LegalList>
        <p>
          Google processes this data under its own terms and privacy policy. Avoid sending
          highly sensitive personal information in prompts unless you are comfortable with it
          being processed under those terms.
        </p>
      </Section>

      <Section id="sharing" index={4} title="Sharing">
        <p>
          We share information only with the providers needed to run the service, as described
          above. We do not sell personal data. We do not share your content with advertisers or
          data brokers.
        </p>
      </Section>

      <Section id="retention" index={5} title="Retention and deletion">
        <p>
          Saved sessions, runs, images, templates, pins, notes, and shortcut settings are kept
          in your account until you delete them. Deleting a session or an image in the app
          removes it from your history.
        </p>
        <p>
          To remove your account record entirely, contact us through the project repository
          and we will delete the account row and associated saved data.
        </p>
      </Section>

      <Section id="choices" index={6} title="Your choices and controls">
        <LegalList>
          <li>Use G AI Studio without signing in. Content stays on your device, except shortcut
            settings, which are cached locally as a fallback.</li>
          <li>Sign out at any time. Signing out clears the Workspace access token from memory.</li>
          <li>Revoke Workspace permissions in your Google Account settings.</li>
          <li>Delete sessions and images from within the app.</li>
        </LegalList>
      </Section>

      <Section id="local" index={7} title="Information stored on your device">
        <p>
          G AI Studio stores your shortcut profile in your browser&apos;s local storage as a
          fallback for when the server is unreachable. The web app&apos;s service worker caches
          the app shell and assets on your device so the app can load offline. Clearing site
          data in your browser removes both.
        </p>
      </Section>

      <Section id="changes" index={8} title="Changes to this policy">
        <p>
          We update this policy when data practices change. The current version always lives on
          this page with its last-updated date. See also our{' '}
          <a href="#/security" className={linkClass}>Security page</a> for how data is protected.
        </p>
      </Section>

      <Section id="contact" index={9} title="Contact">
        <p>
          Privacy questions and deletion requests can be raised at{' '}
          <a href={REPO_URL} target="_blank" rel="noreferrer" className={linkClass}>
            github.com/Zcross091/G-AI-Studio
          </a>
          .
        </p>
      </Section>
    </LegalLayout>
  );
}
