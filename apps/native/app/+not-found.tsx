import { Link, Stack } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { theme } from "@/src/theme";

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "Not found" }} />
      <View style={styles.container}>
        <Text style={styles.title}>This screen does not exist.</Text>
        <Link href="/" style={styles.link}>
          <Text style={styles.linkText}>Back to Feed</Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.background,
    padding: 24,
    gap: 12,
  },
  title: { color: theme.foreground, fontFamily: theme.fontSans, fontSize: 16 },
  link: { minHeight: 44, justifyContent: "center" },
  linkText: { color: theme.foreground, fontFamily: theme.fontSansMedium, fontSize: 16 },
});
