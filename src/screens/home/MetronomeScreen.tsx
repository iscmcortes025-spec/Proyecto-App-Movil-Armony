import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  Switch,
  AppState,
  AppStateStatus,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import { Accelerometer } from "expo-sensors";
import { StackNavigationProp } from "@react-navigation/stack";
import { RootStackParamList } from "../../navigation/StackNavigator";
import { useFocusEffect } from "@react-navigation/native";

// ✅ Firestore
import { auth, db } from "../../config/firebase";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";

type MetronomeNavProp = StackNavigationProp<RootStackParamList, "Metronome">;

interface Props {
  navigation: MetronomeNavProp;
}

const MetronomeScreen: React.FC<Props> = ({ navigation }) => {
  const [bpm, setBpm] = useState(96);
  const [isPlaying, setIsPlaying] = useState(false);
  const [sensorMode, setSensorMode] = useState(true);
  const [haptics, setHaptics] = useState(true);

  // Intervalos / sonido
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const soundRef = useRef<Audio.Sound | null>(null);

  // ✅ TRACKING práctica (solo cuando está INICIAR)
  const appState = useRef<AppStateStatus>(AppState.currentState);
  const playStartRef = useRef<number | null>(null); // Date.now() cuando empezó
  const totalMsRef = useRef<number>(0); // acumulado si pausas/reanudas
  const bpmStartRef = useRef<number | null>(null);

  // Evitar dobles guardados por blur/background/back simultáneo
  const savingRef = useRef<boolean>(false);

  // ----------------------------
  // 1) Cargar sonido
  // ----------------------------
  useEffect(() => {
    const loadSound = async () => {
      const { sound } = await Audio.Sound.createAsync(
        require("../../../assets/metronome.mp3")
      );
      soundRef.current = sound;
    };

    loadSound();

    return () => {
      soundRef.current?.unloadAsync();
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  // ----------------------------
  // 2) Tick
  // ----------------------------
  const playTick = async () => {
    if (soundRef.current) {
      await soundRef.current.replayAsync();
    }
    if (haptics) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
  };

  // ----------------------------
  // ✅ Guardar práctica en Firestore
  // ----------------------------
  const savePracticeIfNeeded = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return;
    if (savingRef.current) return;

    // si estaba corriendo, acumula tramo actual
    if (playStartRef.current != null) {
      totalMsRef.current += Date.now() - playStartRef.current;
      playStartRef.current = null;
    }

    const totalSeconds = Math.floor(totalMsRef.current / 1000);

    // evita guardar si fue muy poquito
    if (totalSeconds < 10) {
      totalMsRef.current = 0;
      bpmStartRef.current = null;
      return;
    }

    const bpmStart = bpmStartRef.current ?? bpm;

    savingRef.current = true;
    try {
      const ref = collection(db, "users", user.uid, "practice_sessions");
      await addDoc(ref, {
        type: "metronome",
        durationSeconds: totalSeconds,
        durationMinutes: Math.round((totalSeconds / 60) * 100) / 100,
        bpmStart,
        bpmEnd: bpm,
        createdAt: serverTimestamp(),
      });
    } catch (e) {
      console.log("savePracticeIfNeeded error:", e);
    } finally {
      totalMsRef.current = 0;
      bpmStartRef.current = null;
      savingRef.current = false;
    }
  }, [bpm]);

  // ----------------------------
  // 3) Iniciar metrónomo
  // ----------------------------
  const startMetronome = () => {
    const interval = 60000 / bpm;

    if (intervalRef.current) clearInterval(intervalRef.current);

    // tracking
    if (bpmStartRef.current == null) bpmStartRef.current = bpm;
    if (playStartRef.current == null) playStartRef.current = Date.now();

    playTick();
    intervalRef.current = setInterval(playTick, interval);

    setIsPlaying(true);
  };

  // ----------------------------
  // 4) Detener metrónomo (y guardar)
  // ----------------------------
  const stopMetronome = async (shouldSave: boolean = true) => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    setIsPlaying(false);

    if (playStartRef.current != null) {
      totalMsRef.current += Date.now() - playStartRef.current;
      playStartRef.current = null;
    }

    if (shouldSave) {
      await savePracticeIfNeeded();
    }
  };

  const toggleMetronome = () => {
    if (isPlaying) stopMetronome(true);
    else startMetronome();
  };

  // ----------------------------
  // 5) Acelerómetro: subir/bajar BPM
  // ----------------------------
  useEffect(() => {
    if (!sensorMode) {
      Accelerometer.removeAllListeners();
      return;
    }

    Accelerometer.setUpdateInterval(250);
    const subscription = Accelerometer.addListener(({ x }) => {
      if (x > 0.35) setBpm((prev) => Math.max(prev - 1, 40));
      if (x < -0.35) setBpm((prev) => Math.min(prev + 1, 220));
    });

    return () => subscription.remove();
  }, [sensorMode]);

  // ✅ Si cambia BPM mientras suena, reinicia intervalo con nuevo bpm
  useEffect(() => {
    if (!isPlaying) return;

    if (intervalRef.current) clearInterval(intervalRef.current);
    const interval = 60000 / bpm;
    intervalRef.current = setInterval(playTick, interval);

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bpm, isPlaying]);

  // ✅ Guardar al salir de la screen (blur) aunque no uses el back
  useFocusEffect(
    useCallback(() => {
      return () => {
        // al perder foco: si estaba sonando, lo paramos y guardamos
        if (isPlaying) {
          // no await aquí; hacemos best-effort
          stopMetronome(true);
        } else {
          savePracticeIfNeeded();
        }
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isPlaying, savePracticeIfNeeded])
  );

  // ✅ Pausar/guardar si app se va a background
  useEffect(() => {
    const sub = AppState.addEventListener("change", async (next) => {
      const prev = appState.current;
      appState.current = next;

      if (prev === "active" && next !== "active") {
        if (isPlaying) {
          await stopMetronome(true);
        } else {
          await savePracticeIfNeeded();
        }
      }
    });

    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, savePracticeIfNeeded]);

  const handleBack = async () => {
    if (isPlaying) await stopMetronome(true);
    else await savePracticeIfNeeded();
    navigation.goBack();
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.cardWrapper}>
        <LinearGradient colors={["#F5A1FF", "#9ED7FF"]} style={styles.card}>
          <View style={styles.cardHeader}>
            <TouchableOpacity onPress={handleBack} style={styles.headerBack}>
              <Ionicons name="chevron-back" size={22} color="#000" />
              <Text style={styles.headerTitle}>Metrónomo</Text>
            </TouchableOpacity>

            <View style={styles.iconCircle}>
              <Ionicons name="musical-notes-outline" size={22} color="#fff" />
            </View>
          </View>

          <View style={styles.bpmContainer}>
            <Text style={styles.bpmLabel}>BPM</Text>
            <Text style={styles.bpmText}>{bpm}</Text>
          </View>

          <View style={styles.optionsContainer}>
            <View style={styles.optionRow}>
              <Text style={styles.optionText}>Modo sensor (Acelerómetro)</Text>
              <Switch value={sensorMode} onValueChange={setSensorMode} />
            </View>

            <View style={styles.optionRow}>
              <Text style={styles.optionText}>Haptics (vibración)</Text>
              <Switch value={haptics} onValueChange={setHaptics} />
            </View>
          </View>

          <TouchableOpacity
            style={styles.buttonWrapper}
            onPress={toggleMetronome}
          >
            <LinearGradient
              colors={["#F36BFF", "#8FD3FF"]}
              style={styles.button}
            >
              <Text style={styles.buttonText}>
                {isPlaying ? "DETENER" : "INICIAR"}
              </Text>
            </LinearGradient>
          </TouchableOpacity>

          <View style={styles.tipBox}>
            <Ionicons name="bulb-outline" size={16} color="#FFB300" />
            <Text style={styles.tipText}>
              Inclina el teléfono: derecha ↑ BPM, izquierda ↓ BPM.
            </Text>
          </View>
        </LinearGradient>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#E5E6F0",
    alignItems: "center",
    paddingVertical: 10,
  },
  cardWrapper: { width: "92%", height: "92%" },
  card: {
    flex: 1,
    borderRadius: 24,
    padding: 20,
    justifyContent: "space-between",
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  headerBack: { flexDirection: "row", alignItems: "center" },
  headerTitle: { fontSize: 18, fontWeight: "700", marginLeft: 4 },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(255,255,255,0.3)",
    justifyContent: "center",
    alignItems: "center",
  },
  bpmContainer: { alignItems: "center" },
  bpmLabel: { color: "#333" },
  bpmText: { fontSize: 56, fontWeight: "800", color: "#111" },
  optionsContainer: { marginTop: 20, gap: 14 },
  optionRow: { flexDirection: "row", justifyContent: "space-between" },
  optionText: { fontSize: 14, color: "#222" },
  buttonWrapper: { width: "70%", alignSelf: "center", borderRadius: 999 },
  button: { paddingVertical: 12, borderRadius: 999, alignItems: "center" },
  buttonText: { color: "#fff", fontSize: 17, fontWeight: "700" },
  tipBox: {
    flexDirection: "row",
    backgroundColor: "rgba(255,255,255,0.8)",
    padding: 10,
    borderRadius: 14,
  },
  tipText: { marginLeft: 6, fontSize: 12, color: "#444" },
});

export default MetronomeScreen;
