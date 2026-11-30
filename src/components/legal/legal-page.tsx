import { AppShell } from "@/components/layout/app-shell";

export type LegalKind = "impressum" | "privacy" | "terms" | "about";

const TITLES: Record<LegalKind, string> = {
  impressum: "Impressum",
  privacy: "Privacy",
  terms: "Terms",
  about: "About Looktag",
};

function Body({ kind, email }: { kind: LegalKind; email: string }) {
  const mail = <a className="underline" href={`mailto:${email}`}>{email}</a>;
  if (kind === "impressum") {
    return <p>Looktag. Contact: {mail}.</p>;
  }
  if (kind === "privacy") {
    return (
      <>
        <p>
          Looktag stores the account details you give it (name, email) and the looks you publish.
          Questions or deletion requests: {mail}.
        </p>
        <h2 className="font-display text-xl mt-6 mb-2">Feedback</h2>
        <p>
          If you send feedback, we store the message, the page you were on, the app version, the device type, and the time.
          If you are signed in, we also store your username and account id. If you are not signed in and you give an email for a reply, we store that email.
        </p>
        <p>
          We email this to the Looktag team. We keep each message for 12 months, then delete it. We do not store your IP address.
        </p>
      </>
    );
  }
  if (kind === "terms") {
    return <p>By using Looktag you agree to post only images you have the right to share. Questions: {mail}.</p>;
  }
  return <p>Looktag is a place for shoppable looks: pin the pieces, tap to shop them. Say hello: {mail}.</p>;
}

export function LegalPage({ kind, email }: { kind: LegalKind; email: string }) {
  return (
    <AppShell title={TITLES[kind]} backTo="/">
      <article className="mx-auto max-w-prose py-6 text-sm leading-relaxed" data-testid={`legal-${kind}`}>
        <h1 className="font-display text-3xl mb-4">{TITLES[kind]}</h1>
        <Body kind={kind} email={email} />
      </article>
    </AppShell>
  );
}
