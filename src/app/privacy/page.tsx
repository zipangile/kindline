import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Notice — Kindline Care Foundation",
  description:
    "How Kindline Care Foundation handles donor, volunteer, contact and newsletter personal data — lawful basis, cookies, processors, retention and your rights.",
  alternates: { canonical: "/privacy" },
};

const SECTIONS: { title: string; body: string[] }[] = [
  { title: "Who is responsible", body: ["Last updated 21 December 2026. Kindline Care Foundation (\u201cwe\u201d) runs this website. This notice explains how we handle personal data under Zambia's Data Protection Act No. 3 of 2021 and, where it applies to people in the EU/EEA (for example overseas donors), the GDPR. Privacy contact: info@kindlinecare.org or +260 958 582 293 \u2014 put \u201cPrivacy request\u201d in the subject line."] },
  { title: "What we collect and why", body: ["Donations: name, email, phone (for mobile money), amount, currency, frequency and payment reference/status \u2014 to process your gift, send receipts and thank-you messages, and keep financial records. Lawful basis: contract and legal obligation. We never see or store your mobile-money PIN or full card details; payments are handled by Lenco and/or Flutterwave.", "Accounts (Friends/donors and volunteers): name, email, hashed password, role, and for volunteers phone, location, availability, skills, experience and interests \u2014 to provide your dashboard and assess and coordinate volunteering. Basis: contract / steps at your request.", "Contact messages: name, email and message \u2014 to reply. Basis: legitimate interests.", "Newsletter: email (and name if given) \u2014 only where you subscribe yourself. Basis: consent, which you can withdraw at any time by replying \u201cunsubscribe\u201d or emailing info@kindlinecare.org. Making a donation does not subscribe you to the newsletter.", "Please do not send sensitive information (for example health details, or information about a child) through website forms. Kindline works with children and vulnerable people; information about a child is only processed with a parent or guardian's involvement through our programmes, not through these forms."] },
  { title: "Cookies and storage", body: ["This site sets no advertising or analytics cookies and uses no trackers. Sign-in uses a strictly necessary session cookie (30 days). Some pages load images from Unsplash, which means your browser contacts Unsplash and shares your IP address and browser details with it; links to Facebook, LinkedIn and TikTok take you to those services under their own policies. Because our own cookies are strictly necessary, no cookie consent banner is shown."] },
  { title: "Who processes data for us", body: ["Fly.io hosts this site and its database (Johannesburg region, outside Zambia). Lenco and Flutterwave process payments with your mobile-money operator or bank. Resend sends our transactional and newsletter email. Unsplash serves some images as described above. We do not sell personal data. Transfers outside Zambia happen only to run this site, take donations and send email; ask us for details of the safeguards that apply."] },
  { title: "How long we keep it", body: ["Contact messages up to 24 months after last contact; unsuccessful volunteer applications up to 12 months; accounts until you ask us to delete them (volunteer/donor records needed for safeguarding or accounting may be kept longer where required); donation and financial records up to 6 years; newsletter details until you unsubscribe. We review and delete on this schedule; it is not yet fully automated, and backups may retain deleted data until they rotate."] },
  { title: "Your rights", body: ["You may ask for access to, correction, export (portability), restriction or deletion of your personal data, object to processing (including marketing), and withdraw consent where we relied on it. Email info@kindlinecare.org; we may need to verify your identity, and some records may have to be kept where the law requires. We aim to respond within 30 days. You may also complain to Zambia's Office of the Data Protection Commissioner, and \u2014 if GDPR applies to you \u2014 to your local EU/EEA supervisory authority."] },
  { title: "Security and changes", body: ["Passwords are hashed, sessions are signed HttpOnly cookies, and access to donor, volunteer and message records is limited to authorised administrators. If we change this notice we will update this page and the date above."] }
];

export default function PrivacyPage() {
  return (
    <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
      <h1 className="mb-8 text-4xl font-bold text-gray-900">Privacy notice</h1>
      <div className="flex flex-col gap-10">
        {SECTIONS.map((s) => (
          <div key={s.title}>
            <h2 className="mb-3 text-xl font-semibold text-gray-900">{s.title}</h2>
            {s.body.map((p) => (
              <p key={p.slice(0, 32)} className="mb-3 leading-relaxed text-gray-700">
                {p}
              </p>
            ))}
          </div>
        ))}
      </div>
      <p className="mt-10 text-sm text-gray-500">
        Questions about this notice? Email 
        <a href="mailto:info@kindlinecare.org" className="underline">info@kindlinecare.org</a> 
        or return to the <Link href="/" className="underline">home page</Link>.
      </p>
    </section>
  );
}
