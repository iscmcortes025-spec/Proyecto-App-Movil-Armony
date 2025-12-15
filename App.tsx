import React, { useEffect, useRef, useState, useCallback } from "react";
import { NavigationContainer } from "@react-navigation/native";
import { AppState, AppStateStatus } from "react-native";
import NetInfo from "@react-native-community/netinfo";

import StackNavigator from "./src/navigation/StackNavigator";

// Firebase Auth
import { auth } from "./src/config/firebase";
import { onAuthStateChanged } from "firebase/auth";

// sync Realm -> Firestore
import { SyncService } from "./src/services/SyncService";

const App: React.FC = () => {
  const [uid, setUid] = useState<string | null>(auth.currentUser?.uid ?? null);
  const [isOnline, setIsOnline] = useState<boolean>(true);

  const syncingRef = useRef(false);
  const lastSyncAtRef = useRef<number>(0);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);

  const runSync = useCallback(async () => {
    if (!uid) return;
    if (!isOnline) return;

    // evita correr sync 10 veces seguidas
    const now = Date.now();
    if (syncingRef.current) return;
    if (now - lastSyncAtRef.current < 4000) return;

    syncingRef.current = true;

    try {
      const result = await SyncService.syncAll(uid);
      // Si quieres ver en consola:
      console.log("✅ Sync result:", result);
      lastSyncAtRef.current = Date.now();
    } catch (e) {
      console.log("❌ Sync error:", e);
    } finally {
      syncingRef.current = false;
    }
  }, [uid, isOnline]);

  // 1) Escuchar sesión (login/logout)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setUid(user?.uid ?? null);
    });
    return unsub;
  }, []);

  // 2) Escuchar internet
  useEffect(() => {
    const unsub = NetInfo.addEventListener((state) => {
      const online = !!state.isConnected && !!state.isInternetReachable;
      setIsOnline(online);

      // si volvio internet, intentamos sync
      if (online) runSync();
    });

    return () => unsub();
  }, [runSync]);

  // 3) Cuando la app vuelve a active (regresas del background)
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      const prev = appStateRef.current;
      appStateRef.current = next;

      if (prev !== "active" && next === "active") {
        runSync();
      }
    });

    return () => sub.remove();
  }, [runSync]);

  // 4) Primer sync al abrir app (si ya hay uid + internet)
  useEffect(() => {
    runSync();
  }, [runSync]);

  return (
    <NavigationContainer>
      <StackNavigator />
    </NavigationContainer>
  );
};

export default App;
