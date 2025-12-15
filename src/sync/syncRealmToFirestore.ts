import { getRealm } from "../realm/realm";
import { db } from "../config/firebase";
import { collection, addDoc, serverTimestamp } from "firebase/firestore";

type SyncResult = {
  uploaded: number;
  failed: number;
  errors: Array<{ localId?: string; message: string }>;
};

export const syncRealmToFirestore = async (
  uid: string
): Promise<SyncResult> => {
  const result: SyncResult = { uploaded: 0, failed: 0, errors: [] };

  if (!uid) {
    return {
      uploaded: 0,
      failed: 1,
      errors: [{ message: "syncRealmToFirestore: uid vacío" }],
    };
  }

  const realm = getRealm();

  // ⚠️ Realm objects() es “vivo”, mejor copiarlos a un array normal
  const pending = realm
    .objects<any>("PracticeSession")
    .filtered("synced == false")
    .slice(); // ✅ snapshot

  for (const s of pending) {
    try {
      // ✅ (Opcional pero recomendado) marca "syncing" antes de subir
      // para evitar duplicados si la app se crashea en medio
      realm.write(() => {
        s.syncing = true; // agrega este campo en tu schema si quieres usarlo
      });

      const ref = collection(db, "users", uid, "practice_sessions");

      const docRef = await addDoc(ref, {
        type: s.type,
        durationSeconds: Number(s.durationSeconds ?? 0),
        durationMinutes:
          Math.round((Number(s.durationSeconds ?? 0) / 60) * 100) / 100,
        meta: s.meta ?? null,
        // puedes guardar el id local para rastrear
        localId: s._id?.toString?.() ?? s.id ?? null,
        createdAt: serverTimestamp(),
      });

      // ✅ marca como sincronizado (y guarda id de Firestore si quieres)
      realm.write(() => {
        s.synced = true;
        s.syncedAt = new Date();
        s.syncing = false;
        s.firestoreId = docRef.id; // agrega este campo en schema si lo quieres
      });

      result.uploaded += 1;
    } catch (e: any) {
      result.failed += 1;

      // si falló, quitamos syncing para reintentar luego
      try {
        realm.write(() => {
          if (s && !s.synced) s.syncing = false;
        });
      } catch {}

      result.errors.push({
        localId: s._id?.toString?.() ?? s.id ?? undefined,
        message: e?.message ?? String(e),
      });
    }
  }

  return result;
};
