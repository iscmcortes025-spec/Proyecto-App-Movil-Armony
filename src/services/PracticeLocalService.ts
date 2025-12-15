// src/services/practiceLocalService.ts
import { BSON } from "realm";
import { getRealm } from "../realm/realm";

export const PracticeLocalService = {
  addSession: (payload: {
    type: string;
    durationSeconds: number;
    createdAt?: Date;
    lessonName?: string;
    temaId?: number;
    bpmStart?: number;
    bpmEnd?: number;
    meta?: any;
  }) => {
    const realm = getRealm();
    realm.write(() => {
      realm.create("PracticeSession", {
        _id: new BSON.ObjectId(),
        type: payload.type,
        durationSeconds: Math.max(0, Math.floor(payload.durationSeconds)),
        createdAt: payload.createdAt ?? new Date(),

        lessonName: payload.lessonName ?? null,
        temaId: payload.temaId ?? null,
        bpmStart: payload.bpmStart ?? null,
        bpmEnd: payload.bpmEnd ?? null,
        meta: payload.meta ? JSON.stringify(payload.meta) : null,

        syncState: "pending",
        syncError: null,
        firestoreId: null,
      });
    });
  },

  addPlace: (payload: {
    lat: number;
    lng: number;
    address?: string | null;
    createdAt?: Date;
  }) => {
    const realm = getRealm();
    realm.write(() => {
      realm.create("PracticePlace", {
        _id: new BSON.ObjectId(),
        lat: payload.lat,
        lng: payload.lng,
        address: payload.address ?? null,
        createdAt: payload.createdAt ?? new Date(),

        syncState: "pending",
        syncError: null,
        firestoreId: null,
      });
    });
  },

  upsertDailyChallenges: (payload: { dateKey: string; challenges: any[] }) => {
    const realm = getRealm();
    const now = new Date();

    const existing = realm
      .objects<any>("DailyChallengeDay")
      .filtered("dateKey == $0", payload.dateKey)[0];

    realm.write(() => {
      if (existing) {
        existing.updatedAt = now;
        existing.challengesJson = JSON.stringify(payload.challenges);
        existing.syncState = "pending";
        existing.syncError = null;
      } else {
        realm.create("DailyChallengeDay", {
          _id: new BSON.ObjectId(),
          dateKey: payload.dateKey,
          updatedAt: now,
          challengesJson: JSON.stringify(payload.challenges),
          syncState: "pending",
          syncError: null,
        });
      }
    });
  },

  getLastPlaces: (limit = 5) => {
    const realm = getRealm();
    const items = realm.objects<any>("PracticePlace").sorted("createdAt", true);
    return Array.from(items.slice(0, limit)).map((p) => ({
      id: String(p._id),
      lat: p.lat,
      lng: p.lng,
      address: p.address ?? null,
      createdAt: p.createdAt,
    }));
  },

  getLastSessions: (limit = 3) => {
    const realm = getRealm();
    const items = realm
      .objects<any>("PracticeSession")
      .sorted("createdAt", true);

    return Array.from(items.slice(0, limit)).map((s) => ({
      id: String(s._id),
      type: s.type,
      durationSeconds: s.durationSeconds,
      createdAt: s.createdAt,
      lessonName: s.lessonName ?? null,
    }));
  },

  getProgress: (minSecondsForDay = 5 * 60) => {
    const realm = getRealm();
    const sessions = realm.objects<any>("PracticeSession");

    let totalSeconds = 0;
    const dayTotals = new Map<string, number>();

    const pad2 = (n: number) => String(n).padStart(2, "0");
    const dayKeyLocal = (d: Date) =>
      `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

    for (const s of sessions) {
      const secs = Number(s.durationSeconds ?? 0);
      if (!Number.isFinite(secs) || secs <= 0) continue;
      const d: Date = s.createdAt;
      if (!d) continue;

      totalSeconds += secs;
      const key = dayKeyLocal(d);
      dayTotals.set(key, (dayTotals.get(key) ?? 0) + secs);
    }

    let streak = 0;
    const cursor = new Date();
    cursor.setHours(0, 0, 0, 0);

    while (true) {
      const key = dayKeyLocal(cursor);
      const daySec = dayTotals.get(key) ?? 0;
      if (daySec >= minSecondsForDay) {
        streak += 1;
        cursor.setDate(cursor.getDate() - 1);
      } else break;
    }

    return { totalSeconds, streakDays: streak };
  },
};
