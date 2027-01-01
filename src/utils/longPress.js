export function createLongPressHandlers(track, onOpenContextMenu, delayMs = 850) {
  if (!onOpenContextMenu || !track) return {};
  let timer = 0;
  let startX = 0;
  let startY = 0;

  const clear = () => {
    if (timer) {
      clearTimeout(timer);
      timer = 0;
    }
    window.removeEventListener('scroll', clear, true);
  };

  return {
    onContextMenu: (event) => {
      // On touch devices Android WebView fires native contextmenu at ~500ms, bypassing our timer.
      if (event?.nativeEvent?.pointerType === 'touch' || window.matchMedia?.('(pointer: coarse)').matches) {
        event.preventDefault();
        return;
      }
      onOpenContextMenu(event, track);
    },
    onTouchStart: (event) => {
      const touch = event.touches?.[0];
      if (!touch) return;
      startX = touch.clientX;
      startY = touch.clientY;
      clear();
      window.addEventListener('scroll', clear, { capture: true, passive: true });
      timer = window.setTimeout(() => {
        clear();
        onOpenContextMenu(
          { preventDefault: () => {}, clientX: startX, clientY: startY },
          track,
        );
      }, delayMs);
    },
    onTouchMove: (event) => {
      if (!timer) return;
      const touch = event.touches?.[0];
      if (!touch) return;
      if (Math.abs(touch.clientX - startX) > 6 || Math.abs(touch.clientY - startY) > 6) {
        clear();
      }
    },
    onTouchEnd: clear,
    onTouchCancel: clear,
  };
}
