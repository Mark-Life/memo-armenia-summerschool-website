// Cross-document morphs between a link and its project page (docs/architecture.md).
export const OBJECT_MORPH = 'object-morph';
export const PHOTO_MORPH = 'photo-morph';
export const SOURCE_KEY = 'project-morph-source';

type MorphSource = { name: typeof OBJECT_MORPH | typeof PHOTO_MORPH; objectId?: string };

export function morphSourceFor(target: EventTarget | null): { element: HTMLElement; source: MorphSource } | null {
  const link = target instanceof Element ? target.closest<HTMLAnchorElement>('a[href]') : null;
  if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return null;
  if (link.matches('a.object-card')) {
    const element = link.querySelector<HTMLElement>('.object-figure');
    return element?.querySelector('img') ? { element, source: { name: OBJECT_MORPH, objectId: link.dataset.object } } : null;
  }
  if (link.matches('a.catalogue-tile')) {
    const element = link.querySelector<HTMLElement>('.catalogue-photo img');
    return element ? { element, source: { name: PHOTO_MORPH } } : null;
  }
  return null;
}

function keepMorphSource(source: MorphSource) {
  try {
    sessionStorage.setItem(SOURCE_KEY, JSON.stringify(source));
  } catch {
    // Storage may be unavailable; the page still changes without a morph.
  }
}

export function bindViewTransitions() {
  if (typeof window === 'undefined' || !('onpageswap' in window)) return;
  let clicked: ReturnType<typeof morphSourceFor> = null;
  let named: { element: HTMLElement; name: string } | null = null;

  const clear = () => {
    if (named && named.element.style.viewTransitionName === named.name) named.element.style.viewTransitionName = '';
    named = null;
  };
  const name = (element: HTMLElement, value: string) => {
    clear();
    element.style.viewTransitionName = value;
    named = { element, name: value };
  };

  document.addEventListener('click', (event) => {
    const modifier = event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    clicked = modifier ? null : morphSourceFor(event.target);
  }, true);

  window.addEventListener('pageswap', (event) => {
    clear();
    const transition = event.viewTransition;
    if (!transition || !clicked) return;
    const { element, source } = clicked;
    name(element, source.name);
    keepMorphSource(source);
    void transition.finished.then(clear, clear);
  });

  window.addEventListener('pageshow', (event) => {
    if (event.persisted) clear();
  });
}
