import { useCallback, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { api } from "@/src/api";
import { useSession } from "@/src/auth/session";
import { API_URL } from "@/src/config";
import { EditorialBar } from "@/src/components/editorial-bar";
import { EmptyState, ErrorState, LoadingState } from "@/src/components/states";
import { lookHandle } from "@/src/lib/editorial";
import { feedImageUrl, absoluteMediaUrl } from "@/src/lib/media";
import { theme } from "@/src/theme";

type House = Awaited<ReturnType<typeof api.getHouse>>;

export default function HouseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const houseId = typeof id === "string" ? id : "";
  return <HouseDetail key={houseId} houseId={houseId} />;
}

function HouseDetail({ houseId }: { houseId: string }) {
  const router = useRouter();
  const session = useSession();
  const [house, setHouse] = useState<House | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [following, setFollowing] = useState(false);
  const [updating, setUpdating] = useState(false);
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const currentRequest = ++requestId.current;
    if (!houseId) {
      setError("House not found");
      return;
    }
    try {
      const next = await api.getHouse(houseId);
      if (currentRequest !== requestId.current) return;
      setHouse(next);
      setError(null);
      if (session.signedIn) {
        try {
          const follows = await api.listFollows();
          if (currentRequest !== requestId.current) return;
          setFollowing(follows.houses.some((row) => row.labelId === houseId));
        } catch {
          if (currentRequest === requestId.current) setFollowing(false);
        }
      } else {
        setFollowing(false);
      }
    } catch (err) {
      if (currentRequest === requestId.current) {
        setError(err instanceof Error ? err.message : "Could not load this House");
      }
    }
  }, [houseId, session.signedIn]);

  useFocusEffect(
    useCallback(() => {
      void load();
      return () => { requestId.current += 1; };
    }, [load]),
  );

  async function toggleFollow() {
    if (!session.signedIn) {
      router.push("/sign-in");
      return;
    }
    if (updating) return;
    setUpdating(true);
    try {
      if (following) {
        await api.unfollowHouse(houseId);
        setFollowing(false);
      } else {
        await api.followHouse(houseId);
        setFollowing(true);
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update your follow");
    } finally {
      setUpdating(false);
    }
  }

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace("/houses");
  }

  if (!house) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <EditorialBar onBack={goBack} onSearch={() => router.push("/search")} />
        {!house && !error ? <LoadingState label="Loading House" /> : null}
        {error && !house ? <ErrorState message={error} onRetry={() => void load()} /> : null}
      </SafeAreaView>
    );
  }

  const cover = house.label.coverSrc || house.styles[0]?.imageSrc;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
    <EditorialBar onBack={goBack} onSearch={() => router.push("/search")} />
    <ScrollView style={styles.safe} contentContainerStyle={styles.content}>
      {cover ? (
        <Image
          source={{ uri: absoluteMediaUrl(API_URL, cover) }}
          contentFit="cover"
          cachePolicy="memory-disk"
          style={styles.cover}
        />
      ) : null}
      <Text style={styles.title} accessibilityRole="header">{house.label.name}</Text>
      {house.label.city ? <Text style={styles.city}>{house.label.city}</Text> : null}
      {house.label.scouted ? <Text style={styles.scouted}>Scouted</Text> : null}
      {house.label.bio ? <Text style={styles.bio}>{house.label.bio}</Text> : null}
      {session.ready ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: updating }}
          disabled={updating}
          onPress={() => void toggleFollow()}
          style={styles.follow}
        >
          <Text style={styles.followText}>{updating ? "Updating" : following ? "Following" : "Follow"}</Text>
        </Pressable>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Text style={styles.section}>Looks</Text>
      {house.collection.length === 0 ? <EmptyState title="No looks yet." /> : null}
      {house.collection.map((look) => (
        <Pressable
          key={look.id}
          accessibilityRole="button"
          accessibilityLabel={look.title}
          onPress={() => router.push({ pathname: "/look/[id]", params: { id: look.id } })}
          style={styles.look}
        >
          <Image
            source={{ uri: feedImageUrl(API_URL, look) }}
            contentFit="cover"
            cachePolicy="memory-disk"
            style={styles.lookImage}
          />
          <View style={styles.lookText}>
            <Text style={styles.lookTitle}>{look.title}</Text>
            {lookHandle(look) ? <Text style={styles.lookCreator}>{lookHandle(look)}</Text> : null}
          </View>
        </Pressable>
      ))}
    </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.background },
  content: { paddingBottom: 32 },
  cover: { aspectRatio: 4 / 3, backgroundColor: theme.muted, width: "100%" },
  title: {
    color: theme.foreground,
    fontFamily: theme.fontDisplayItalic,
    fontSize: 30,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  city: { color: theme.mutedForeground, fontFamily: theme.fontSans, fontSize: 14, paddingHorizontal: 16, marginTop: 4 },
  scouted: { color: theme.mutedForeground, fontFamily: theme.fontSansMedium, fontSize: 13, paddingHorizontal: 16, marginTop: 8 },
  bio: { color: theme.foreground, fontFamily: theme.fontSans, fontSize: 15, paddingHorizontal: 16, marginTop: 10 },
  follow: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: theme.foreground,
    borderRadius: theme.radiusMd,
    justifyContent: "center",
    marginHorizontal: 16,
    marginTop: 14,
    minHeight: 44,
    paddingHorizontal: 18,
  },
  followText: { color: theme.background, fontFamily: theme.fontSansMedium, fontSize: 15 },
  error: { color: theme.destructive, fontFamily: theme.fontSans, marginHorizontal: 16, marginTop: 8 },
  section: {
    color: theme.foreground,
    fontFamily: theme.fontDisplayItalic,
    fontSize: 24,
    marginTop: 20,
    paddingHorizontal: 16,
  },
  look: {
    alignItems: "center",
    backgroundColor: theme.card,
    borderColor: theme.hairline,
    borderRadius: theme.radiusMd,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    marginHorizontal: 16,
    marginTop: 10,
    minHeight: 112,
    padding: 10,
  },
  lookImage: { backgroundColor: theme.muted, borderRadius: theme.radiusSm, height: 92, width: 69 },
  lookText: { flex: 1, gap: 4 },
  lookTitle: { color: theme.foreground, fontFamily: theme.fontDisplay, fontSize: 17, lineHeight: 22 },
  lookCreator: { color: theme.mutedForeground, fontFamily: theme.fontSans, fontSize: 13 },
});
