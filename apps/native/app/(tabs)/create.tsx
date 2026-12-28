import { useCallback, useEffect, useRef, useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type GestureResponderEvent,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { api } from "@/src/api";
import { useSession } from "@/src/auth/session";
import { EditorialBar } from "@/src/components/editorial-bar";
import { ErrorState, LoadingState } from "@/src/components/states";
import { imageDataUrl, newPin, pinPoint, validateCreateLook, type LookPinDraft } from "@/src/lib/create-look";
import { theme } from "@/src/theme";

const MAX_EDGE = 1400;

export default function CreateScreen() {
  const router = useRouter();
  const session = useSession();
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [imageSrc, setImageSrc] = useState("");
  const [photoSize, setPhotoSize] = useState({ width: 3, height: 4 });
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const [pins, setPins] = useState<LookPinDraft[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const askedSignIn = useRef(false);
  const wasSignedIn = useRef(session.signedIn);
  const [trackedSignIn, setTrackedSignIn] = useState(session.signedIn);

  const clearDraft = useCallback(() => {
    setTitle("");
    setCaption("");
    setImageSrc("");
    setPhotoSize({ width: 3, height: 4 });
    setPins([]);
    setSelected(null);
    setCreatedId(null);
    setError(null);
  }, []);

  if (session.signedIn !== trackedSignIn) {
    setTrackedSignIn(session.signedIn);
    if (!session.signedIn) clearDraft();
  }

  useEffect(() => {
    if (wasSignedIn.current && !session.signedIn) askedSignIn.current = false;
    wasSignedIn.current = session.signedIn;
    if (!session.ready || session.signedIn || askedSignIn.current) return;
    askedSignIn.current = true;
    router.push("/sign-in");
  }, [router, session.ready, session.signedIn]);

  const selectedPin = pins.find((pin) => pin.id === selected) ?? null;

  function updatePin(id: string, patch: Partial<LookPinDraft>) {
    setPins((rows) => rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  function placePin(event: GestureResponderEvent) {
    const point = pinPoint(event.nativeEvent.locationX, event.nativeEvent.locationY, frame.width, frame.height);
    if (!point) return;
    const pin = newPin(`pin-${Date.now().toString(36)}`, point.x, point.y);
    setPins((rows) => [...rows, pin]);
    setSelected(pin.id);
  }

  async function choosePhoto() {
    setError(null);
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setError("Looktag needs photo access to publish a look.");
        return;
      }
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.85,
      });
      if (picked.canceled || !picked.assets[0]) return;
      const asset = picked.assets[0];
      const resize = asset.width > MAX_EDGE ? [{ resize: { width: MAX_EDGE } }] : [];
      const rendered = await ImageManipulator.manipulateAsync(asset.uri, resize, {
        compress: 0.82,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true,
      });
      if (!rendered.base64) {
        setError("Could not read that photo.");
        return;
      }
      setImageSrc(imageDataUrl("image/jpeg", rendered.base64));
      setPhotoSize({
        width: rendered.width || asset.width || 3,
        height: rendered.height || asset.height || 4,
      });
      setPins([]);
      setSelected(null);
      setCreatedId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load that photo.");
    }
  }

  async function publish() {
    if (busy) return;
    if (!session.signedIn) {
      router.push("/sign-in");
      return;
    }
    if (session.needsUsername) {
      router.replace("/username");
      return;
    }
    const parsed = validateCreateLook({ title, caption, imageSrc, pins });
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      let id = createdId;
      if (!id) {
        const created = await api.createLook(parsed.value);
        id = created.id;
        setCreatedId(id);
      }
      await api.uploadLookImage(id, { imageSrc: parsed.value.imageSrc });
      clearDraft();
      router.push({ pathname: "/look/[id]", params: { id } });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish this look.");
    } finally {
      setBusy(false);
    }
  }

  if (!session.ready) return <LoadingState label="Loading" />;
  if (!session.signedIn) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <EditorialBar title="Create" />
        <View style={styles.prompt}>
          <Text style={styles.promptTitle}>Sign in to publish a look.</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push("/sign-in")} style={styles.primary}>
            <Text style={styles.primaryText}>Sign in</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <EditorialBar title="Create" />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.safe}>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
        <Pressable accessibilityRole="button" onPress={() => void choosePhoto()} style={styles.secondary}>
          <Text style={styles.secondaryText}>{imageSrc ? "Change photo" : "Choose photo"}</Text>
        </Pressable>
        {imageSrc ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Photo. Tap to place a piece."
            onLayout={(event) => {
              const { width, height } = event.nativeEvent.layout;
              setFrame({ width, height });
            }}
            onPress={placePin}
            style={[styles.frame, { aspectRatio: photoSize.width / photoSize.height }]}
          >
            <Image source={{ uri: imageSrc }} style={styles.photo} />
            {pins.map((pin) => (
              <Pressable
                key={pin.id}
                accessibilityRole="button"
                accessibilityLabel={pin.name.trim() || "Piece"}
                onPress={() => setSelected(pin.id)}
                style={[styles.pinHit, { left: `${pin.x}%`, top: `${pin.y}%` }]}
              >
                <View style={[styles.pin, selected === pin.id && styles.pinOn]} />
              </Pressable>
            ))}
          </Pressable>
        ) : (
          <Text style={styles.muted}>Choose a photo from your library, then tap it to place pieces.</Text>
        )}
        <Text style={styles.label}>Title</Text>
        <TextInput
          accessibilityLabel="Title"
          maxLength={160}
          onChangeText={setTitle}
          style={styles.input}
          value={title}
        />
        <Text style={styles.label}>Caption</Text>
        <TextInput
          accessibilityLabel="Caption"
          maxLength={4000}
          multiline
          onChangeText={setCaption}
          style={[styles.input, styles.caption]}
          value={caption}
        />
        {selectedPin ? (
          <View style={styles.piece}>
            <Text style={styles.section}>Piece</Text>
            <Text style={styles.label}>Name</Text>
            <TextInput
              accessibilityLabel="Piece name"
              maxLength={160}
              onChangeText={(name) => updatePin(selectedPin.id, { name })}
              style={styles.input}
              value={selectedPin.name}
            />
            <Text style={styles.label}>Retailer</Text>
            <TextInput
              accessibilityLabel="Retailer"
              maxLength={80}
              onChangeText={(retailer) => updatePin(selectedPin.id, { retailer })}
              style={styles.input}
              value={selectedPin.retailer}
            />
            <Text style={styles.label}>Shop link</Text>
            <TextInput
              accessibilityLabel="Shop link"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              onChangeText={(shopUrl) => updatePin(selectedPin.id, { shopUrl })}
              style={styles.input}
              value={selectedPin.shopUrl}
            />
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setPins((rows) => rows.filter((row) => row.id !== selectedPin.id));
                setSelected(null);
              }}
              style={styles.secondary}
            >
              <Text style={styles.secondaryText}>Remove piece</Text>
            </Pressable>
          </View>
        ) : null}
        {pins.length > 0 ? <Text style={styles.section}>Pieces</Text> : null}
        {pins.map((pin) => (
          <Pressable
            key={pin.id}
            accessibilityRole="button"
            accessibilityLabel={pin.name.trim() || "Piece"}
            onPress={() => setSelected(pin.id)}
            style={[styles.row, selected === pin.id && styles.rowOn]}
          >
            <Text style={styles.rowText}>{pin.name.trim() || "Piece"}</Text>
            {pin.retailer.trim() ? <Text style={styles.rowMeta}>{pin.retailer.trim()}</Text> : null}
          </Pressable>
        ))}
        {error ? <ErrorState message={error} /> : null}
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => void publish()}
          style={[styles.primary, busy && styles.busy]}
        >
          <Text style={styles.primaryText}>{busy ? "Publishing..." : "Publish"}</Text>
        </Pressable>
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.background },
  body: { padding: 16, paddingBottom: 40, gap: 8 },
  prompt: { flex: 1, justifyContent: "center", padding: 24, gap: 16 },
  promptTitle: {
    color: theme.foreground,
    fontFamily: theme.fontSans,
    fontSize: 16,
    textAlign: "center",
  },
  muted: { color: theme.mutedForeground, fontFamily: theme.fontSans, fontSize: 14 },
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
  caption: { minHeight: 88, paddingTop: 12, textAlignVertical: "top" },
  frame: { backgroundColor: theme.muted, borderRadius: theme.radiusMd, overflow: "hidden", width: "100%" },
  photo: { height: "100%", width: "100%" },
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
    backgroundColor: theme.card,
    borderColor: theme.foreground,
    borderRadius: 14,
    borderWidth: 1,
    height: 28,
    width: 28,
  },
  pinOn: { backgroundColor: theme.foreground },
  section: {
    color: theme.foreground,
    fontFamily: theme.fontDisplay,
    fontSize: 24,
    marginTop: 8,
  },
  piece: { gap: 8 },
  row: {
    backgroundColor: theme.card,
    borderColor: theme.hairline,
    borderRadius: theme.radiusMd,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  rowOn: { backgroundColor: theme.background, borderColor: theme.foreground },
  rowText: { color: theme.foreground, fontFamily: theme.fontSansMedium, fontSize: 15 },
  rowMeta: { color: theme.mutedForeground, fontFamily: theme.fontSans, fontSize: 13, marginTop: 2 },
  primary: {
    alignItems: "center",
    backgroundColor: theme.foreground,
    borderRadius: theme.radiusMd,
    justifyContent: "center",
    marginTop: 16,
    minHeight: 44,
  },
  primaryText: { color: theme.background, fontFamily: theme.fontSansMedium, fontSize: 16 },
  secondary: {
    alignItems: "center",
    borderColor: theme.border,
    borderRadius: theme.radiusMd,
    borderWidth: 1,
    justifyContent: "center",
    marginTop: 8,
    minHeight: 44,
  },
  secondaryText: { color: theme.foreground, fontFamily: theme.fontSansMedium, fontSize: 16 },
  busy: { opacity: 0.6 },
});
