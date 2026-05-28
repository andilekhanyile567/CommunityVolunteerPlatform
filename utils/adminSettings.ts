import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebaseConfig';

export type AdminSettings = {
  maintenanceMode: boolean;
  allowNewRegistrations: boolean;
  requireEmailVerification: boolean;
  autoExpireOpportunities: boolean;
  blockedKeywords: string[];
  categories: string[];
};

export const DEFAULT_ADMIN_SETTINGS: AdminSettings = {
  maintenanceMode: false,
  allowNewRegistrations: true,
  requireEmailVerification: false,
  autoExpireOpportunities: true,
  blockedKeywords: [],
  categories: [],
};

export const readAdminSettings = async (): Promise<AdminSettings> => {
  const snap = await getDoc(doc(db, 'admin', 'settings'));
  if (!snap.exists()) return DEFAULT_ADMIN_SETTINGS;

  const data = snap.data();
  return {
    ...DEFAULT_ADMIN_SETTINGS,
    maintenanceMode: data.maintenanceMode ?? DEFAULT_ADMIN_SETTINGS.maintenanceMode,
    allowNewRegistrations: data.allowNewRegistrations ?? DEFAULT_ADMIN_SETTINGS.allowNewRegistrations,
    requireEmailVerification: data.requireEmailVerification ?? DEFAULT_ADMIN_SETTINGS.requireEmailVerification,
    autoExpireOpportunities: data.autoExpireOpportunities ?? DEFAULT_ADMIN_SETTINGS.autoExpireOpportunities,
    blockedKeywords: Array.isArray(data.blockedKeywords) ? data.blockedKeywords : [],
    categories: Array.isArray(data.categories) ? data.categories : [],
  };
};

export const findBlockedKeyword = (text: string, blockedKeywords: string[]) => {
  const normalized = text.toLowerCase();
  return blockedKeywords.find(keyword => {
    const clean = String(keyword || '').trim().toLowerCase();
    return clean.length > 0 && normalized.includes(clean);
  });
};
