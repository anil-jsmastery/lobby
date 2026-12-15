import { describe, expect, it } from "vitest";
import { passBlocked, planById, planFor, planLines, storageBlocked } from "@/lib/plans";
import { DAY, HR } from "@/lib/types";

const free = planById("free");
const team = planById("team");
const business = planById("business");

describe("planFor", () => {
  it("reads the org plan from Clerk, and falls back to Free", () => {
    expect(planFor(() => false).id).toBe("free");
    expect(planFor(({ plan }) => plan === "org:team").id).toBe("team");
    expect(planFor(({ plan }) => plan === "org:business").id).toBe("business");
  });
  it("ignores a personal plan with the same slug", () => {
    expect(planFor(({ plan }) => plan === "user:business" || plan === "business").id).toBe("free");
  });
});

describe("passBlocked", () => {
  const look = { access: "look" as const, durationMs: HR, activeNow: 0 };
  it("Free: Look only, up to 1 day, 3 active", () => {
    expect(passBlocked(free, look)).toBeNull();
    expect(passBlocked(free, { ...look, durationMs: DAY })).toBeNull();
    expect(passBlocked(free, { ...look, access: "look_add" })).toBe("Look & add passes need the Team plan.");
    expect(passBlocked(free, { ...look, durationMs: 7 * DAY })).toBe("Passes longer than 1 day need the Team plan.");
    expect(passBlocked(free, { ...look, activeNow: 3 })).toMatch(/allows 3 active passes/);
  });
  it("Team: Look & add, up to 7 days, 25 active", () => {
    expect(passBlocked(team, { ...look, access: "look_add", durationMs: 7 * DAY, activeNow: 24 })).toBeNull();
    expect(passBlocked(team, { ...look, durationMs: 30 * DAY })).toBe("Passes longer than 7 days need the Business plan.");
    expect(passBlocked(team, { ...look, activeNow: 25 })).toMatch(/Business plan/);
  });
  it("Business: unlimited passes, up to 30 days", () => {
    expect(passBlocked(business, { ...look, access: "look_add", durationMs: 30 * DAY, activeNow: 10_000 })).toBeNull();
    expect(passBlocked(business, { ...look, durationMs: 31 * DAY })).toMatch(/longer than 30 days/);
  });
});

describe("storageBlocked", () => {
  it("counts the new file against the plan's storage", () => {
    expect(storageBlocked(free, 9e9, 1e9)).toBeNull();
    expect(storageBlocked(free, 9e9, 1e9 + 1)).toMatch(/past 10 GB.*Team plan has 1 TB/);
    expect(storageBlocked(business, 5e12, 1)).toMatch(/past 5 TB\.$/);
  });
});

it("shows the numbers on the plan cards", () => {
  expect(planLines(free)).toEqual(["10 GB of storage", "3 active passes", "Look passes only", "Passes up to 1 day"]);
  expect(planLines(business)).toEqual(["5 TB of storage", "Unlimited passes", "Look and Look & add passes", "Passes up to 30 days"]);
});
