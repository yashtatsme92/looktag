import { SymbolView } from "expo-symbols";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { theme } from "@/src/theme";

export function EditorialBar({ onSearch }: { onSearch: () => void }) {
  return (
    <View style={styles.bar}>
      <Text style={styles.wordmark} accessibilityRole="header">
        LOOKTAG
      </Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Search" onPress={onSearch} style={styles.search}>
        <SymbolView name={{ ios: "magnifyingglass", android: "search", web: "search" }} tintColor={theme.foreground} size={21} />
      </Pressable>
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
    justifyContent: "space-between",
    minHeight: 52,
    paddingLeft: 16,
    paddingRight: 6,
  },
  wordmark: {
    color: theme.foreground,
    fontFamily: theme.fontDisplay,
    fontSize: 22,
    letterSpacing: 0.6,
  },
  search: {
    alignItems: "center",
    height: 44,
    justifyContent: "center",
    width: 44,
  },
});
