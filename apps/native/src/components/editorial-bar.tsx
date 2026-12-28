import { SymbolView } from "expo-symbols";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { theme } from "@/src/theme";

/**
 * Editorial top bar: white surface, 1px #E5E5E5 hairline, Playfair Display left.
 * Feed and Houses show the LOOKTAG wordmark with Search; other tabs pass a title,
 * pushed screens pass onBack.
 */
export function EditorialBar({
  onSearch,
  onBack,
  title,
  backIcon = "back",
}: {
  onSearch?: () => void;
  onBack?: () => void;
  title?: string;
  /** "close" for modal sheets such as Sign in. */
  backIcon?: "back" | "close";
}) {
  return (
    <View style={[styles.bar, onBack ? styles.withBack : null]}>
      {onBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={backIcon === "close" ? "Close" : "Back"}
          onPress={onBack}
          style={styles.icon}
        >
          <SymbolView
            name={
              backIcon === "close"
                ? { ios: "xmark", android: "close", web: "close" }
                : { ios: "chevron.left", android: "arrow_back", web: "arrow_back" }
            }
            tintColor={theme.foreground}
            size={backIcon === "close" ? 18 : 20}
          />
        </Pressable>
      ) : null}
      <Text style={[styles.wordmark, title ? styles.title : null]} accessibilityRole="header" numberOfLines={1}>
        {title ?? "LOOKTAG"}
      </Text>
      {onSearch ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Search" onPress={onSearch} style={styles.icon}>
          <SymbolView name={{ ios: "magnifyingglass", android: "search", web: "search" }} tintColor={theme.foreground} size={21} />
        </Pressable>
      ) : (
        <View style={styles.icon} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    alignItems: "center",
    backgroundColor: theme.card,
    borderBottomColor: theme.hairline,
    borderBottomWidth: 1,
    flexDirection: "row",
    minHeight: 52,
    paddingLeft: 16,
    paddingRight: 6,
  },
  withBack: { paddingLeft: 6 },
  wordmark: {
    color: theme.foreground,
    flex: 1,
    fontFamily: theme.fontDisplay,
    fontSize: 22,
    letterSpacing: 0.6,
  },
  title: { letterSpacing: 0 },
  icon: {
    alignItems: "center",
    height: 44,
    justifyContent: "center",
    width: 44,
  },
});
