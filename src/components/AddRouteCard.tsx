import { useState, type FormEvent } from "react";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveSubscription, type Subscription } from "@/lib/flight-api";
import { COUNTRIES, DEFAULT_ORIGIN, MAX_ROUTES, countryOf, routeLabel } from "@/lib/places";

type Place = { country: string; city: string };

// Two-level picker: choose a country first, then one of its cities.
function CityPicker({
  id,
  legend,
  value,
  onChange,
  disabled,
}: {
  id: string;
  legend: string;
  value: Place;
  onChange: (p: Place) => void;
  disabled: boolean;
}) {
  const cities = COUNTRIES.find((c) => c.code === value.country)?.cities ?? [];
  return (
    <fieldset className="city-picker" disabled={disabled}>
      <legend>{legend}</legend>
      <div className="city-picker-row">
        <label className="sr-only" htmlFor={`${id}-country`}>
          {legend}國家
        </label>
        <select
          id={`${id}-country`}
          className="city-select"
          value={value.country}
          onChange={(e) => {
            const country = e.target.value;
            const only = COUNTRIES.find((c) => c.code === country)?.cities;
            onChange({ country, city: only?.length === 1 ? only[0]!.code : "" });
          }}
        >
          <option value="">選擇國家</option>
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
        <label className="sr-only" htmlFor={`${id}-city`}>
          {legend}城市
        </label>
        <select
          id={`${id}-city`}
          className="city-select"
          value={value.city}
          disabled={!value.country}
          onChange={(e) => onChange({ ...value, city: e.target.value })}
        >
          <option value="">選擇城市</option>
          {cities.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name} ({c.code})
            </option>
          ))}
        </select>
      </div>
    </fieldset>
  );
}

const DEFAULT_FROM: Place = { country: countryOf(DEFAULT_ORIGIN) ?? "", city: DEFAULT_ORIGIN };
const EMPTY: Place = { country: "", city: "" };

export function AddRouteCard({
  email,
  loading,
  full,
  subscribedRoutes,
  onSaved,
}: {
  email: string;
  loading: boolean;
  full: boolean;
  subscribedRoutes: string[];
  onSaved: (s: Subscription) => void;
}) {
  const [from, setFrom] = useState<Place>(DEFAULT_FROM);
  const [to, setTo] = useState<Place>(EMPTY);
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!from.city || !to.city) return setError("請選擇出發地和目的地的城市。");
    if (from.city === to.city) return setError("出發地和目的地不能是同一個城市。");
    const route = `${from.city}-${to.city}`;
    if (subscribedRoutes.includes(route))
      return setError(`你已經在追蹤 ${routeLabel(route)}，可直接在上方卡片更新目標價。`);
    const price = Math.round(Number(value));
    if (!Number.isFinite(price) || price <= 0) return setError("請輸入大於 0 的目標價（新台幣）。");
    setSaving(true);
    setError("");
    try {
      onSaved(await saveSubscription(email, { origin: from.city, destination: to.city }, price));
      setTo(EMPTY);
      setValue("");
    } catch (err) {
      setError(
        err instanceof Error && err.message.includes("登入")
          ? err.message
          : "新增失敗，請稍後再試。",
      );
    } finally {
      setSaving(false);
    }
  }

  const busy = loading || saving;
  return (
    <article className="plan-card add-route-card">
      <div className="plan-top">
        <span className="plan-icon">
          <Plus />
        </span>
      </div>
      <h2>新增自訂航線</h2>
      <p className="plan-english">Add your own route</p>
      {full ? (
        <p className="plan-hint">最多可追蹤 {MAX_ROUTES} 條航線，刪除一條後即可再新增。</p>
      ) : (
        <form className="plan-form" onSubmit={submit} aria-label="新增自訂航線">
          <CityPicker id="from" legend="出發地" value={from} onChange={setFrom} disabled={busy} />
          <CityPicker id="to" legend="目的地" value={to} onChange={setTo} disabled={busy} />
          <label htmlFor="target-custom">目標價（新台幣）</label>
          <Input
            id="target-custom"
            type="number"
            inputMode="numeric"
            min={1}
            step={100}
            placeholder="例如 8000"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            disabled={busy}
            required
          />
          {error && <p className="form-error">{error}</p>}
          <Button type="submit" className="plan-primary" disabled={busy}>
            {saving ? <Loader2 className="animate-spin" /> : null}
            新增並開始追蹤
          </Button>
        </form>
      )}
    </article>
  );
}
