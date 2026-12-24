import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { doc, serverTimestamp, setDoc } from '@firebase/firestore';
import { db } from '../firebase/config';
import { submitBackendCheckIn } from '../api/backendApi';
import { trackEvent } from '../monitoring/telemetry';
import { CheckInMethod } from '../types/models';

const STORAGE_KEY = 'pendingCheckins.v1';

export type PendingCheckIn = {
  id: string; // `${clubId}_${sessionId}_${uid}`
  clubId: string;
  clubName: string;
  sessionId: string;
  sessionTitle: string;
  uid: string;
  displayName: string;
  studentId?: string | null;
  method: CheckInMethod;
  checkedInAt: number;
  backendSessionId?: string | null;
  beaconUuid?: string | null;
  rssi?: number | null;
  distanceMeters?: number | null;
  deviceId?: string | null;
  syncedBackend?: boolean;
};

async function readQueue(): Promise<PendingCheckIn[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  return raw ? (JSON.parse(raw) as PendingCheckIn[]) : [];
}

async function writeQueue(queue: PendingCheckIn[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
}

// Queues locally first (so a check-in is never lost to a flaky connection),
// then immediately tries to sync. If a sync attempt fails, the entry stays
// queued until the next flush — triggered either by regaining connectivity
// (see startOfflineQueueSync) or the next check-in attempt.
export async function enqueueCheckIn(entry: PendingCheckIn): Promise<void> {
  const queue = await readQueue();
  if (queue.some((item) => item.id === entry.id)) return;
  await writeQueue([...queue, entry]);
  trackEvent('offline_checkin_queued', { method: entry.method });
  void flushPendingCheckIns();
}

export async function flushPendingCheckIns(): Promise<void> {
  const queue = await readQueue();
  if (queue.length === 0) return;

  const stillPending: PendingCheckIn[] = [];
  for (const entry of queue) {
    try {
      let distanceMeters = entry.distanceMeters ?? null;
      let syncedBackend = entry.syncedBackend ?? false;

      if (entry.backendSessionId && !syncedBackend) {
        try {
          const result = await submitBackendCheckIn({
            backendSessionId: entry.backendSessionId,
            studentId: entry.studentId || entry.uid,
            studentName: entry.displayName,
            method: entry.method,
            deviceId: entry.deviceId,
            beaconUuid: entry.beaconUuid,
            rssi: entry.rssi,
          });
          if (result.ok) {
            syncedBackend = true;
            if (result.distanceMeters !== null) {
              distanceMeters = result.distanceMeters;
            }
          }
        } catch {
          // If backend rejects a stale offline entry (e.g. session closed before sync),
          // still let Firestore record the check-in so offline check-in isn't lost.
          syncedBackend = true;
        }
      }

      const firestorePayload: Record<string, unknown> = {
        displayName: entry.displayName,
        studentId: entry.studentId ?? null,
        method: entry.method,
        checkedInAt: serverTimestamp(),
      };
      if (typeof entry.rssi === 'number') firestorePayload.rssi = Math.round(entry.rssi);
      if (typeof distanceMeters === 'number') firestorePayload.distanceMeters = distanceMeters;

      await setDoc(
        doc(db, 'clubs', entry.clubId, 'sessions', entry.sessionId, 'checkins', entry.uid),
        firestorePayload
      );
      await setDoc(doc(db, 'users', entry.uid, 'checkinHistory', `${entry.clubId}_${entry.sessionId}`), {
        clubId: entry.clubId,
        clubName: entry.clubName,
        sessionId: entry.sessionId,
        sessionTitle: entry.sessionTitle,
        method: entry.method,
        checkedInAt: serverTimestamp(),
      });
    } catch {
      stillPending.push(entry);
    }
  }
  await writeQueue(stillPending);
  const flushedCount = queue.length - stillPending.length;
  if (flushedCount > 0) {
    trackEvent('offline_queue_flushed', { flushedCount, remaining: stillPending.length });
  }
}

export function startOfflineQueueSync(): () => void {
  return NetInfo.addEventListener((state) => {
    if (state.isConnected) {
      void flushPendingCheckIns();
    }
  });
}

export async function getPendingCheckInCount(): Promise<number> {
  const queue = await readQueue();
  return queue.length;
}
