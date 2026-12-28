import { useEffect, useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Image } from "expo-image";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { api } from "@/src/api";
import { API_URL } from "@/src/config";
import { lookHandle } from "@/src/lib/editorial";
import { feedImageUrl } from "@/src/lib/media";
import { theme } from "@/src/theme";

type Look = Awaited<ReturnType<typeof api.listLooks>>[number];

export default function SearchScreen() {
  const router = useRouter();
  const [looks, setLooks] = useState<Look[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void api
      .listLooks()
      .then((next) => {
        if (alive) setLooks(next);
      })
      .catch((err: unknown) => {
        if (alive) setError(err instanceof Error ? err.message : "Could not load looks");
      });
    return () => {
      alive = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return looks;
    return looks.filter((look) => {
      const handle = lookHandle(look).toLowerCase();
      return look.title.toLowerCase().includes(needle) || handle.includes(needle);
    });
  }, [looks, query]);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.back}>
          <SymbolView name={{ ios: "chevron.left", android: "arrow_back", web: "arrow_back" }} tintColor={theme.foreground} size={20} />
        </Pressable>
        <TextInput
          accessibilityLabel="Search looks"
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={setQuery}
          placeholder="Search looks"
          placeholderTextColor={theme.meta}
          style={styles.input}
          value={query}
        />
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        ListEmptyComponent={<Text style={styles.empty}>{query.trim() ? "No looks match." : "No looks yet."}</Text>}
        renderItem={({ item }) => {
          const handle = lookHandle(item);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.title}
              onPress={() => router.push({ pathname: "/look/[id]", params: { id: item.id } })}
              style={styles.row}
            >
              <Image
                source={{ uri: feedImageUrl(API_URL, item) }}
                contentFit="cover"
                cachePolicy="memory-disk"
                style={styles.thumb}
              />
              <View style={styles.copy}>
                <Text style={styles.title}>{item.title}</Text>
                {handle ? <Text style={styles.handle}>{handle}</Text> : null}
              </View>
            </Pressable>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.background },
  bar: {
    alignItems: "center",
    backgroundColor: theme.card,
    borderBottomColor: theme.hairline,
    borderBottomWidth: 1,
    flexDirection: "row",
    gap: 4,
    paddingRight: 12,
  },
  back: { alignItems: "center", height: 44, justifyContent: "center", width: 44 },
  input: {
    color: theme.foreground,
    flex: 1,
    fontFamily: theme.fontSans,
    fontSize: 16,
    height: 44,
  },
  list: { paddingBottom: 24, paddingTop: 8 },
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    minHeight: 68,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  thumb: { backgroundColor: theme.muted, borderRadius: 8, height: 52, width: 40 },
  copy: { flex: 1 },
  title: { color: theme.foreground, fontFamily: theme.fontDisplay, fontSize: 16 },
  handle: { color: theme.meta, fontFamily: theme.fontSans, fontSize: 12, marginTop: 2 },
  empty: { color: theme.mutedForeground, fontFamily: theme.fontSans, fontSize: 15, padding: 16 },
  error: { color: theme.destructive, fontFamily: theme.fontSans, padding: 16 },
});
