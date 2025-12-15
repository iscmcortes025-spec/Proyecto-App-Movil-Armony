import { BSON } from "realm";

type SyncState = "pending" | "syncing" | "synced" | "error";

export class PracticeSession extends Realm.Object<PracticeSession> {
  _id!: BSON.ObjectId;

  type!: string;
  durationSeconds!: number;
  createdAt!: Date;

  lessonName?: string;
  temaId?: number;

  bpmStart?: number;
  bpmEnd?: number;

  meta?: string;

  syncState!: SyncState;
  syncError?: string;
  firestoreId?: string;

  static schema: Realm.ObjectSchema = {
    name: "PracticeSession",
    primaryKey: "_id",
    properties: {
      _id: "objectId",
      type: "string",
      durationSeconds: "int",
      createdAt: "date",

      lessonName: "string?",
      temaId: "int?",
      bpmStart: "int?",
      bpmEnd: "int?",
      meta: "mixed?",

      syncState: "string",
      syncError: "string?",
      firestoreId: "string?",
    },
  };
}

export class PracticePlace extends Realm.Object<PracticePlace> {
  _id!: BSON.ObjectId;

  lat!: number;
  lng!: number;
  createdAt!: Date;
  address?: string;

  syncState!: SyncState;
  syncError?: string;
  firestoreId?: string;

  static schema: Realm.ObjectSchema = {
    name: "PracticePlace",
    primaryKey: "_id",
    properties: {
      _id: "objectId",
      lat: "double",
      lng: "double",
      createdAt: "date",
      address: "string?",

      syncState: "string",
      syncError: "string?",
      firestoreId: "string?",
    },
  };
}

export class DailyChallengeDay extends Realm.Object<DailyChallengeDay> {
  _id!: BSON.ObjectId;

  dateKey!: string;
  updatedAt!: Date;
  challengesJson!: string;

  syncState!: SyncState;
  syncError?: string;

  static schema: Realm.ObjectSchema = {
    name: "DailyChallengeDay",
    primaryKey: "_id",
    properties: {
      _id: "objectId",
      dateKey: "string",
      updatedAt: "date",
      challengesJson: "string",

      syncState: "string",
      syncError: "string?",
    },
  };
}
