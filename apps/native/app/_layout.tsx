import {
  Figtree_400Regular,
  Figtree_500Medium,
  Figtree_600SemiBold,
} from "@expo-google-fonts/figtree";
import {
  PlayfairDisplay_400Regular,
  PlayfairDisplay_400Regular_Italic,
} from "@expo-google-fonts/playfair-display";
import { useFonts } from "expo-font";
import { Stack, usePathname, useRouter } from "expo-router";
import { usernameGateRedirect } from "@looktag/shared";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { StatusBar } from "expo-status-bar";
import { SessionProvider, useSession } from "@/src/auth/session";
import { theme } from "@/src/theme";

export { ErrorBoundary } from "expo-router";

SplashScreen.preventAutoHideAsync();

/** Brand-new accounts pick a username before the rest of the app (same rule as web). */
function UsernameGate() {
  const session = useSession();
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (!session.ready) return;
    const path = pathname === "/username" ? "/welcome" : pathname;
    if (usernameGateRedirect({ signedIn: session.signedIn, onboarding: session.needsUsername }, path)) {
      router.replace("/username");
    }
  }, [pathname, router, session.needsUsername, session.ready, session.signedIn]);
  return null;
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Figtree_400Regular,
    Figtree_500Medium,
    Figtree_600SemiBold,
    PlayfairDisplay_400Regular,
    PlayfairDisplay_400Regular_Italic,
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) void SplashScreen.hideAsync();
  }, [loaded]);

  if (!loaded) return null;

  return (
    <SessionProvider>
      <StatusBar style="dark" />
      <UsernameGate />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.background },
          headerTintColor: theme.foreground,
          headerTitleStyle: { fontFamily: theme.fontSansMedium },
          contentStyle: { backgroundColor: theme.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="look/[id]" options={{ headerShown: false, gestureEnabled: true }} />
        <Stack.Screen name="house/[id]" options={{ headerShown: false, gestureEnabled: true }} />
        <Stack.Screen name="search" options={{ headerShown: false, gestureEnabled: true }} />
        <Stack.Screen name="sign-in" options={{ headerShown: false, presentation: "modal" }} />
        <Stack.Screen name="username" options={{ title: "Pick your username", headerBackVisible: false, gestureEnabled: false }} />
      </Stack>
    </SessionProvider>
  );
}
