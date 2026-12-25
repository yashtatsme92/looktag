import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Field, Skeleton } from "@/components/ds";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { getMyAccount, updateMyProfile, type AccountDetails } from "@/lib/looks/api";
import { COPY, couldNot, messageField, offlineNow } from "@/lib/errors/copy";
import { userMessage } from "@/lib/errors/user-message";
import { UsernameField } from "@/components/looks/username-picker";

export function ProfileForm({
  seed,
  onSaved,
}: {
  seed?: Partial<AccountDetails>;
  onSaved?: (account: AccountDetails) => void;
}) {
  const [account, setAccount] = useState<AccountDetails | null>(
    seed?.name && seed.handle && seed.email
      ? {
          name: seed.name,
          email: seed.email,
          handle: seed.handle,
          city: seed.city ?? "",
          bio: seed.bio ?? "",
          linkUrl: seed.linkUrl ?? "",
          instagramHandle: seed.instagramHandle ?? "",
          publishedLookCount: seed.publishedLookCount ?? 0,
          hasPassword: seed.hasPassword ?? true,
          emailLocked: seed.emailLocked ?? false,
        }
      : null,
  );
  const [loaded, setLoaded] = useState(Boolean(account));
  const [name, setName] = useState(seed?.name ?? "");
  const [handle, setHandle] = useState(seed?.handle ?? "");
  const [email, setEmail] = useState(seed?.email ?? "");
  const [city, setCity] = useState(seed?.city ?? "");
  const [bio, setBio] = useState(seed?.bio ?? "");
  const [link, setLink] = useState(seed?.linkUrl ?? "");
  const [instagram, setInstagram] = useState(seed?.instagramHandle ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<"name" | "handle" | "email" | "city" | "bio" | "link" | "instagram" | "password", string>>>({});

  useEffect(() => {
    let alive = true;
    void getMyAccount()
      .then((row) => {
        if (!alive) return;
        setLoaded(true);
        if (!row) return;
        setAccount(row);
        setName(row.name);
        setHandle(row.handle);
        setEmail(row.email);
        setCity(row.city);
        setBio(row.bio);
        setLink(row.linkUrl);
        setInstagram(row.instagramHandle);
      })
      .catch(() => {
        if (alive) {
          setLoaded(true);
          setLoadError(true);
        }
      });
    return () => {
      alive = false;
    };
  }, [attempt]);

  if (!loaded) {
    return <Skeleton className="mb-8 h-48 rounded-xl" />;
  }

  if (loadError && !account) {
    return (
      <div className="mb-8 rounded-xl bg-card p-5 shadow-[var(--shadow-border)]" role="alert" aria-live="polite">
        <p className="text-sm text-muted-foreground">{COPY.loadProfile}</p>
        <button
          type="button"
          className="house-ghost mt-3"
          onClick={() => {
            setLoadError(false);
            setLoaded(false);
            setAttempt((value) => value + 1);
          }}
        >
          {COPY.tryAgain}
        </button>
      </div>
    );
  }

  if (!account) return null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFieldErrors({});
    if (offlineNow()) {
      toast.error(COPY.offline);
      return;
    }
    setBusy(true);
    try {
      const saved = await updateMyProfile({
        data: {
          name,
          handle,
          email,
          city,
          bio,
          link,
          instagram,
          currentPassword: currentPassword || undefined,
          newPassword: newPassword || undefined,
        },
      });
      if (!saved) return;
      setAccount(saved);
      setName(saved.name);
      setHandle(saved.handle);
      setEmail(saved.email);
      setCity(saved.city);
      setBio(saved.bio);
      setLink(saved.linkUrl);
      setInstagram(saved.instagramHandle);
      setCurrentPassword("");
      setNewPassword("");
      onSaved?.(saved);
      toast.success("Profile saved");
    } catch (error) {
      const message = userMessage(error, couldNot("save your profile"));
      const field = messageField(message);
      if (field !== "form") setFieldErrors({ [field]: message });
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="mb-8 rounded-xl bg-card p-5 shadow-[var(--shadow-border)]"
      onSubmit={(event) => void handleSubmit(event)}
    >
      <p className="ds-card-title">Your details</p>
      <p className="mt-1 mb-5 text-sm text-muted-foreground">
        Edit your name, username, email, and profile details here.
      </p>
      <div className="flex flex-col gap-4">
        <Field label="Name" htmlFor="profile-name" error={fieldErrors.name}>
          <Input
            id="profile-name"
            value={name}
            required
            minLength={2}
            maxLength={80}
            autoComplete="name"
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <UsernameField id="profile-handle" value={handle} current={account.handle} onChange={(value) => { setHandle(value); setFieldErrors((current) => ({ ...current, handle: undefined })); }} error={fieldErrors.handle} />
        <Field
          label="Email"
          htmlFor="profile-email"
          hint={account.emailLocked ? "This email is locked." : undefined}
          error={fieldErrors.email}
        >
          <Input
            id="profile-email"
            type={account.emailLocked ? "email" : "text"}
            inputMode="email"
            value={email}
            required
            readOnly={account.emailLocked}
            autoComplete="email"
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
        <Field label="City" htmlFor="profile-city" hint="Optional. Shown on your profile." error={fieldErrors.city}>
          <Input
            id="profile-city"
            value={city}
            maxLength={80}
            autoComplete="address-level2"
            placeholder="Lisbon"
            onChange={(event) => setCity(event.target.value)}
          />
        </Field>
        <Field label="About" htmlFor="profile-bio" hint="Optional. A line or two." error={fieldErrors.bio}>
          <Textarea
            id="profile-bio"
            value={bio}
            maxLength={280}
            rows={3}
            placeholder="Tailoring, film stills, Sunday coats."
            onChange={(event) => setBio(event.target.value)}
          />
        </Field>
        <Field label="Link" htmlFor="profile-link" hint="Optional. Your site, shown as the domain." error={fieldErrors.link}>
          <Input
            id="profile-link"
            value={link}
            maxLength={200}
            inputMode="url"
            placeholder="https://mayaverma.studio"
            onChange={(event) => setLink(event.target.value)}
          />
        </Field>
        <Field label="Instagram" htmlFor="profile-instagram" hint="Optional. A username, not a login." error={fieldErrors.instagram}>
          <Input
            id="profile-instagram"
            value={instagram}
            maxLength={30}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="@maya"
            onChange={(event) => setInstagram(event.target.value)}
          />
        </Field>
        {account.hasPassword ? (
          <>
            <Field label="Current password" htmlFor="profile-current-password" hint="Only if you change the password." error={fieldErrors.password}>
              <Input
                id="profile-current-password"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
              />
            </Field>
            <Field label="New password" htmlFor="profile-new-password" hint="Leave blank to keep the current one." error={fieldErrors.password}>
              <Input
                id="profile-new-password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
              />
            </Field>
          </>
        ) : null}
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save profile"}
        </Button>
      </div>
    </form>
  );
}
