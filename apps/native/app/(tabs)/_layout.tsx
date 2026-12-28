import { SymbolView } from "expo-symbols";
import { Tabs } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { selectionHaptic } from "@/src/lib/haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { createTabButtonStyle, tabBarMetrics } from "@/src/lib/editorial";
import { theme } from "@/src/theme";

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const bar = tabBarMetrics(insets.bottom);
  return (
    <Tabs
      screenListeners={{
        tabPress: () => {
          selectionHaptic();
        },
      }}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.foreground,
        tabBarInactiveTintColor: theme.meta,
        tabBarStyle: {
          backgroundColor: theme.card,
          borderTopColor: theme.hairline,
          borderTopWidth: 1,
          height: bar.height,
          paddingBottom: bar.paddingBottom,
          paddingTop: bar.paddingTop,
          elevation: 0,
          shadowOpacity: 0,
        },
        tabBarLabelStyle: {
          fontFamily: theme.fontSansMedium,
          fontSize: 11,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: ({ color }) => (
            <SymbolView
              name={{ ios: "square.grid.2x2", android: "grid_view", web: "grid_view" }}
              tintColor={color}
              size={21}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="houses"
        options={{
          title: "Houses",
          tabBarIcon: ({ color }) => (
            <SymbolView
              name={{ ios: "building.2", android: "storefront", web: "storefront" }}
              tintColor={color}
              size={21}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="create"
        options={{
          title: "Create",
          // The 44x44 ink square is the whole control: no label under it, and the
          // button fills the tab slot so the square sits centred above the safe area.
          tabBarLabel: () => null,
          tabBarAccessibilityLabel: "Create",
          tabBarIcon: () => <CreateGlyph />,
          tabBarButton: ({ onPress, onLongPress, accessibilityState, testID }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Create"
              accessibilityState={accessibilityState}
              onLongPress={onLongPress ?? undefined}
              onPress={onPress ?? undefined}
              style={styles.createSlot}
              testID={testID}
            >
              <CreateGlyph />
            </Pressable>
          ),
        }}
      />
      <Tabs.Screen
        name="you"
        options={{
          title: "You",
          tabBarIcon: ({ color }) => (
            <SymbolView name={{ ios: "person", android: "person", web: "person" }} tintColor={color} size={21} />
          ),
        }}
      />
    </Tabs>
  );
}

function CreateGlyph() {
  return (
    <View style={createTabButtonStyle()}>
      <SymbolView name={{ ios: "plus", android: "add", web: "add" }} tintColor={theme.card} size={21} />
    </View>
  );
}

const styles = StyleSheet.create({
  createSlot: { alignItems: "center", flex: 1, justifyContent: "center" },
});
