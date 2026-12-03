import { useEffect, useState } from "react";
import { ShieldCheck, X } from "lucide-react";

type ConsentState = "granted" | "denied" | "unknown";
type Preference = "advertising" | "analytics";

const ENDPOINTS = {
  advertising: "/api/advertising-consent",
  analytics: "/api/marketplace-analytics-consent",
} as const;

export function PrivacyChoices() {
  const [open, setOpen] = useState(false);
  const [advertising, setAdvertising] = useState<ConsentState>("denied");
  const [analytics, setAnalytics] = useState<ConsentState>("denied");
  const [saving, setSaving] = useState<Preference | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  useEffect(() => {
    let active = true;
    const sync = async (preference: Preference) => {
      try {
        const response = await fetch(ENDPOINTS[preference], {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!response.ok) return;
        const result = await response.json() as { state?: ConsentState };
        if (!active) return;
        const state = result.state === "granted" ? "granted" : "denied";
        if (preference === "advertising") {
          setAdvertising(state);
          document.documentElement.dataset.cinemaAdvertisingConsent = state;
          window.dispatchEvent(new CustomEvent("cinema:advertising-consent-changed", { detail: { state } }));
        } else {
          setAnalytics(state);
          document.documentElement.dataset.cinemaAnalyticsConsent = state;
          window.dispatchEvent(new CustomEvent("cinema:analytics-consent-changed", { detail: { state } }));
        }
      } catch {
        // Optional features remain off when a saved preference cannot be read.
      }
    };
    void Promise.all([sync("advertising"), sync("analytics")]);
    const openPreferences = () => setOpen(true);
    window.addEventListener("cinema:open-privacy-choices", openPreferences);
    window.addEventListener("cinema:open-advertising-choices", openPreferences);
    return () => {
      active = false;
      window.removeEventListener("cinema:open-privacy-choices", openPreferences);
      window.removeEventListener("cinema:open-advertising-choices", openPreferences);
    };
  }, []);

  async function saveChoice(preference: Preference, next: "granted" | "denied") {
    setSaving(preference);
    setError("");
    try {
      const response = await fetch(ENDPOINTS[preference], {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state: next }),
      });
      const result = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) {
        throw new Error(result.error === "consent_signing_not_configured"
          ? "Privacy preferences are not configured yet. Optional features will remain off."
          : "Your preference could not be saved. Please try again.");
      }
      if (preference === "advertising") {
        setAdvertising(next);
        document.documentElement.dataset.cinemaAdvertisingConsent = next;
        window.dispatchEvent(new CustomEvent("cinema:advertising-consent-changed", { detail: { state: next } }));
      } else {
        setAnalytics(next);
        document.documentElement.dataset.cinemaAnalyticsConsent = next;
        window.dispatchEvent(new CustomEvent("cinema:analytics-consent-changed", { detail: { state: next } }));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your preference could not be saved.");
    } finally {
      setSaving(null);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[75] mx-auto max-w-xl lg:inset-x-auto lg:bottom-6 lg:right-6 lg:mx-0 lg:w-[34rem]">
      <section role="dialog" aria-modal="false" aria-labelledby="cinema-privacy-title"
        className="rounded-2xl border border-white/15 bg-[#080d13]/[.98] p-4 text-white shadow-2xl backdrop-blur-2xl sm:p-5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-cyan-300/20 bg-cyan-300/10 text-cyan-200">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-3">
              <h2 id="cinema-privacy-title" className="text-sm font-semibold">Privacy Choices</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close privacy choices"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Optional advertising and optional analytics are separate choices. Both stay off unless you explicitly allow them.
              Allowing advertising does not enable personalized tracking, conversion pixels, or restricted-product advertising.
              Cinema reviews age suitability, placement approval, and provider policy before any sponsored placement appears.
            </p>
            <div className="mt-4 space-y-3">
              <PreferenceRow title="Optional advertising" description="Controls approved external sponsored placements." state={advertising}
                saving={saving === "advertising"} onAllow={() => void saveChoice("advertising", "granted")}
                onReject={() => void saveChoice("advertising", "denied")} />
              <PreferenceRow title="Optional analytics" description="Controls privacy-safe, consented measurement for Cinema's marketplace." state={analytics}
                saving={saving === "analytics"} onAllow={() => void saveChoice("analytics", "granted")}
                onReject={() => void saveChoice("analytics", "denied")} />
            </div>
            {error && <p role="alert" className="mt-3 text-xs text-amber-200">{error}</p>}
            <p className="mt-3 text-[11px] leading-relaxed text-slate-500">You can change either choice here at any time. Rejecting one does not affect the other.</p>
          </div>
        </div>
      </section>
    </div>
  );
}

function PreferenceRow({ title, description, state, saving, onAllow, onReject }: {
  title: string;
  description: string;
  state: ConsentState;
  saving: boolean;
  onAllow: () => void;
  onReject: () => void;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[.035] p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-white">{title}</p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{description}</p>
          <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Currently {state === "granted" ? "allowed" : "off"}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button type="button" disabled={saving} onClick={onReject}
            className="rounded-lg border border-white/15 px-2.5 py-2 text-[11px] font-semibold text-slate-200 transition hover:bg-white/10 disabled:opacity-50">
            {saving ? "Saving…" : "Keep off"}
          </button>
          <button type="button" disabled={saving} onClick={onAllow}
            className="rounded-lg bg-cyan-300 px-2.5 py-2 text-[11px] font-semibold text-[#06111c] transition hover:bg-cyan-200 disabled:opacity-50">
            {saving ? "Saving…" : "Allow"}
          </button>
        </div>
      </div>
    </div>
  );
}
