import { initializeApp } from "firebase/app";
import { getAuth, connectAuthEmulator } from "firebase/auth";
import { getFirestore, connectFirestoreEmulator } from "firebase/firestore";

const HOST = window.location.hostname || "localhost";

const app = initializeApp({
  apiKey: "demo-key",
  authDomain: HOST,
  projectId: "demo-project",
});

export const auth = getAuth(app);
export const db = getFirestore(app);

connectAuthEmulator(auth, `http://${HOST}:9099`);
connectFirestoreEmulator(db, HOST, 8080);
