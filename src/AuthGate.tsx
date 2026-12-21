import React, { useState } from 'react';
import { supabase } from './lib/supabase';

interface AuthGateProps {
  pendingJoinCode?: string | null;
  onStatus?: (msg: string) => void;
}

export function AuthGate({ pendingJoinCode }: AuthGateProps) {
  const [showEmail, setShowEmail] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  async function handleGoogleLogin() {
    if (!supabase) return;
    setBusy(true);
    setErrorMsg(null);
    const redirectUrl = pendingJoinCode
      ? `${window.location.origin}/?join=${encodeURIComponent(pendingJoinCode)}`
      : window.location.origin;

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: redirectUrl }
    });
    if (error) {
      setErrorMsg(`Ошибка входа через Google: ${error.message}`);
      setBusy(false);
    }
  }

  async function handleEmailAuth(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !email.trim() || password.length < 6) {
      setErrorMsg('Введите email и пароль (минимум 6 символов).');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    if (isSignUp) {
      const { error } = await supabase.auth.signUp({ email: email.trim(), password });
      if (error) setErrorMsg(error.message);
      else setInfoMsg('Аккаунт создан! Если включено подтверждение почты — проверьте email, либо войдите.');
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) setErrorMsg(error.message);
    }
    setBusy(false);
  }

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-mark">S</div>
          <div>
            <div className="brand-title">Songs and Chords Sion</div>
            <div className="brand-sub">DEMO • личные и групповые библиотеки</div>
          </div>
        </div>

        <p className="hint" style={{ lineHeight: 1.5 }}>
          Войдите, чтобы хранить <strong>свои личные песни</strong> (их никто не увидит) или создавать общие пространства
          <strong> «Семья / Группа прославления»</strong> по коду приглашения.
        </p>

        {pendingJoinCode && (
          <div className="status-msg">
            Приглашение в группу: <strong className="mono">{pendingJoinCode}</strong> — войдите, чтобы автоматически вступить!
          </div>
        )}

        {errorMsg && <div className="status-msg" style={{ borderColor: '#dc2626' }}>⚠️ {errorMsg}</div>}
        {infoMsg && <div className="status-msg">✅ {infoMsg}</div>}

        <button type="button" className="btn btn-primary" style={{ width: '100%', padding: '11px 14px' }} disabled={busy} onClick={handleGoogleLogin}>
          {busy ? 'Переход...' : 'Войти через Google'}
        </button>

        <button
          type="button"
          className="btn btn-sm"
          style={{ width: '100%' }}
          onClick={() => setShowEmail((v) => !v)}
        >
          {showEmail ? 'Скрыть вход по Email' : 'Или войти / создать аккаунт по Email'}
        </button>

        {showEmail && (
          <form onSubmit={handleEmailAuth} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <input
              type="email"
              className="input"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <input
              type="password"
              className="input"
              placeholder="Пароль (мин. 6 символов)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              required
            />
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <button type="button" className="btn btn-sm" onClick={() => setIsSignUp((v) => !v)}>
                {isSignUp ? 'Уже есть аккаунт' : 'Создать аккаунт'}
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                {isSignUp ? 'Зарегистрироваться' : 'Войти'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
