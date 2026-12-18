// Home keyword order: a fresh shuffle on each visit.

export function shuffleItems<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export function startKeywordShuffle(): void {
  for (const list of document.querySelectorAll<HTMLElement>('.home-keywords[data-shuffle]')) {
    const items = shuffleItems([...list.children]);
    list.replaceChildren(...items.flatMap((item, i) => (i ? [' ', item] : [item])));
    (window as unknown as { keywordRails: (list: HTMLElement, items: Element[]) => boolean }).keywordRails(list, items);
  }
}
