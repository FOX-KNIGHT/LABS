import Link from "@/components/link";
import { PublicShell } from "@/components/shell";
import { ContactLink, LegalPage, LegalSection } from "@/components/legal";

export const metadata = { title: "Terms of use" };

export default function TermsPage() {
  return (
    <PublicShell>
      <LegalPage title="Terms of use" intro="These are the rules for using AURIX, the IoT lab run by GDGoC ITER at ITER, S'O'A University. By signing in you agree to them. They are short on purpose.">
        <LegalSection title="Who this is for">
          <p>AURIX is for participants of the lab and the organisers who run it. You sign in with your own Google account and join with the event code the organisers give you. Organiser access is by invitation only.</p>
        </LegalSection>

        <LegalSection title="Looking after your account">
          <ul>
            <li>Use your own account. Do not let someone else use it, and do not use theirs.</li>
            <li>Do not share the event code or an organiser invite code outside the people it was meant for.</li>
            <li>Tell the organisers if you think someone else got into your account.</li>
          </ul>
        </LegalSection>

        <LegalSection title="How to behave in the app">
          <ul>
            <li>Be kind and clear in doubts, replies and team names. No harassment, and nothing unlawful or offensive.</li>
            <li>Submit only work and links that you or your team made, or that you are allowed to share.</li>
            <li>Do not try to break the app, overload it, or get around its limits.</li>
            <li>Do not put other people&apos;s private details, or your own, in doubts or notes. Other people can read them.</li>
          </ul>
          <p>The organisers can remove content, and can remove accounts that break these rules.</p>
        </LegalSection>

        <LegalSection title="Your work">
          <p>What you submit stays yours. By submitting it you let your team and the organisers see and use it to run and assess the event, and to show it, with credit to the team, as part of the event&apos;s reports and demo day.</p>
        </LegalSection>

        <LegalSection title="Guides, AI help and safety">
          <ul>
            <li>The guides and wiring plans are teaching material. Follow the lab&apos;s safety rules. Do not work on mains power. If you are not sure, ask a mentor first.</li>
            <li>AI answers can be wrong. Always check them against the part guide before wiring or uploading code.</li>
            <li>Hosts decide every score, review approval, and attendance mark. AI tools only draft suggestions for a person to check.</li>
          </ul>
        </LegalSection>

        <LegalSection title="Parts and kits">
          <p>The kits belong to the college. AURIX only keeps the record of what your team borrowed and returned. The lab desk&apos;s rules on looking after the kit, and what happens if parts are damaged or lost, apply as the organisers tell you.</p>
        </LegalSection>

        <LegalSection title="When the app is not available">
          <p>AURIX is run by students and is provided as it is. It may pause for a while, for example when it reaches a daily limit of the services it runs on, or for maintenance. Your saved work is kept. The club does not promise that it will always be available or that it will never make a mistake.</p>
        </LegalSection>

        <LegalSection title="Responsibility">
          <p>As far as the law allows, GDGoC ITER and the people who run AURIX are not responsible for indirect loss or damage that comes from using it. Nothing here limits any right you have by law.</p>
        </LegalSection>

        <LegalSection title="Leaving, and changes">
          <p>
            You can delete your account at any time from <Link href="/w/iot/account">Your account</Link>. What happens to your data is explained in the <Link href="/privacy">privacy notice</Link>. If these terms change, the date at the top changes and big changes are announced in the app. Questions? Write to <ContactLink />.
          </p>
        </LegalSection>
      </LegalPage>
    </PublicShell>
  );
}
