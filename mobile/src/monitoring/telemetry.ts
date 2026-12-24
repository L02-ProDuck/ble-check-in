import * as Sentry from '@sentry/react-native';

export const SENTRY_DSN = (process.env.EXPO_PUBLIC_SENTRY_DSN || '').trim();

let initialized = false;

export function isMonitoringEnabled(): boolean {
  return Boolean(SENTRY_DSN);
}

/**
 * Khởi tạo Sentry một lần khi app khởi động.
 * Tôn trọng quyền riêng tư (Section 4.5): sendDefaultPii = false, không gửi email/tên thật.
 */
export function initMonitoring(): void {
  if (initialized || !SENTRY_DSN) return;
  initialized = true;

  Sentry.init({
    dsn: SENTRY_DSN,
    enabled: Boolean(SENTRY_DSN),
    environment: __DEV__ ? 'development' : 'production',
    release: 'ble-check-in@1.0.0',
    sendDefaultPii: false,
    tracesSampleRate: 0.5,
    enableLogs: true,
    enableNativeFramesTracking: false,
  });
}

/**
 * Gắn định danh ẩn danh (chỉ Firebase UID, không gửi email hay họ tên).
 */
export function setMonitoringUser(uid: string | null): void {
  if (!SENTRY_DSN) return;
  Sentry.setUser(uid ? { id: uid } : null);
}

/**
 * Ghi nhận sự kiện tương tác người dùng (Usage Metrics — Section 4.3):
 * Ví dụ: checkin_ble_success, checkin_ble_too_far, checkin_qr_success, session_opened...
 */
export function trackEvent(
  eventName: string,
  data?: Record<string, string | number | boolean | null | undefined>
): void {
  if (!SENTRY_DSN) return;

  const cleanData: Record<string, string | number | boolean> = {};
  if (data) {
    for (const [k, v] of Object.entries(data)) {
      if (v !== null && v !== undefined) {
        cleanData[k] = v;
      }
    }
  }

  Sentry.addBreadcrumb({
    category: 'usage',
    message: eventName,
    level: 'info',
    data: cleanData,
  });

  Sentry.withScope((scope) => {
    scope.setTag('event_name', eventName);
    for (const [k, v] of Object.entries(cleanData)) {
      scope.setExtra(k, v);
    }
    Sentry.captureMessage(`metric:${eventName}`, 'info');
  });
}

/**
 * Ghi nhận hiệu năng & độ tin cậy của lời gọi Backend API (API latency & failed requests).
 */
export function trackApiCall(params: {
  endpoint: string;
  method: string;
  status: number | 'network_error' | 'timeout';
  durationMs: number;
  ok: boolean;
}): void {
  if (!SENTRY_DSN) return;

  Sentry.addBreadcrumb({
    category: 'api',
    message: `${params.method} ${params.endpoint}`,
    level: params.ok ? 'info' : 'warning',
    data: {
      status: String(params.status),
      durationMs: params.durationMs,
      ok: params.ok,
    },
  });

  if (!params.ok) {
    Sentry.withScope((scope) => {
      scope.setTag('event_name', 'api_request_failed');
      scope.setTag('api_endpoint', params.endpoint);
      scope.setTag('api_status', String(params.status));
      scope.setExtra('durationMs', params.durationMs);
      Sentry.captureMessage(
        `api_failed:${params.method} ${params.endpoint} (${params.status})`,
        'warning'
      );
    });
  }
}

/**
 * Ghi nhận lỗi ngoại lệ kỹ thuật (Reliability Metrics).
 */
export function captureError(
  error: unknown,
  context?: { area: string; extra?: Record<string, unknown> }
): void {
  if (!SENTRY_DSN) return;
  Sentry.withScope((scope) => {
    if (context?.area) scope.setTag('area', context.area);
    if (context?.extra) scope.setExtras(context.extra);
    Sentry.captureException(error instanceof Error ? error : new Error(String(error)));
  });
}

export function wrapRootApp<P extends Record<string, unknown>>(
  Component: React.ComponentType<P>
): React.ComponentType<P> {
  return SENTRY_DSN ? Sentry.wrap(Component) : Component;
}
