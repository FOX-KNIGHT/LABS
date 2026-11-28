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
            <li>
              <strong>How many scans you used today.</strong> The scanner has a daily limit for each person.
            </li>
          </ul>
          <p>We use this only to run the event: to put you in a team, give you the right parts, answer your doubts, record attendance and assess the work. There is no advertising and no tracking of you across other sites.</p>
        </LegalSection>

        <LegalSection title="Photos you scan">
          <p>
            When you use the part scanner or the wiring photo check, your phone sends the photo to AURIX, and AURIX sends it on to Google&apos;s Gemini service, which says what part it sees. <strong>AURIX does not save the photo.</strong>
          </p>
          <p>
            Under the terms that apply to how AURIX uses Gemini, Google may use what is sent to improve its products, and people at Google may read it. So keep faces, ID cards, screens and other personal things out of the frame. Photograph the part on a plain surface.
          </p>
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
              <strong>Google (Gemini).</strong> Receives scanner photos, as described above.
            </li>
          </ul>
          <p>These services may process data in other countries as part of how they run. We do not sell your data.</p>
        </LegalSection>

        <LegalSection title="Cookies and storage on your device">
          <ul>
            <li>One sign-in cookie that keeps you signed in for up to 5 days. It is needed for the app to work.</li>
            <li>Your choices on this device: the light or dark theme, and how the scanner behaves.</li>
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
              <Link href="/w/iot/account">Your account</Link> in the app and choose Delete my account. Your profile, place in the team, attendance, viva mark and scan counts are removed, and your sign-in record is removed from Firebase. What you wrote in shared team items stays with the team under the name &ldquo;Former member&rdquo;. Lines that organisers wrote about you in their own log may keep your name until you ask the club to remove them.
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
