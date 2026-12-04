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
import { MAX_ROUTES, routeEnglish, routeLabel, routeNames } from "@/lib/places";
import { AddRouteCard } from "@/components/AddRouteCard";

// Preset routes always shown as suggestions; custom routes come from the user's subscriptions.
const PRESETS: { plan: PlanName; route: string; hint: number }[] = [
  { plan: "tokyo", route: "TPE-TYO", hint: 6600 },
  { plan: "seoul", route: "TPE-SEL", hint: 6300 },
];

function RouteTitle({ route }: { route: string }) {
  const [from, to] = routeNames(route);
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

  const onSaved = (s: Subscription) => setSubs((prev) => ({ ...prev, [s.route]: s }));
  const presetRoutes = new Set(PRESETS.map((p) => p.route));
  const custom = Object.values(subs)
    .filter((s) => !presetRoutes.has(s.route))
    .sort((x, y) => (x.created_at ?? "").localeCompare(y.created_at ?? ""))
    .map((s) => ({ route: s.route, plan: undefined, hint: undefined }));
  const cards: { route: string; plan: PlanName | undefined; hint: number | undefined }[] = [
    ...PRESETS,
    ...custom,
  ];

  return (
    <section className="plans fade-in" aria-busy={loading}>
      {loadError && <p className="form-error">{loadError}</p>}
      <div className="plan-grid">
        {cards.map((card) => (
          <PlanCard
            key={card.route}
            route={card.route}
            plan={card.plan}
            hint={card.hint}
            email={email}
            loading={loading}
            sub={subs[card.route]}
            onSaved={onSaved}
            onDeleted={(route) =>
              setSubs((prev) => {
                const next = { ...prev };
                delete next[route];
                return next;
              })
            }
          />
        ))}
        <AddRouteCard
          email={email}
          loading={loading}
          subscribedRoutes={Object.keys(subs)}
          full={Object.keys(subs).length >= MAX_ROUTES}
          onSaved={onSaved}
        />
      </div>
      <p className="plans-note">
        <BellRing size={13} /> 每 30 分鐘查一次下個月的最低票價，達標就寄 email 給你（同一航線 24
        小時內最多一封，除非再大降）。
      </p>
    </section>
  );
}

function PlanCard({
  route,
  plan,
  hint,
  email,
  sub,
  loading,
  onSaved,
  onDeleted,
}: {
  route: string;
  plan: PlanName | undefined;
  hint: number | undefined;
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
  const inputId = `target-${plan ?? route}`;
  const label = routeLabel(route);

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
      const saved = await saveSubscription(
        email,
        plan
          ? { plan_name: plan }
          : { origin: route.split("-")[0]!, destination: route.split("-")[1]! },
        price,
      );
      onSaved(saved);
      setEditing(false);
    } catch (err) {
      setError(
        err instanceof Error && err.message.includes("登入")
          ? err.message
          : "儲存失敗，請稍後再試。",
      );
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteSubscription(route);
      setConfirmOpen(false);
      setValue("");
      onDeleted(route);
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
              aria-label={`刪除 ${label} 航線訂閱`}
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
            <AlertDialogTitle>刪除 {label} 的訂閱？</AlertDialogTitle>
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
      <h2 aria-label={label}>
        <RouteTitle route={route} />
      </h2>
      <p className="plan-english">{routeEnglish(route)}</p>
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
            placeholder={hint ? `例如 ${hint}` : "例如 8000"}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            disabled={loading || saving}
            required
          />
          {hint ? <p className="plan-hint">近期最低約 {twd(hint)}</p> : null}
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
