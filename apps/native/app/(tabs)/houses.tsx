import { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { api } from "@/src/api";
import { API_URL } from "@/src/config";
import { EditorialBar } from "@/src/components/editorial-bar";
import { EmptyState, ErrorState, LoadingState } from "@/src/components/states";
import { absoluteMediaUrl } from "@/src/lib/media";
import { theme } from "@/src/theme";

type House = Awaited<ReturnType<typeof api.listHouses>>[number];

export default function HousesScreen() {
  const router = useRouter();
  const [houses, setHouses] = useState<House[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (mode: "initial" | "refresh") => {
    if (mode === "refresh") setRefreshing(true);
    try {
      setHouses(await api.listHouses());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load Houses");
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load("initial");
    }, [load]),
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <EditorialBar onSearch={() => router.push("/search")} />
      {houses === null && !error ? <LoadingState label="Loading Houses" /> : null}
      {error && houses === null ? <ErrorState message={error} onRetry={() => void load("initial")} /> : null}
      {houses && houses.length === 0 ? <EmptyState title="No Houses yet." /> : null}
      {houses && houses.length > 0 ? (
        <FlatList
          data={houses}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => void load("refresh")} tintColor={theme.foreground} />
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.name}
              onPress={() => router.push({ pathname: "/house/[id]", params: { id: item.id } })}
              style={styles.card}
            >
              {item.coverSrc ? (
                <Image
                  source={{ uri: absoluteMediaUrl(API_URL, item.coverSrc) }}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  style={styles.cover}
                />
              ) : (
                <View style={[styles.cover, styles.coverEmpty]} />
              )}
              <View style={styles.cardText}>
                <Text style={styles.title}>{item.name}</Text>
                {item.city ? <Text style={styles.city}>{item.city}</Text> : null}
                {item.scouted ? <Text style={styles.scouted}>Scouted</Text> : null}
              </View>
            </Pressable>
          )}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.background },
  list: { paddingHorizontal: 16, paddingBottom: 24, paddingTop: 16 },
  card: {
    alignItems: "center",
    backgroundColor: theme.card,
    borderColor: theme.hairline,
    borderRadius: theme.radiusMd,
    borderWidth: 1,
    flexDirection: "row",
    gap: 14,
    marginBottom: 12,
    minHeight: 92,
    padding: 10,
  },
  cover: { backgroundColor: theme.muted, borderRadius: theme.radiusSm, height: 72, width: 72 },
  coverEmpty: {},
  cardText: { flex: 1, gap: 3 },
  title: { color: theme.foreground, fontFamily: theme.fontDisplay, fontSize: 18, lineHeight: 23 },
  city: { color: theme.mutedForeground, fontFamily: theme.fontSans, fontSize: 14 },
  scouted: { color: theme.mutedForeground, fontFamily: theme.fontSansMedium, fontSize: 12, marginTop: 2 },
});
