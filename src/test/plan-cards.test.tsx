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
    fireEvent.click(await screen.findByRole("button", { name: "刪除 東京 航線訂閱" }));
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
    fireEvent.click(await screen.findByRole("button", { name: "刪除 東京 航線訂閱" }));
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
    fireEvent.click(await screen.findByRole("button", { name: "刪除 東京 航線訂閱" }));
    fireEvent.click(await screen.findByRole("button", { name: "確認刪除" }));
    expect(await screen.findByText("請先登入再刪除訂閱。")).toBeInTheDocument();
    expect(screen.getByText("NT$9,000")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("shows an error and keeps the subscription when the server rejects the delete", async () => {
    fetchMock.mockReturnValueOnce(json({ subscriptions: [tokyoSub] }));
    render(<PlanCards email="me@example.com" />);
    fireEvent.click(await screen.findByRole("button", { name: "刪除 東京 航線訂閱" }));
    fetchMock.mockReturnValueOnce(json({ error: "boom" }, 500));
    fireEvent.click(await screen.findByRole("button", { name: "確認刪除" }));
    expect(await screen.findByText("刪除失敗，請稍後再試。")).toBeInTheDocument();
    expect(screen.getByText("NT$9,000")).toBeInTheDocument();
  });
});
