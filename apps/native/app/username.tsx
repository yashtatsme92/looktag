import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Redirect, useRouter } from "expo-router";
import { useSession } from "@/src/auth/session";
import { theme } from "@/src/theme";

/** One-time pick-a-username step for a brand-new account (same rules as web). */
export default function UsernameScreen() {
  const router = useRouter();
  const session = useSession();
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      await session.chooseUsername(username);
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your username. Try again.");
    } finally {
      setBusy(false);
    }
  }

  // Signed-out visitors have nothing to pick: send them to sign-in.
  if (session.ready && !session.signedIn) return <Redirect href="/sign-in" />;
  if (!session.ready) return null;

  return (
    <View style={styles.screen}>
      <Text style={styles.lead}>Your username is your public Looktag link. You can change it later.</Text>
      <Text style={styles.label}>Username</Text>
      <TextInput
        accessibilityLabel="Username"
        autoCapitalize="none"
        autoComplete="username"
        autoCorrect={false}
        maxLength={24}
        onChangeText={(value) => setUsername(value.toLowerCase())}
        style={styles.input}
        textContentType="username"
        value={username}
      />
      <Text style={styles.hint}>thelooktag.com/@{username}</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable
        accessibilityRole="button"
        disabled={busy || username.trim().length < 3}
        onPress={() => void submit()}
        style={[styles.button, (busy || username.trim().length < 3) && styles.buttonBusy]}
      >
        <Text style={styles.buttonText}>{busy ? "Saving…" : "Continue"}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.background, padding: 16, gap: 8 },
  lead: { color: theme.foreground, fontFamily: theme.fontSans, fontSize: 16, marginBottom: 8 },
  label: { color: theme.mutedForeground, fontFamily: theme.fontSansMedium, fontSize: 13, marginTop: 8 },
  hint: { color: theme.mutedForeground, fontFamily: theme.fontSans, fontSize: 13 },
  input: {
    backgroundColor: theme.card,
    borderColor: theme.border,
    borderRadius: theme.radiusMd,
    borderWidth: 1,
    color: theme.foreground,
    fontFamily: theme.fontSans,
    fontSize: 16,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  error: { color: theme.destructive, fontFamily: theme.fontSans, fontSize: 14, marginTop: 8 },
  button: {
    alignItems: "center",
    backgroundColor: theme.foreground,
    borderRadius: theme.radiusMd,
    marginTop: 16,
    minHeight: 44,
    justifyContent: "center",
  },
  buttonBusy: { opacity: 0.6 },
  buttonText: { color: theme.background, fontFamily: theme.fontSansMedium, fontSize: 16 },
});
