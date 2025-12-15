import React, { useEffect } from "react";
import NetInfo from "@react-native-community/netinfo";
import { AppState } from "react-native";
import { auth } from "./config/firebase";
import { syncRealmToFirestore } from "./sync/syncRealmToFirestore";

export const AppSyncGate = () => {
  useEffect(() => {
    let unsubNet: any;

    const runSync = async () => {
      const user = auth.currentUser;
      if (!user) return;

      const net = await NetInfo.fetch();
      if (!net.isConnected) return;

      await syncRealmToFirestore(user.uid);
    };

    // al arrancar
    runSync().catch(console.log);

    // cuando vuelve internet
    unsubNet = NetInfo.addEventListener((state) => {
      if (state.isConnected) runSync().catch(console.log);
    });

    // cuando vuelve a foreground
    const subApp = AppState.addEventListener("change", (s) => {
      if (s === "active") runSync().catch(console.log);
    });

    return () => {
      if (unsubNet) unsubNet();
      subApp.remove();
    };
  }, []);

  return null;
};
