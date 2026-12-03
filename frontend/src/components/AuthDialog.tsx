import { useEffect, useState, type FormEvent } from "react";

import { useAuth } from "../hooks/useAuth";
import type { User } from "../lib/api";
import { Modal } from "./ui";

export function AuthDialog({
  open,
  onClose,
  initialMode = "login",
  onAuthenticated,
}: {
  open: boolean;
  onClose: () => void;
  initialMode?: "login" | "register";
  onAuthenticated?: (user: User) => void;
}) {
  const { signIn, register } = useAuth();
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError(null);
      setBusy(false);
      setPassword("");
      setConfirm("");
    }
  }, [open, initialMode]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (mode === "register" && password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const user =
        mode === "login" ? await signIn(username.trim(), password) : await register(username.trim(), password);
      onAuthenticated?.(user);
      onClose();
      setUsername("");
      setPassword("");
      setConfirm("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not complete sign in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === "login" ? "Sign in" : "Create a motorist account"}
      description={
        mode === "login"
          ? "Sign in to submit road passability sightings or open the administrator desk."
          : "Public registration creates a motorist account. Administrator accounts are provisioned separately by the project team."
      }
    >
      <div className="mb-5 grid grid-cols-2 border border-line p-1" role="tablist" aria-label="Account action">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "login"}
          onClick={() => {
            setMode("login");
            setError(null);
          }}
          className={`btn min-h-[44px] text-[12px] ${mode === "login" ? "btn-primary" : "btn-quiet"}`}
        >
          Sign in
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "register"}
          onClick={() => {
            setMode("register");
            setError(null);
          }}
          className={`btn min-h-[44px] text-[12px] ${mode === "register" ? "btn-primary" : "btn-quiet"}`}
        >
          Create account
        </button>
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label htmlFor="auth-username" className="mb-1.5 block text-[12px] font-semibold text-ink-soft">
            Username
          </label>
          <input
            id="auth-username"
            className="field"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="username"
            minLength={3}
            maxLength={64}
            required
          />
        </div>
        <div>
          <label htmlFor="auth-password" className="mb-1.5 block text-[12px] font-semibold text-ink-soft">
            Password
          </label>
          <input
            id="auth-password"
            className="field"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            minLength={8}
            required
          />
          {mode === "register" ? (
            <p className="mt-1.5 text-[11px] text-muted">At least 8 characters. Stored only as a salted hash.</p>
          ) : null}
        </div>
        {mode === "register" ? (
          <div>
            <label htmlFor="auth-confirm" className="mb-1.5 block text-[12px] font-semibold text-ink-soft">
              Confirm password
            </label>
            <input
              id="auth-confirm"
              className="field"
              type="password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="border border-[#a83c30]/35 bg-[#a83c30]/5 px-3 py-2 text-[12px] text-[#8f3026]">
            {error}
          </p>
        ) : null}

        <button type="submit" className="btn btn-accent w-full" disabled={busy}>
          {busy ? "Working…" : mode === "login" ? "Sign in" : "Create account"}
        </button>
      </form>
    </Modal>
  );
}
