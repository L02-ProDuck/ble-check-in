import { useEffect, useState, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../auth/AuthContext';
import { MainTabParamList, RootStackParamList } from '../navigation/types';
import { Avatar, Button, Card, Screen, Segmented, SectionTitle, StatusCard, TextField } from '../components/ui';
import { spacing, typography, Palette } from '../theme';
import { useColors, useTheme } from '../theme/useTheme';
import { useDialog } from '../components/Dialog';
import { useToast } from '../components/Toast';
import DevSimulateCheckIn from '../components/DevSimulateCheckIn';
import {
  checkBackendHealth,
  DEFAULT_API_BASE_URL,
  getApiBaseUrl,
  setApiBaseUrl,
} from '../api/backendApi';
import { isMonitoringEnabled, trackEvent } from '../monitoring/telemetry';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Profile'>,
  NativeStackScreenProps<RootStackParamList>
>;

export default function ProfileScreen({ navigation }: Props) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { user, signOut, studentId, updateStudentId } = useAuth();
  const { mode, setMode } = useTheme();
  const dialog = useDialog();
  const toast = useToast();
  const name = user?.displayName ?? 'Người dùng';
  const [idDraft, setIdDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<'ok' | 'error' | null>(null);
  const [apiUrl, setApiUrl] = useState(DEFAULT_API_BASE_URL);
  const [savedApiUrl, setSavedApiUrl] = useState(DEFAULT_API_BASE_URL);
  const [checkingApi, setCheckingApi] = useState(false);

  useEffect(() => setIdDraft(studentId ?? ''), [studentId]);

  useEffect(() => {
    void getApiBaseUrl().then((url) => {
      setApiUrl(url);
      setSavedApiUrl(url);
    });
  }, []);

  const onSaveApiUrl = async () => {
    const next = await setApiBaseUrl(apiUrl);
    setApiUrl(next);
    setSavedApiUrl(next);
    toast.show('Đã lưu địa chỉ Backend API');
  };

  const onCheckBackend = async () => {
    setCheckingApi(true);
    try {
      const res = await checkBackendHealth(apiUrl);
      if (res.ok) {
        toast.show(`Kết nối thành công (${res.latencyMs}ms)`);
      } else {
        toast.show(res.error || 'Không kết nối được Backend');
      }
    } finally {
      setCheckingApi(false);
    }
  };

  const onSignOut = async () => {
    const ok = await dialog.confirm({
      title: 'Đăng xuất?',
      message: 'Bạn sẽ cần đăng nhập lại để điểm danh.',
      confirmLabel: 'Đăng xuất',
      destructive: true,
    });
    if (ok) await signOut();
  };

  const onSaveId = async () => {
    setSaving(true);
    setSaved(null);
    try {
      await updateStudentId(idDraft);
      setSaved(null);
      toast.show('Đã lưu mã sinh viên');
    } catch {
      setSaved('error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen edges={['top']} scroll contentStyle={styles.content}>
      <Card style={styles.profile}>
        <Avatar name={name} size={72} />
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.email} numberOfLines={1} ellipsizeMode="middle">
          {user?.email}
        </Text>
        {studentId ? <Text style={styles.email}>{studentId}</Text> : null}
      </Card>

      <SectionTitle>Thông tin điểm danh</SectionTitle>
      <Card style={{ gap: spacing.md }}>
        <TextField
          label="Mã sinh viên"
          placeholder="SV221045"
          hint="Hiện cạnh tên bạn trong danh sách điểm danh của CLB."
          autoCapitalize="characters"
          autoCorrect={false}
          value={idDraft}
          onChangeText={(v) => {
            setIdDraft(v);
            setSaved(null);
          }}
        />
        {saved === 'error' ? (
          <StatusCard tone="error" icon="alert" title="Chưa lưu được" subtitle="Kiểm tra kết nối và thử lại." />
        ) : null}
        <Button
          title="Lưu"
          variant="secondary"
          onPress={onSaveId}
          loading={saving}
          disabled={idDraft.trim() === (studentId ?? '')}
        />
      </Card>

      <SectionTitle>Giao diện</SectionTitle>
      <Card style={{ gap: spacing.md }}>
        <Segmented
          options={[
            { label: 'Hệ thống', value: 'system' },
            { label: 'Sáng', value: 'light' },
            { label: 'Tối', value: 'dark' },
          ]}
          value={mode}
          onChange={setMode}
        />
        <Text style={styles.toolBody}>"Hệ thống" tự đổi sáng/tối theo cài đặt của điện thoại.</Text>
      </Card>

      <SectionTitle>Máy chủ Backend (Render / Neon)</SectionTitle>
      <Card style={{ gap: spacing.md }}>
        <TextField
          label="API Base URL"
          placeholder={DEFAULT_API_BASE_URL}
          hint="Dùng để xác thực độ gần BLE (RSSI) và đồng bộ phiên với Neon PostgreSQL."
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          style={styles.urlInput}
          value={apiUrl}
          onChangeText={setApiUrl}
        />
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Button
              title="Lưu URL"
              variant="secondary"
              onPress={onSaveApiUrl}
              disabled={apiUrl.trim() === savedApiUrl}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              title="Kiểm tra"
              variant="secondary"
              onPress={onCheckBackend}
              loading={checkingApi}
            />
          </View>
        </View>
      </Card>

      <SectionTitle>Công cụ</SectionTitle>
      <Card>
        <Text style={styles.toolTitle}>BLE lab test</Text>
        <Text style={styles.toolBody}>
          Đo cường độ tín hiệu (RSSI) giữa hai máy để kiểm tra vùng phủ sóng tại địa điểm.
        </Text>
        <View style={{ marginTop: spacing.sm }}>
          <Button
            title="Mở BLE lab test"
            icon="flask"
            variant="secondary"
            onPress={() => navigation.navigate('BleLabTest')}
          />
        </View>
      </Card>

      <Card style={{ gap: spacing.sm }}>
        <Text style={styles.toolTitle}>Giám sát lỗi &amp; hiệu năng (Sentry)</Text>
        <Text style={styles.toolBody}>
          {isMonitoringEnabled()
            ? 'Trạng thái: Đang hoạt động — tự động ghi nhận lỗi, độ trễ API và sự kiện điểm danh ẩn danh.'
            : 'Trạng thái: Chưa cấu hình EXPO_PUBLIC_SENTRY_DSN trong .env trước khi build.'}
        </Text>
        {isMonitoringEnabled() ? (
          <Button
            title="Gửi sự kiện kiểm tra Sentry"
            variant="secondary"
            onPress={() => {
              trackEvent('sentry_manual_ping', { source: 'profile_screen' });
              toast.show('Đã gửi sự kiện kiểm tra lên Sentry');
            }}
          />
        ) : null}
      </Card>

      {__DEV__ ? <DevSimulateCheckIn /> : null}

      <Button title="Đăng xuất" icon="logout" variant="danger" onPress={onSignOut} />
    </Screen>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
  content: { gap: spacing.lg, paddingBottom: spacing.xxl },
  profile: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl },
  name: { ...typography.title, color: colors.text },
  email: { ...typography.small, color: colors.muted, textAlign: 'center' },
  urlInput: { fontSize: 13 },
  toolTitle: { ...typography.section, color: colors.text },
  toolBody: { ...typography.small, color: colors.muted },
});
