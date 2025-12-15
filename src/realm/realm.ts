import Realm from "realm";
import { PracticeSession, PracticePlace, DailyChallengeDay } from "./schemas";

let realmInstance: Realm | null = null;

export const initRealm = async () => {
  if (realmInstance) return realmInstance;

  realmInstance = await Realm.open({
    schema: [PracticeSession, PracticePlace, DailyChallengeDay],
    schemaVersion: 1,
  });

  return realmInstance;
};

export const getRealm = () => {
  if (!realmInstance) {
    throw new Error("Realm no inicializado. Llama initRealm() al arrancar.");
  }
  return realmInstance;
};
