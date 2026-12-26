// Sign-in screen: the whole app while signed out. Email and password go to
// Supabase Auth when it is configured; in test mode (no Supabase settings)
// any password signs in, matching the backend's test auth fallback. There is
// no sign-up: teammates are added in the Supabase dashboard.

import { useState } from 'react';
import type { FormEvent } from 'react';
import { signIn } from '../lib/auth';
import { Field } from './forms/Field';

export function SignInScreen() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [signingIn, setSigningIn] = useState(false);

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        const trimmedEmail = email.trim();
        if (trimmedEmail === '') {
            setError('Email is required.');
            return;
        }
        if (!trimmedEmail.includes('@')) {
            setError('Enter a valid email address.');
            return;
        }
        if (password === '') {
            setError('Password is required.');
            return;
        }
        setError(null);
        setSigningIn(true);
        try {
            await signIn(trimmedEmail, password);
            // Success: the session change re-renders App into the app itself.
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Sign-in failed.');
            setSigningIn(false);
        }
    }

    return (
        <main className="signin-page">
            <div className="signin-card">
                <div className="brand" translate="no">
                    Accountable
                    <span className="brand-dot" aria-hidden="true">
                        .
                    </span>
                </div>
                <h1 className="signin-title">Sign in</h1>
                <form onSubmit={handleSubmit} noValidate>
                    {error && (
                        <p className="form-error" aria-live="polite">
                            {error}
                        </p>
                    )}
                    <Field label="Email" htmlFor="signin-email">
                        <input
                            id="signin-email"
                            name="email"
                            type="email"
                            value={email}
                            onChange={(event) => setEmail(event.target.value)}
                            autoComplete="email"
                        />
                    </Field>
                    <Field label="Password" htmlFor="signin-password">
                        <input
                            id="signin-password"
                            name="password"
                            type="password"
                            value={password}
                            onChange={(event) =>
                                setPassword(event.target.value)
                            }
                            autoComplete="current-password"
                        />
                    </Field>
                    <button
                        type="submit"
                        className="button button-primary signin-submit"
                        disabled={signingIn}
                    >
                        {signingIn ? 'Signing in…' : 'Sign in'}
                    </button>
                </form>
            </div>
        </main>
    );
}
