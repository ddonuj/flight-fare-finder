import { useEffect, useState, type FormEvent } from "react";
import { BellRing, Check, Loader2, Plane, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  deleteSubscription,
  listSubscriptions,
  saveSubscription,
  type PlanName,
  type Subscription,
} from "@/lib/flight-api";

const PLANS: { name: PlanName; city: string; english: string; route: string; hint: number }[] = [
  { name: "tokyo", city: "東京", english: "Taipei → Tokyo", route: "TPE-TYO", hint: 6600 },
  { name: "seoul", city: "首爾", english: "Taipei → Seoul", route: "TPE-SEL", hint: 6300 },
];

// Chinese names for the IATA codes in each route. TYO and SEL are city codes (all Tokyo /
// Seoul airports), and the fare search treats TPE as the city too, so we label cities, not airports.
const PLACE: Record<string, string> = { TPE: "台北", TYO: "東京", SEL: "首爾" };

function routeParts(route: string) {
  return route.split("-").map((code) => ({ code, name: PLACE[code] ?? code }));
}

// Plain text form, e.g. "台北(TPE) ✈ 東京(TYO)".
function routeLabel(route: string) {
  return routeParts(route)
    .map((p) => `${p.name}(${p.code})`)
    .join(" ✈ ");
}

function RouteTitle({ route }: { route: string }) {
  const [from, to] = routeParts(route);
  return (
    <>
      {from!.name}
      <span className="plan-code">({from!.code})</span> ✈ {to!.name}
      <span className="plan-code">({to!.code})</span>
    </>
  );
}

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
            onDeleted={(route) =>
              setSubs((prev) => {
                const next = { ...prev };
                delete next[route];
                return next;
              })
            }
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
  onDeleted,
}: {
  plan: (typeof PLANS)[number];
  email: string;
  sub: Subscription | undefined;
  loading: boolean;
  onSaved: (s: Subscription) => void;
  onDeleted: (route: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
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

  async function confirmDelete() {
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteSubscription(plan.route);
      setConfirmOpen(false);
      setValue("");
      onDeleted(plan.route);
    } catch (err) {
      setDeleteError(
        err instanceof Error && err.message.includes("登入")
          ? err.message
          : "刪除失敗，請稍後再試。",
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <article className={`plan-card${subscribed ? " is-subscribed" : ""}`}>
      <div className="plan-top">
        <span className="plan-icon">
          <Plane />
        </span>
        {subscribed && (
          <div className="plan-top-actions">
            <span className="plan-badge">
              <Check size={13} /> 已訂閱
            </span>
            <button
              type="button"
              className="plan-delete"
              aria-label={`刪除 ${plan.city} 航線訂閱`}
              onClick={() => {
                setDeleteError("");
                setConfirmOpen(true);
              }}
            >
              <X size={16} />
            </button>
          </div>
        )}
      </div>
      <AlertDialog open={confirmOpen} onOpenChange={(open) => !deleting && setConfirmOpen(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>刪除 {routeLabel(plan.route)} 的訂閱？</AlertDialogTitle>
            <AlertDialogDescription>
              刪除後將不再追蹤這條航線，也不會再收到票價通知。之後仍可重新訂閱。
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && <p className="form-error">{deleteError}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>取消</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault();
                void confirmDelete();
              }}
            >
              {deleting ? <Loader2 className="animate-spin" /> : null}
              確認刪除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <h2 aria-label={routeLabel(plan.route)}>
        <RouteTitle route={plan.route} />
      </h2>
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
