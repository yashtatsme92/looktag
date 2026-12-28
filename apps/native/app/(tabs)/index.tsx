import { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Image } from "expo-image";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { api } from "@/src/api";
import { API_URL } from "@/src/config";
import { EditorialBar } from "@/src/components/editorial-bar";
import { ErrorState, LoadingState } from "@/src/components/states";
import { feedMetrics, lookHandle, slideBadge, slideCount } from "@/src/lib/editorial";
import { feedImageUrl } from "@/src/lib/media";
import { theme } from "@/src/theme";

type Look = Awaited<ReturnType<typeof api.listLooks>>[number];

export default function FeedScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const metrics = feedMetrics(width);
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

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <EditorialBar onSearch={() => router.push("/search")} />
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
          columnWrapperStyle={{ gap: metrics.columnGap }}
          contentContainerStyle={{ paddingHorizontal: metrics.padding, paddingBottom: 24, paddingTop: 16 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => void load("refresh")} tintColor={theme.foreground} />
          }
          renderItem={({ item }) => {
            const badge = slideBadge(slideCount(item));
            const handle = lookHandle(item);
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={item.title}
                onPress={() => router.push({ pathname: "/look/[id]", params: { id: item.id } })}
                style={{ width: metrics.tile, marginBottom: metrics.rowGap }}
              >
                <View>
                  <Image
                    source={{ uri: feedImageUrl(API_URL, item) }}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    style={[
                      styles.image,
                      {
                        width: metrics.tile,
                        height: metrics.photoHeight,
                        borderRadius: metrics.photoRadius,
                      },
                    ]}
                  />
                  {badge ? (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{badge}</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.title}>{item.title}</Text>
                {handle ? <Text style={styles.creator}>{handle}</Text> : null}
              </Pressable>
            );
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.background },
  image: {
    backgroundColor: theme.muted,
    elevation: 0,
    shadowOpacity: 0,
  },
  badge: {
    backgroundColor: "rgba(255,255,255,0.92)",
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    position: "absolute",
    right: 8,
    top: 8,
  },
  badgeText: { color: theme.foreground, fontFamily: theme.fontSansMedium, fontSize: 11 },
  title: {
    color: theme.foreground,
    fontFamily: theme.fontDisplay,
    fontSize: 15,
    lineHeight: 19,
    marginTop: 8,
  },
  creator: {
    color: theme.meta,
    fontFamily: theme.fontSans,
    fontSize: 12,
    marginTop: 4,
  },
  empty: { flex: 1, alignItems: "center", justifyContent: "center" },
  emptyTitle: { color: theme.mutedForeground, fontFamily: theme.fontSans, fontSize: 16 },
});
