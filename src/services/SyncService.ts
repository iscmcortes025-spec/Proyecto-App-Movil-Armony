import { getRealm } from "../realm/realm";
import { db } from "../config/firebase";
import {
  addDoc,
  collection,
  doc,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";

type SyncResult = {
  sessions: { uploaded: number; failed: number };
  places: { uploaded: number; failed: number };
  daily: { uploaded: number; failed: number };
};

const safeJsonParse = (s: any) => {
  if (!s) return null;
  try {
    return JSON.parse(String(s));
  } catch {
    return null;
  }
};

export const SyncService = {
  //  sincroniza todo lo pendiente
  syncAll: async (uid: string): Promise<SyncResult> => {
    const sessions = await SyncService.syncPracticeSessions(uid);
    const places = await SyncService.syncPracticePlaces(uid);
    const daily = await SyncService.syncDailyChallenges(uid);

    return { sessions, places, daily };
  },

  // ---------------------------
  // 1) PRACTICE SESSIONS
  // ---------------------------
  syncPracticeSessions: async (uid: string) => {
    const realm = getRealm();

    // snapshot para evitar lista viva
    const pending = realm
      .objects<any>("PracticeSession")
      .filtered("syncState == $0", "pending")
      .slice();

    let uploaded = 0;
    let failed = 0;

    for (const s of pending) {
      try {
        // marca como syncing antes de subir
        realm.write(() => {
          s.syncState = "syncing";
          s.syncError = null;
        });

        const ref = collection(db, "users", uid, "practice_sessions");

        const durationSeconds = Number(s.durationSeconds ?? 0);

        const docRef = await addDoc(ref, {
          type: s.type,
          durationSeconds,
          durationMinutes: Math.round((durationSeconds / 60) * 100) / 100,

          lessonName: s.lessonName ?? null,
          temaId: s.temaId ?? null,
          bpmStart: s.bpmStart ?? null,
          bpmEnd: s.bpmEnd ?? null,

          // meta en Realm lo guardas como string JSON
          meta: safeJsonParse(s.meta),

          // trazabilidad
          localId: s._id?.toString?.() ?? null,

          createdAt: serverTimestamp(),
        });

        realm.write(() => {
          s.syncState = "synced";
          s.syncError = null;
          s.firestoreId = docRef.id;
        });

        uploaded += 1;
      } catch (e: any) {
        failed += 1;

        realm.write(() => {
          s.syncState = "error";
          s.syncError = e?.message ?? String(e);
        });
      }
    }

    return { uploaded, failed };
  },

  // ---------------------------
  // 2) PRACTICE PLACES (GPS)
  // ---------------------------
  syncPracticePlaces: async (uid: string) => {
    const realm = getRealm();

    const pending = realm
      .objects<any>("PracticePlace")
      .filtered("syncState == $0", "pending")
      .slice();

    let uploaded = 0;
    let failed = 0;

    for (const p of pending) {
      try {
        realm.write(() => {
          p.syncState = "syncing";
          p.syncError = null;
        });

        const ref = collection(db, "users", uid, "practice_places");

        const docRef = await addDoc(ref, {
          lat: p.lat,
          lng: p.lng,
          address: p.address ?? null,
          localId: p._id?.toString?.() ?? null,
          createdAt: serverTimestamp(),
        });

        realm.write(() => {
          p.syncState = "synced";
          p.syncError = null;
          p.firestoreId = docRef.id;
        });

        uploaded += 1;
      } catch (e: any) {
        failed += 1;
        realm.write(() => {
          p.syncState = "error";
          p.syncError = e?.message ?? String(e);
        });
      }
    }

    return { uploaded, failed };
  },

  // ---------------------------
  // 3) DAILY CHALLENGES (por día)
  // ---------------------------
  syncDailyChallenges: async (uid: string) => {
    const realm = getRealm();

    const pending = realm
      .objects<any>("DailyChallengeDay")
      .filtered("syncState == $0", "pending")
      .slice();

    let uploaded = 0;
    let failed = 0;

    for (const d of pending) {
      try {
        realm.write(() => {
          d.syncState = "syncing";
          d.syncError = null;
        });

        // aquí usamos doc fijo por dateKey
        const ref = doc(db, "users", uid, "daily_challenges", d.dateKey);

        await setDoc(
          ref,
          {
            dateKey: d.dateKey,
            challenges: safeJsonParse(d.challengesJson) ?? [],
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );

        realm.write(() => {
          d.syncState = "synced";
          d.syncError = null;
        });

        uploaded += 1;
      } catch (e: any) {
        failed += 1;
        realm.write(() => {
          d.syncState = "error";
          d.syncError = e?.message ?? String(e);
        });
      }
    }

    return { uploaded, failed };
  },
};
