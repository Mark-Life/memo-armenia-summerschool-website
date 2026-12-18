// «Другие проекты студии» (Project.astro): no tile stands alone on the last row.

export interface BalancedGrid {
  columns: number;
  balanced: number;
}

export function balancedGrid(count: number, columns: number): BalancedGrid | null {
  if (count <= columns || count % columns !== 1) return null;
  return { columns, balanced: Math.ceil(count / Math.ceil(count / columns)) };
}

export function startRelatedBalance(): void {
  const list = document.currentScript?.previousElementSibling as HTMLElement | null;
  if (!list) return;
  const wide = window.matchMedia('(min-width: 720px)');
  const balance = () => {
    const count = list.children.length;
    list.removeAttribute('data-balanced');
    if (!wide.matches) return;
    const columns = getComputedStyle(list).gridTemplateColumns.split(' ').filter(Boolean).length;
    const grid = balancedGrid(count, columns);
    if (!grid) return;
    list.style.setProperty('--columns', String(grid.columns));
    list.style.setProperty('--balanced', String(grid.balanced));
    list.setAttribute('data-balanced', '');
  };
  balance();
  if (window.ResizeObserver) new ResizeObserver(balance).observe(list.parentElement!);
}
