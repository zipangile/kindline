// Kindline Care Foundation — Legal Policies CMS: seed policies + safe renderer.
// v1.4.0 (29 Dec 2026). Seed rows are INSERT OR IGNORE: admin edits are never
// overwritten by a redeploy. Contact/bank values are {{placeholders}} filled
// from Site Content settings at render time, so the policies stay current
// when the Foundation updates its details in the admin CMS.
//
// Governance note: formal board approval and registration details were not
// verified when these website policies were prepared, so each policy says so
// plainly instead of inventing them. The Foundation should confirm approval
// in the admin CMS (Legal Policies) and remove that line once minuted.

export const LEGAL_EFFECTIVE_DATE = '2026-12-29';

// Slugs a legal policy may never take: core routes and system paths. This
// prevents a policy from hijacking /admin, /friends, the sitemap, etc.
export const RESERVED_SLUGS = new Set([
  'admin', 'api', 'legal', 'uploads', 'webhooks', 'status', 'sitemap',
  'robots', 'about', 'programmes', 'programme', 'impact', 'partners',
  'news', 'get-involved', 'volunteer', 'friends', 'donate', 'donations', 'contact',
  'subscribe', 'login', 'logout', 'assets', 'images', 'app', 'sw',
  'manifest', 'favicon', 'logo', 'og-image', 'icon-192', 'account',
  'export', 'health', 'home', 'index', 'new', 'edit', 'preview',
]);

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function slugProblem(slug) {
  const s = String(slug || '');
  if (s.length < 3 || s.length > 80) return 'Slug must be 3–80 characters.';
  if (!SLUG_RE.test(s)) return 'Slug may only use lowercase letters, numbers and single hyphens (for example donations-policy).';
  if (RESERVED_SLUGS.has(s)) return `The slug “${s}” is reserved for a core page of the website and cannot be used for a policy.`;
  return '';
}

const STATUS_NOTE = `
## Status and review

This is a website policy of Kindline Care Foundation, effective 29 December 2026. Formal board approval is to be confirmed by the Foundation and recorded here once minuted. It is general information about how the Foundation works, not legal advice. If anything here is unclear, contact [{{contact_email}}](mailto:{{contact_email}}) or call {{contact_phone}} / {{contact_phone2}}.`;

export const SEED_LEGAL_POLICIES = [
  {
    slug: 'terms',
    title: 'Terms of Use',
    summary: 'The terms that apply when you use kindlinecare.org.',
    sort: 1,
    body: `Welcome to kindlinecare.org, the website of **Kindline Care Foundation**, based in {{contact_address}} and serving {{service_area}}. By using this website you agree to these Terms of Use. If you do not agree, please do not use the site.

## Who we are

Kindline Care Foundation works for positive change in the lives of orphans, vulnerable children and widows through three programmes: **WESAP** (Widows Economic Skills Advancement Programme), **Child Support & Development**, and **Community Development**. You can reach us at [{{contact_email}}](mailto:{{contact_email}}) or {{contact_phone}} / {{contact_phone2}}.

## Using this website

- Use the site lawfully and respectfully. Do not attempt to disrupt it, gain unauthorised access to it, or submit false, harmful or unlawful content through its forms.
- Forms on this site (contact, volunteer, newsletter and donation) are for genuine enquiries, applications, subscriptions and gifts. Automated or abusive submissions may be blocked or deleted.
- You are responsible for the accuracy of information you submit. Please tell us if your details change so we can keep our records correct.

## Content and intellectual property

Text, photographs, logos and other content on this site belong to Kindline Care Foundation or are used with permission, unless stated otherwise. You may share links to our pages and quote short extracts with clear attribution for non-commercial purposes. Please ask us before reproducing substantial content, photographs of children or programme participants, or our logo.

## Accuracy and changes to programmes

We work to keep this site accurate and current, but we cannot guarantee that every detail is complete or up to date. Programme details, dates and availability may change as community needs and resources change. Nothing on this site is a promise that a particular person will receive a particular service; support is offered according to need, eligibility and available resources.

## Donations

Giving through this website is covered by our [Donations & Refunds Policy](/donations-policy). In short: while the [Friends page](/friends) shows **demo mode**, online giving moves no money; when it shows **live**, gifts are taken through the payment provider(s) shown on that page — Lenco Zambian mobile money (you approve each payment on your own phone), and/or the Flutterwave or DPO Pay hosted checkout (card details are entered only on the provider's secure page, never on this website). Bank transfer details on the Friends page are live either way. Donors are never automatically subscribed to our newsletter.

## Privacy, cookies and safeguarding

How we handle personal information is explained in our [Privacy Notice](/privacy), [Cookie Notice](/cookies) and [Data Rights page](/data-rights). How we protect children and vulnerable people is explained in our [Safeguarding & Child Protection Policy](/safeguarding). All our policies are listed in the [Legal Centre](/legal).

## External links

This site links to external websites and social media pages (for example Facebook, LinkedIn and TikTok). We are not responsible for the content, availability or privacy practices of external sites. A link is not an endorsement of everything on the linked site.

## Liability

We provide this website in good faith. To the extent permitted by the law of Zambia, we are not liable for loss arising from use of, or inability to use, this site or from reliance on its content. Nothing in these terms excludes or limits liability where the law does not allow it to be excluded or limited, including liability for fraud or for death or personal injury caused by negligence.

## Complaints

If something on this site concerns you, please tell us through our [Complaints Policy](/complaints) route so we can put it right.

## Changes to these terms

We may update these terms as the website and our work develop. The version published here, with its effective date, is the current version. Continuing to use the site after an update means you accept the updated terms.

## Governing law

These terms are governed by the law of Zambia.
${STATUS_NOTE}`,
  },
  {
    slug: 'privacy',
    title: 'Privacy Notice',
    summary: 'What personal information we collect through this website, why, and the rights you have.',
    sort: 2,
    body: `**Kindline Care Foundation** ({{contact_address}}; service area {{service_area}}) respects your privacy. This notice explains what personal information we collect through kindlinecare.org, why we collect it, how we protect it, and the rights you have. It is written with Zambia's **Data Protection Act No. 3 of 2021** in mind, and the European Union / UK General Data Protection Regulation (**GDPR**) where it applies to people interacting with us from those regions.

For any privacy question, contact [{{contact_email}}](mailto:{{contact_email}}) or call {{contact_phone}} / {{contact_phone2}}. A named Data Protection Officer is to be confirmed by the Foundation; until then, privacy requests sent to that email address are handled by the Foundation's administration.

## What we collect

- **Contact form:** your name, email address, subject and message.
- **Volunteer application:** your name, email, phone number, location, skills and interests, availability, and your message.
- **Newsletter:** your email address, only when you subscribe yourself.
- **Donations:** your name, email, phone number (if you give it), amount and currency. While the Friends page shows demo mode, online submissions record a pledge only and move no money. When live giving is enabled, the details needed to take your gift are shared with the payment provider you choose on the Friends page: for Lenco, your name, mobile-money number and amount go to Lenco and your mobile-money operator (MTN, Airtel or Zamtel) so they can request your approval — we never see or store your mobile-money PIN; for Flutterwave or DPO Pay, your name, email, phone number (if given), amount and currency go to that provider and you enter any card details only on their secure hosted page — card details never reach this website. Bank transfers are made through your own bank; we see the details your bank shares with the transfer.
- **Technical information:** basic server and security logs needed to run the site safely, and the limited browser storage described in our [Cookie Notice](/cookies). We do not use analytics or advertising trackers on this site.

We do not ask for sensitive information through this website. Please do not send identity document numbers, bank card details or passwords through our forms.

## Why we use it, and our lawful bases

- To **respond to your enquiry** and take steps you ask for (for example processing a volunteer application) — performance of a contract or steps before a contract, and our legitimate interests in running the Foundation.
- To **send the newsletter** you subscribed to — your consent, which you can withdraw at any time.
- To **record, acknowledge and account for donations**, prevent fraud, and meet legal and accounting obligations — legal obligation and legitimate interests.
- To **keep the website secure** and prevent abuse — legitimate interests.
- To **safeguard children and vulnerable people** — legal obligation, vital interests, and legitimate interests. See our [Safeguarding Policy](/safeguarding).

We do not sell personal information. Donors are **never auto-subscribed** to the newsletter.

## Children and vulnerable people

Our work serves orphans, vulnerable children and widows, so we take extra care with their information. We only publish stories or photographs of children or programme participants with appropriate consent, and we limit the detail we share. If you believe a child's information has been shared inappropriately, contact us immediately at [{{contact_email}}](mailto:{{contact_email}}) or {{contact_phone}}.

## Who we share it with

We share personal information only where necessary: with service providers who host this website and its database or help us communicate, under instructions to protect it; with banks and payment providers when processing a gift; and with authorities where the law requires it or where sharing is necessary to protect someone from serious harm. We do not share your information with other charities for their marketing.

## International transfers

Our website hosting and service providers may process information outside Zambia. Where that happens, we take reasonable steps to ensure it remains protected to a standard consistent with this notice and applicable law.

## How long we keep it

We keep personal information only for as long as we need it for the purpose it was collected, or as long as the law requires. Enquiries and unsuccessful volunteer applications are reviewed and deleted when no longer needed; donation and accounting records are kept for the period required for financial accountability; newsletter details are kept until you unsubscribe. You may ask us to delete your information sooner — see [Your data rights](/data-rights).

## Security

Access to website submissions is restricted to authorised Foundation administrators using individual accounts. Passwords are stored only as secure hashes, admin sessions expire, and the site uses encrypted connections and security headers. No system is perfectly secure, but we work to protect the information entrusted to us and to respond promptly if something goes wrong.

## Your rights

Depending on the law that applies to you, you may have rights to be informed, to access your information, to correct it, to have it deleted, to restrict or object to its use, to data portability, and to withdraw consent. How to exercise these rights is explained on our [Data Rights page](/data-rights). You also have the right to complain to the relevant regulator: in Zambia, the Data Protection Commissioner under the Data Protection Act No. 3 of 2021; in the EEA/UK, your local supervisory authority. We would appreciate the chance to address your concern first.

## Changes to this notice

We may update this notice as our work and the law develop. The version published here, with its effective date, is the current version. Significant changes will be highlighted on this page.
${STATUS_NOTE}`,
  },
  {
    slug: 'cookies',
    title: 'Cookie Notice',
    summary: 'The small number of cookies and browser storage this site actually uses — no analytics, no ad trackers.',
    sort: 3,
    body: `This notice explains the cookies and similar browser storage used by kindlinecare.org. It describes what the site **actually** uses today. In short: **we do not use analytics cookies, advertising cookies or social-media trackers on this website.**

## What we use

### Admin session cookie (administrators only)

- **Name:** kc_session
- **Purpose:** keeps an authorised Foundation administrator signed in to the admin CMS.
- **Who gets it:** only administrators who sign in at the admin login. Ordinary visitors never receive it.
- **Duration:** up to **12 hours**, then it expires. It is HttpOnly (not readable by page scripts), Secure (sent over encrypted connections) and SameSite=Lax.

### Form preservation (session storage)

When you type into our contact, volunteer, newsletter or Friends giving forms, your browser temporarily remembers what you typed in **session storage** on your own device, so you do not lose your message if the page reloads. Passwords are never stored this way. This information stays in your browser tab, is cleared when the form is successfully submitted, and is not sent to us until you submit the form.

### Notification memory (session storage)

The site remembers, for the current browser tab only, which confirmation messages it has already shown you, so the same toast notification is not repeated.

### Service worker cache

Like many modern websites, this site registers a **service worker** that caches pages and static assets (such as images, the logo and the site script) in your browser. This makes repeat visits faster and lets pages you have already viewed open when your connection drops. The cache does not track you, is not used for advertising, and never caches admin pages, form submissions or uploads.

## What we do not use

- No Google Analytics or other analytics trackers.
- No advertising, remarketing or cross-site tracking cookies.
- No social-media pixels. Links to Facebook, LinkedIn and TikTok only take you to those services if you choose to click them; their own policies then apply.

## Controlling cookies and storage

You can clear cookies, session storage and site cache at any time in your browser settings, and you can block cookies entirely — the public website will still work. Blocking the admin session cookie will prevent administrators from staying signed in. Clearing the service worker cache simply means pages load from the network again.

## Changes

If we ever introduce analytics or other cookies, we will update this notice first and, where the law requires it, ask for your consent before setting them. See also our [Privacy Notice](/privacy).
${STATUS_NOTE}`,
  },
  {
    slug: 'donations-policy',
    title: 'Donations & Refunds Policy',
    summary: 'How giving works — online giving on the Friends page (demo until live), bank transfer, restricted gifts, receipts and refunds.',
    sort: 4,
    body: `Thank you for considering a gift to **Kindline Care Foundation**. This policy explains how donations through kindlinecare.org work, how restricted gifts are handled, and how to ask for a refund. Questions: [{{contact_email}}](mailto:{{contact_email}}) or {{contact_phone}} / {{contact_phone2}}.

## Online giving: demo mode until live

**While the [Friends page](/friends) shows demo mode**, the online giving form records a demo pledge only — **no money moves, no account is charged, and no recurring payment is set up.** Demo pledges are labelled DEMO in our records and are never counted as income.

**When the Friends page shows live**, you choose from the payment provider(s) shown there. With **Lenco**, gifts are taken in Zambian kwacha (ZMW) by mobile money (MTN, Airtel or Zamtel): you enter your mobile-money number and approve the prompt on your own phone — check the amount and recipient before approving, because nothing is taken without that approval, and we never see or ask for your mobile-money PIN. With **Flutterwave** or **DPO Pay**, you are redirected to that provider's secure hosted page to pay by card or mobile money — card details are entered only there, never on this website. Giving never sets up a recurring payment. A gift is complete only once the provider confirms it to us; if you do not approve or complete the payment, no money moves. Provider fees, where they apply, are charged under the Foundation's agreement with the provider and do not change the amount you choose to give unless the provider's page tells you otherwise before you pay. Always check the Friends page itself to see whether giving is demo or live, and which providers are offered, before relying on either.

## Bank transfer is live

To give today, please use bank transfer to the Foundation's account:

- **Account name:** {{bank_account_name}}
- **Account number:** {{bank_account_no}}
- **Bank:** {{bank_name}}
- **Branch:** {{bank_branch}}
- **SWIFT code:** {{bank_swift}}

Please use your name as the payment reference where possible, and email [{{contact_email}}](mailto:{{contact_email}}) after transferring so we can acknowledge your gift promptly and issue a receipt if you would like one. Always check the account details on the Friends page before transferring, and contact us if anything looks different from what you expect — never act on changed bank details sent by an unexpected message.

## How gifts are used

Unrestricted gifts support the Foundation's work where the need is greatest across our programmes: **WESAP** for widows, **Child Support & Development** for orphans and vulnerable children, and **Community Development** in {{service_area}}. We steward gifts carefully and report on our work through this website and our [News page](/news).

## Restricted (designated) gifts

If you would like your gift used for a specific programme or purpose, please contact us **before** giving so we can confirm we can honour the restriction. We will make reasonable efforts to use restricted gifts as designated. If a designated purpose is fully funded, becomes impractical, or cannot lawfully or safely be carried out, we will contact you where possible to agree an alternative use consistent with our mission; if we cannot reach you, the gift may be applied to the closest similar purpose.

## Receipts and acknowledgements

We are glad to acknowledge gifts and provide a receipt on request — email [{{contact_email}}](mailto:{{contact_email}}) with your name, amount, date and transfer reference. Please note we make **no promise that gifts are tax-deductible**; whether relief is available depends on your circumstances and the law that applies to you, and you should take your own advice.

## Refunds

- **Demo pledges:** no money moved, so there is nothing to refund. Contact us if you would like a demo record deleted.
- **Online gifts made in error** (for example a wrong amount or duplicate gift, by mobile money or card): contact us as soon as possible at [{{contact_email}}](mailto:{{contact_email}}) or {{contact_phone}} with your donation reference. Where a genuine mistake or unauthorised payment is confirmed, we will refund to the original mobile-money number or card where the provider allows it, or agree another route with you.
- **Bank transfers made in error** (for example a wrong amount or duplicate transfer): contact us as soon as possible at [{{contact_email}}](mailto:{{contact_email}}) or {{contact_phone}}. We will verify the transfer with our bank and, where the funds were received in error and are still available, return them, normally to the account they came from.
- **Change of mind:** donations are generally final once received and applied to our work, but if you contact us promptly — before the gift has been spent — we will consider a refund request sympathetically and explain our decision.
- **Suspected fraud:** if you believe a transfer was made without your authority, contact your bank immediately and also let us know, so we can cooperate with your bank and the authorities.

To protect against fraud, refunds are normally made only to the original source account, after reasonable identity and transfer verification. We may decline a refund where the gift has already been spent in good faith, where verification is not possible, or where returning funds would break the law.

## No automatic subscriptions

Giving never subscribes you to our newsletter or any recurring payment. Our newsletter is joined only by subscribing yourself, and you can unsubscribe at any time. See our [Privacy Notice](/privacy).

## Complaints about donations

If you are unhappy with how a donation was handled, please use our [Complaints Policy](/complaints) route.
${STATUS_NOTE}`,
  },
  {
    slug: 'safeguarding',
    title: 'Safeguarding & Child Protection Policy',
    summary: 'How we protect children, widows and other vulnerable people in everything we do.',
    sort: 5,
    body: `**Kindline Care Foundation** works with orphans, vulnerable children and widows in {{service_area}} and from our base in {{contact_address}}. Safeguarding — protecting children and vulnerable people from harm, abuse, exploitation and neglect — comes before every programme, event, photograph and fundraising goal.

## Our commitment

- **Zero tolerance** for abuse, exploitation, harassment or discrimination by anyone representing the Foundation: staff, volunteers, partners, visitors and contractors.
- The **best interests and dignity** of children and vulnerable people guide our decisions, in line with the law of Zambia and widely recognised child-protection principles.
- Concerns are taken seriously, acted on promptly, and never dismissed because of who raised them or who they concern.

## What safeguarding covers

Physical, emotional and sexual abuse; neglect; exploitation, including sexual exploitation and abuse in exchange for aid, money, gifts or favours; bullying and harassment; unsafe activities or environments; and misuse of photographs, stories or personal information. It applies in person, in the community, at events, and online.

## Expectations of everyone representing Kindline

- Treat every child and vulnerable person with respect; listen to them and believe concerns they raise.
- Never be alone with a child in a closed or unobservable space where this can reasonably be avoided; keep interactions open and accountable.
- Never use physical punishment, humiliating language, or any form of sexual contact or romantic relationship with a child or programme participant.
- Never exchange money, gifts, aid or opportunities for favours of any kind.
- Do not take or share photographs or stories of children or participants without appropriate consent, and never share information that could put someone at risk.
- Keep personal information confidential, sharing it only where necessary to protect someone or as the law requires.
- Volunteers must also follow our [Volunteer Code of Conduct](/volunteer-code).

## Safer recruitment and partnerships

Roles involving contact with children or vulnerable people require appropriate identity checks, references and any checks required by law or by the nature of the role, plus safeguarding induction before starting. Partners and visitors working with our programmes are expected to follow standards consistent with this policy.

## Raising a concern

If a child or vulnerable person is in **immediate danger**, contact the police or emergency services first, then inform the Foundation.

Otherwise, report any concern, suspicion or allegation as soon as possible to [{{contact_email}}](mailto:{{contact_email}}) or call {{contact_phone}} / {{contact_phone2}}. You do not need proof — a reasonable concern is enough. Reports can be made by participants, parents and guardians, community members, volunteers, staff and partners.

## How we respond

We will prioritise the safety of the person at risk, record the concern, and assess next steps promptly. Where a crime may have been committed or a child may be at risk, we will refer to the police and relevant authorities in Zambia. Anyone accused will be treated fairly while the safety of children and vulnerable people remains paramount; a person who is the subject of a serious allegation may be suspended from duties involving participants while the matter is addressed. We will support those affected and protect people who raise concerns in good faith from retaliation.

## Confidentiality

Safeguarding information is shared only with those who need it to protect someone or to meet legal obligations. We cannot promise complete confidentiality where someone may be at risk of serious harm.

## Review

This policy is reviewed when our programmes change, after any serious incident, and at least annually once formally adopted. A named safeguarding lead is to be confirmed by the Foundation; until then, concerns sent to [{{contact_email}}](mailto:{{contact_email}}) are handled by the Foundation's administration as a priority.
${STATUS_NOTE}`,
  },
  {
    slug: 'complaints',
    title: 'Complaints Policy',
    summary: 'How to raise a concern about our work, website or fundraising — and what happens next.',
    sort: 6,
    body: `**Kindline Care Foundation** wants to hear when something has gone wrong. Complaints help us put things right for you and improve our work for orphans, vulnerable children and widows in {{service_area}}.

## What this policy covers

Complaints about our programmes, staff or volunteers, fundraising and donations, this website, or how we handled your personal information. 

- If someone is at **immediate risk of harm**, or your concern is about abuse or exploitation, please use our [Safeguarding Policy](/safeguarding) route straight away — do not wait for the complaints process.
- Requests about your personal information (access, correction, deletion) are handled under [Your data rights](/data-rights), though you may also complain about how we handled them.
- Donation refund requests are covered by our [Donations & Refunds Policy](/donations-policy).

## How to complain

Email [{{contact_email}}](mailto:{{contact_email}}), call {{contact_phone}} / {{contact_phone2}}, or write to us at {{contact_address}}. You may also use the [contact form](/contact). Please tell us:

- your name and how to reach you (you may complain anonymously, though it can limit how fully we can respond);
- what happened, when, and who was involved;
- what you would like us to do to put it right.

If you need help making a complaint — for example because of language, disability or literacy — tell us and we will assist or accept a complaint made on your behalf by someone you trust.

## What happens next

- We aim to **acknowledge** your complaint within **5 working days**.
- We will look into it fairly, speaking to those involved where needed, and aim to **respond within 20 working days**. If it will take longer, we will tell you why and when to expect our response.
- Our response will explain what we found, apologise where we got things wrong, and say what we will do differently.

These timeframes are aims, not guarantees, and safeguarding or legal matters may need to follow their own processes.

## If you are not satisfied

Reply to our response explaining what remains unresolved and ask for the complaint to be reviewed by a more senior person in the Foundation who was not involved in the first response. We will review the handling and the outcome and write to you with our final position. This does not affect any right you have to raise the matter with a regulator, the police, or a court.

## Fair treatment

Complaining will never affect the support you or your family receive from the Foundation. We do not tolerate retaliation against anyone who complains or raises a concern in good faith. Abusive or threatening communications may be restricted to written channels so our team can respond safely.

## Learning

We record complaints and their outcomes so patterns are spotted and lessons are applied to our programmes, fundraising and website.
${STATUS_NOTE}`,
  },
  {
    slug: 'accessibility',
    title: 'Accessibility Statement',
    summary: 'Our commitment to an accessible website, known limitations, and how to get help.',
    sort: 7,
    body: `**Kindline Care Foundation** wants everyone — including people with disabilities, people using assistive technology, and people on slow connections or older phones — to be able to use kindlinecare.org and take part in our work in {{service_area}}.

## Our aim

We aim for this website to meet the **Web Content Accessibility Guidelines (WCAG) 2.2 at Level AA** as far as reasonably practicable for a small foundation website. This is an aim we work towards and test against; we do not claim perfect conformance on every page.

## What we have done

- Pages use semantic headings, landmarks and a “skip to content” link for keyboard and screen-reader users.
- Interactive elements are designed to be reachable and operable by keyboard, with visible focus indicators and touch targets sized for mobile use.
- Colour is not the only way information is conveyed, and text is written in plain language where we can.
- Images that convey information are given alternative text; decorative images are marked so assistive technology can skip them.
- The site works without JavaScript for core content and forms, respects reduced-motion preferences, and is designed to remain usable on small screens and slower connections.

## Known limitations

Some older photographs and documents may not yet have full alternative text or accessible formatting, and third-party services we link to (such as social media) are outside our control. If you encounter a barrier, please tell us — fixing reported barriers is a priority.

## Getting help or information in another format

If you cannot access any part of this website, or need information in a different format (for example large print, plain text, or read over the phone), contact [{{contact_email}}](mailto:{{contact_email}}) or call {{contact_phone}} / {{contact_phone2}}. Tell us the page or information you need and the format that works for you, and we will do our best to provide it promptly and free of charge.

## Feedback and complaints

Accessibility feedback is welcome at the contacts above. If you are unhappy with our response, you may use our [Complaints Policy](/complaints).

## Review

We review accessibility when the website changes significantly and as part of regular site maintenance, and we welcome testing feedback from disabled users.
${STATUS_NOTE}`,
  },
  {
    slug: 'data-rights',
    title: 'Your Data Rights & Subject Requests',
    summary: 'How to see, correct or delete the personal information we hold about you.',
    sort: 8,
    body: `You have rights over your personal information. This page explains how to exercise them with **Kindline Care Foundation** ({{contact_address}}; service area {{service_area}}). It should be read with our [Privacy Notice](/privacy), which explains what we collect and why.

Our approach follows Zambia's **Data Protection Act No. 3 of 2021**, and the EU/UK **GDPR** where it applies to you.

## Your rights

Depending on the law that applies to you, you may have the right to:

- **be informed** about how your information is used;
- **access** the personal information we hold about you (a subject access request) and receive a copy;
- have inaccurate information **corrected** and incomplete information completed;
- have your information **deleted** where we no longer have a lawful reason to keep it;
- **restrict** or **object to** certain uses of your information, including direct marketing — objecting to marketing is absolute, and unsubscribing from our newsletter stops it;
- **data portability**: receive information you gave us in a structured, commonly used format where processing is based on consent or contract and carried out by automated means;
- **withdraw consent** where we rely on it (for example the newsletter), without affecting earlier lawful use;
- not be subject to decisions based solely on automated processing that significantly affect you. We do not make such decisions through this website.

## How to make a request

Email [{{contact_email}}](mailto:{{contact_email}}) with the subject “Data rights request”, or call {{contact_phone}} / {{contact_phone2}}. Please tell us:

- who you are and how to contact you;
- which right you want to exercise;
- any detail that helps us find your information (for example the email address you used on a form, or an approximate date).

You do not need to use any special form or legal wording. If you need help making a request, tell us and we will assist.

## Identity checks

To protect your information, we may ask for reasonable proof of identity before releasing or deleting it — proportionate to the sensitivity of the information. We will not ask for more than we need, and we will explain what we need and why.

## Timescales and cost

We aim to respond **within one month** of receiving your request and any identity information we reasonably need. If a request is complex or you have made several, we may extend this where the law allows and will tell you why. Requests are normally **free**. Where the law permits, we may charge a reasonable fee or decline a request that is manifestly unfounded or excessive, and we will explain our reasoning.

## When we may not be able to comply fully

Sometimes the law requires or permits us to keep or withhold information — for example donation and accounting records we must retain, information needed to protect a child or vulnerable person, or information about other people that cannot be separated from yours. If that happens, we will explain what we can and cannot do and why, and provide as much as we lawfully can.

## Children and representatives

A parent, guardian or authorised representative may make a request on behalf of a child or someone unable to act for themselves. We may ask for evidence of authority and will consider the best interests of the child or person concerned.

## If you are unhappy

Please tell us first so we can try to put it right, using our [Complaints Policy](/complaints) if you wish. You also have the right to complain to the relevant regulator: in Zambia, the Data Protection Commissioner under the Data Protection Act No. 3 of 2021; in the EEA/UK, your local supervisory authority.
${STATUS_NOTE}`,
  },
  {
    slug: 'volunteer-code',
    title: 'Volunteer Code of Conduct',
    summary: 'The standards every Kindline volunteer agrees to when representing the Foundation.',
    sort: 9,
    body: `Volunteers are the heart of **Kindline Care Foundation**. This code sets the standards expected of everyone who volunteers with us in {{service_area}} or represents us elsewhere, so that children, widows, communities and volunteers themselves are safe and treated with dignity. It applies alongside our [Safeguarding & Child Protection Policy](/safeguarding), which every volunteer must read.

## Respect and dignity

- Treat every person — participants, families, community members, staff and fellow volunteers — with respect, patience and kindness.
- Do not discriminate or harass on any ground, including sex, age, disability, religion, ethnicity, health status or background.
- Listen first. Communities lead their own change; volunteers support, they do not take over.

## Safeguarding above all

- Follow the [Safeguarding Policy](/safeguarding) at all times. Report any concern about a child or vulnerable person immediately to [{{contact_email}}](mailto:{{contact_email}}) or {{contact_phone}} / {{contact_phone2}} — do not investigate it yourself and do not promise secrecy.
- Never be alone with a child in a closed or unobservable space where this can reasonably be avoided.
- Never use physical punishment, humiliating language, or any sexual, romantic or exploitative behaviour towards a child or programme participant. Any sexual activity with a child is abuse and will be reported to the police.
- Never exchange money, gifts, aid, grades, opportunities or favours for personal benefit or sexual favours.

## Boundaries and integrity

- Keep professional boundaries: do not give personal money or gifts to participants, lend or borrow from them, or enter business or romantic relationships with people you support through Kindline. Direct requests for help to the Foundation so support is fair and recorded.
- Be honest in records, attendance, expenses and reports. Only claim expenses agreed in advance, with receipts where required.
- Do not solicit donations in the Foundation's name, handle cash donations, or share our bank details except as directed by the Foundation. Direct donors to the [Friends page](/friends) and our [Donations Policy](/donations-policy).
- Declare any conflict of interest (for example a family or business connection to a supplier or participant) to your supervisor.

## Confidentiality, photos and social media

- Keep personal information about participants confidential. Share it only with authorised Foundation people who need it, or where safeguarding or the law requires.
- Take or publish photographs, videos or stories of children or participants only with appropriate consent and Foundation approval. Never post information that identifies a child's location, school, health or family circumstances.
- On personal social media, do not present your views as the Foundation's, and do not post anything that could harm participants or the Foundation's reputation. See our [Privacy Notice](/privacy).

## Health, safety and reliability

- Follow safety instructions for activities, travel and community visits; look out for participants and fellow volunteers; report accidents, incidents and near misses promptly.
- Attend as agreed, arrive on time, and give as much notice as possible if you cannot. Complete required induction and training before starting your role, including safeguarding induction.
- Do not volunteer while impaired by alcohol or drugs, and do not bring alcohol, drugs or weapons to Foundation activities.

## Speaking up

Raise concerns about safety, conduct or misuse of resources with your supervisor or through [{{contact_email}}](mailto:{{contact_email}}). Good-faith reports are protected from retaliation. Complaints about the Foundation follow our [Complaints Policy](/complaints).

## Breaches

Breaches of this code may lead to guidance, retraining, restriction of duties, or ending of the volunteer placement, depending on seriousness. Serious safeguarding breaches will be referred to the police and relevant authorities. The Foundation may end a placement where trust or safety requires it.

By volunteering with Kindline Care Foundation, you agree to this code. Thank you for giving your time with care — my care, your care, our care.
${STATUS_NOTE}`,
  },
];

// --- Safe markdown / plain-text renderer -----------------------------------
// HTML is escaped FIRST, then a small markdown subset is applied to the
// escaped text, so raw HTML/script in a policy body can never reach the page.
// Supported: #..### headings, - / * bullet lists, 1. numbered lists,
// > quotes, --- rules, **bold**, *italic*, `code`, [text](url) links where
// url is internal (/path), https:// or mailto: only. Anything else renders
// as plain text.
function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function safeLink(url) {
  const u = String(url || '').trim();
  if (/^\/(?!\/)[^\s"'<>]*$/.test(u)) return u;                    // internal path
  if (/^https:\/\/[^\s"'<>]+$/i.test(u)) return u;                  // https only
  if (/^mailto:[^@\s"'<>]+@[^@\s"'<>]+\.[^@\s"'<>]+$/i.test(u)) return u;
  return null;
}

function inline(escaped) {
  let out = escaped;
  // Links first (on escaped text; & in a URL is already &amp; which is valid).
  out = out.replace(/\[([^\]\n]{1,200})\]\(([^)\s]{1,500})\)/g, (m, text, url) => {
    const href = safeLink(url.replace(/&amp;/g, '&'));
    if (!href) return text; // unsafe scheme (javascript:, data:, http:) -> text only
    const ext = /^https:/i.test(href) ? ' rel="noopener noreferrer"' : '';
    return `<a href="${escapeHtml(href)}"${ext}>${text}</a>`;
  });
  out = out.replace(/`([^`\n]{1,200})`/g, '<code>$1</code>');
  out = out.replace(/\*\*([^*\n]{1,300})\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*])\*([^*\n]{1,300})\*/g, '$1<em>$2</em>');
  return out;
}

export function renderPolicyBody(body, settings = {}) {
  // Interpolate {{settings}} placeholders (contact/bank details) before
  // escaping, so admin-maintained settings stay current in every policy.
  const filled = String(body || '').replace(/\{\{([a-z0-9_]+)\}\}/gi, (m, k) =>
    Object.prototype.hasOwnProperty.call(settings, k) ? String(settings[k] ?? '') : m);
  const blocks = filled.replace(/\r\n?/g, '\n').split(/\n{2,}/);
  const html = [];
  for (const raw of blocks) {
    const block = raw.trim();
    if (!block) continue;
    if (/^-{3,}$/.test(block)) { html.push('<hr>'); continue; }
    const lines = block.split('\n').map(l => l.trim()).filter(Boolean);
    const heading = block.match(/^(#{1,4})\s+(.+)$/s);
    if (heading && lines.length === 1) {
      const level = Math.min(heading[1].length + 1, 4); // # -> h2 (page title is h1)
      html.push(`<h${level}>${inline(escapeHtml(heading[2].trim()))}</h${level}>`);
      continue;
    }
    if (lines.every(l => /^[-*]\s+/.test(l))) {
      html.push(`<ul>${lines.map(l => `<li>${inline(escapeHtml(l.replace(/^[-*]\s+/, '')))}</li>`).join('')}</ul>`);
      continue;
    }
    if (lines.every(l => /^\d+[.)]\s+/.test(l))) {
      html.push(`<ol>${lines.map(l => `<li>${inline(escapeHtml(l.replace(/^\d+[.)]\s+/, '')))}</li>`).join('')}</ol>`);
      continue;
    }
    if (lines.every(l => /^>\s?/.test(l))) {
      html.push(`<blockquote><p>${inline(escapeHtml(lines.map(l => l.replace(/^>\s?/, '')).join(' ')))}</p></blockquote>`);
      continue;
    }
    html.push(`<p>${inline(escapeHtml(lines.join(' ')))}</p>`);
  }
  return html.join('\n');
}
