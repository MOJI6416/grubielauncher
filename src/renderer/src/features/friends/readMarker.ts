export function createReadMarker(
  send: () => void,
  isInFront: () => boolean = () => document.hasFocus(),
) {
  let isPending = false;

  return {
    mark() {
      isPending = !isInFront();
      if (!isPending) send();
    },
    flush() {
      if (!isPending) return;
      isPending = false;
      send();
    },
  };
}
