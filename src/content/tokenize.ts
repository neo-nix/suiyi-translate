export interface Token {
  text: string;
  word: boolean;
}
const segmenter = new Intl.Segmenter("en", { granularity: "word" });
export function tokenize(text: string): Token[] {
  const pieces = [...segmenter.segment(text)];
  const out: Token[] = [];
  for (let i = 0; i < pieces.length; i++) {
    const p = pieces[i];
    let value = p.segment;
    const word = !!p.isWordLike && /[a-z]/i.test(value);
    if (word)
      while (
        i + 2 < pieces.length &&
        /^['’\-_]$/.test(pieces[i + 1].segment) &&
        pieces[i + 2].isWordLike
      ) {
        value += pieces[i + 1].segment + pieces[i + 2].segment;
        i += 2;
      }
    out.push({ text: value, word: word && [...value].length <= 64 });
  }
  return out;
}
export function renderTokens(element: HTMLElement, text: string) {
  const fragment = document.createDocumentFragment();
  for (const token of tokenize(text)) {
    if (!token.word) fragment.append(document.createTextNode(token.text));
    else {
      const span = document.createElement("span");
      span.className = "word";
      span.dataset.word = token.text;
      span.textContent = token.text;
      span.setAttribute("role", "button");
      span.tabIndex = 0;
      span.title = `查询 ${token.text}`;
      fragment.append(span);
    }
  }
  element.replaceChildren(fragment);
}
