import LegalLayout, { LegalList, Section, linkClass } from './LegalLayout';

const REPO_URL = 'https://github.com/Zcross091/G-AI-Studio';

const toc = [
  { id: 'ways', label: 'Ways to contribute' },
  { id: 'setup', label: 'Setting up locally' },
  { id: 'pull-requests', label: 'Before you open a pull request' },
  { id: 'bugs', label: 'Reporting bugs' },
  { id: 'features', label: 'Requesting features' },
  { id: 'conduct', label: 'Conduct' },
  { id: 'license', label: 'License for contributions' },
];

export default function ContributingPage() {
  return (
    <LegalLayout
      active="contributing"
      title="Contributing"
      lede="G AI Studio is open source, and contributions are welcome. This page covers how to run the project locally, what to include in a bug report, and what we look for in a pull request."
      toc={toc}
    >
      <Section id="ways" index={1} title="Ways to contribute">
        <LegalList>
          <li>Bug reports with steps to reproduce.</li>
          <li>Feature requests that explain the problem they solve.</li>
          <li>Code changes, documentation fixes, and design improvements.</li>
          <li>Testing desktop builds on macOS, Windows, and Linux.</li>
        </LegalList>
        <p>
          Everything starts from the repository at{' '}
          <a href={REPO_URL} target="_blank" rel="noreferrer" className={linkClass}>
            github.com/Zcross091/G-AI-Studio
          </a>
          .
        </p>
      </Section>

      <Section id="setup" index={2} title="Setting up locally">
        <p>
          G AI Studio uses Bun. Clone the repository, install dependencies, copy the example
          environment file, and set your own Gemini API key:
        </p>
        <pre className="overflow-x-auto rounded-lg border border-[#232834] bg-[#12151B] p-4 font-mono text-[13px] leading-6 text-[#CBD5E1]">
{`bun install
cp .env.example .env        # then set GEMINI_API_KEY in .env
bun run dev                 # web app + API server on http://localhost:3000`}
        </pre>
        <p>
          Useful scripts while developing:
        </p>
        <LegalList>
          <li>
            <code className="font-mono text-[13px] text-white">bun run lint</code> runs the
            TypeScript check (<code className="font-mono text-[13px] text-white">tsc --noEmit</code>).
          </li>
          <li>
            <code className="font-mono text-[13px] text-white">bun run build</code> builds the
            production web app.
          </li>
          <li>
            <code className="font-mono text-[13px] text-white">bun run dev:desktop</code> opens
            the Electron shell against the dev server, so keep{' '}
            <code className="font-mono text-[13px] text-white">bun run dev</code> running.
          </li>
          <li>
            <code className="font-mono text-[13px] text-white">bun run dist:win</code>,{' '}
            <code className="font-mono text-[13px] text-white">bun run dist:mac</code>, and{' '}
            <code className="font-mono text-[13px] text-white">bun run dist:linux</code> package
            desktop installers into the{' '}
            <code className="font-mono text-[13px] text-white">release/</code> folder.
          </li>
        </LegalList>
        <p>
          Never commit API keys, tokens, or <code className="font-mono text-[13px] text-white">.env</code>{' '}
          files. The <code className="font-mono text-[13px] text-white">.env.example</code> file is the
          only env file that belongs in git.
        </p>
      </Section>

      <Section id="pull-requests" index={3} title="Before you open a pull request">
        <LegalList>
          <li>Run <code className="font-mono text-[13px] text-white">bun run lint</code> and{' '}
            <code className="font-mono text-[13px] text-white">bun run build</code> and make sure
            both pass.</li>
          <li>Keep changes focused. One pull request should do one thing.</li>
          <li>Match the style of the surrounding code, including the existing dark theme tokens.</li>
          <li>Describe what changed and why, and note anything you could not test.</li>
          <li>
            If your change affects user-facing behavior, data handling, or security, say so
            explicitly in the pull request description.
          </li>
        </LegalList>
      </Section>

      <Section id="bugs" index={4} title="Reporting bugs">
        <p>A helpful bug report includes:</p>
        <LegalList>
          <li>Steps to reproduce, including the model or view you used.</li>
          <li>Expected behavior and what happened instead.</li>
          <li>Browser or operating system, and whether you used the web app, PWA, or desktop build.</li>
          <li>Relevant console or server error messages, with tokens and API keys removed.</li>
        </LegalList>
        <p>
          For security vulnerabilities, follow the process on our{' '}
          <a href="#/security" className={linkClass}>Security page</a> instead of opening a
          public issue.
        </p>
      </Section>

      <Section id="features" index={5} title="Requesting features">
        <p>
          Open an issue describing the problem you want to solve and how you would use the
          feature. Small, well-scoped requests are easier to accept than broad rewrites. If
          you plan to build it yourself, mention that in the issue so work does not duplicate.
        </p>
      </Section>

      <Section id="conduct" index={6} title="Conduct">
        <p>
          Be respectful and constructive in issues, pull requests, and reviews. Critique code
          and ideas, not people. Harassment, discrimination, and personal attacks are not
          welcome in project spaces, and maintainers may remove such content or participation.
        </p>
      </Section>

      <Section id="license" index={7} title="License for contributions">
        <p>
          By contributing, you agree that your contribution is released under the{' '}
          <a href="#/license" className={linkClass}>MIT License</a> that covers this project,
          unless you state otherwise in your pull request.
        </p>
      </Section>
    </LegalLayout>
  );
}
