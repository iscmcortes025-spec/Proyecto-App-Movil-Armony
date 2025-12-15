// src/screens/home/DailyChallengesScreen.tsx
import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
} from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  Platform,
  Alert,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { StackNavigationProp } from "@react-navigation/stack";
import { RootStackParamList } from "../../navigation/StackNavigator";
import { useFocusEffect } from "@react-navigation/native";

// ✅ Firestore
import { auth, db } from "../../config/firebase";
import {
  doc,
  setDoc,
  serverTimestamp,
  addDoc,
  collection,
  getDoc,
  getDocs,
  query,
  orderBy,
  limit,
} from "firebase/firestore";

type NavProp = StackNavigationProp<RootStackParamList, "DailyChallenges">;

interface Props {
  navigation: NavProp;
}

type ChallengeType = "lesson" | "theory" | "metronome" | "other";

type Challenge = {
  id: string;
  section: "today" | "tomorrow";
  title: string;
  description: string;
  type: ChallengeType;
  requiredMinutes?: number;
  done: boolean;
};

const pad2 = (n: number) => String(n).padStart(2, "0");
const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

const DailyChallengesScreen: React.FC<Props> = ({ navigation }) => {
  const user = auth.currentUser;

  // ✅ Retos base (si NO existe doc en Firestore, usamos esto)
  const baseChallenges: Challenge[] = useMemo(
    () => [
      {
        id: "nom-1",
        section: "today",
        title: "Reto de Hoy: Nomenclatura",
        description:
          "Identifica las 7 notas básicas y sus equivalentes en el sistema latino (C=Do, D=Re, etc).",
        type: "theory",
        done: false,
      },
      {
        id: "rit-1",
        section: "today",
        title: "Reto: Práctica de Ritmo",
        description:
          "Usa el Metrónomo (Acel.) para practicar con el pulso estable a 96 BPM por 5 minutos.",
        type: "metronome",
        requiredMinutes: 5,
        done: false,
      },
      {
        id: "tri-1",
        section: "tomorrow",
        title: "Reto de Mañana",
        description: "¡Desbloquea el Reto de Acordes Tríada!",
        type: "lesson",
        done: false,
      },
    ],
    []
  );

  const [challenges, setChallenges] = useState<Challenge[]>(baseChallenges);
  const [streak, setStreak] = useState<number>(0);

  // -----------------------------
  // ✅ TIMER SOLO PARA EL RETO CON MINUTOS (igual que tú)
  // -----------------------------
  const timedChallenge = useMemo(
    () => challenges.find((c) => c.requiredMinutes && c.section === "today"),
    [challenges]
  );

  const initialSeconds = (timedChallenge?.requiredMinutes ?? 0) * 60;
  const [timerSeconds, setTimerSeconds] = useState<number>(initialSeconds);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const savingRef = useRef(false);

  const mmss = (s: number) => {
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${pad2(m)}:${pad2(r)}`;
  };

  useEffect(() => {
    setTimerSeconds(initialSeconds);
    setTimerRunning(false);
    if (tickRef.current) clearInterval(tickRef.current);
    tickRef.current = null;
  }, [initialSeconds]);

  // -----------------------------
  // ✅ Firestore: guardar estado de retos (por día)
  // users/{uid}/daily_challenges/{YYYY-MM-DD}
  // -----------------------------
  const persistDailyState = useCallback(
    async (nextChallenges: Challenge[]) => {
      if (!user) return;
      if (savingRef.current) return;

      savingRef.current = true;
      try {
        const key = todayKey();
        const ref = doc(db, "users", user.uid, "daily_challenges", key);

        await setDoc(
          ref,
          {
            dateKey: key,
            updatedAt: serverTimestamp(),
            challenges: nextChallenges.map((c) => ({
              id: c.id,
              section: c.section,
              title: c.title,
              description: c.description,
              type: c.type,
              requiredMinutes: c.requiredMinutes ?? null,
              done: c.done,
            })),
          },
          { merge: true }
        );
      } catch (e) {
        console.log("persistDailyState error:", e);
      } finally {
        savingRef.current = false;
      }
    },
    [user]
  );

  // ✅ Guardar sesión (minutos) cuando completes timer
  const savePracticeSession = useCallback(
    async (payload: { type: string; durationSeconds: number; meta?: any }) => {
      if (!user) return;
      try {
        const ref = collection(db, "users", user.uid, "practice_sessions");
        await addDoc(ref, {
          type: payload.type,
          durationSeconds: payload.durationSeconds,
          durationMinutes:
            Math.round((payload.durationSeconds / 60) * 100) / 100,
          meta: payload.meta ?? null,
          createdAt: serverTimestamp(),
        });
      } catch (e) {
        console.log("savePracticeSession error:", e);
      }
    },
    [user]
  );

  const setDone = (id: string, done: boolean) => {
    setChallenges((prev) => {
      const next = prev.map((c) => (c.id === id ? { ...c, done } : c));
      persistDailyState(next);
      return next;
    });
  };

  // -----------------------------
  // ✅ CARGAR estado del día desde Firestore (ESTO TE FALTABA)
  // -----------------------------
  const loadTodayState = useCallback(async () => {
    if (!user) return;

    try {
      const key = todayKey();
      const ref = doc(db, "users", user.uid, "daily_challenges", key);
      const snap = await getDoc(ref);

      if (!snap.exists()) {
        // No existe doc -> usamos retos base
        setChallenges(baseChallenges);
        return;
      }

      const data = snap.data() as any;
      const saved = Array.isArray(data?.challenges) ? data.challenges : [];

      // Merge: usa baseChallenges pero aplica done de lo guardado
      const merged = baseChallenges.map((b) => {
        const found = saved.find((x: any) => x.id === b.id);
        return found ? { ...b, done: !!found.done } : b;
      });

      setChallenges(merged);
    } catch (e) {
      console.log("loadTodayState error:", e);
    }
  }, [user, baseChallenges]);

  // -----------------------------
  // ✅ CALCULAR RACHA REAL (últimos días consecutivos)
  // Regla simple: cuenta días consecutivos donde existe doc del día
  // y al menos 1 reto de "today" está done (puedes cambiar la regla)
  // -----------------------------
  const loadStreak = useCallback(async () => {
    if (!user) return;

    try {
      const ref = collection(db, "users", user.uid, "daily_challenges");
      const q = query(ref, orderBy("dateKey", "desc"), limit(60));
      const snap = await getDocs(q);

      const docs = snap.docs.map((d) => d.data() as any);

      // helper para restar días
      const toKey = (date: Date) =>
        `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(
          date.getDate()
        )}`;

      let count = 0;
      let cursor = new Date();

      // Vamos día por día hacia atrás
      for (let i = 0; i < 60; i++) {
        const key = toKey(cursor);
        const day = docs.find((x) => x.dateKey === key);

        if (!day) break;

        const ch = Array.isArray(day.challenges) ? day.challenges : [];
        const todayChallenges = ch.filter((c: any) => c.section === "today");

        // ✅ Regla de racha:
        // "si completó al menos 1 reto de hoy"
        const ok = todayChallenges.some((c: any) => c.done === true);

        if (!ok) break;

        count++;
        cursor.setDate(cursor.getDate() - 1);
      }

      setStreak(count);
    } catch (e) {
      console.log("loadStreak error:", e);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      loadTodayState();
      loadStreak();
      return () => stopTimer();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [loadTodayState, loadStreak])
  );

  // -----------------------------
  // ✅ TIMER LOGIC
  // -----------------------------
  const stopTimer = () => {
    setTimerRunning(false);
    if (tickRef.current) clearInterval(tickRef.current);
    tickRef.current = null;
  };

  const startTimer = () => {
    if (!timedChallenge) return;
    if (timedChallenge.done) return;

    setTimerRunning(true);
    if (tickRef.current) clearInterval(tickRef.current);

    tickRef.current = setInterval(() => {
      setTimerSeconds((s) => {
        if (s <= 1) return 0;
        return s - 1;
      });
    }, 1000);
  };

  const resetTimer = () => {
    stopTimer();
    setTimerSeconds(initialSeconds);
  };

  useEffect(() => {
    if (!timedChallenge) return;

    if (timerSeconds === 0 && timerRunning) {
      stopTimer();

      setDone(timedChallenge.id, true);

      savePracticeSession({
        type: "daily_challenge",
        durationSeconds: (timedChallenge.requiredMinutes ?? 0) * 60,
        meta: {
          challengeId: timedChallenge.id,
          title: timedChallenge.title,
          kind: timedChallenge.type,
          bpmHint: 96,
        },
      });

      Alert.alert(
        "¡Reto completado!",
        "Excelente, se registraron tus 5 minutos ✅"
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerSeconds]);

  // -----------------------------
  // ✅ NAVEGACIÓN POR RETO
  // -----------------------------
  const openChallenge = (c: Challenge) => {
    if (c.type === "metronome") {
      navigation.navigate("Metronome");
      return;
    }
    if (c.type === "lesson") {
      navigation.navigate("TheoryLessonDetail", {
        lessonName: "Teoría Musical",
      });
      return;
    }
    if (c.type === "theory") {
      navigation.navigate("LessonDetail", { lessonName: "Lecciones" });
      return;
    }
    Alert.alert("Reto", "Aquí podrías abrir una pantalla específica del reto.");
  };

  const todayList = challenges.filter((c) => c.section === "today");
  const tomorrowList = challenges.filter((c) => c.section === "tomorrow");

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.screenPad}>
        {/* HEADER */}
        <LinearGradient
          colors={["#E860FF", "#60AFFF"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.header}
        >
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.backBtn}
          >
            <Ionicons name="chevron-back" size={24} color="#111" />
          </TouchableOpacity>

          <Text style={styles.headerTitle}>Retos diarios</Text>

          <View style={styles.headerIconWrap}>
            <View style={styles.headerIconInner}>
              <Ionicons name="calendar-outline" size={22} color="#222" />
            </View>
          </View>
        </LinearGradient>

        {/* CARD RACHA */}
        <LinearGradient
          colors={["#F4B0FF", "#A9E2FF"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.streakCard}
        >
          <Text style={styles.streakLabel}>TU RACHA ACTUAL</Text>
          <Text style={styles.streakValue}>{streak}</Text>
          <View style={styles.streakRow}>
            <Text style={styles.streakSub}>
              ¡Sigue practicando para no perder tu racha!
            </Text>
            <View style={styles.pill}>
              <Text style={styles.pillText}>Pendiente</Text>
            </View>
          </View>
        </LinearGradient>

        {/* RETO DE HOY */}
        <Text style={styles.sectionTitle}>Reto de hoy</Text>

        {todayList.map((c) => {
          const isTimed = !!c.requiredMinutes;

          return (
            <TouchableOpacity
              key={c.id}
              activeOpacity={0.9}
              onPress={() => openChallenge(c)}
              style={styles.challengeCard}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.challengeTitle}>{c.title}</Text>
                <Text style={styles.challengeDesc}>{c.description}</Text>

                {isTimed && (
                  <View style={styles.timerRow}>
                    <View style={styles.timerBadge}>
                      <Ionicons name="time-outline" size={16} color="#222" />
                      <Text style={styles.timerText}>{mmss(timerSeconds)}</Text>
                    </View>

                    {!c.done && (
                      <View style={styles.timerBtns}>
                        <TouchableOpacity
                          onPress={() =>
                            timerRunning ? stopTimer() : startTimer()
                          }
                          style={styles.timerBtn}
                          activeOpacity={0.85}
                        >
                          <Text style={styles.timerBtnText}>
                            {timerRunning ? "Pausar" : "Iniciar"}
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          onPress={resetTimer}
                          style={[styles.timerBtn, styles.timerBtnGhost]}
                          activeOpacity={0.85}
                        >
                          <Text
                            style={[
                              styles.timerBtnText,
                              styles.timerBtnTextGhost,
                            ]}
                          >
                            Reset
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                )}
              </View>

              <TouchableOpacity
                onPress={() => setDone(c.id, !c.done)}
                activeOpacity={0.85}
                style={styles.doneBtn}
              >
                {c.done ? (
                  <View style={styles.doneCircleOn}>
                    <Ionicons name="checkmark" size={18} color="#fff" />
                  </View>
                ) : (
                  <View style={styles.doneCircleOff} />
                )}
              </TouchableOpacity>
            </TouchableOpacity>
          );
        })}

        {/* RETO DE MAÑANA */}
        <Text style={styles.sectionTitle}>Reto de Mañana</Text>

        {tomorrowList.map((c) => (
          <TouchableOpacity
            key={c.id}
            activeOpacity={0.9}
            onPress={() => openChallenge(c)}
            style={styles.challengeCard}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.challengeTitle}>{c.title}</Text>
              <Text style={styles.challengeDesc}>{c.description}</Text>
            </View>

            <View style={styles.doneBtn}>
              <View style={styles.doneCircleOff} />
            </View>
          </TouchableOpacity>
        ))}

        {/* BOTÓN */}
        <TouchableOpacity
          onPress={() => navigation.navigate("Home")}
          activeOpacity={0.9}
          style={styles.ctaWrap}
        >
          <LinearGradient
            colors={["#E860FF", "#60AFFF"]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.cta}
          >
            <Text style={styles.ctaText}>Volver a Inicio →</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

export default DailyChallengesScreen;

// estilos igual que los tuyos
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#EFEFEF" },
  screenPad: { padding: 14 },

  header: {
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.65)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    flex: 1,
    marginLeft: 10,
    fontSize: 22,
    fontWeight: "900",
    color: "#111",
  },
  headerIconWrap: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: "rgba(255,255,255,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerIconInner: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },

  streakCard: {
    marginTop: 14,
    borderRadius: 16,
    padding: 14,
  },
  streakLabel: {
    fontSize: 12,
    fontWeight: "900",
    color: "#2B2B2B",
    textAlign: "center",
    letterSpacing: 0.4,
  },
  streakValue: {
    marginTop: 6,
    fontSize: 30,
    fontWeight: "900",
    color: "#111",
    textAlign: "center",
  },
  streakRow: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  streakSub: { flex: 1, fontSize: 12, color: "#222" },
  pill: {
    backgroundColor: "rgba(255,255,255,0.75)",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  pillText: { fontSize: 12, fontWeight: "800", color: "#333" },

  sectionTitle: {
    marginTop: 14,
    fontSize: 14,
    fontWeight: "800",
    color: "#1C1C1C",
  },

  challengeCard: {
    marginTop: 10,
    backgroundColor: "#EDE7F6",
    borderRadius: 16,
    padding: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  challengeTitle: {
    fontSize: 13,
    fontWeight: "900",
    color: "#111",
    marginBottom: 6,
  },
  challengeDesc: {
    fontSize: 12,
    color: "#333",
    lineHeight: 17,
  },

  doneBtn: {
    paddingTop: 2,
    paddingLeft: 6,
  },
  doneCircleOff: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.8)",
    borderWidth: 2,
    borderColor: "rgba(0,0,0,0.10)",
  },
  doneCircleOn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#34C759",
    alignItems: "center",
    justifyContent: "center",
    ...Platform.select({
      android: { elevation: 2 },
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.2,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
      },
    }),
  },

  timerRow: { marginTop: 10, gap: 10 },
  timerBadge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(255,255,255,0.7)",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
  },
  timerText: { fontSize: 12, fontWeight: "900", color: "#111" },
  timerBtns: { flexDirection: "row", gap: 10 },
  timerBtn: {
    backgroundColor: "rgba(255,255,255,0.95)",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  timerBtnText: { fontSize: 12, fontWeight: "900", color: "#111" },
  timerBtnGhost: { backgroundColor: "rgba(255,255,255,0.55)" },
  timerBtnTextGhost: { color: "#333" },

  ctaWrap: { marginTop: 16, borderRadius: 14, overflow: "hidden" },
  cta: { paddingVertical: 12, alignItems: "center", justifyContent: "center" },
  ctaText: { color: "#FFF", fontWeight: "900", fontSize: 14 },
});
