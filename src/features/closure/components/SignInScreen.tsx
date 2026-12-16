import { Alert, Box, Button, Card, CardContent, Divider, MenuItem, Select, Stack, TextField, Typography } from '@neofloai/atoms';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { paths } from '@/shared/config/paths';

import { useClosure } from '../state/useClosure';

/**
 * Sign-in: email and password, or Microsoft / Google single sign-on. The
 * prototype has no identity provider, so any password is accepted for a
 * demo user and SSO signs in the user picked in the list.
 */
export function SignInScreen() {
  const navigate = useNavigate();
  const { state, signIn } = useClosure();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pick, setPick] = useState('u-apatel');
  const [error, setError] = useState('');

  const enter = (userId: string) => {
    signIn(userId);
    void navigate(paths.dashboard);
  };
  const submit = () => {
    const u = state.users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
    if (!u) return setError('No user with that email. Pick a demo user below.');
    if (!password) return setError('Enter your password.');
    if (!u.active) return setError('This user is inactive.');
    return enter(u.id);
  };

  return (
    <Stack sx={{ minHeight: '100vh', alignItems: 'center', justifyContent: 'center', p: 3, bgcolor: 'background.default' }}>
      <Card component="section" sx={{ width: '100%', maxWidth: 440 }}>
        <CardContent>
          <Stack
            component="form"
            sx={{ gap: 2.5 }}
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <Box>
              <Typography variant="h4" component="h1">
                Month End Closure
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {`${state.company.name} · US GAAP close`}
              </Typography>
            </Box>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField label="Work email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" fullWidth />
            <TextField label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" fullWidth />
            <Button type="submit" fullWidth>
              Sign in
            </Button>
            <Divider>or</Divider>
            <Select label="Demo user (prototype)" value={pick} onChange={(e) => setPick(String(e.target.value))} fullWidth>
              {state.users.map((u) => (
                <MenuItem key={u.id} value={u.id}>
                  {`${u.name} · ${u.title} (${u.role})`}
                </MenuItem>
              ))}
            </Select>
            <Stack direction="row" sx={{ gap: 1 }}>
              <Button variant="secondary" appearance="outline" fullWidth onClick={() => enter(pick)}>
                Continue with Microsoft
              </Button>
              <Button variant="secondary" appearance="outline" fullWidth onClick={() => enter(pick)}>
                Continue with Google
              </Button>
            </Stack>
            <Typography variant="body2" color="text.secondary">
              Prototype: single sign-on is simulated and signs in the demo user above. With email, any password works for a demo user.
            </Typography>
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}
