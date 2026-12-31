export function createLongPressHandlers(track, onOpenContextMenu, delayMs = 1200) {
  if (!onOpenContextMenu || !track) return {};
  let timer = 0;
  let startX = 0;
  let startY = 0;

  const clear = () => {
    if (timer) {
      clearTimeout(timer);
      timer = 0;
    }
  };

  return {
    onContextMenu: (event) => onOpenContextMenu(event, track),
    onTouchStart: (event) => {
      const touch = event.touches?.[0];
      if (!touch) return;
      startX = touch.clientX;
      startY = touch.clientY;
      clear();
      timer = window.setTimeout(() => {
        timer = 0;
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
      if (Math.abs(touch.clientX - startX) > 10 || Math.abs(touch.clientY - startY) > 10) {
        clear();
      }
    },
    onTouchEnd: clear,
    onTouchCancel: clear,
  };
}
