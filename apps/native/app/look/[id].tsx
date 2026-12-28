import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { Pressable, ScrollView, Share, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Image } from "expo-image";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "@/src/api";
import { useSession } from "@/src/auth/session";
import { API_URL } from "@/src/config";
import { ErrorState, LoadingState } from "@/src/components/states";
import {
  PIN_PULSE_MS,
  detailPieces,
  focusFromPin,
  focusFromRow,
  lookHandle,
  lookSlides,
  pieceChrome,
  shopButtonChrome,
  BAND,
  pieceCountLabel,
  pinThumbFrame,
  shareMessage,
  type DetailPiece,
} from "@/src/lib/editorial";
import { lightImpact, selectionHaptic } from "@/src/lib/haptics";
import { pinFramePercent } from "@/src/lib/pins";
import { openShopBrowser } from "@/src/lib/shop-browser";
import { theme } from "@/src/theme";

type Look = Awaited<ReturnType<typeof api.getLook>>;

export default function LookDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const lookId = typeof id === "string" ? id : "";
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const session = useSession();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const piecesTop = useRef(0);
  const rowOffset = useRef<Record<string, number>>({});
  const pulseToken = useRef(0);
  const [look, setLook] = useState<Look | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [pulse, setPulse] = useState<{ id: string; token: number } | null>(null);
  const [slide, setSlide] = useState(0);
  const [echoOpen, setEchoOpen] = useState(false);
  const [echoLooks, setEchoLooks] = useState<{ id: string; title: string }[] | null>(null);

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

  function scrollPieceIntoView(pieceId: string) {
    const y = piecesTop.current + (rowOffset.current[pieceId] ?? 0);
    scrollRef.current?.scrollTo({ y: Math.max(0, y - 12), animated: true });
  }

  function onPin(pieceId: string) {
    const next = focusFromPin(pieceId);
    setSelected(next.selectedId);
    selectionHaptic();
    if (next.scrollToId) scrollPieceIntoView(next.scrollToId);
  }

  function onRow(pieceId: string) {
    const next = focusFromRow(pieceId);
    setSelected(next.selectedId);
    if (next.pulseId) {
      pulseToken.current += 1;
      setPulse({ id: next.pulseId, token: pulseToken.current });
    }
    selectionHaptic();
  }

  async function toggleSave() {
    if (!session.signedIn) {
      router.push("/sign-in");
      return;
    }
    const next = !saved;
    setSaved(next);
    lightImpact();
    try {
      if (next) await api.saveLook(lookId);
      else await api.unsaveLook(lookId);
    } catch (err) {
      setSaved(!next);
      setError(err instanceof Error ? err.message : "Could not update this save");
    }
  }

  async function shareLook() {
    if (!look) return;
    lightImpact();
    try {
      await Share.share({ message: shareMessage(API_URL, look) });
    } catch {
      setError("Could not share this look");
    }
  }

  async function openEcho() {
    setEchoOpen(true);
    setEchoLooks(null);
    try {
      const result = await api.getEcho(lookId);
      setEchoLooks(result.matches.map((match) => ({ id: match.look.id, title: match.look.title })));
    } catch {
      setEchoLooks([]);
    }
  }

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  if (!look && !error) return <LoadingState label="Loading look" />;
  if (error && !look) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!look) return null;

  const slides = lookSlides(API_URL, look);
  const pieces = detailPieces(look.tags);
  const pins = look.tags.map((tag) => ({ id: tag.id, pin: pinFramePercent(tag, look), name: tag.name }));
  const handle = lookHandle(look);
  const photoHeight = width * (4 / 3);

  return (
    <View style={styles.screen}>
    <ScrollView ref={scrollRef} style={styles.screen} contentContainerStyle={styles.content}>
      <View accessibilityLabel="Look photo" style={[styles.hero, { height: photoHeight }]}>
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          style={{ height: photoHeight }}
          onMomentumScrollEnd={(event) => {
            const next = Math.round(event.nativeEvent.contentOffset.x / Math.max(width, 1));
            if (next === slide || next < 0 || next >= slides.length) return;
            setSlide(next);
            selectionHaptic();
          }}
        >
          {slides.map((item, index) => (
            <View key={item.id} style={{ width, height: photoHeight }}>
              <Image
                source={{ uri: item.uri }}
                style={styles.photo}
                contentFit="cover"
                cachePolicy="memory-disk"
                accessibilityLabel={index === 0 ? "Cover photo" : `Photo ${index + 1} of ${slides.length}`}
              />
              {item.showPins
                ? pins.map((entry, pinIndex) =>
                    entry.pin.visible ? (
                      <PinMarker
                        key={entry.id}
                        label={String(pinIndex + 1)}
                        accessibilityLabel={`Pin ${pinIndex + 1}`}
                        x={entry.pin.x}
                        y={entry.pin.y}
                        active={selected === entry.id}
                        pulseToken={pulse?.id === entry.id ? pulse.token : 0}
                        onPress={() => onPin(entry.id)}
                      />
                    ) : null,
                  )
                : null}
            </View>
          ))}
        </ScrollView>
        {slides.length > 1 ? (
          <View style={styles.progress} accessibilityLabel={`Slide ${slide + 1} of ${slides.length}`}>
            {slides.map((item, index) => (
              <View key={item.id} style={[styles.bar, index === slide && styles.barOn]} />
            ))}
          </View>
        ) : null}
      </View>

      <View style={styles.band}>
        <Text style={styles.title} accessibilityRole="header">
          {look.title}
        </Text>
        <Text style={styles.meta}>
          {[handle, pieceCountLabel(pieces.length)].filter(Boolean).join("  ·  ")}
        </Text>
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" accessibilityLabel={saved ? "Saved" : "Save"} onPress={() => void toggleSave()} style={styles.action}>
            <Text style={styles.actionText}>{saved ? "Saved" : "Save"}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Share look" onPress={() => void shareLook()} style={styles.action}>
            <Text style={styles.actionText}>Share</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Echo" onPress={() => void openEcho()} style={styles.action}>
            <Text style={styles.actionText}>Echo</Text>
          </Pressable>
        </View>
        {look.caption ? <Text style={styles.caption}>{look.caption}</Text> : null}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View
        style={styles.pieces}
        onLayout={(event) => {
          piecesTop.current = event.nativeEvent.layout.y;
        }}
      >
        {pieces.length === 0 ? <Text style={styles.muted}>No pieces on this look.</Text> : null}
        {pieces.map((piece) => (
          <PieceRow
            key={piece.id}
            piece={piece}
            cover={slides[0]?.uri ?? null}
            pin={pins.find((entry) => entry.id === piece.id)?.pin ?? null}
            selected={selected === piece.id}
            onLayout={(y) => {
              rowOffset.current[piece.id] = y;
            }}
            onPress={() => onRow(piece.id)}
            onShop={() => {
              if (piece.url) void openShopBrowser(piece.url);
            }}
          />
        ))}
      </View>
      {echoOpen ? (
        <View style={styles.echo}>
          <Text style={styles.echoTitle}>Similar looks</Text>
          {echoLooks === null ? <Text style={styles.muted}>Finding similar looks</Text> : null}
          {echoLooks && echoLooks.length === 0 ? <Text style={styles.muted}>No similar looks yet.</Text> : null}
          {echoLooks?.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={item.title}
              onPress={() => router.push({ pathname: "/look/[id]", params: { id: item.id } })}
              style={styles.echoRow}
            >
              <Text style={styles.echoName}>{item.title}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </ScrollView>
    {/* Pinned outside the ScrollView so Back and Share stay reachable while scrolling. */}
    <View pointerEvents="box-none" style={[styles.chrome, { top: insets.top + 8 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={goBack} style={styles.float}>
        <SymbolView name={{ ios: "chevron.left", android: "arrow_back", web: "arrow_back" }} tintColor="#FFFFFF" size={20} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Share" onPress={() => void shareLook()} style={styles.float}>
        <SymbolView
          name={{ ios: "square.and.arrow.up", android: "share", web: "share" }}
          tintColor="#FFFFFF"
          size={18}
        />
      </Pressable>
    </View>
    </View>
  );
}

function PieceRow({
  piece,
  cover,
  pin,
  selected,
  onPress,
  onShop,
  onLayout,
}: {
  piece: DetailPiece;
  cover: string | null;
  pin: { x: number; y: number; visible: boolean } | null;
  selected: boolean;
  onPress: () => void;
  onShop: () => void;
  onLayout: (y: number) => void;
}) {
  const chrome = pieceChrome(selected);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Piece ${piece.pinNumber} ${piece.name}`}
      accessibilityState={{ selected }}
      onPress={onPress}
      onLayout={(event) => onLayout(event.nativeEvent.layout.y)}
      style={[styles.piece, chrome]}
    >
      {piece.thumbnail ? (
        <Image source={{ uri: piece.thumbnail }} style={styles.thumb} contentFit="cover" cachePolicy="memory-disk" />
      ) : cover && pin?.visible ? (
        <View style={[styles.thumb, styles.thumbEmpty, styles.thumbCrop]}>
          <Image
            source={{ uri: cover }}
            style={[styles.thumbZoom, pinThumbFrame(pin.x, pin.y)]}
            contentFit="cover"
            cachePolicy="memory-disk"
          />
        </View>
      ) : (
        <View style={[styles.thumb, styles.thumbEmpty]} />
      )}
      <Text style={styles.pinNumber}>{piece.pinNumber}</Text>
      <View style={styles.pieceCopy}>
        <Text style={styles.pieceName}>{piece.name}</Text>
        {piece.retailer ? <Text style={styles.pieceMeta}>{piece.retailer}</Text> : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={piece.shopA11y}
        accessibilityState={{ disabled: !piece.url }}
        disabled={!piece.url}
        onPress={onShop}
        style={[styles.shop, shopButtonChrome(selected).button, !piece.url && styles.shopOff]}
      >
        <Text style={[styles.shopText, shopButtonChrome(selected).text]}>{piece.shopText}</Text>
      </Pressable>
    </Pressable>
  );
}

function PinMarker({
  label,
  accessibilityLabel,
  x,
  y,
  active,
  pulseToken,
  onPress,
}: {
  label: string;
  accessibilityLabel: string;
  x: number;
  y: number;
  active: boolean;
  pulseToken: number;
  onPress: () => void;
}) {
  const scale = useSharedValue(1);
  useEffect(() => {
    if (!pulseToken) return;
    scale.value = withSequence(
      withSpring(1.18, { duration: PIN_PULSE_MS, dampingRatio: 0.62 }),
      withSpring(1, { duration: PIN_PULSE_MS, dampingRatio: 0.72 }),
    );
  }, [pulseToken, scale]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={[styles.pinHit, { left: `${x}%`, top: `${y}%` }]}
    >
      <Animated.View style={[styles.pin, active && styles.pinOn, anim]}>
        <Text style={[styles.pinText, active && styles.pinTextOn]}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.background },
  content: { paddingBottom: 48 },
  hero: { backgroundColor: theme.muted, width: "100%" },
  photo: { height: "100%", width: "100%" },
  progress: {
    bottom: 12,
    flexDirection: "row",
    gap: 4,
    left: 16,
    position: "absolute",
    right: 16,
  },
  bar: { backgroundColor: "rgba(255,255,255,0.45)", borderRadius: 1, flex: 1, height: 2 },
  barOn: { backgroundColor: "#FFFFFF" },
  chrome: {
    zIndex: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    left: 12,
    position: "absolute",
    right: 12,
  },
  float: {
    alignItems: "center",
    backgroundColor: "rgba(17,17,17,0.72)",
    borderRadius: 12,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  band: {
    backgroundColor: BAND.surface,
    paddingBottom: 16,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  title: {
    color: BAND.title,
    fontFamily: theme.fontDisplay,
    fontSize: 32,
    lineHeight: 38,
  },
  meta: {
    color: BAND.meta,
    fontFamily: theme.fontSans,
    fontSize: 14,
    marginTop: 6,
  },
  actions: { flexDirection: "row", gap: 8, marginTop: 14 },
  action: {
    alignItems: "center",
    backgroundColor: BAND.control,
    borderColor: BAND.controlBorder,
    borderRadius: 12,
    borderWidth: 1,
    height: 44,
    justifyContent: "center",
    minWidth: 72,
    paddingHorizontal: 14,
  },
  actionText: { color: BAND.title, fontFamily: theme.fontSansMedium, fontSize: 14 },
  caption: {
    color: BAND.caption,
    fontFamily: theme.fontSans,
    fontSize: 15,
    lineHeight: 21,
    marginTop: 14,
  },
  error: { color: theme.destructive, fontFamily: theme.fontSans, marginHorizontal: 16, marginTop: 8 },
  pieces: { paddingBottom: 8, paddingTop: 12 },
  muted: { color: theme.mutedForeground, fontFamily: theme.fontSans, fontSize: 14, marginHorizontal: 16, marginTop: 4 },
  piece: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    marginHorizontal: 16,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  thumb: { borderRadius: 8, height: 44, width: 44 },
  thumbEmpty: { backgroundColor: theme.muted },
  thumbCrop: { overflow: "hidden" },
  thumbZoom: { position: "absolute" },
  pinNumber: { color: theme.foreground, fontFamily: theme.fontSansMedium, fontSize: 13, width: 16 },
  pieceCopy: { flex: 1 },
  pieceName: { color: theme.foreground, fontFamily: theme.fontSansMedium, fontSize: 15 },
  pieceMeta: { color: theme.meta, fontFamily: theme.fontSans, fontSize: 13, marginTop: 2 },
  shop: {
    alignItems: "center",
    backgroundColor: theme.foreground,
    borderRadius: 12,
    height: 44,
    justifyContent: "center",
    minWidth: 64,
    paddingHorizontal: 12,
  },
  shopOff: { opacity: 0.35 },
  shopText: { fontFamily: theme.fontSansMedium, fontSize: 14 },
  pinHit: {
    alignItems: "center",
    height: 44,
    justifyContent: "center",
    marginLeft: -22,
    marginTop: -22,
    position: "absolute",
    width: 44,
  },
  pin: {
    alignItems: "center",
    backgroundColor: theme.card,
    borderColor: theme.foreground,
    borderRadius: 14,
    borderWidth: 1,
    height: 28,
    justifyContent: "center",
    width: 28,
  },
  pinOn: { backgroundColor: theme.foreground },
  pinText: { color: theme.foreground, fontFamily: theme.fontSansMedium, fontSize: 12 },
  pinTextOn: { color: theme.card },
  echo: { paddingBottom: 12, paddingHorizontal: 16, paddingTop: 8 },
  echoTitle: { color: theme.foreground, fontFamily: theme.fontDisplay, fontSize: 20, marginBottom: 8 },
  echoRow: {
    backgroundColor: theme.card,
    borderColor: theme.hairline,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 8,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  echoName: { color: theme.foreground, fontFamily: theme.fontSansMedium, fontSize: 15 },
});
