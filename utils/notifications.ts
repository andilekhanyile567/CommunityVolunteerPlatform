// utils/notifications.ts
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { doc, setDoc, addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';

export async function registerForPushNotificationsAsync() {
  try {
    if (!auth.currentUser) return;

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.log('Push notification permissions not granted.');
      return;
    }

    const token = (await Notifications.getExpoPushTokenAsync()).data;
    await setDoc(doc(db, 'users', auth.currentUser.uid), { pushToken: token }, { merge: true });

    if (Platform.OS === 'android') {
      Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#2E7D32',
      });
    }
    return token;
  } catch (error: any) {
    console.warn('Push token registration failed:', error?.message);
  }
}

export async function unregisterPushToken() {
  if (!auth.currentUser) return;
  await setDoc(doc(db, 'users', auth.currentUser.uid), { pushToken: null }, { merge: true });
}

interface AddNotificationParams {
  userId: string;
  title: string;
  body: string;
  data?: Record<string, string>;
  pushOnly?: boolean;
}

export async function addNotification({ userId, title, body, data, pushOnly }: AddNotificationParams) {
  if (!userId) return;
  const ref = collection(db, 'users', userId, 'notifications');
  await addDoc(ref, {
    title,
    body,
    data: data || {},
    read: false,
    createdAt: serverTimestamp(),
    pushOnly: pushOnly || false,
  });
}