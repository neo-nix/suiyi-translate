import { describe, it, expect } from "vitest";
import { popupPosition } from "../src/content/position";
describe("Selection-anchored popup geometry", () => {
  it("opens next to the selected sentence rather than in the bottom corner", () => {
    const position = popupPosition(
      { left: 180, right: 650, top: 220, bottom: 245 },
      { width: 720, height: 360 },
      { width: 1718, height: 1000 },
    );
    expect(position.x).toBe(180);
    expect(position.y).toBe(255);
    expect(position.side).toBe("below");
  });
  it("flips above a selection near the bottom edge", () => {
    const position = popupPosition(
      { left: 180, right: 650, top: 840, bottom: 865 },
      { width: 720, height: 360 },
      { width: 1718, height: 900 },
    );
    expect(position.side).toBe("above");
    expect(position.y + 360).toBe(830);
  });
  it("keeps the popup within the right edge", () => {
    const position = popupPosition(
      { left: 1500, right: 1600, top: 120, bottom: 145 },
      { width: 720, height: 360 },
      { width: 1718, height: 900 },
    );
    expect(position.x + 720).toBe(1706);
    expect(position.y).toBe(155);
  });
  it("limits panel height to the free space beside the selection", () => {
    const position = popupPosition(
      { left: 180, right: 650, top: 350, bottom: 375 },
      { width: 720, height: 650 },
      { width: 1718, height: 900 },
    );
    expect(position.maxHeight).toBe(503);
    expect(position.y + position.maxHeight).toBe(888);
  });
  it.each([
    { width: 380, height: 700 },
    { width: 600, height: 800 },
    { width: 1200, height: 700 },
  ])("supports a narrow or short viewport %j", (viewport) => {
    const width = Math.min(720, viewport.width - 24);
    const position = popupPosition(
      {
        left: viewport.width - 70,
        right: viewport.width - 30,
        top: 200,
        bottom: 225,
      },
      { width, height: 420 },
      viewport,
    );
    expect(position.x).toBeGreaterThanOrEqual(12);
    expect(position.x + width).toBeLessThanOrEqual(viewport.width - 12);
    expect(position.y).toBeGreaterThanOrEqual(12);
    expect(position.y + Math.min(420, position.maxHeight)).toBeLessThanOrEqual(
      viewport.height - 12,
    );
  });
});
