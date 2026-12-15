import { describe, expect, it } from "vitest";
import {
  adjustStaff,
  approve,
  createInitialState,
  dismiss,
  kpis,
  recommend,
  statusFor,
  stressIndex,
  waitMinutes,
  type OpsState,
} from "@/lib/crowd/simulation";

const find = (state: OpsState, id: string) => {
  const node = state.nodes.find((n) => n.id === id);
  if (!node) throw new Error(`missing node ${id}`);
  return node;
};

describe("surge dispatch", () => {
  it("treats a Stress Index above 70 as a surge", () => {
    expect(statusFor(70)).toBe("warning");
    expect(statusFor(71)).toBe("critical");
    expect(statusFor(39)).toBe("healthy");
  });

  it("recommends only for nodes with Stress Index above 70", () => {
    const state = createInitialState();
    const recs = recommend(state);
    expect(recs.map((r) => r.nodeId)).toEqual(["biryani"]);
    for (const node of state.nodes) {
      if (node.id !== "biryani") expect(stressIndex(state, node)).toBeLessThanOrEqual(70);
    }
    expect(recs[0]?.message).toBe(
      `Surge at Biryani & Rolls Express (Stress ${stressIndex(state, find(state, "biryani"))}). Move 2 staff from Central Help Desk + push 20% off flash-voucher at Cold Coffee & Shakes.`,
    );
  });

  it("transfers staff and recalculates the wait as soon as a dispatch is approved", () => {
    const before = createInitialState();
    const after = approve(before, "biryani");
    expect(find(after, "biryani").staff).toBe(find(before, "biryani").staff + 2);
    expect(find(after, "help").staff).toBe(find(before, "help").staff - 2);
    expect(waitMinutes(find(after, "biryani"))).toBeLessThan(waitMinutes(find(before, "biryani")));
    expect(stressIndex(after, find(after, "biryani"))).toBeLessThanOrEqual(70);
    expect(kpis(after).reallocations).toBe(2);
    expect(after.diversions).toMatchObject([{ fromId: "biryani", toId: "coffee", share: 0.2 }]);
    expect(recommend(after)).toEqual([]);
  });

  it("hides a dismissed recommendation without moving anyone", () => {
    const before = createInitialState();
    const after = dismiss(before, "biryani");
    expect(recommend(after)).toEqual([]);
    expect(find(after, "biryani").staff).toBe(find(before, "biryani").staff);
    expect(kpis(after).reallocations).toBe(0);
  });

  it("lets an operator add or remove one staff but never go below one", () => {
    let state = createInitialState();
    state = adjustStaff(state, "gate2", 1);
    expect(find(state, "gate2").staff).toBe(3);
    state = adjustStaff(adjustStaff(adjustStaff(state, "gate2", -1), "gate2", -1), "gate2", -1);
    expect(find(state, "gate2").staff).toBe(1);
  });
});
