jest.mock('@react-native-async-storage/async-storage', () => {
  const store: Record<string, string> = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (k: string) => store[k] ?? null),
      setItem: jest.fn(async (k: string, v: string) => {
        store[k] = v;
      }),
    },
  };
});

jest.mock('react-native', () => ({
  Platform: { OS: 'android', Version: 33 },
}));

jest.mock('../monitoring/telemetry', () => ({
  trackApiCall: jest.fn(),
}));

import {
  BackendProximityError,
  BackendSessionError,
  checkBackendHealth,
  createBackendSession,
  setApiBaseUrl,
  submitBackendCheckIn,
} from './backendApi';

describe('backendApi REST client', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    await setApiBaseUrl('https://api.example.com');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.clearAllMocks();
  });

  it('returns ok=true on healthy /health response', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
    }) as unknown as typeof fetch;

    const health = await checkBackendHealth();
    expect(health.ok).toBe(true);
    expect(health.url).toBe('https://api.example.com');
  });

  it('creates a backend session and returns id + minRssiThreshold', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ id: 'backend-sess-1', minRssiThreshold: -75 }),
    }) as unknown as typeof fetch;

    const res = await createBackendSession({
      title: 'Sinh hoạt tuần 10',
      clubCode: 'CLUB_IT',
      beaconUuid: '0000a3f2-0000-1000-8000-00805f9b34fb',
      durationMin: 60,
      minRssiThreshold: -75,
    });

    expect(res).toEqual({ id: 'backend-sess-1', minRssiThreshold: -75 });
  });

  it('returns verified distanceMeters on 200 OK BLE check-in', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        message: 'Điểm danh gần bằng Bluetooth thành công!',
        data: {
          bleVerification: {
            rssi: -65,
            distanceEstimatedMeters: 2,
          },
        },
      }),
    }) as unknown as typeof fetch;

    const res = await submitBackendCheckIn({
      backendSessionId: 'backend-sess-1',
      studentId: '2310856',
      studentName: 'Trần Anh Hào',
      method: 'ble',
      beaconUuid: '0000a3f2-0000-1000-8000-00805f9b34fb',
      rssi: -65,
    });

    expect(res).toEqual({
      ok: true,
      alreadyCheckedIn: false,
      rssi: -65,
      distanceMeters: 2,
      message: 'Điểm danh gần bằng Bluetooth thành công!',
    });
  });

  it('throws BackendProximityError when server rejects with TOO_FAR (400)', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({
        statusCode: 400,
        code: 'TOO_FAR',
        rssi: -93,
        minRssiThreshold: -80,
        message: 'Tín hiệu BLE quá yếu. Bạn đang ở quá xa!',
      }),
    }) as unknown as typeof fetch;

    await expect(
      submitBackendCheckIn({
        backendSessionId: 'backend-sess-1',
        studentId: '2310856',
        studentName: 'Trần Anh Hào',
        method: 'ble',
        beaconUuid: '0000a3f2-0000-1000-8000-00805f9b34fb',
        rssi: -93,
      })
    ).rejects.toThrow(BackendProximityError);
  });

  it('throws BackendSessionError when session is CLOSED (400)', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({
        statusCode: 400,
        code: 'SESSION_CLOSED',
        message: 'Phiên điểm danh đã đóng.',
      }),
    }) as unknown as typeof fetch;

    await expect(
      submitBackendCheckIn({
        backendSessionId: 'backend-sess-1',
        studentId: '2310856',
        studentName: 'Trần Anh Hào',
        method: 'ble',
        beaconUuid: '0000a3f2-0000-1000-8000-00805f9b34fb',
        rssi: -65,
      })
    ).rejects.toThrow(BackendSessionError);
  });

  it('treats 409 Conflict (already checked in) as idempotent ok=true', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 409,
    }) as unknown as typeof fetch;

    const res = await submitBackendCheckIn({
      backendSessionId: 'backend-sess-1',
      studentId: '2310856',
      studentName: 'Trần Anh Hào',
      method: 'ble',
      beaconUuid: '0000a3f2-0000-1000-8000-00805f9b34fb',
      rssi: -65,
    });

    expect(res).toEqual({
      ok: true,
      alreadyCheckedIn: true,
      rssi: -65,
      distanceMeters: null,
      message: 'Đã điểm danh trước đó.',
    });
  });

  it('gracefully falls back to offline=true on network failure', async () => {
    globalThis.fetch = jest.fn().mockRejectedValue(new Error('Network down')) as unknown as typeof fetch;

    const res = await submitBackendCheckIn({
      backendSessionId: 'backend-sess-1',
      studentId: '2310856',
      studentName: 'Trần Anh Hào',
      method: 'ble',
      beaconUuid: '0000a3f2-0000-1000-8000-00805f9b34fb',
      rssi: -65,
    });

    expect(res).toEqual({ ok: false, offline: true });
  });
});
