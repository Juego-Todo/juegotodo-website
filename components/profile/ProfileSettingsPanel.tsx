"use client";

import { KeyRound, LogOut } from "lucide-react";
import { useState } from "react";
import { MotionSection } from "@/components/MotionSection";
import { useAuth } from "@/lib/auth/context";
import { formatUsername } from "@/lib/auth/username";

type ProfileSettingsPanelProps = {
  accountTypeLabel: string;
  onLogout: () => void | Promise<void>;
};

const inputClassName =
  "w-full rounded-2xl border border-white/10 bg-black/50 px-4 py-3 text-white outline-none ring-red-500/40 focus:ring-4";
const labelClassName = "mb-2 block text-xs font-black uppercase tracking-[0.18em] text-zinc-400";
const sectionLabelClassName = "text-[0.62rem] font-black uppercase tracking-[0.2em] text-zinc-500";

const LIMITS = { fullName: 120, city: 80, gym: 120, bio: 500 } as const;

function PasswordSection() {
  const { user, updatePassword } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!user) return null;
  const email = user.email;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    setError(null);
    if (password.length < 8) {
      setError("Use at least 8 characters.");
      return;
    }
    if (password.length > 72) {
      setError("Use 72 characters or fewer.");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }
    setSaving(true);
    try {
      await updatePassword(email, password);
      setPassword("");
      setConfirm("");
      setMessage("Password changed. Use it the next time you sign in.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to change your password.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="mt-8 space-y-4 border-t border-white/10 pt-6"
      onSubmit={(event) => void handleSubmit(event)}
    >
      <div>
        <p className={sectionLabelClassName}>Password</p>
        <p className="mt-2 text-sm text-zinc-400">
          Set a new password for signing in with your email. If you sign in with Google, this adds a password too.
        </p>
      </div>
      {/* Lets password managers attach the new password to the right account. */}
      <input autoComplete="username" className="hidden" readOnly tabIndex={-1} type="email" value={email} />
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className={labelClassName}>New password</span>
          <input
            autoComplete="new-password"
            className={inputClassName}
            maxLength={72}
            minLength={8}
            onChange={(event) => setPassword(event.target.value)}
            type="password"
            value={password}
          />
        </label>
        <label className="block">
          <span className={labelClassName}>Confirm new password</span>
          <input
            autoComplete="new-password"
            className={inputClassName}
            maxLength={72}
            onChange={(event) => setConfirm(event.target.value)}
            type="password"
            value={confirm}
          />
        </label>
      </div>
      <p className="text-xs text-zinc-500">At least 8 characters.</p>
      {message ? (
        <p className="text-sm text-emerald-300" role="status">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="text-sm text-red-300" role="alert">
          {error}
        </p>
      ) : null}
      <button
        className="inline-flex min-h-11 items-center justify-center rounded-full border border-white/15 bg-black/40 px-5 py-2.5 text-xs font-black uppercase tracking-[0.18em] text-white transition hover:border-red-500/40 disabled:opacity-60"
        disabled={saving || !password || !confirm}
        type="submit"
      >
        <KeyRound className="mr-2" size={16} aria-hidden />
        <span className="text-xs font-black">{saving ? "Changing…" : "Change Password"}</span>
      </button>
    </form>
  );
}

export function ProfileSettingsPanel({
  accountTypeLabel,
  onLogout,
}: ProfileSettingsPanelProps) {
  const { user, updateProfile } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const [city, setCity] = useState(user?.city ?? "");
  const [gym, setGym] = useState(user?.gym ?? "");
  const [bio, setBio] = useState(user?.bio ?? "");
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const profileSyncKey = user
    ? `${user.id}|${user.fullName}|${user.city}|${user.gym}|${user.bio}`
    : "";
  const [lastProfileSyncKey, setLastProfileSyncKey] = useState(profileSyncKey);

  if (user && profileSyncKey !== lastProfileSyncKey) {
    setLastProfileSyncKey(profileSyncKey);
    setFullName(user.fullName);
    setCity(user.city);
    setGym(user.gym);
    setBio(user.bio);
  }

  if (!user) {
    return null;
  }

  const dirty =
    fullName.trim() !== user.fullName.trim() ||
    city.trim() !== user.city.trim() ||
    gym.trim() !== user.gym.trim() ||
    bio.trim() !== user.bio.trim();

  function edit(setter: (value: string) => void) {
    return (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setter(event.target.value);
      setMessage(null);
    };
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) {
      return;
    }

    if (!fullName.trim()) {
      setError("Enter your full name.");
      return;
    }

    setSaving(true);
    setError(null);
    setMessage(null);

    try {
      // Account type is left out on purpose: only administrators can change it.
      await updateProfile({
        fullName: fullName.trim(),
        gym: gym.trim(),
        city: city.trim(),
        bio: bio.trim(),
      });
      setMessage("Settings saved.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save settings.");
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    setSigningOut(true);
    try {
      await onLogout();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <MotionSection>
      <div className="rounded-[1.75rem] border border-white/10 bg-white/[0.02] p-5 sm:p-8">
        <form onSubmit={(event) => void handleSubmit(event)}>
          <p className={sectionLabelClassName}>Profile</p>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400">
            Manage your profile details. The same settings are available for every member role.
          </p>

          <dl className="mt-8 grid gap-4 sm:grid-cols-2">
            <div className="min-w-0 rounded-2xl border border-white/10 bg-black/35 p-4">
              <dt className="text-[0.58rem] font-black uppercase tracking-[0.16em] text-zinc-500">Email</dt>
              <dd className="mt-2 break-all text-sm font-semibold text-white">{user.email}</dd>
            </div>
            <div className="min-w-0 rounded-2xl border border-white/10 bg-black/35 p-4">
              <dt className="text-[0.58rem] font-black uppercase tracking-[0.16em] text-zinc-500">Username</dt>
              <dd className="mt-2 break-all text-sm font-semibold text-white">
                {user.username ? formatUsername(user.username) : "Not set"}
              </dd>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/35 p-4 sm:col-span-2 sm:max-w-sm">
              <dt className="text-[0.58rem] font-black uppercase tracking-[0.16em] text-zinc-500">Account Type</dt>
              <dd className="mt-2 text-sm font-semibold text-white">{accountTypeLabel}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-zinc-500">
            To change your email, username or account type, contact a Juego Todo administrator.
          </p>

          <div className="mt-8 space-y-4 border-t border-white/10 pt-6">
            <p className={sectionLabelClassName}>Profile Details</p>
            <label className="block">
              <span className={labelClassName}>Full name</span>
              <input
                autoComplete="name"
                className={inputClassName}
                maxLength={LIMITS.fullName}
                onChange={edit(setFullName)}
                required
                value={fullName}
              />
            </label>
            <label className="block">
              <span className={labelClassName}>City</span>
              <input
                autoComplete="address-level2"
                className={inputClassName}
                maxLength={LIMITS.city}
                onChange={edit(setCity)}
                value={city}
              />
            </label>
            <label className="block">
              <span className={labelClassName}>Gym / Club</span>
              <input
                autoComplete="organization"
                className={inputClassName}
                maxLength={LIMITS.gym}
                onChange={edit(setGym)}
                value={gym}
              />
            </label>
            <label className="block">
              <span className={labelClassName}>Bio</span>
              <textarea
                className={`min-h-28 ${inputClassName}`}
                maxLength={LIMITS.bio}
                onChange={edit(setBio)}
                value={bio}
              />
              <span className="mt-1 block text-right text-xs text-zinc-500">
                {bio.length}/{LIMITS.bio}
              </span>
            </label>
          </div>

          {message ? (
            <p className="mt-4 text-sm text-emerald-300" role="status">
              {message}
            </p>
          ) : null}
          {error ? (
            <p className="mt-4 text-sm text-red-300" role="alert">
              {error}
            </p>
          ) : null}

          <button
            className="mt-6 inline-flex min-h-12 items-center rounded-full bg-red-600 px-6 py-3 text-xs font-black uppercase tracking-[0.18em] text-white transition hover:bg-red-500 disabled:opacity-60"
            disabled={saving || !dirty}
            type="submit"
          >
            <span className="text-xs font-black">{saving ? "Saving..." : "Save Settings"}</span>
          </button>
        </form>

        <PasswordSection />

        <div className="mt-8 border-t border-white/10 pt-6">
          <p className={sectionLabelClassName}>Session</p>
          <p className="mt-2 text-sm text-zinc-400">Sign out of your JTGC account on this device.</p>
          <button
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full border border-white/15 bg-black/40 px-5 py-2.5 text-xs font-black uppercase tracking-[0.18em] text-white transition hover:border-red-500/40 disabled:opacity-60"
            disabled={signingOut}
            onClick={() => void handleLogout()}
            type="button"
          >
            <LogOut className="mr-2" size={16} aria-hidden />
            <span className="text-xs font-black">{signingOut ? "Signing out…" : "Sign Out"}</span>
          </button>
        </div>
      </div>
    </MotionSection>
  );
}
