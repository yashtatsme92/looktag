import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSession } from "@/src/auth/session";
import { EditorialBar } from "@/src/components/editorial-bar";
import { theme } from "@/src/theme";

export default function SignInScreen() {
  const router = useRouter();
  const session = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  /** Works as a modal and when opened directly: there is always a way out. */
  function dismiss() {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  async function submit() {
    setBusy(true);
    setError("");
    try {
      await session.signIn(email, password);
      dismiss();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.fill} edges={["top"]}>
    <EditorialBar title="Sign in" onBack={dismiss} backIcon="close" />
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.fill}>
    <ScrollView style={styles.fill} contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      <Text style={styles.lead}>Sign in with email.</Text>
      <Text style={styles.label}>Email</Text>
      <TextInput
        accessibilityLabel="Email"
        autoCapitalize="none"
        autoComplete="email"
        autoCorrect={false}
        keyboardType="email-address"
        onChangeText={setEmail}
        returnKeyType="next"
        style={styles.input}
        textContentType="emailAddress"
        value={email}
      />
      <Text style={styles.label}>Password</Text>
      <TextInput
        accessibilityLabel="Password"
        autoCapitalize="none"
        autoComplete="password"
        onChangeText={setPassword}
        onSubmitEditing={() => void submit()}
        returnKeyType="go"
        secureTextEntry
        style={styles.input}
        textContentType="password"
        value={password}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => void submit()}
        style={[styles.button, busy && styles.buttonBusy]}
      >
        <Text style={styles.buttonText}>{busy ? "Signing in" : "Sign in"}</Text>
      </Pressable>
    </ScrollView>
    </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: theme.background },
  screen: { padding: 16, gap: 8 },
  lead: { color: theme.foreground, fontFamily: theme.fontSans, fontSize: 16, marginBottom: 8 },
  label: { color: theme.mutedForeground, fontFamily: theme.fontSansMedium, fontSize: 13, marginTop: 8 },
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
