import { db } from '../firebaseConfig';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';

export async function logCheckIn(userId: string, opportunityId: string, type: 'checkin' | 'attended' = 'checkin') {
  try {
    await addDoc(collection(db, 'activityLogs'), {
      userId,
      opportunityId,
      type,
      timestamp: serverTimestamp(),
    });
    console.log(`✅ Logged ${type} for user ${userId} on opportunity ${opportunityId}`);
  } catch (error) {
    console.error('Failed to log check-in:', error);
  }
}