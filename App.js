import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AppNavigator from './src/navigation/AppNavigator';
import { AuthProvider } from './src/context/AuthContext';
import { ImportRunProvider } from './src/context/ImportRunContext';
import { RealtimeProvider } from './src/context/RealtimeContext';
import { SyncProvider } from './src/context/SyncContext';
import { LookProvider, readLook, useLook } from './src/theme/LookProvider';
import { loadJournalFonts } from './src/theme/fonts';
import { loadScriptFont } from './src/theme/scriptFont';
import WebErrorBoundary from './src/components/WebErrorBoundary';
import NoConnectionBanner from './src/components/NoConnectionBanner';

// 076 (FR-007): phone browser only. When Google sends the person back to the page, this closes the
// sign-in step and hands the result to the screen that asked, so they land in the app signed in.
// Once, at the root; a no-op on iOS and Android, which never reach it.
if (Platform.OS === 'web') {
  WebBrowser.maybeCompleteAuthSession();
}

// 059 (FR-006, SC-004): keep the splash up until the saved look is known and the app has laid
// out in it, so a person who chose Dark never sees a White frame. Called at load, before the
// first render, as expo-splash-screen requires.
SplashScreen.preventAutoHideAsync().catch(() => {});

// 073 T011 (FR-011; US4): start loading Caveat and Playfair Display as soon as the module loads,
// in parallel with everything else here -- fire-and-forget, deliberately never awaited. Unlike
// the look above, nothing holds the splash or the first render for this: a font not finished
// loading yet draws the Default font (journalLook.js's `fontAvailable` fallback) rather than
// blocking anything, so there is nothing for the first paint to wait on. `loadJournalFonts`
// itself never throws or rejects.
loadJournalFonts();

// 084 T010: Dancing Script for the New screens' headers; same rule, never awaited, never rejects.
loadScriptFont();

const LOOK_READ_TIMEOUT_MS = 1500;

/** Light status bar text on Dark; today's 'auto' on White. */
function LookStatusBar() {
  const { look } = useLook();
  return <StatusBar style={look === 'dark' ? 'light' : 'auto'} />;
}

export default function App() {
  // null while the look is being read: nothing renders and the splash stays up.
  const [initialLook, setInitialLook] = useState(null);
  const splashHidden = useRef(false);

  useEffect(() => {
    let alive = true;
    // readLook never throws: an unreadable store reads White. A read that never settles must not
    // hold the splash forever, so it is raced against a short timeout that reads White.
    const timer = setTimeout(() => {
      if (alive) setInitialLook('white');
    }, LOOK_READ_TIMEOUT_MS);
    readLook().then((look) => {
      clearTimeout(timer);
      if (alive) setInitialLook(look);
    });
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);

  const onLayout = useCallback(() => {
    if (splashHidden.current) return;
    splashHidden.current = true;
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  if (initialLook === null) return null;

  // 076: on the phone browser a screen that throws shows "Something went wrong" and Reload, not a
  // blank page. On iOS and Android WebErrorBoundary passes its children straight through.
  return (
    <WebErrorBoundary look={initialLook}>
    <LookProvider initialLook={initialLook}>
      <SafeAreaProvider onLayout={onLayout}>
        <AuthProvider>
          {/* 080 (FR-019, FR-020): the import run lives above the screens, so leaving Import does
              not stop it; inside AuthProvider, which abandons it at sign-out. */}
          <ImportRunProvider>
          <SyncProvider>
            <RealtimeProvider>
              {Platform.OS === 'web' ? (
                // 076 (FR-009): the phone browser says plainly when there is no connection or the
                // browser cannot keep what is written. Native keeps its tree exactly as it was.
                <View style={{ flex: 1 }}>
                  <NoConnectionBanner />
                  <AppNavigator />
                </View>
              ) : (
                <AppNavigator />
              )}
              <LookStatusBar />
            </RealtimeProvider>
          </SyncProvider>
          </ImportRunProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </LookProvider>
    </WebErrorBoundary>
  );
}
