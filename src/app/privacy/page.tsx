import type { Metadata } from "next";

// Public page: the Play Store listing and the apps link here. Keep it true: change it when we collect or share something new.
export const metadata: Metadata = {
  title: "Privacy Policy | WeAISchool Tec",
  description: "What data WeAISchool Tec school apps and websites keep, why, who can see it, and how to have it deleted.",
};

const EMAIL = "yashvar12356@gmail.com";
const UPDATED = "24 December 2026";

const COLLECT: [string, string][] = [
  ["Student", "Name, date of birth, gender, photo, class, admission and roll number, contact details and address. If the school enters them: blood group, medical notes, religion, category, Aadhaar number, APAAR ID, PEN and uploaded documents."],
  ["School record", "Attendance, homework, teachers' notes, exam and test marks, report cards, leave requests, complaints, fees and receipts, transport stop."],
  ["Parent or guardian", "Name, mobile number, email, address and relation to the student. If the school enters them: occupation, income, qualification, Aadhaar and PAN."],
  ["Teacher and staff", "Name, contact details, date of birth, photo, job details, attendance, leave and salary. If the school enters them: Aadhaar, PAN, PF and UAN numbers."],
  ["Admission form", "The details a parent types in a school's online admission form."],
  ["Device and sign-in", "Login ID, a protected (hashed) form of the password, device type, IP address, sign-in times and a notification token, so we can keep accounts safe and send notifications."],
  ["App crash report", "If the app breaks: the error, where in the app it happened, the school, the Android version and the app version. No name or login. Removed 30 days after that error last happened."],
];

const SHARE: [string, string][] = [
  ["Supabase, Render, Vercel, Upstash", "Run our database, server, websites and sign-in sessions."],
  ["Google Firebase and Expo", "Deliver app notifications and app updates."],
  ["Resend", "Sends emails such as sign-in codes."],
  ["MSG91", "Sends SMS or WhatsApp messages, only if the school turns this on."],
  ["Razorpay", "Takes online fee payments, only if the school turns this on. Card and UPI details are typed on Razorpay's page and never reach us."],
  ["Anthropic (Claude)", "Writes drafts such as question papers and notices for teachers, only if the school turns this on. It gets the class, subject, chapter names and the text a teacher types. We never send it student records."],
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="text-xl font-semibold text-slate-900">{title}</h2>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

function Rows({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="divide-y divide-slate-200 border-y border-slate-200">
      {rows.map(([name, text]) => (
        <div key={name} className="py-3 sm:grid sm:grid-cols-3 sm:gap-4">
          <dt className="font-medium text-slate-900">{name}</dt>
          <dd className="mt-1 sm:col-span-2 sm:mt-0">{text}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function PrivacyPage() {
  const mail = <a className="font-medium text-indigo-700 underline break-all" href={`mailto:${EMAIL}`}>{EMAIL}</a>;
  return (
    <main className="min-h-screen bg-white px-5 py-12 text-base leading-7 text-slate-700">
      <article className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-bold text-slate-900">Privacy Policy</h1>
        <p className="mt-2 text-sm text-slate-500">WeAISchool Tec · Last updated {UPDATED}</p>

        <p className="mt-6">
          WeAISchool Tec makes the mobile apps and websites that schools use to run their daily work. This policy covers
          the apps we publish for schools, our school websites and the online admission form.
        </p>
        <p className="mt-3">
          The school decides what information it keeps and why. We store and process that information for the school, on
          its instructions.
        </p>

        <Section title="What we keep">
          <Rows rows={COLLECT} />
          <p>
            Most of this is entered by the school. Parents and staff add some of it themselves, such as leave requests,
            complaints and photos.
          </p>
          <p>
            The app opens your camera, photos or files only when you choose to add a picture or a document. It does not
            read your phone&apos;s location, contacts, messages or call history. If a school uses bus tracking, the location
            comes from the bus, not from your phone.
          </p>
        </Section>

        <Section title="Why we use it">
          <ul className="list-disc space-y-1 pl-5">
            <li>To show attendance, homework, marks, fees, notices and other school work to the right people.</li>
            <li>To send notifications and messages from the school.</li>
            <li>To sign you in, keep accounts safe and fix problems.</li>
            <li>To prepare records the school must keep or give to the government, such as UDISE+.</li>
          </ul>
          <p>We do not sell personal data, show ads, or track children for advertising.</p>
        </Section>

        <Section title="Who can see it">
          <p>
            Parents see their own children. Teachers see the students they teach. The school&apos;s administrators see their
            own school. One school cannot see another school&apos;s data. Our own team opens school data only to give support or
            fix a problem.
          </p>
          <p>These companies process data for us, only to provide their service:</p>
          <Rows rows={SHARE} />
          <p>
            Our main database is in Mumbai, India. Some of these companies may process data outside India. We may also
            share data when the law requires it.
          </p>
        </Section>

        <Section title="Children">
          <p>
            Our apps hold information about children because schools need it. Accounts are given by the school, not opened
            by children themselves. Before the parent app opens, a parent or guardian is shown what is kept and why, and has
            to agree. We keep a record of who agreed, when, and from which device and IP address. The consent can be withdrawn
            at any time in the app: Profile, then Privacy consent. The app then closes for that login; the school still keeps
            the records it must keep. The school is responsible for any other consent the law asks for.
          </p>
        </Section>

        <Section title="How we protect it">
          <p>
            Data travels over an encrypted connection (HTTPS). Passwords are stored in hashed form. Each login can open only
            what its role allows, and important actions are logged. No system is perfectly safe; if a breach affects your
            data, we will inform the school and the authorities as the law requires.
          </p>
        </Section>

        <Section title="How long we keep it">
          <p>
            We keep school data for as long as the school uses our service. When a school&apos;s account is deleted, its records
            and files are removed for good after 30 days. We keep the school&apos;s name, our own billing records and a log of the
            deletion. Copies in backups are removed as those backups expire.
          </p>
        </Section>

        <Section title="See, correct or delete your data">
          <p id="delete">
            Ask your school first: it can correct or delete a record and close a login. You can also write to {mail} with
            the school&apos;s name, the student&apos;s or staff member&apos;s name and what you need. We will check who you are and work
            with the school to answer you. A school may have to keep some records, such as fee receipts or admission
            registers, where the law requires it.
          </p>
        </Section>

        <Section title="Changes and contact">
          <p>If we change this policy, we will update this page and the date at the top.</p>
          <p>For questions or complaints about privacy, write to WeAISchool Tec at {mail}.</p>
        </Section>
      </article>
    </main>
  );
}
