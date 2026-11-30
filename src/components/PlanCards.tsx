import { useEffect, useState, type FormEvent } from "react";
import { BellRing, Check, Loader2, Plane } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  listSubscriptions,
  saveSubscription,
  type PlanName,
  type Subscription,
} from "@/lib/flight-api";

const PLANS: { name: PlanName; city: string; english: string; route: string; hint: number }[] = [
  { name: "tokyo", city: "東京", english: "Taipei → Tokyo", route: "TPE-TYO", hint: 6600 },
  { name: "seoul", city: "首爾", english: "Taipei → Seoul", route: "TPE-SEL", hint: 6300 },
];

const twd = (n: number) => `NT$${n.toLocaleString("en-US")}`;

export function PlanCards({ email }: { email: string }) {
  const [subs, setSubs] = useState<Record<string, Subscription>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let active = true;
    listSubscriptions(email)
      .then((rows) => active && setSubs(Object.fromEntries(rows.map((r) => [r.route, r]))))
      .catch(() => active && setLoadError("暫時無法載入你的訂閱，請稍後重新整理。"))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [email]);

  return (
    <section className="plans fade-in" aria-busy={loading}>
      {loadError && <p className="form-error">{loadError}</p>}
      <div className="plan-grid">
        {PLANS.map((plan) => (
          <PlanCard
            key={plan.name}
            plan={plan}
            email={email}
            loading={loading}
            sub={subs[plan.route]}
            onSaved={(s) => setSubs((prev) => ({ ...prev, [s.route]: s }))}
          />
        ))}
      </div>
      <p className="plans-note">
        <BellRing size={13} /> 每 30 分鐘查一次下個月的最低票價，達標就寄 email 給你（同一航線 24
        小時內最多一封，除非再大降）。
      </p>
    </section>
  );
}

function PlanCard({
  plan,
  email,
  sub,
  loading,
  onSaved,
}: {
  plan: (typeof PLANS)[number];
  email: string;
  sub: Subscription | undefined;
  loading: boolean;
  onSaved: (s: Subscription) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const subscribed = Boolean(sub) && !editing;
  const inputId = `target-${plan.name}`;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const price = Math.round(Number(value));
    if (!Number.isFinite(price) || price <= 0) {
      setError("請輸入大於 0 的目標價（新台幣）。");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const saved = await saveSubscription(email, plan.name, price);
      onSaved(saved);
      setEditing(false);
    } catch {
      setError("儲存失敗，請稍後再試。");
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className={`plan-card${subscribed ? " is-subscribed" : ""}`}>
      <div className="plan-top">
        <span className="plan-icon">
          <Plane />
        </span>
        {subscribed && (
          <span className="plan-badge">
            <Check size={13} /> 已訂閱
          </span>
        )}
      </div>
      <h2>台北 ✈ {plan.city}</h2>
      <p className="plan-english">{plan.english}</p>
      {subscribed && sub ? (
        <>
          <p className="plan-target-label">你的目標價</p>
          <p className="plan-target">{twd(sub.target_price)}</p>
          <Button
            variant="outline"
            className="plan-secondary"
            onClick={() => {
              setValue(String(sub.target_price));
              setEditing(true);
            }}
          >
            更新目標價
          </Button>
        </>
      ) : (
        <form className="plan-form" onSubmit={submit}>
          <label htmlFor={inputId}>目標價（新台幣）</label>
          <Input
            id={inputId}
            type="number"
            inputMode="numeric"
            min={1}
            step={100}
            placeholder={`例如 ${plan.hint}`}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            disabled={loading || saving}
            required
          />
          <p className="plan-hint">近期最低約 {twd(plan.hint)}</p>
          {error && <p className="form-error">{error}</p>}
          <Button type="submit" className="plan-primary" disabled={loading || saving}>
            {saving ? <Loader2 className="animate-spin" /> : null}
            {sub ? "儲存目標價" : "開始追蹤"}
          </Button>
          {sub && (
            <button
              type="button"
              className="plan-cancel"
              onClick={() => {
                setEditing(false);
                setError("");
              }}
            >
              取消
            </button>
          )}
        </form>
      )}
    </article>
  );
}
