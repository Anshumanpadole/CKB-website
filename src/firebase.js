import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getAnalytics } from "firebase/analytics";

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
};

// Robust Initialization
let app;
let auth;
let db;
let analytics;
let secondaryAuth;

try {
  if (!firebaseConfig.apiKey || firebaseConfig.apiKey === 'your_api_key_here') {
    console.warn("Firebase API key is missing or placeholder. Please check your .env file.");
  }
  
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  
  // Analytics often fails in non-browser or ad-blocked environments
  try {
    analytics = getAnalytics(app);
  } catch (e) {
    console.warn("Analytics failed to initialize:", e);
  }

  // Secondary app for admin-led user creation
  try {
    const secondaryApp = initializeApp(firebaseConfig, "Secondary");
    secondaryAuth = getAuth(secondaryApp);
  } catch (e) {
    console.warn("Secondary Auth failed to initialize:", e);
  }
} catch (error) {
  console.error("Firebase initialization failed critical error:", error);
  // Provide mock objects to prevent component crashes
  app = { options: { apiKey: "Dummy-Fail" } };
  auth = { app };
  db = {};
  secondaryAuth = { signOut: () => Promise.resolve() };
}

export { app, auth, db, analytics, secondaryAuth };
export default app;
