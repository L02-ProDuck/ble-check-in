import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import * as BLE from 'react-native-ble-lite';
import { useDialog } from '../components/Dialog';
import { Button, Card, EmptyState, StatusCard, TextField } from '../components/ui';
import { sessionServiceUuid } from '../ble/constants';
import { requestBlePermissions } from '../ble/permissions';
import { Palette, spacing, typography } from '../theme';
import { useColors } from '../theme/useTheme';

const RSSI_HISTORY_LENGTH = 10;

type DiscoveredDevice = {
  deviceId: string;
  sessionCode: string;
  rssiHistory: number[];
  lastSeenAt: number;
};

function average(values: number[]): number {
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

export default function ScanScreen() {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const dialog = useDialog();
  const [isScanning, setIsScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [devices, setDevices] = useState<Record<string, DiscoveredDevice>>({});
  const startedRef = useRef(false);

  const stop = useCallback(() => {
    if (startedRef.current) {
      BLE.stopScanning();
      startedRef.current = false;
    }
    setIsScanning(false);
  }, []);

  const start = useCallback(async () => {
    setError(null);
    if (code.trim().length < 3) {
      setError('Nhập mã phiên hiển thị trên máy chủ (VD: A1B2).');
      return;
    }
    const granted = await requestBlePermissions();
    if (!granted) {
      void dialog.alert({
        title: 'Cần quyền Bluetooth',
        message: 'Hãy cho phép Bluetooth trong Cài đặt để dùng công cụ này.',
        tone: 'warning',
        icon: 'lock',
      });
      return;
    }

    try {
      await BLE.startScanning({
        serviceUuid: sessionServiceUuid(code),
        scanMode: BLE.ScanMode.LOW_LATENCY,
        allowDuplicates: true,
      });
      startedRef.current = true;
      setIsScanning(true);
    } catch (err) {
      setError(String(err));
    }
  }, [code]);

  useEffect(() => {
    const subscription = BLE.addAdvertisementListener((event) => {
      if (event.uuid.toLowerCase() !== sessionServiceUuid(code)) return;
      setDevices((prev) => {
        const existing = prev[event.deviceId];
        const rssiHistory = [...(existing?.rssiHistory ?? []), event.rssi].slice(
          -RSSI_HISTORY_LENGTH
        );
        return {
          ...prev,
          [event.deviceId]: {
            deviceId: event.deviceId,
            sessionCode: code,
            rssiHistory,
            lastSeenAt: Date.now(),
          },
        };
      });
    });
    return () => subscription.remove();
  }, [code]);

  useEffect(() => stop, [stop]);

  const deviceList = Object.values(devices).sort((a, b) => b.lastSeenAt - a.lastSeenAt);

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Sinh viên — quét tín hiệu</Text>

      <TextField
        label="Mã phiên"
        placeholder="VD: A1B2"
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={4}
        editable={!isScanning}
        value={code}
        onChangeText={setCode}
      />

      <View style={styles.row}>
        <View style={styles.actionMain}>
          <Button
            title={isScanning ? 'Dừng quét' : 'Bắt đầu quét'}
            variant={isScanning ? 'danger' : 'primary'}
            onPress={isScanning ? stop : start}
          />
        </View>
        <View style={styles.actionClear}>
          <Button title="Xoá" variant="secondary" onPress={() => setDevices({})} />
        </View>
      </View>

      <StatusCard
        tone={isScanning ? 'info' : 'neutral'}
        icon="bluetooth"
        title={isScanning ? 'Đang quét…' : 'Chưa quét'}
        busy={isScanning}
      />
      {error ? <StatusCard tone="error" icon="alert" title="Lỗi quét Bluetooth" subtitle={error} /> : null}

      <FlatList
        style={styles.list}
        contentContainerStyle={styles.listContent}
        data={deviceList}
        keyExtractor={(item) => item.deviceId}
        ListEmptyComponent={
          <EmptyState icon="bluetooth" title="Chưa tìm thấy thiết bị nào." />
        }
        renderItem={({ item }) => {
          const latest = item.rssiHistory[item.rssiHistory.length - 1];
          const avg = average(item.rssiHistory);
          const secondsAgo = Math.round((Date.now() - item.lastSeenAt) / 1000);
          return (
            <Card>
              <Text style={styles.code}>Mã: {item.sessionCode.toUpperCase()}</Text>
              <Text style={styles.deviceId}>{item.deviceId}</Text>
              <Text style={styles.reading}>
                {`RSSI: ${latest} dBm (TB ${item.rssiHistory.length} lần: ${avg.toFixed(1)})`}
              </Text>
              <Text style={styles.hint}>{`Thấy cách đây ${secondsAgo} giây`}</Text>
            </Card>
          );
        }}
      />
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      flex: 1,
      padding: spacing.lg,
      gap: spacing.md,
      backgroundColor: colors.background,
    },
    label: { ...typography.section, color: colors.text },
    row: { flexDirection: 'row', gap: spacing.sm },
    actionMain: { flex: 2 },
    actionClear: { flex: 1 },
    list: { flex: 1 },
    listContent: { gap: spacing.sm, paddingBottom: spacing.lg },
    code: { ...typography.section, color: colors.link },
    deviceId: { ...typography.caption, color: colors.muted },
    reading: { ...typography.small, color: colors.text },
    hint: { ...typography.caption, color: colors.muted },
  });
