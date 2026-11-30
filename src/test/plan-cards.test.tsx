import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlanCards } from "@/components/PlanCards";

const fetchMock = vi.fn();
const json = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

describe("PlanCards", () => {
  beforeEach(() => {
    fetchMock.mockReset();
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
});
