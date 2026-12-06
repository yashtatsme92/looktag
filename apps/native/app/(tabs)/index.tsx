import { useCallback, useState } from "react";
import { FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { api } from "@/src/api";
import { API_URL } from "@/src/config";
import { ErrorState, LoadingState } from "@/src/components/states";
import { feedImageUrl } from "@/src/lib/media";
import { theme } from "@/src/theme";

type Look = Awaited<ReturnType<typeof api.listLooks>>[number];

export default function FeedScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [looks, setLooks] = useState<Look[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (mode: "initial" | "refresh") => {
    if (mode === "refresh") setRefreshing(true);
    try {
      const next = await api.listLooks();
      setLooks(next);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load looks");
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load("initial");
    }, [load]),
  );

  const gap = 8;
  const tile = (width - 16 * 2 - gap) / 2;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <Text style={styles.wordmark} accessibilityRole="header">
        Looktag
      </Text>
      {looks === null && !error ? <LoadingState label="Loading looks" /> : null}
      {error && looks === null ? <ErrorState message={error} onRetry={() => void load("initial")} /> : null}
      {looks && looks.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>No looks yet.</Text>
        </View>
      ) : null}
      {looks && looks.length > 0 ? (
        <FlatList
          data={looks}
          keyExtractor={(item) => item.id}
          numColumns={2}
          columnWrapperStyle={{ gap }}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => void load("refresh")} tintColor={theme.foreground} />
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.title}
              onPress={() => router.push({ pathname: "/look/[id]", params: { id: item.id } })}
              style={{ width: tile, marginBottom: 16 }}
            >
              <Image source={{ uri: feedImageUrl(API_URL, item) }} style={[styles.image, { width: tile, height: tile * (4 / 3) }]} />
              <Text style={styles.title}>{item.title}</Text>
              {item.creator ? <Text style={styles.creator}>{item.creator}</Text> : null}
            </Pressable>
          )}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.background },
  wordmark: {
    color: theme.foreground,
    fontFamily: theme.fontDisplayItalic,
    fontSize: 32,
    paddingHorizontal: 16,
    paddingBottom: 8,
    paddingTop: 4,
  },
  list: { paddingHorizontal: 16, paddingBottom: 24 },
  image: {
    backgroundColor: theme.muted,
    borderRadius: theme.radiusXl,
  },
  title: {
    color: theme.foreground,
    fontFamily: theme.fontSansMedium,
    fontSize: 14,
    marginTop: 8,
  },
  creator: {
    color: theme.mutedForeground,
    fontFamily: theme.fontSans,
    fontSize: 13,
    marginTop: 2,
  },
  empty: { flex: 1, alignItems: "center", justifyContent: "center" },
  emptyTitle: { color: theme.mutedForeground, fontFamily: theme.fontSans, fontSize: 16 },
});
