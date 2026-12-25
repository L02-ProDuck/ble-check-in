import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { trackApiCall } from '../monitoring/telemetry';

const API_URL_STORAGE_KEY = 'backendApiUrl.v1';

// Mặc định lấy từ biến môi trường EXPO_PUBLIC_API_URL lúc build APK.
// Có thể thay đổi trực tiếp ngay trong app ở tab Cá nhân -> Máy chủ Backend.
export const DEFAULT_API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL || 'https://ble-check-in.onrender.com'
).replace(/\/+$/, '');

let cachedBaseUrl: string | null = null;

function normalizeUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

export async function getApiBaseUrl(): Promise<string> {
  if (cachedBaseUrl) return cachedBaseUrl;
  let resolved = DEFAULT_API_BASE_URL;
  try {
    const saved = await AsyncStorage.getItem(API_URL_STORAGE_KEY);
    if (saved && normalizeUrl(saved) !== 'https://ble-check-in-api.onrender.com') {
      resolved = normalizeUrl(saved);
    }
  } catch {
    resolved = DEFAULT_API_BASE_URL;
  }
  cachedBaseUrl = resolved;
  return resolved;
}

export async function setApiBaseUrl(url: string): Promise<string> {
  const normalized = normalizeUrl(url) || DEFAULT_API_BASE_URL;
  cachedBaseUrl = normalized;
  await AsyncStorage.setItem(API_URL_STORAGE_KEY, normalized);
  return normalized;
}

export class BackendProximityError extends Error {
  readonly code = 'TOO_FAR' as const;
  readonly rssi: number;
  readonly minRssiThreshold: number;

  constructor(message: string, rssi: number, minRssiThreshold: number) {
    super(message);
    this.name = 'BackendProximityError';
    this.rssi = rssi;
    this.minRssiThreshold = minRssiThreshold;
  }
}

export class BackendSessionError extends Error {
  readonly code: 'SESSION_CLOSED' | 'SESSION_EXPIRED' | 'UUID_MISMATCH';

  constructor(code: 'SESSION_CLOSED' | 'SESSION_EXPIRED' | 'UUID_MISMATCH', message: string) {
    super(message);
    this.name = 'BackendSessionError';
    this.code = code;
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 12_000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init.headers ?? {}),
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function checkBackendHealth(overrideUrl?: string): Promise<{
  ok: boolean;
  url: string;
  latencyMs: number;
  error?: string;
}> {
  const baseUrl = overrideUrl ? normalizeUrl(overrideUrl) : await getApiBaseUrl();
  const startedAt = Date.now();
  try {
    const res = await fetchWithTimeout(`${baseUrl}/health`, { method: 'GET' }, 15_000);
    const latencyMs = Date.now() - startedAt;
    if (!res.ok) {
      return { ok: false, url: baseUrl, latencyMs, error: `HTTP ${res.status}` };
    }
    return { ok: true, url: baseUrl, latencyMs };
  } catch (err) {
    return {
      ok: false,
      url: baseUrl,
      latencyMs: Date.now() - startedAt,
      error: (err as Error)?.name === 'AbortError' ? 'Quá thời gian chờ (server có thể đang khởi động)' : 'Không thể kết nối máy chủ',
    };
  }
}

export async function createBackendSession(params: {
  title: string;
  clubCode: string;
  description?: string | null;
  beaconUuid: string;
  durationMin?: number | null;
  minRssiThreshold?: number;
}): Promise<{ id: string; minRssiThreshold: number } | null> {
  const baseUrl = await getApiBaseUrl();
  const now = new Date();
  const startTime = new Date(now.getTime() - 60_000);
  const durationMs =
    params.durationMin && params.durationMin > 0
      ? params.durationMin * 60_000
      : 12 * 60 * 60 * 1000;
  const endTime = new Date(now.getTime() + durationMs);

  const startedAt = Date.now();
  try {
    const res = await fetchWithTimeout(
      `${baseUrl}/api/v1/sessions`,
      {
        method: 'POST',
        body: JSON.stringify({
          title: params.title,
          clubCode: params.clubCode,
          description: params.description || undefined,
          startTime: startTime.toISOString(),
          endTime: endTime.toISOString(),
          beaconUuid: params.beaconUuid,
          major: 0,
          minor: 0,
          minRssiThreshold: params.minRssiThreshold ?? -80,
        }),
      },
      12_000
    );

    trackApiCall({
      endpoint: '/api/v1/sessions',
      method: 'POST',
      status: res.status,
      durationMs: Date.now() - startedAt,
      ok: res.ok,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { id?: string; minRssiThreshold?: number };
    if (!data.id) return null;
    return {
      id: data.id,
      minRssiThreshold: data.minRssiThreshold ?? params.minRssiThreshold ?? -80,
    };
  } catch (err) {
    trackApiCall({
      endpoint: '/api/v1/sessions',
      method: 'POST',
      status: (err as Error)?.name === 'AbortError' ? 'timeout' : 'network_error',
      durationMs: Date.now() - startedAt,
      ok: false,
    });
    return null;
  }
}

export async function closeBackendSession(backendSessionId: string): Promise<void> {
  const baseUrl = await getApiBaseUrl();
  try {
    await fetchWithTimeout(
      `${baseUrl}/api/v1/sessions/${encodeURIComponent(backendSessionId)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status: 'CLOSED' }),
      },
      10_000
    );
  } catch {
    // Best-effort sync; Firestore already marked the session closed.
  }
}

export type BackendCheckInResult =
  | {
      ok: true;
      alreadyCheckedIn: boolean;
      rssi: number | null;
      distanceMeters: number | null;
      message: string;
    }
  | {
      ok: false;
      offline: true;
    };

export async function submitBackendCheckIn(params: {
  backendSessionId: string;
  studentId: string;
  studentName: string;
  method: 'ble' | 'qr' | 'manual';
  deviceId?: string | null;
  beaconUuid?: string | null;
  rssi?: number | null;
}): Promise<BackendCheckInResult> {
  const baseUrl = await getApiBaseUrl();
  const payload: Record<string, unknown> = {
    sessionId: params.backendSessionId,
    studentId: params.studentId,
    studentName: params.studentName,
    deviceId: params.deviceId || `${Platform.OS}-${Platform.Version}`,
    method: params.method,
  };

  if (params.method === 'ble' && params.beaconUuid && typeof params.rssi === 'number') {
    payload.beaconData = {
      uuid: params.beaconUuid,
      major: 0,
      minor: 0,
      rssi: Math.round(params.rssi),
      txPower: -59,
    };
  }

  const startedAt = Date.now();
  let res: Response;
  try {
    res = await fetchWithTimeout(
      `${baseUrl}/api/v1/check-in`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      12_000
    );
  } catch (err) {
    trackApiCall({
      endpoint: '/api/v1/check-in',
      method: 'POST',
      status: (err as Error)?.name === 'AbortError' ? 'timeout' : 'network_error',
      durationMs: Date.now() - startedAt,
      ok: false,
    });
    return { ok: false, offline: true };
  }

  trackApiCall({
    endpoint: '/api/v1/check-in',
    method: 'POST',
    status: res.status,
    durationMs: Date.now() - startedAt,
    ok: res.ok || res.status === 409,
  });

  if (res.status === 409) {
    return {
      ok: true,
      alreadyCheckedIn: true,
      rssi: typeof params.rssi === 'number' ? Math.round(params.rssi) : null,
      distanceMeters: null,
      message: 'Đã điểm danh trước đó.',
    };
  }

  if (res.ok) {
    const body = (await res.json()) as {
      message?: string;
      data?: {
        bleVerification?: {
          rssi?: number;
          distanceEstimatedMeters?: number | null;
        };
      };
    };
    const ble = body.data?.bleVerification;
    return {
      ok: true,
      alreadyCheckedIn: false,
      rssi: typeof ble?.rssi === 'number' && ble.rssi !== 0 ? ble.rssi : null,
      distanceMeters:
        typeof ble?.distanceEstimatedMeters === 'number' ? ble.distanceEstimatedMeters : null,
      message: body.message ?? 'Điểm danh thành công!',
    };
  }

  if (res.status === 400) {
    let errBody: {
      code?: string;
      message?: string | string[];
      rssi?: number;
      minRssiThreshold?: number;
    } = {};
    try {
      errBody = (await res.json()) as typeof errBody;
    } catch {
      // ignore parse failure
    }
    const msg = Array.isArray(errBody.message)
      ? errBody.message.join(', ')
      : errBody.message || 'Yêu cầu điểm danh không hợp lệ.';

    if (errBody.code === 'TOO_FAR' || msg.includes('quá xa')) {
      throw new BackendProximityError(
        msg,
        errBody.rssi ?? params.rssi ?? -99,
        errBody.minRssiThreshold ?? -80
      );
    }
    if (errBody.code === 'SESSION_CLOSED' || errBody.code === 'SESSION_EXPIRED') {
      throw new BackendSessionError(errBody.code, msg);
    }
    if (errBody.code === 'UUID_MISMATCH') {
      throw new BackendSessionError('UUID_MISMATCH', msg);
    }
  }

  // 404 / 5xx: fall back gracefully so Firestore & offline queue aren't blocked.
  return { ok: false, offline: true };
}
