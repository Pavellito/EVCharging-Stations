// firebase.js
import { initializeApp } from 'firebase/app';
import { getMessaging } from 'firebase/messaging';
import { getFirestore } from 'firebase/firestore';

// Firebase config (provided in your Firebase console)
const firebaseConfig = {
  apiKey: "AIzaSyAQSexhm3VndneQWz-ri5PEB3q_5rUJqK8",
  authDomain: "ev-charging-database.firebaseapp.com",
  projectId: "ev-charging-database",
  storageBucket: "ev-charging-database.appspot.com",
  messagingSenderId: "477343703649",
  appId: "1:477343703649:web:1b16939823b701ab068020"
};

// Initialize Firebase (only once)
const app = initializeApp(firebaseConfig);
const messaging = getMessaging(app); // Initialize FCM
const db = getFirestore(app); // Initialize Firestore

export { app, messaging, db, firebaseConfig };  // export all necessary items
