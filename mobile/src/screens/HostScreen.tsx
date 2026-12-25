import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as BLE from 'react-native-ble-lite';
import { useDialog } from '../components/Dialog';
import { Button, StatusCard } from '../components/ui';
import { randomSessionCode, sessionServiceUuid } from '../ble/constants';
import { requestBlePermissions } from '../ble/permissions';
import { fonts, Palette, spacing, typography } from '../theme';
import { useColors } from '../theme/useTheme';

export default function HostScreen() {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const dialog = useDialog();
  const [sessionCode] = useState(randomSessionCode);
  const [isAdvertising, setIsAdvertising] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const startedRef = useRef(false);

  const stop = useCallback(() => {
    if (startedRef.current) {
      BLE.stopAdvertising();
      startedRef.current = false;
    }
    setIsAdvertising(false);
  }, []);

  const start = useCallback(async () => {
    setError(null);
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
      await BLE.startAdvertising({
        serviceUuid: sessionServiceUuid(sessionCode),
        data: '',
        powerLevel: BLE.AdvertisePower.HIGH,
        advertiseMode: BLE.AdvertiseMode.LOW_LATENCY,
        includeDeviceName: false,
      });
      startedRef.current = true;
      setIsAdvertising(true);
    } catch (err) {
      setError(String(err));
    }
  }, [sessionCode]);

  useEffect(() => stop, [stop]);

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Chủ phòng — phiên kiểm tra</Text>
      <Text style={styles.code}>{sessionCode.toUpperCase()}</Text>
      <Text style={styles.hint}>
        Nhập mã này trên máy quét (vai trò sinh viên) để bắt đúng tín hiệu.
      </Text>

      <View style={styles.actions}>
        <Button
          title={isAdvertising ? 'Dừng phát tín hiệu' : 'Bắt đầu phát tín hiệu'}
          variant={isAdvertising ? 'danger' : 'primary'}
          icon="bluetooth"
          onPress={isAdvertising ? stop : start}
        />
        <StatusCard
          tone={isAdvertising ? 'success' : 'neutral'}
          icon="bluetooth"
          title={isAdvertising ? 'Đang phát tín hiệu' : 'Chưa phát tín hiệu'}
          subtitle={
            isAdvertising
              ? 'Thiết bị ở gần có thể quét thấy.'
              : 'Bấm bắt đầu để phát sóng BLE thử nghiệm.'
          }
        />
        {error ? <StatusCard tone="error" icon="alert" title="Lỗi phát Bluetooth" subtitle={error} /> : null}
      </View>
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.xl,
      gap: spacing.sm,
      backgroundColor: colors.background,
    },
    label: { ...typography.body, color: colors.muted, textAlign: 'center' },
    code: { fontSize: 48, fontFamily: fonts.bold, letterSpacing: 4, color: colors.link, marginVertical: spacing.sm },
    hint: { ...typography.small, color: colors.muted, textAlign: 'center', marginBottom: spacing.lg },
    actions: { width: '100%', maxWidth: 340, gap: spacing.md },
  });
