let activePopupCancel: (() => void) | undefined;

export function isDeckyPopupOpen(): boolean {
  return activePopupCancel !== undefined;
}

export function registerDeckyPopupCancel(handler: () => void): () => void {
  activePopupCancel = handler;
  return () => {
    if (activePopupCancel === handler) {
      activePopupCancel = undefined;
    }
  };
}

export function consumeDeckyPopupCancel(): boolean {
  const handler = activePopupCancel;
  if (handler === undefined) {
    return false;
  }

  activePopupCancel = undefined;
  handler();
  return true;
}
