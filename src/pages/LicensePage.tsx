import LegalLayout, { LegalList, Section } from './LegalLayout';

const MIT_TEXT = `MIT License

Copyright (c) 2026 Zcross091

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

const toc = [
  { id: 'summary', label: 'What the license allows' },
  { id: 'full-text', label: 'Full license text' },
  { id: 'third-party', label: 'Third-party components' },
];

export default function LicensePage() {
  return (
    <LegalLayout
      active="license"
      title="License"
      lede="G AI Studio is released under the MIT License. The short version is below, followed by the full license text exactly as it appears in the repository LICENSE file."
      toc={toc}
    >
      <Section id="summary" index={1} title="What the license allows">
        <p>You are free to:</p>
        <LegalList>
          <li>Use the software for personal or commercial purposes.</li>
          <li>Copy, modify, merge, publish, and distribute the software.</li>
          <li>Sublicense the software and sell copies of it.</li>
        </LegalList>
        <p>Two conditions apply:</p>
        <LegalList>
          <li>Include the copyright notice and license text in copies or substantial portions.</li>
          <li>
            There is no warranty. The authors are not liable for claims or damages arising
            from use of the software.
          </li>
        </LegalList>
      </Section>

      <Section id="full-text" index={2} title="Full license text">
        <pre className="overflow-x-auto rounded-lg border border-[#232834] bg-[#12151B] p-5 font-mono text-xs leading-6 text-[#CBD5E1]">
          {MIT_TEXT}
        </pre>
      </Section>

      <Section id="third-party" index={3} title="Third-party components">
        <p>
          G AI Studio builds on open-source libraries such as React, Vite, Firebase, and the
          Google GenAI SDK. Those components remain under their own licenses. Names such as
          Google, Gemini, Firebase, Gmail, and Google Workspace belong to their respective
          owners.
        </p>
      </Section>
    </LegalLayout>
  );
}
