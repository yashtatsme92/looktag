import { useCallback, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { api } from "@/src/api";
import { useSession } from "@/src/auth/session";
import { API_URL } from "@/src/config";
import { EditorialBar } from "@/src/components/editorial-bar";
import { ErrorState, LoadingState } from "@/src/components/states";
import { lookHandle } from "@/src/lib/editorial";
import { savedLookEntries, savedLookTitle } from "@/src/lib/saved-look";
import { feedImageUrl } from "@/src/lib/media";
import { theme } from "@/src/theme";

type Look = Awaited<ReturnType<typeof api.listLooks>>[number];

type Library = {
  saves: { lookId: string; title: string; imageUrl: string | null }[];
  creators: { userId: string; name: string }[];
  houses: { labelId: string; name: string }[];
  owned: { id: string; title: string; imageUrl: string | null }[];
};

export default function YouScreen() {
  const router = useRouter();
  const session = useSession();
  const [library, setLibrary] = useState<Library | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!session.signedIn) {
      setLibrary(null);
      setError(null);
      return;
    }
    try {
      const [me, saves, follows, looks, houses] = await Promise.all([
        api.me(),
        api.listSaves(),
        api.listFollows(),
        api.listLooks().catch(() => [] as Look[]),
        api.listHouses().catch(() => [] as { id: string; name: string }[]),
      ]);
      // Follows only carry ids. Show the creator's @handle and the House name, never a raw id.
      const handles = new Map(looks.map((look) => [look.userId, lookHandle(look)] as const));
      const houseNames = new Map(houses.map((house) => [house.id, house.name] as const));
      setLibrary({
        saves: savedLookEntries(saves.saves, looks, API_URL),
        creators: follows.creators.map((row) => ({ userId: row.userId, name: handles.get(row.userId) || "Creator" })),
        houses: follows.houses.map((row) => ({ labelId: row.labelId, name: houseNames.get(row.labelId) || "House" })),
        owned: looks
          .filter((look) => look.userId === me.user.id)
          .map((look) => {
            const imageUrl = feedImageUrl(API_URL, look);
            return {
              id: look.id,
              title: savedLookTitle(look.title),
              imageUrl: imageUrl || null,
            };
          }),
      });
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your account");
    }
  }, [session.signedIn]);

  function askDeleteAccount() {
    Alert.alert(
      "Delete account?",
      "This permanently deletes your Looktag account, including your profile and looks. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Continue",
          style: "destructive",
          onPress: () => {
            Alert.alert(
              "Delete forever?",
              "Your profile, looks, saves, and follows will be removed. You will be signed out.",
              [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Delete account",
                  style: "destructive",
                  onPress: () => {
                    void (async () => {
                      try {
                        await session.deleteAccount();
                        setLibrary(null);
                        setError(null);
                      } catch (err) {
                        setError(err instanceof Error ? err.message : "Could not delete your account.");
                      }
                    })();
                  },
                },
              ],
            );
          },
        },
      ],
    );
  }

  function askDelete(look: { id: string; title: string }) {
    Alert.alert("Delete look?", "This look will be removed from Looktag.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          void (async () => {
            try {
              await api.deleteLook(look.id);
              setLibrary((current) =>
                current ? { ...current, owned: current.owned.filter((row) => row.id !== look.id) } : current,
              );
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not delete this look.");
            }
          })();
        },
      },
    ]);
  }

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <EditorialBar title="You" />
      {!session.ready ? <LoadingState label="Loading" /> : null}
      {session.ready && !session.signedIn ? (
        <View style={styles.prompt}>
          <Text style={styles.promptTitle}>Sign in to see your saves and who you follow.</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push("/sign-in")} style={styles.primary}>
            <Text style={styles.primaryText}>Sign in</Text>
          </Pressable>
        </View>
      ) : null}
      {session.ready && session.signedIn ? (
        <ScrollView contentContainerStyle={styles.body}>
          <Text style={styles.email}>{session.email ?? "Signed in"}</Text>
          {error ? <ErrorState message={error} onRetry={() => void load()} /> : null}
          {!library && !error ? <LoadingState label="Loading your lists" /> : null}
          {library ? (
            <>
              <Text style={styles.section}>Your looks</Text>
              {library.owned.length === 0 ? <Text style={styles.muted}>You have not published a look yet.</Text> : null}
              {library.owned.map((look) => (
                <View key={look.id} style={styles.row}>
                  {look.imageUrl ? <Image source={{ uri: look.imageUrl }} contentFit="cover" cachePolicy="memory-disk" style={styles.cover} /> : null}
                  <Text style={styles.rowText}>{look.title}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${look.title}`}
                    onPress={() => askDelete(look)}
                    style={styles.delete}
                  >
                    <Text style={styles.deleteText}>Delete</Text>
                  </Pressable>
                </View>
              ))}
              <Text style={styles.section}>Saved</Text>
              {library.saves.length === 0 ? <Text style={styles.muted}>No saves yet.</Text> : null}
              {library.saves.map((save) => (
                <Pressable
                  key={save.lookId}
                  accessibilityRole="button"
                  accessibilityLabel={save.title}
                  onPress={() => router.push({ pathname: "/look/[id]", params: { id: save.lookId } })}
                  style={styles.row}
                >
                  {save.imageUrl ? <Image source={{ uri: save.imageUrl }} contentFit="cover" cachePolicy="memory-disk" style={styles.cover} /> : null}
                  <Text style={styles.rowText}>{save.title}</Text>
                </Pressable>
              ))}
              <Text style={styles.section}>Following</Text>
              {library.creators.length === 0 && library.houses.length === 0 ? (
                <Text style={styles.muted}>Not following anyone yet.</Text>
              ) : null}
              {library.creators.length > 0 ? <Text style={styles.kicker}>Creators</Text> : null}
              {library.creators.map((creator) => (
                <View key={creator.userId} style={styles.row}>
                  <Text style={styles.rowText}>{creator.name}</Text>
                </View>
              ))}
              {library.houses.length > 0 ? <Text style={styles.kicker}>Houses</Text> : null}
              {library.houses.map((house) => (
                <View key={house.labelId} style={styles.row}>
                  <Text style={styles.rowText}>{house.name}</Text>
                </View>
              ))}
            </>
          ) : null}
          <Pressable accessibilityRole="button" onPress={() => void session.signOut()} style={styles.secondary}>
            <Text style={styles.secondaryText}>Sign out</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Delete account"
            onPress={askDeleteAccount}
            style={styles.deleteAccount}
          >
            <Text style={styles.deleteText}>Delete account</Text>
          </Pressable>
        </ScrollView>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.background },
  prompt: { flex: 1, justifyContent: "center", padding: 24, gap: 16 },
  promptTitle: {
    color: theme.foreground,
    fontFamily: theme.fontSans,
    fontSize: 16,
    textAlign: "center",
  },
  body: { padding: 16, gap: 8, paddingBottom: 40 },
  email: { color: theme.foreground, fontFamily: theme.fontSansMedium, fontSize: 16, marginBottom: 8 },
  section: {
    color: theme.foreground,
    fontFamily: theme.fontDisplay,
    fontSize: 24,
    marginTop: 16,
  },
  kicker: {
    color: theme.mutedForeground,
    fontFamily: theme.fontSansMedium,
    fontSize: 13,
    marginTop: 8,
  },
  muted: { color: theme.mutedForeground, fontFamily: theme.fontSans, fontSize: 14 },
  row: {
    alignItems: "center",
    backgroundColor: theme.card,
    borderColor: theme.hairline,
    borderRadius: theme.radiusMd,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginTop: 8,
  },
  cover: {
    backgroundColor: theme.muted,
    borderRadius: theme.radiusSm,
    height: 64,
    width: 48,
  },
  rowText: { color: theme.foreground, flex: 1, fontFamily: theme.fontSans, fontSize: 15 },
  delete: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 8,
  },
  deleteText: { color: theme.destructive, fontFamily: theme.fontSansMedium, fontSize: 15 },
  primary: {
    alignItems: "center",
    backgroundColor: theme.foreground,
    borderRadius: theme.radiusMd,
    minHeight: 44,
    justifyContent: "center",
  },
  primaryText: { color: theme.background, fontFamily: theme.fontSansMedium, fontSize: 16 },
  secondary: {
    alignItems: "center",
    borderColor: theme.border,
    borderRadius: theme.radiusMd,
    borderWidth: 1,
    marginTop: 24,
    minHeight: 44,
    justifyContent: "center",
  },
  secondaryText: { color: theme.foreground, fontFamily: theme.fontSansMedium, fontSize: 16 },
  deleteAccount: {
    alignItems: "center",
    borderColor: theme.border,
    borderRadius: theme.radiusMd,
    borderWidth: 1,
    marginTop: 12,
    minHeight: 44,
    justifyContent: "center",
  },
});
