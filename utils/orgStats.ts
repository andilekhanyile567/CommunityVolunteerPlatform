// utils/orgStats.ts
// Single source of truth for all organisation stats + gamification.
// Both OrganizationDashboard and OrganizationProfileScreen import from here.

import {
  collection,
  query,
  where,
  getDocs,
  doc,
  updateDoc,
  Timestamp,
} from 'firebase/firestore';
import { db } from '../firebaseConfig';
import { readAdminSettings } from './adminSettings';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface OrgStats {
  // Dashboard cards
  totalOpportunities: number; // all opps ever created
  activeOpportunities: number; // status === 'active'
  totalApplicants:    number; // all applications ever
  totalVolunteers:    number; // spotsFilled across ALL non-cancelled opps
  totalHours:         number; // hours across completed/attended opps × spotsFilled
  pendingApps:        number; // applications with status === 'pending'

  // Profile / gamification extras
  completedOpps:      number; // status === 'completed'
  avgRating:          number;
  totalRatings:       number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Auto-close helper (call before fetching so stale active opps become completed)
// ─────────────────────────────────────────────────────────────────────────────

export const autoClosePastOpportunities = async (): Promise<void> => {
  try {
    const settings = await readAdminSettings();
    if (!settings.autoExpireOpportunities) return;

    const now  = new Date();
    const snap = await getDocs(
      query(collection(db, 'opportunities'), where('status', '==', 'active'))
    );
    const updates: Promise<void>[] = [];
    snap.docs.forEach((docSnap) => {
      const data = docSnap.data();
      if (data.endDateTime && data.endDateTime.toDate() < now) {
        updates.push(
          updateDoc(doc(db, 'opportunities', docSnap.id), {
            status:    'completed',
            updatedAt: Timestamp.now(),
          })
        );
      }
    });
    if (updates.length) await Promise.all(updates);
  } catch (e) {
    console.warn('Auto-close error:', e);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// Main fetch function — used by BOTH Dashboard and ProfileScreen
// ─────────────────────────────────────────────────────────────────────────────

export const fetchOrgStats = async (orgId: string): Promise<OrgStats> => {
  // ── 1. All opportunities for this org ──────────────────────────────────────
  const oppsSnap = await getDocs(
    query(collection(db, 'opportunities'), where('organizationId', '==', orgId))
  );

  let totalOpportunities  = 0;
  let activeOpportunities = 0;
  let completedOpps       = 0;
  let totalVolunteers     = 0;   // spotsFilled across ALL non-cancelled opps
  let totalHours          = 0;   // only completed/attended opps

  for (const oppDoc of oppsSnap.docs) {
    const opp = oppDoc.data();
    totalOpportunities++;

    if (opp.status === 'active')    activeOpportunities++;
    if (opp.status === 'completed') completedOpps++;

    // Volunteers: count spotsFilled for every opp that isn't cancelled
    // (matches Dashboard behaviour — volunteers can be placed on active opps too)
    if (opp.status !== 'cancelled') {
      totalVolunteers += opp.spotsFilled || 0;
    }

    // Hours: only count when the event actually ran (completed or attended)
    if (
      (opp.status === 'completed' || opp.status === 'attended') &&
      opp.startDateTime?.seconds &&
      opp.endDateTime?.seconds
    ) {
      const durationHrs =
        (opp.endDateTime.seconds - opp.startDateTime.seconds) / 3600;
      totalHours += durationHrs * (opp.spotsFilled || 0);
    }
  }

  // ── 2. Applications ────────────────────────────────────────────────────────
  const [appsSnap, pendSnap] = await Promise.all([
    getDocs(
      query(collection(db, 'applications'), where('organizationId', '==', orgId))
    ),
    getDocs(
      query(
        collection(db, 'applications'),
        where('organizationId', '==', orgId),
        where('status', '==', 'pending')
      )
    ),
  ]);

  // ── 3. Ratings ─────────────────────────────────────────────────────────────
  const ratingsSnap = await getDocs(
    query(collection(db, 'ratings'), where('organizationId', '==', orgId))
  );
  const ratingValues = ratingsSnap.docs.map(d => d.data().rating as number);
  const totalRatings = ratingValues.length;
  const avgRating    =
    totalRatings > 0
      ? ratingValues.reduce((a, b) => a + b, 0) / totalRatings
      : 0;

  return {
    totalOpportunities,
    activeOpportunities,
    totalApplicants:  appsSnap.size,
    totalVolunteers,
    totalHours:       Math.round(totalHours),
    pendingApps:      pendSnap.size,
    completedOpps,
    avgRating,
    totalRatings,
  };
};
