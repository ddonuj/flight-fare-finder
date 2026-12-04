import { supabase } from "@/integrations/supabase/client";

// Client for the M1 flight subscription API (AWS API Gateway → Lambda → DynamoDB).
// The browser holds no AWS credentials. Deleting sends the Supabase access token so the
// Lambda can verify who is signed in and only delete that user's own subscription.
export const FLIGHT_API_URL = (
  import.meta.env["VITE_FLIGHT_API_URL"] || "https://ib1ngcgig6.execute-api.us-east-1.amazonaws.com"
).replace(/\/+$/, "");

export type PlanName = "tokyo" | "seoul";

export type Subscription = {
  route: string;
  plan_name?: PlanName | null;
  origin: string;
  destination: string;
  target_price: number;
  currency: "TWD";
  created_at?: string;
  updated_at?: string;
};

async function readJson(res: Response) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  return data;
}

export async function listSubscriptions(email: string): Promise<Subscription[]> {
  const res = await fetch(`${FLIGHT_API_URL}/subscriptions?email=${encodeURIComponent(email)}`);
  const data = (await readJson(res)) as { subscriptions?: Subscription[] };
  return data.subscriptions ?? [];
}

// A preset plan ("tokyo" / "seoul") or a custom route picked from the city list.
export type RouteChoice = { plan_name: PlanName } | { origin: string; destination: string };

async function authHeader(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { authorization: `Bearer ${token}` } : {};
}

export async function saveSubscription(
  email: string,
  choice: RouteChoice,
  target_price: number,
): Promise<Subscription> {
  const res = await fetch(`${FLIGHT_API_URL}/subscribe`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(await authHeader()) },
    body: JSON.stringify({ email, ...choice, target_price }),
  });
  if (res.status === 401) throw new Error("請先登入再設定通知。");
  const data = (await readJson(res)) as Subscription;
  if (!data.origin || !data.destination) {
    const [origin = "", destination = ""] = data.route.split("-");
    return { ...data, origin, destination };
  }
  return data;
}

export async function deleteSubscription(route: string): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("請先登入再刪除訂閱。");
  const res = await fetch(`${FLIGHT_API_URL}/subscriptions?route=${encodeURIComponent(route)}`, {
    method: "DELETE",
    headers: { authorization: `Bearer ${token}` },
  });
  if (res.status === 401) throw new Error("請先登入再刪除訂閱。");
  if (res.status === 404) return; // already gone; treat as deleted
  await readJson(res);
}
