import { useCallback, useState } from "react";

export function useElementWidth() {
  const [width, setWidth] = useState(0);

  const ref = useCallback((element: HTMLElement | null) => {
    if (!element) return;

    const measure = () => setWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  return { ref, width };
}
