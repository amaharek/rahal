"use client";

import { AuthClient } from "@supabase/auth-js";
import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { useNumber } from "@/lib/numbers";
import { IS_APP, siteUrl } from "@/lib/site";
import type { Me } from "@/lib/types";
import { ProfileForm } from "./ProfileForm";

/** The sign-in service keeps no session here: our own cookie takes over once it has answered. */
const makeAuth = () =>
  new AuthClient({
    url: `${siteUrl()}/auth/v1`,
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
    flowType: "implicit",
  });

type Provider = "google" | "apple";
type Preview = { theirs: number; mine: number };

export function AccountView() {
  const t = useTranslations();
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState("");

  const run = useCallback(async (work: () => Promise<Me>) => {
    setError("");
    try {
      setMe(await work());
      return true;
    } catch (e) {
      setError(e instanceof ApiError ? e.code : "unexpected");
      return false;
    }
  }, []);

  useEffect(() => {
    // A sign-in link comes back with its token after the #, which never reaches a server log.
    const back = new URLSearchParams(window.location.hash.slice(1));
    const token = back.get("access_token");
    const failed = back.get("error_code") ?? back.get("error");
    if (token || failed) history.replaceState(null, "", window.location.pathname);
    run(() => (token ? api<Me>("/session", { access_token: token }) : api<Me>("/me"))).then(() => {
      if (failed) setError("link_expired");
    });
  }, [run]);

  return (
    <div className="page space-y-5">
      <h1 className="font-bold text-2xl">{t("nav.account")}</h1>
      {error && (
        <p role="alert" className="font-semibold text-bad">
          {t(`errors.${error}`)}
        </p>
      )}
      {me?.signed_in && (
        <section className="card space-y-3">
          <p className="font-semibold" data-testid="signed-in">
            {t("account.signedIn")}
          </p>
          <p className="text-soft">{t("account.signedInNote")}</p>
          <button
            type="button"
            className="btn"
            onClick={() =>
              run(async () => {
                await api("/session", undefined, "DELETE");
                return api<Me>("/me");
              })
            }
          >
            {t("account.signOut")}
          </button>
        </section>
      )}
      {me && (me.signed_in || me.nickname) && (
        <section className="card space-y-3" aria-labelledby="profile">
          <h2 id="profile" className="font-bold text-lg">
            {t("profile.title")}
          </h2>
          <ProfileForm
            key={me.nickname}
            me={me}
            ranked={me.ranked}
            label={t("profile.save")}
            onSaved={setMe}
          />
        </section>
      )}
      {me && !me.signed_in && (
        <>
          <SignIn onToken={(token) => run(() => api<Me>("/session", { access_token: token }))} />
          <MoveStats onMoved={(code) => run(() => api<Me>(`/transfer/${code}`, {}))} />
        </>
      )}
    </div>
  );
}

function SignIn({ onToken }: { onToken: (token: string) => Promise<boolean> }) {
  const t = useTranslations();
  const locale = useLocale();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [providers, setProviders] = useState<Provider[]>([]);

  useEffect(() => {
    // These come back to the website, so the apps offer email only for now.
    if (IS_APP) return;
    fetch(`${siteUrl()}/auth/v1/settings`)
      .then((r) => r.json())
      .then(({ external }) =>
        setProviders((["google", "apple"] as const).filter((p) => external?.[p])),
      )
      .catch(() => {});
  }, []);

  const attempt = async (work: () => Promise<{ error: { status?: number } | null }>) => {
    setBusy(true);
    setError("");
    const { error } = await work().catch(() => ({ error: { status: 0 } }));
    setBusy(false);
    if (error) setError(error.status === 429 ? "slow_down" : error.status ? "bad_code" : "offline");
    return !error;
  };
  const redirectTo = () => `${siteUrl()}/${locale}/account`;

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await attempt(() =>
      makeAuth().signInWithOtp({ email, options: { emailRedirectTo: redirectTo() } }),
    );
    if (ok) setSent(true);
  };
  const check = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const token = String(new FormData(e.currentTarget).get("code")).replace(/\D/g, "");
    let access = "";
    const ok = await attempt(async () => {
      const reply = await makeAuth().verifyOtp({ email, token, type: "email" });
      access = reply.data.session?.access_token ?? "";
      return reply;
    });
    if (ok) await onToken(access);
  };

  return (
    <section className="card space-y-4" aria-labelledby="sign-in">
      <div>
        <h2 id="sign-in" className="font-bold text-lg">
          {t("account.signIn")}
        </h2>
        <p className="text-soft">{t("account.why")}</p>
      </div>
      {sent ? (
        <form className="space-y-3" onSubmit={check}>
          <p role="status">{t(IS_APP ? "account.sentApp" : "account.sent", { email })}</p>
          <label className="grid gap-1 font-semibold">
            {t("account.code")}
            <input
              name="code"
              className="field max-w-48 tracking-widest"
              dir="ltr"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn-main" disabled={busy}>
              {t("account.signIn")}
            </button>
            <button type="button" className="btn" onClick={() => setSent(false)}>
              {t("account.otherEmail")}
            </button>
          </div>
        </form>
      ) : (
        <form className="flex flex-wrap items-end gap-2" onSubmit={send}>
          <label className="grid min-w-56 flex-1 gap-1 font-semibold">
            {t("account.email")}
            <input
              type="email"
              className="field font-normal"
              dir="ltr"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <button type="submit" className="btn-main" disabled={busy}>
            {t(IS_APP ? "account.sendCode" : "account.sendLink")}
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="font-semibold text-bad">
          {t(`errors.${error}`)}
        </p>
      )}
      {providers.map((provider) => (
        <button
          key={provider}
          type="button"
          className="btn w-full"
          onClick={() =>
            makeAuth().signInWithOAuth({ provider, options: { redirectTo: redirectTo() } })
          }
        >
          {t(`account.${provider}`)}
        </button>
      ))}
    </section>
  );
}

function MoveStats({ onMoved }: { onMoved: (code: string) => Promise<boolean> }) {
  const t = useTranslations();
  const n = useNumber();
  const [mine, setMine] = useState("");
  const [error, setError] = useState("");
  const [found, setFound] = useState<(Preview & { code: string }) | null>(null);

  const attempt = async (work: () => Promise<void>) => {
    setError("");
    await work().catch((e: ApiError) => setError(e.code));
  };
  const look = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get("code")).replace(/[^\p{L}\p{N}]/gu, "");
    attempt(async () =>
      setFound({ code, ...(await api<Preview>(`/transfer/${encodeURIComponent(code)}`)) }),
    );
  };

  return (
    <section className="card space-y-4" aria-labelledby="move">
      <div>
        <h2 id="move" className="font-bold text-lg">
          {t("move.title")}
        </h2>
        <p className="text-soft">{t("move.note")}</p>
      </div>
      <div className="space-y-2">
        <h3 className="font-semibold">{t("move.fromHere")}</h3>
        {mine ? (
          <p>
            <bdi dir="ltr" className="font-bold text-2xl tracking-widest" data-testid="code">
              {mine.slice(0, 4)}-{mine.slice(4)}
            </bdi>
            <span className="block text-soft">{t("move.expires")}</span>
          </p>
        ) : (
          <button
            type="button"
            className="btn"
            onClick={() =>
              attempt(async () => setMine((await api<{ code: string }>("/transfer", {})).code))
            }
          >
            {t("move.make")}
          </button>
        )}
      </div>
      <div className="space-y-2">
        <h3 className="font-semibold">{t("move.toHere")}</h3>
        {found ? (
          <div className="space-y-3" role="alertdialog" aria-label={t("move.confirm")}>
            <p>{t("move.theirs", { count: n(found.theirs) })}</p>
            {found.mine > 0 && (
              <p className="font-semibold text-bad">{t("move.lose", { count: n(found.mine) })}</p>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn-main"
                onClick={async () => {
                  if (await onMoved(found.code)) setMine("");
                  setFound(null);
                }}
              >
                {t("move.confirm")}
              </button>
              <button type="button" className="btn" onClick={() => setFound(null)}>
                {t("move.cancel")}
              </button>
            </div>
          </div>
        ) : (
          <form className="flex flex-wrap items-end gap-2" onSubmit={look}>
            <label className="grid gap-1">
              <span className="text-sm">{t("move.code")}</span>
              <input
                name="code"
                dir="ltr"
                className="field max-w-48 uppercase tracking-widest"
                autoComplete="off"
                maxLength={12}
                required
              />
            </label>
            <button type="submit" className="btn">
              {t("move.check")}
            </button>
          </form>
        )}
      </div>
      {error && (
        <p role="alert" className="font-semibold text-bad">
          {t(`errors.${error}`)}
        </p>
      )}
    </section>
  );
}
