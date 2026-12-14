import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppDispatch } from '@/store';
import { login, register } from '@/store/actions';
import { Button, Card, Input, Muted } from './ui';
import { useTheme } from '@/theme';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Shared by the login and register screens. */
export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const t = useTheme();
  const dispatch = useAppDispatch();
  const isRegister = mode === 'register';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  async function submit() {
    const next: Record<string, string> = {};
    if (isRegister && name.trim().length < 2) next.name = 'Enter your name';
    if (!EMAIL_RE.test(email.trim())) next.email = 'Enter a valid email';
    if (password.length < (isRegister ? 6 : 1)) next.password = isRegister ? 'At least 6 characters' : 'Enter your password';
    setErrors(next);
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      await dispatch(isRegister ? register(name.trim(), email.trim(), password) : login(email.trim(), password));
      // On success the root layout's Stack.Protected guard switches to the tabs automatically.
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Something went wrong' });
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <Text style={[styles.brand, { color: t.primary }]}>💬 ChatWave</Text>
          <Text style={[styles.heading, { color: t.text }]}>{isRegister ? 'Create your account' : 'Welcome back'}</Text>
          <Muted style={{ marginBottom: 24 }}>Fast, private 1-to-1 chat with photos, replies and read receipts.</Muted>

          <Card style={{ gap: 14 }}>
            {isRegister && (
              <Input label="Name" value={name} onChangeText={setName} autoComplete="name" error={errors.name} />
            )}
            <Input
              label="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              error={errors.email}
            />
            <Input
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              error={errors.password}
              onSubmitEditing={submit}
            />
            {errors.form && <Text style={{ color: t.expense }}>{errors.form}</Text>}
            <Button title={isRegister ? 'Sign up' : 'Log in'} onPress={submit} loading={loading} />
          </Card>

          <View style={styles.footer}>
            <Muted>{isRegister ? 'Already have an account?' : "Don't have an account?"}</Muted>
            <Link href={isRegister ? '/login' : '/register'} replace style={{ color: t.primary, fontWeight: '700' }}>
              {isRegister ? 'Log in' : 'Sign up'}
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  brand: { fontSize: 28, fontWeight: '800', marginBottom: 12 },
  heading: { fontSize: 24, fontWeight: '700', marginBottom: 4 },
  footer: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 20 },
});
