export type UsernameAccount = { handle: string };

export async function prepareUsername<T extends UsernameAccount>(
  displayName: string,
  api: {
    load: () => Promise<T | null>;
    ensure: (displayName: string) => Promise<unknown>;
    prompt: () => Promise<{ needed: boolean; username: string }>;
  },
): Promise<{ account: T; needed: boolean; username: string }> {
  let account = await api.load();
  if (!account) {
    await api.ensure(displayName);
    account = await api.load();
  }
  if (!account) throw new Error("Could not load your profile.");
  const prompt = await api.prompt();
  return { account, ...prompt };
}

export async function confirmUsername<T extends UsernameAccount>(
  account: T,
  username: string,
  skip: boolean,
  dismissPrompt: boolean,
  api: {
    check: (username: string) => Promise<{ available: boolean; username: string; error: string | null }>;
    save: (account: T, username: string) => Promise<T | null>;
    dismiss: () => Promise<unknown>;
  },
): Promise<string> {
  let saved = account;
  if (!skip && username.toLowerCase() !== account.handle.toLowerCase()) {
    const availability = await api.check(username);
    if (!availability.available) throw new Error(availability.error || "That one's taken.");
    const updated = await api.save(account, availability.username);
    if (!updated) throw new Error("Could not save your username.");
    saved = updated;
  }
  if (dismissPrompt) await api.dismiss();
  return saved.handle;
}
