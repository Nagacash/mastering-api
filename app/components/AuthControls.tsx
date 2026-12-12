'use client';

import { Show, SignInButton, SignUpButton, UserButton } from '@clerk/nextjs';

export default function AuthControls() {
  return (
    <div className="auth">
      <Show when="signed-out">
        <SignInButton mode="modal">
          <button>Sign in</button>
        </SignInButton>
        <SignUpButton mode="modal">
          <button className="key primary">Sign up</button>
        </SignUpButton>
      </Show>
      <Show when="signed-in">
        <UserButton />
      </Show>
    </div>
  );
}
