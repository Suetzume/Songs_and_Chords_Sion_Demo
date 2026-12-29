import React, { useState } from 'react';
import { supabase } from './lib/supabase';

interface AuthGateProps {
  pendingJoinCode?: string | null;
  onStatus?: (msg: string) => void;
  isRecoveryMode?: boolean;
  onRecoveryDone?: () => void;
}

const MIN_PASSWORD_LENGTH = 8;

export function AuthGate({ pendingJoinCode, isRecoveryMode = false, onRecoveryDone }: AuthGateProps) {
  const [showEmail, setShowEmail] = useState(false);
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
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
      setErrorMsg('Не удалось начать вход через Google. Попробуйте ещё раз.');
      setBusy(false);
    }
  }

  async function handleEmailAuth(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMsg('Введите корректный email.');
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);

    if (mode === 'reset') {
      const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
        redirectTo: window.location.origin
      });
      if (error) {
        setErrorMsg('Не удалось отправить письмо для сброса. Попробуйте позже.');
      } else {
        // Generic message prevents account enumeration
        setInfoMsg('Если аккаунт с этим email существует, мы отправили одноразовую ссылку для сброса пароля.');
      }
      setBusy(false);
      return;
    }

    if (password.length < MIN_PASSWORD_LENGTH) {
      setErrorMsg(`Пароль должен содержать минимум ${MIN_PASSWORD_LENGTH} символов.`);
      setBusy(false);
      return;
    }

    if (mode === 'signup') {
      const { error } = await supabase.auth.signUp({ email: trimmedEmail, password });
      if (error) {
        setErrorMsg('Не удалось создать аккаунт. Проверьте данные или попробуйте другой email.');
      } else {
        setInfoMsg('Аккаунт создан! Если включено подтверждение почты — проверьте email, либо войдите.');
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email: trimmedEmail, password });
      if (error) {
        setErrorMsg('Неверный email или пароль.');
      }
    }
    setBusy(false);
  }

  async function handlePasswordUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    if (password.length < MIN_PASSWORD_LENGTH) {
      setErrorMsg(`Новый пароль должен содержать минимум ${MIN_PASSWORD_LENGTH} символов.`);
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Пароли не совпадают.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      setErrorMsg('Не удалось обновить пароль. Запросите новую ссылку для сброса.');
      return;
    }
    setInfoMsg('Пароль успешно обновлён!');
    onRecoveryDone?.();
  }

  if (isRecoveryMode) {
    return (
      <div className="auth-shell">
        <div className="auth-card">
          <div className="auth-brand">
            <div className="brand-mark">S</div>
            <div>
              <div className="brand-title">Songs and Chords Sion</div>
              <div className="brand-sub">Сброс пароля</div>
            </div>
          </div>

          <p className="hint" style={{ lineHeight: 1.5 }}>
            Вы перешли по одноразовой ссылке. Задайте новый пароль (минимум {MIN_PASSWORD_LENGTH} символов).
          </p>

          {errorMsg && <div className="status-msg" style={{ borderColor: '#dc2626' }}>⚠️ {errorMsg}</div>}
          {infoMsg && <div className="status-msg">✅ {infoMsg}</div>}

          <form onSubmit={handlePasswordUpdate} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <input
              type="password"
              className="input"
              placeholder={`Новый пароль (мин. ${MIN_PASSWORD_LENGTH} символов)`}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={MIN_PASSWORD_LENGTH}
              autoComplete="new-password"
              required
            />
            <input
              type="password"
              className="input"
              placeholder="Повторите новый пароль"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              minLength={MIN_PASSWORD_LENGTH}
              autoComplete="new-password"
              required
            />
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Сохранение...' : 'Сохранить новый пароль'}
            </button>
          </form>
        </div>
      </div>
    );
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
              autoComplete="email"
              required
            />
            {mode !== 'reset' && (
              <input
                type="password"
                className="input"
                placeholder={`Пароль (мин. ${MIN_PASSWORD_LENGTH} символов)`}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={MIN_PASSWORD_LENGTH}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                required
              />
            )}
            <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setErrorMsg(null);
                  setInfoMsg(null);
                  setMode(mode === 'signup' ? 'login' : 'signup');
                }}
              >
                {mode === 'signup' ? 'Уже есть аккаунт' : 'Создать аккаунт'}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setErrorMsg(null);
                  setInfoMsg(null);
                  setMode(mode === 'reset' ? 'login' : 'reset');
                }}
              >
                {mode === 'reset' ? 'Ко входу' : 'Забыли пароль?'}
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                {mode === 'reset' ? 'Отправить ссылку' : mode === 'signup' ? 'Зарегистрироваться' : 'Войти'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
