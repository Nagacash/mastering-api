'use client';

import { useT } from './Lang';
import { Show, SignInButton, SignUpButton, UserButton } from '@clerk/nextjs';

export default function AuthControls() {
  const t = useT();
  return (
    <div className="auth">
      <Show when="signed-out">
        <SignInButton mode="modal">
          <button>{t('Sign in')}</button>
        </SignInButton>
        <SignUpButton mode="modal">
          <button className="key primary">{t('Sign up')}</button>
        </SignUpButton>
      </Show>
      <Show when="signed-in">
        <UserButton />
      </Show>
    </div>
  );
}
