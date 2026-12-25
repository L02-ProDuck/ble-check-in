import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '../components/ui';
import { Palette, spacing, typography } from '../theme';
import { useColors } from '../theme/useTheme';

export type Role = 'host' | 'student';

export default function RoleSwitcher({ onSelect }: { onSelect: (role: Role) => void }) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Điểm danh gần</Text>
      <Text style={styles.subtitle}>Kiểm tra tín hiệu BLE gần — thử nghiệm</Text>

      <View style={styles.actions}>
        <Button title="Tôi là chủ phòng (phát BLE)" onPress={() => onSelect('host')} />
        <Button
          title="Tôi là sinh viên (quét BLE)"
          variant="secondary"
          onPress={() => onSelect('student')}
        />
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
      backgroundColor: colors.background,
    },
    title: { ...typography.display, color: colors.link, textAlign: 'center' },
    subtitle: {
      ...typography.small,
      color: colors.muted,
      textAlign: 'center',
      marginTop: spacing.xs,
      marginBottom: spacing.xxl,
    },
    actions: { width: '100%', maxWidth: 320, gap: spacing.md },
  });
