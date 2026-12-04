import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlanCards } from "@/components/PlanCards";

const getSession = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession: () => getSession() } },
}));

const tokyoSub = {
  route: "TPE-TYO",
  plan_name: "tokyo",
  origin: "TPE",
  destination: "TYO",
  target_price: 9000,
  currency: "TWD",
};

const fetchMock = vi.fn();
const json = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

describe("PlanCards", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    getSession.mockReset();
    getSession.mockResolvedValue({ data: { session: { access_token: "tok-123" } } });
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("shows the subscribed state for routes the user already follows", async () => {
    fetchMock.mockReturnValueOnce(
      json({
        subscriptions: [
          {
            route: "TPE-TYO",
            plan_name: "tokyo",
            origin: "TPE",
            destination: "TYO",
            target_price: 9000,
            currency: "TWD",
          },
        ],
      }),
    );
    render(<PlanCards email="me@example.com" />);
    expect(await screen.findByText("已訂閱")).toBeInTheDocument();
    expect(screen.getByText("NT$9,000")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "更新目標價" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "開始追蹤" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "台北(TPE) ✈ 東京(TYO)" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "台北(TPE) ✈ 首爾(SEL)" })).toBeInTheDocument();
    expect(fetchMock.mock.calls[0]![0]).toContain("/subscriptions?email=me%40example.com");
  });

  it("subscribes to a route and flips the card to subscribed", async () => {
    fetchMock.mockReturnValueOnce(json({ subscriptions: [] }));
    render(<PlanCards email="me@example.com" />);
    const input = await screen.findByLabelText("目標價（新台幣）", { selector: "#target-seoul" });
    await waitFor(() => expect(input).not.toBeDisabled());
    fetchMock.mockReturnValueOnce(
      json({ ok: true, route: "TPE-SEL", plan_name: "seoul", target_price: 7000, currency: "TWD" }),
    );
    fireEvent.change(input, { target: { value: "7000" } });
    fireEvent.submit(input.closest("form")!);
    expect(await screen.findByText("NT$7,000")).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[1]!;
    expect(url).toMatch(/\/subscribe$/);
    expect(JSON.parse(init.body)).toEqual({
      email: "me@example.com",
      plan_name: "seoul",
      target_price: 7000,
    });
  });

  it("shows an error when saving fails", async () => {
    fetchMock.mockReturnValueOnce(json({ subscriptions: [] }));
    render(<PlanCards email="me@example.com" />);
    const input = await screen.findByLabelText("目標價（新台幣）", { selector: "#target-tokyo" });
    await waitFor(() => expect(input).not.toBeDisabled());
    fetchMock.mockReturnValueOnce(json({ error: "boom" }, 500));
    fireEvent.change(input, { target: { value: "8000" } });
    fireEvent.submit(input.closest("form")!);
    expect(await screen.findByText("儲存失敗，請稍後再試。")).toBeInTheDocument();
  });

  it("deletes a subscription after confirming and reverts the card", async () => {
    fetchMock.mockReturnValueOnce(json({ subscriptions: [tokyoSub] }));
    render(<PlanCards email="me@example.com" />);
    fireEvent.click(
      await screen.findByRole("button", { name: "刪除 台北(TPE) ✈ 東京(TYO) 航線訂閱" }),
    );
    expect(await screen.findByText("刪除 台北(TPE) ✈ 東京(TYO) 的訂閱？")).toBeInTheDocument();
    fetchMock.mockReturnValueOnce(json({ ok: true, route: "TPE-TYO" }));
    fireEvent.click(screen.getByRole("button", { name: "確認刪除" }));
    await waitFor(() => expect(screen.queryByText("已訂閱")).not.toBeInTheDocument());
    expect(screen.queryByText("NT$9,000")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "開始追蹤" })).toHaveLength(2);
    const [url, init] = fetchMock.mock.calls[1]!;
    expect(url).toMatch(/\/subscriptions\?route=TPE-TYO$/);
    expect(init.method).toBe("DELETE");
    expect(init.headers).toEqual({ authorization: "Bearer tok-123" });
  });

  it("keeps the subscription when the user cancels", async () => {
    fetchMock.mockReturnValueOnce(json({ subscriptions: [tokyoSub] }));
    render(<PlanCards email="me@example.com" />);
    fireEvent.click(
      await screen.findByRole("button", { name: "刪除 台北(TPE) ✈ 東京(TYO) 航線訂閱" }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "取消" }));
    await waitFor(() =>
      expect(screen.queryByText("刪除 台北(TPE) ✈ 東京(TYO) 的訂閱？")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("NT$9,000")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not delete without a signed-in session", async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    fetchMock.mockReturnValueOnce(json({ subscriptions: [tokyoSub] }));
    render(<PlanCards email="me@example.com" />);
    fireEvent.click(
      await screen.findByRole("button", { name: "刪除 台北(TPE) ✈ 東京(TYO) 航線訂閱" }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "確認刪除" }));
    expect(await screen.findByText("請先登入再刪除訂閱。")).toBeInTheDocument();
    expect(screen.getByText("NT$9,000")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("shows an error and keeps the subscription when the server rejects the delete", async () => {
    fetchMock.mockReturnValueOnce(json({ subscriptions: [tokyoSub] }));
    render(<PlanCards email="me@example.com" />);
    fireEvent.click(
      await screen.findByRole("button", { name: "刪除 台北(TPE) ✈ 東京(TYO) 航線訂閱" }),
    );
    fetchMock.mockReturnValueOnce(json({ error: "boom" }, 500));
    fireEvent.click(await screen.findByRole("button", { name: "確認刪除" }));
    expect(await screen.findByText("刪除失敗，請稍後再試。")).toBeInTheDocument();
    expect(screen.getByText("NT$9,000")).toBeInTheDocument();
  });

  it("shows custom routes from the user's subscriptions as their own cards", async () => {
    fetchMock.mockReturnValueOnce(
      json({
        subscriptions: [
          {
            route: "KHH-BKK",
            plan_name: null,
            origin: "KHH",
            destination: "BKK",
            target_price: 5000,
            currency: "TWD",
          },
        ],
      }),
    );
    render(<PlanCards email="me@example.com" />);
    expect(
      await screen.findByRole("heading", { name: "高雄(KHH) ✈ 曼谷(BKK)" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Kaohsiung → Bangkok")).toBeInTheDocument();
    expect(screen.getByText("NT$5,000")).toBeInTheDocument();
  });

  it("adds a custom route picked country first, then city", async () => {
    fetchMock.mockReturnValueOnce(json({ subscriptions: [] }));
    render(<PlanCards email="me@example.com" />);
    const city = await screen.findByLabelText("目的地城市");
    await waitFor(() => expect(screen.getByLabelText("目的地國家")).not.toBeDisabled());
    // Origin defaults to Taipei; destination city is locked until a country is picked.
    expect(screen.getByLabelText("出發地城市")).toHaveValue("TPE");
    expect(city).toBeDisabled();
    fireEvent.change(screen.getByLabelText("目的地國家"), { target: { value: "JP" } });
    expect(city).not.toBeDisabled();
    expect(screen.getByRole("option", { name: "福岡 (FUK)" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "曼谷 (BKK)" })).not.toBeInTheDocument();
    fireEvent.change(city, { target: { value: "FUK" } });
    fireEvent.change(screen.getByLabelText("目標價（新台幣）", { selector: "#target-custom" }), {
      target: { value: "5500" },
    });
    fetchMock.mockReturnValueOnce(
      json({ ok: true, route: "TPE-FUK", plan_name: null, target_price: 5500, currency: "TWD" }),
    );
    fireEvent.submit(screen.getByRole("form", { name: "新增自訂航線" }));
    expect(
      await screen.findByRole("heading", { name: "台北(TPE) ✈ 福岡(FUK)" }),
    ).toBeInTheDocument();
    expect(screen.getByText("NT$5,500")).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[1]!;
    expect(url).toMatch(/\/subscribe$/);
    expect(init.headers.authorization).toBe("Bearer tok-123");
    expect(JSON.parse(init.body)).toEqual({
      email: "me@example.com",
      origin: "TPE",
      destination: "FUK",
      target_price: 5500,
    });
  });

  it("rejects the same city as origin and destination without calling the API", async () => {
    fetchMock.mockReturnValueOnce(json({ subscriptions: [] }));
    render(<PlanCards email="me@example.com" />);
    await waitFor(() => expect(screen.getByLabelText("目的地國家")).not.toBeDisabled());
    fireEvent.change(screen.getByLabelText("目的地國家"), { target: { value: "TW" } });
    fireEvent.change(screen.getByLabelText("目的地城市"), { target: { value: "TPE" } });
    fireEvent.change(screen.getByLabelText("目標價（新台幣）", { selector: "#target-custom" }), {
      target: { value: "3000" },
    });
    fireEvent.submit(screen.getByRole("form", { name: "新增自訂航線" }));
    expect(await screen.findByText("出發地和目的地不能是同一個城市。")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("hides the add form once the user follows the maximum number of routes", async () => {
    const routes = ["TPE-TYO", "TPE-SEL", "TPE-BKK", "TPE-SIN", "TPE-HKG"];
    fetchMock.mockReturnValueOnce(
      json({
        subscriptions: routes.map((route) => ({
          route,
          origin: route.slice(0, 3),
          destination: route.slice(4),
          target_price: 5000,
          currency: "TWD",
        })),
      }),
    );
    render(<PlanCards email="me@example.com" />);
    expect(
      await screen.findByText("最多可追蹤 5 條航線，刪除一條後即可再新增。"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "新增自訂航線" })).not.toBeInTheDocument();
  });
});
