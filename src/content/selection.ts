import { node } from "../ui/panel";
import { selectionAnchor, type SelectionAnchor } from "./position";
export class SelectionTrigger {
  private host = node("div");
  private button = node("button", "select-trigger", "译");
  private selected = "";
  private root: ShadowRoot;
  private anchor?: SelectionAnchor;
  constructor(
    private onSelect: (text: string, anchor?: SelectionAnchor) => void,
  ) {
    this.host.id = "margin-translate-trigger";
    this.root = this.host.attachShadow({ mode: "open" });
    const style = node("style");
    style.textContent =
      ':host{all:initial!important;position:fixed!important;left:var(--margin-x,12px)!important;top:var(--margin-y,12px)!important;z-index:2147483647!important}.select-trigger{font:600 15px "PingFang SC",sans-serif;background:#28675a;color:white;border:1px solid #588474;border-radius:7px;width:32px;height:32px;padding:0;box-shadow:0 3px 12px #102f3033;cursor:pointer;white-space:nowrap}';
    this.button.title = "用随译翻译选中文字";
    this.button.setAttribute("aria-label", "随译翻译");
    this.root.append(style, this.button);
    this.button.addEventListener("pointerdown", (e) => e.preventDefault());
    this.button.onclick = () => {
      const text = this.selected;
      this.hide();
      this.onSelect(text, this.anchor);
    };
    document.addEventListener("pointerup", this.onPointerUp);
    document.addEventListener("selectionchange", this.onSelection);
    window.addEventListener("scroll", this.hide, true);
    window.addEventListener("resize", this.hide);
    document.addEventListener("keyup", this.onKeyUp);
  }
  private onPointerUp = (e: PointerEvent, keyboard = false) => {
    if (
      e
        .composedPath()
        .some(
          (n) =>
            n instanceof HTMLElement &&
            (n.id === "margin-translate-root" ||
              n.id === "margin-translate-trigger" ||
              n.matches(
                'input,textarea,[contenteditable]:not([contenteditable="false"])',
              )),
        )
    )
      return;
    const selection = document.getSelection();
    if (!selection || selection.isCollapsed || !selection.rangeCount) {
      this.hide();
      return;
    }
    const parent = selection.anchorNode?.parentElement;
    if (
      parent?.closest(
        'input,textarea,[contenteditable]:not([contenteditable="false"])',
      )
    ) {
      this.hide();
      return;
    }
    const text = selection.toString().trim();
    if (!text || !/[a-z]/i.test(text)) {
      this.hide();
      return;
    }
    this.selected = text;
    const focusRect = keyboard ? selectionFocusRect(selection) : undefined;
    const point = focusRect
      ? { x: focusRect.left, y: focusRect.bottom }
      : { x: e.clientX, y: e.clientY };
    const rect = selectionAnchor(selection, point);
    if (!rect) return;
    this.anchor = rect;
    document.documentElement.append(this.host);
    this.host.style.setProperty(
      "--margin-x",
      `${Math.max(8, Math.min(point.x + 8, innerWidth - 40))}px`,
    );
    this.host.style.setProperty(
      "--margin-y",
      `${Math.max(8, Math.min(point.y + 10, innerHeight - 40))}px`,
    );
  };
  private onSelection = () => {
    if (!document.getSelection()?.toString().trim()) this.hide();
  };
  private onKeyUp = (event: KeyboardEvent) => {
    if (event.key === "Shift" || event.key.startsWith("Arrow"))
      this.onPointerUp(
        {
          composedPath: () => event.composedPath(),
          clientX: 0,
          clientY: 0,
        } as PointerEvent,
        true,
      );
  };
  hide = () => {
    this.host.remove();
  };
  destroy() {
    this.hide();
    document.removeEventListener("pointerup", this.onPointerUp);
    document.removeEventListener("selectionchange", this.onSelection);
    window.removeEventListener("scroll", this.hide, true);
    window.removeEventListener("resize", this.hide);
    document.removeEventListener("keyup", this.onKeyUp);
  }
}
function selectionFocusRect(selection: Selection) {
  if (!selection.focusNode) return;
  const range = document.createRange();
  range.setStart(selection.focusNode, selection.focusOffset);
  range.collapse(true);
  return range.getClientRects?.()[0] ?? range.getBoundingClientRect();
}
