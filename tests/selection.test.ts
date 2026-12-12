import { afterEach, describe, it, expect, vi } from "vitest";
import { SelectionTrigger } from "../src/content/selection";
let trigger: SelectionTrigger | undefined;
function selected(text: string) {
  const p = document.createElement("p");
  p.textContent = text;
  document.body.append(p);
  const range = document.createRange();
  range.selectNodeContents(p);
  const selection = document.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
  const active = selection.getRangeAt(0);
  const rect = new DOMRect(140, 230, 220, 20);
  Object.defineProperty(active, "getClientRects", { value: () => [rect] });
  Object.defineProperty(active, "getBoundingClientRect", { value: () => rect });
  return rect;
}
afterEach(() => {
  trigger?.destroy();
  trigger = undefined;
  window.__marginTranslate?.dispose();
  document.body.replaceChildren();
  document.getSelection()?.removeAllRanges();
  vi.unstubAllGlobals();
});
describe("Automatic selection icon", () => {
  it("cleans up even after Chrome invalidates the previous runtime on extension reload", async () => {
    vi.resetModules();
    vi.stubGlobal("chrome", {
      runtime: {
        id: "extension",
        onMessage: { addListener: vi.fn(), removeListener: vi.fn() },
      },
    });
    await import("../src/content/index");
    vi.stubGlobal("chrome", { runtime: undefined });
    expect(() => window.__marginTranslate?.dispose()).not.toThrow();
    expect(window.__marginTranslate).toBeUndefined();
  });
  it("uses the keyboard selection focus instead of a fictitious mouse origin", () => {
    trigger = new SelectionTrigger(vi.fn());
    selected("A selected sentence.");
    const original = document.createRange.bind(document);
    vi.spyOn(document, "createRange").mockImplementation(() => {
      const range = original();
      Object.defineProperty(range, "getClientRects", {
        value: () => [new DOMRect(250, 230, 0, 20)],
      });
      return range;
    });
    document.dispatchEvent(new KeyboardEvent("keyup", { key: "Shift" }));
    const host = document.getElementById("margin-translate-trigger")!;
    expect(host.style.getPropertyValue("--margin-x")).toBe("258px");
    vi.restoreAllMocks();
  });

  it.each([
    { x: 145, y: 238 },
    { x: 355, y: 248 },
  ])("puts the icon at the actual mouse release point %j", (point) => {
    trigger = new SelectionTrigger(vi.fn());
    selected("A selected sentence.");
    document.dispatchEvent(
      new PointerEvent("pointerup", { clientX: point.x, clientY: point.y }),
    );
    const host = document.getElementById("margin-translate-trigger")!;
    expect(host.style.getPropertyValue("--margin-x")).toBe(`${point.x + 8}px`);
    expect(host.style.getPropertyValue("--margin-y")).toBe(`${point.y + 10}px`);
  });

  it.each(["addition", "The class maps data to objects."])(
    "offers an icon after selecting %s with no toolbar action",
    (text) => {
      const onSelect = vi.fn();
      trigger = new SelectionTrigger(onSelect);
      const rect = selected(text);
      document.dispatchEvent(
        new PointerEvent("pointerup", {
          bubbles: true,
          clientX: rect.right,
          clientY: rect.bottom,
        }),
      );
      const host = document.getElementById("margin-translate-trigger")!;
      expect(host).not.toBeNull();
      const button = host.shadowRoot!.querySelector("button")!;
      expect(button.getAttribute("aria-label")).toBe("随译翻译");
      button.click();
      expect(onSelect).toHaveBeenCalledWith(text, {
        left: 140,
        top: 230,
        right: 360,
        bottom: 250,
      });
      expect(host.isConnected).toBe(false);
    },
  );
  it("does not show an icon for selected Chinese-only text", () => {
    trigger = new SelectionTrigger(vi.fn());
    selected("只有中文");
    document.dispatchEvent(new PointerEvent("pointerup"));
    expect(document.getElementById("margin-translate-trigger")).toBeNull();
  });
  it("boots on an ordinary page without requesting settings or sending text until translation is clicked", async () => {
    vi.resetModules();
    const send = vi.fn();
    vi.stubGlobal("chrome", {
      runtime: {
        id: "extension",
        sendMessage: send,
        onMessage: { addListener: vi.fn(), removeListener: vi.fn() },
      },
    });
    await import("../src/content/index");
    selected("addition");
    document.dispatchEvent(
      new PointerEvent("pointerup", { clientX: 350, clientY: 240 }),
    );
    expect(document.getElementById("margin-translate-trigger")).not.toBeNull();
    expect(send).not.toHaveBeenCalled();
    expect(window.__marginTranslate?.version).toBe("0.3.1");
  });
});
