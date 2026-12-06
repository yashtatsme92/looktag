import { useCallback, useState } from "react";
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { api } from "@/src/api";
import { useSession } from "@/src/auth/session";
import { API_URL } from "@/src/config";
import { ErrorState, LoadingState } from "@/src/components/states";
import { detailImageUrl } from "@/src/lib/media";
import { pieceDisplay } from "@/src/lib/piece-display";
import { pinFramePercent } from "@/src/lib/pins";
import { theme } from "@/src/theme";

type Look = Awaited<ReturnType<typeof api.getLook>>;

export default function LookDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const lookId = typeof id === "string" ? id : "";
  const session = useSession();
  const [look, setLook] = useState<Look | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!lookId) return;
    try {
      const next = await api.getLook(lookId);
      setLook(next);
      setError(null);
      if (session.signedIn) {
        try {
          const saves = await api.listSaves();
          setSaved(saves.saves.some((row) => row.lookId === lookId));
        } catch {
          setSaved(false);
        }
      } else {
        setSaved(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load this look");
    }
  }, [lookId, session.signedIn]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function toggleSave() {
    if (!session.signedIn || saving) return;
    setSaving(true);
    try {
      if (saved) {
        await api.unsaveLook(lookId);
        setSaved(false);
      } else {
        await api.saveLook(lookId);
        setSaved(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update this save");
    } finally {
      setSaving(false);
    }
  }

  if (!look && !error) return <LoadingState label="Loading look" />;
  if (error && !look) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!look) return null;

  const pieces = look.tags.map((tag) => ({ tag, pin: pinFramePercent(tag, look), row: pieceDisplay(tag) }));
  const primaryShop = pieces.find((piece) => piece.row.url && piece.row.shopLabel)?.row;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.frame}>
        <Image source={{ uri: detailImageUrl(API_URL, look) }} style={styles.photo} />
        {pieces.map(({ tag, pin }) =>
          pin.visible ? (
            <Pressable
              key={tag.id}
              accessibilityRole="button"
              accessibilityLabel={tag.name || "Piece"}
              onPress={() => setSelected(tag.id)}
              style={[styles.pinHit, { left: `${pin.x}%`, top: `${pin.y}%` }]}
            >
              <View style={[styles.pin, selected === tag.id && styles.pinOn]} />
            </Pressable>
          ) : null,
        )}
      </View>
      {primaryShop?.url && primaryShop.shopLabel ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={primaryShop.shopLabel}
          onPress={() => void Linking.openURL(primaryShop.url!)}
          style={styles.primaryShop}
        >
          <Text style={styles.shopText}>{primaryShop.shopLabel}</Text>
        </Pressable>
      ) : null}
      <Text style={styles.title}>{look.title}</Text>
      {look.creator ? <Text style={styles.creator}>{look.creator}</Text> : null}
      {look.caption ? <Text style={styles.caption}>{look.caption}</Text> : null}
      {session.signedIn ? (
        <Pressable accessibilityRole="button" onPress={() => void toggleSave()} style={styles.save}>
          <Text style={styles.saveText}>{saving ? "Saving" : saved ? "Saved" : "Save"}</Text>
        </Pressable>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Text style={styles.section}>Pieces</Text>
      {pieces.length === 0 ? <Text style={styles.muted}>No pieces on this look.</Text> : null}
      {pieces.map(({ row }) => (
        <View key={row.id} style={[styles.piece, selected === row.id && styles.pieceOn]}>
          <Text style={styles.pieceName}>{row.name}</Text>
          {row.retailer ? <Text style={styles.pieceMeta}>{row.retailer}</Text> : null}
          {row.url && row.shopLabel && row.id !== primaryShop?.id ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={row.shopLabel}
              onPress={() => void Linking.openURL(row.url!)}
              style={styles.shop}
            >
              <Text style={styles.shopText}>{row.shopLabel}</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.background },
  content: { paddingBottom: 40 },
  frame: { backgroundColor: theme.muted, aspectRatio: 3 / 4, width: "100%" },
  photo: { width: "100%", height: "100%" },
  pinHit: {
    position: "absolute",
    width: 44,
    height: 44,
    marginLeft: -22,
    marginTop: -22,
    alignItems: "center",
    justifyContent: "center",
  },
  pin: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.foreground,
  },
  pinOn: { backgroundColor: theme.foreground },
  title: {
    color: theme.foreground,
    fontFamily: theme.fontDisplayItalic,
    fontSize: 28,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  creator: {
    color: theme.mutedForeground,
    fontFamily: theme.fontSans,
    fontSize: 14,
    paddingHorizontal: 16,
    marginTop: 4,
  },
  caption: {
    color: theme.foreground,
    fontFamily: theme.fontSans,
    fontSize: 15,
    paddingHorizontal: 16,
    marginTop: 8,
  },
  save: {
    alignSelf: "flex-start",
    backgroundColor: theme.foreground,
    borderRadius: theme.radiusMd,
    marginHorizontal: 16,
    marginTop: 16,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  saveText: { color: theme.background, fontFamily: theme.fontSansMedium, fontSize: 15 },
  error: { color: theme.destructive, fontFamily: theme.fontSans, marginHorizontal: 16, marginTop: 8 },
  section: {
    color: theme.foreground,
    fontFamily: theme.fontDisplayItalic,
    fontSize: 22,
    marginTop: 20,
    paddingHorizontal: 16,
  },
  muted: { color: theme.mutedForeground, fontFamily: theme.fontSans, paddingHorizontal: 16, marginTop: 8 },
  piece: {
    backgroundColor: theme.card,
    borderRadius: theme.radiusLg,
    marginHorizontal: 16,
    marginTop: 10,
    padding: 14,
  },
  pieceOn: { borderColor: theme.foreground, borderWidth: 1 },
  pieceName: { color: theme.foreground, fontFamily: theme.fontSansMedium, fontSize: 16 },
  pieceMeta: { color: theme.mutedForeground, fontFamily: theme.fontSans, fontSize: 14, marginTop: 4 },
  primaryShop: {
    alignItems: "center",
    backgroundColor: theme.foreground,
    borderRadius: theme.radiusMd,
    marginHorizontal: 16,
    marginTop: 12,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  shop: {
    alignItems: "center",
    backgroundColor: theme.foreground,
    borderRadius: theme.radiusMd,
    marginTop: 12,
    minHeight: 44,
    justifyContent: "center",
  },
  shopText: { color: theme.background, fontFamily: theme.fontSansMedium, fontSize: 15 },
});
