import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAppDispatch, useAppSelector, type ThemePref } from '@/store';
import { logout, setTheme } from '@/store/actions';
import { API_URL } from '@/lib/config';
import { useTheme } from '@/theme';
import { Avatar } from '@/components/Avatar';
import { Button, Card, Chip, Muted, Title } from '@/components/ui';

export default function ProfileScreen() {
  const t = useTheme();
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const theme = useAppSelector((s) => s.settings.theme);
  const { online, live } = useAppSelector((s) => s.connection);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Card style={{ alignItems: 'center', gap: 8 }}>
        {user && <Avatar name={user.name} color={user.avatarColor} size={72} />}
        <Text style={{ color: t.text, fontSize: 20, fontWeight: '700' }}>{user?.name}</Text>
        <Muted>{user?.email}</Muted>
      </Card>

      <Card style={{ gap: 12 }}>
        <Title>Appearance</Title>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['system', 'light', 'dark'] as ThemePref[]).map((p) => (
            <Chip key={p} label={p[0].toUpperCase() + p.slice(1)} active={theme === p} onPress={() => dispatch(setTheme(p))} />
          ))}
        </View>
      </Card>

      <Card style={{ gap: 6 }}>
        <Title>Connection</Title>
        <Muted>Network: {online ? 'online' : 'offline'} · Live: {live ? 'connected' : 'not connected'}</Muted>
        <Muted style={{ fontSize: 11 }}>Server: {API_URL}</Muted>
      </Card>

      <Button
        title="Log out"
        variant="danger"
        icon="log-out-outline"
        onPress={() =>
          Alert.alert('Log out?', 'Unsent messages on this phone will be discarded.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Log out', style: 'destructive', onPress: () => void dispatch(logout()) },
          ])
        }
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({ container: { padding: 16, gap: 16 } });
