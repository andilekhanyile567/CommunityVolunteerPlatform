// firebaseConfig.ts
import { initializeApp, getApps, getApp } from 'firebase/app';
import { initializeAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getFunctions } from 'firebase/functions';
import { getStorage } from 'firebase/storage';
import AsyncStorage from '@react-native-async-storage/async-storage';

// @ts-ignore — types not exposed but file confirmed exists in dist/rn/index.js
import { getReactNativePersistence } from '@firebase/auth/dist/rn/index.js';

const firebaseConfig = {
  apiKey: "AIzaSyBdP3p96yWHV1eiiOEUa-9sl0taevUEOVA",
  authDomain: "community-volunteer-platform.firebaseapp.com",
  projectId: "community-volunteer-platform",
  storageBucket: "community-volunteer-platform.firebasestorage.app",
  messagingSenderId: "700591568171",
  appId: "1:700591568171:web:6c28dd67ca123b6256416e"
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

const auth = initializeAuth(app, {
  persistence: getReactNativePersistence(AsyncStorage)
});

const db = getFirestore(app);
const functions = getFunctions(app);
const storage = getStorage(app);

export { auth, db, functions, storage };