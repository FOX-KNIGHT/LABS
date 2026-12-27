import Link from "@/components/link";
import { PublicShell } from "@/components/shell";
import { ContactLink, LegalPage, LegalSection } from "@/components/legal";
import { REPLY_WITHIN, RETENTION } from "@/content/legal";

export const metadata = { title: "Privacy notice" };

export default function PrivacyPage() {
  return (
    <PublicShell>
      <LegalPage title="Privacy notice" intro="AURIX is the hands-on IoT lab run by GDGoC ITER at ITER, S'O'A University. This page says what the app keeps about you, why, who can see it, and how to remove it.">
        <LegalSection title="Who is responsible">
          <p>
            GDGoC ITER (the Google Developer Group on Campus at ITER, S&apos;O&apos;A University, Bhubaneswar, India) runs AURIX and decides how your data is used. You can reach the club by writing to <ContactLink />.
          </p>
        </LegalSection>

        <LegalSection title="What AURIX keeps, and why">
          <ul>
            <li>
              <strong>Your Google sign-in.</strong> Your name, email address and profile photo. We use them to know who you are, to show your name to your team and the organisers, and to let you in.
            </li>
            <li>
              <strong>Your place in the event.</strong> Your registration number and branch if the organisers had them on their list, your team, and your weekly role in it.
            </li>
            <li>
              <strong>What you do in the app.</strong> The doubts and replies you write, the links and notes your team submits, the steps you tick on the build path, the parts your team borrows and returns, your attendance, and the marks the organisers record for you or your team.
            </li>
            <li>
              <strong>When you were last active.</strong> So the organisers can see who has not opened the app yet.
            </li>
          </ul>
          <p>We use this only to run the event: to put you in a team, give you the right parts, answer your doubts, record attendance and assess the work. There is no advertising and no tracking of you across other sites.</p>
        </LegalSection>

        <LegalSection title="Who can see it">
          <ul>
            <li>Your teammates see your name, your role and your team&apos;s work.</li>
            <li>The organisers (the lead hosts, mentors and lab volunteers the club has invited) see the list of participants, teams, attendance, doubts, submissions and the activity log. What each of them can open depends on their level.</li>
            <li>The organisers may share a report with ITER, S&apos;O&apos;A University, for example attendance and marks, for certificates and assessment.</li>
            <li>Other participants do not see your profile. A doubt that a mentor makes public is shown without asking you for anything else, so do not put private details in a doubt.</li>
          </ul>
        </LegalSection>

        <LegalSection title="Where it is kept, and who helps us run it">
          <ul>
            <li>
              <strong>Google (Firebase).</strong> Sign-in is Firebase Authentication, and the data is in Cloud Firestore, in Google&apos;s Mumbai region.
            </li>
            <li>
              <strong>Vercel.</strong> It hosts the website and the app&apos;s server, also in Mumbai. Like any web host, it logs technical details of each request, such as the time and the IP address, for security and fixing faults.
            </li>
            <li>
              <strong>Google Gemini (AI help).</strong> Text you type into optional AI help tools is processed by Google&apos;s Gemini service to produce replies. Depending on the plan used, Google may use submitted text to improve its products, so keep names, phone numbers, emails, registration numbers, Wi-Fi passwords, and keys out of prompts.
            </li>
            <li>
              <strong>Browser speech service (voice input).</strong> If you tap a microphone button on the website, your browser&apos;s speech service transcribes what you say into the text box and may send audio to that service to do so. Nothing is sent automatically until you review and submit it.
            </li>
          </ul>
          <p>These services may process data in other countries as part of how they run. We do not sell your data.</p>
        </LegalSection>

        <LegalSection title="Cookies and storage on your device">
          <ul>
            <li>One sign-in cookie that keeps you signed in for up to 5 days. It is needed for the app to work.</li>
            <li>If you tap &ldquo;Save for offline&rdquo;, the part guides are copied to your device so they open without a connection.</li>
          </ul>
          <p>There are no advertising or analytics cookies.</p>
        </LegalSection>

        <LegalSection title="How long we keep it">
          <p>We keep your data {RETENTION}. After that the organisers archive or delete the event&apos;s records.</p>
        </LegalSection>

        <LegalSection title="Your choices">
          <ul>
            <li>
              <strong>Delete your account.</strong> Open{" "}
              <Link href="/w/iot/account">Your account</Link> in the app and choose Delete my account. Your profile, place in the team, attendance and viva mark are removed, and your sign-in record is removed from Firebase. What you wrote in shared team items stays with the team under the name &ldquo;Former member&rdquo;. Lines that organisers wrote about you in their own log may keep your name until you ask the club to remove them.
            </li>
            <li>
              <strong>See, correct or remove anything else.</strong> Write to <ContactLink />. We reply as soon as we can, and within {REPLY_WITHIN}.
            </li>
            <li>
              <strong>Complain.</strong> If you are not happy with an answer, tell us and we will look again. You may also take it to the data protection authority where you live.
            </li>
          </ul>
        </LegalSection>

        <LegalSection title="Who AURIX is for">
          <p>AURIX is meant for university students and the people who teach them. It is not meant for young children.</p>
        </LegalSection>

        <LegalSection title="Changes">
          <p>
            If this notice changes, the date at the top changes too, and big changes are announced in the app. The <Link href="/terms">terms of use</Link> are on their own page.
          </p>
        </LegalSection>
      </LegalPage>
    </PublicShell>
  );
}
