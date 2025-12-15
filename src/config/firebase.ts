// src/config/firebase.ts
import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";

// 🔹 Configuración Firebase
const firebaseConfig = {
  apiKey: "AIzaSyAXzgGzR2_sqhQh-zaC-Y-nljEfq4cwn7s",
  authDomain: "armony-app-9be41.firebaseapp.com",
  projectId: "armony-app-9be41",
  storageBucket: "armony-app-9be41.firebasestorage.app",
  messagingSenderId: "463736413684",
  appId: "1:463736413684:web:aefef6609b10b6ce28ada1",
};

// 🔹 Inicializar app (safe para hot reload)
export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

// 🔹 Firestore
export const db = getFirestore(app);

// 🔹 Auth (SIN persistencia manual)
export const auth = getAuth(app);
