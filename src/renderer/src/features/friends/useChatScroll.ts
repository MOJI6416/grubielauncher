import { useCallback, useMemo, useRef, useState } from "react";
import { isMotionReduced } from "@/lib/motionPreference";
import { useLatestRef } from "@renderer/utilities/useLatestRef";
import { firstVisibleIndex, nextPinned, wasClamped } from "./chatScroll";

const ANCHOR_ROWS = 6;
const JUMP_HOLD_MS = 1200;

interface Anchor {
  node: Element;
  offset: number;
}

export interface ChatScrollOptions {
  onScroll?: (viewport: HTMLDivElement) => void;
  onWheelUp?: (viewport: HTMLDivElement) => void;
}

export function useChatScroll({ onScroll, onWheelUp }: ChatScrollOptions) {
  const [isAtBottom, setIsAtBottom] = useState(true);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const pinnedRef = useRef(true);
  const lastTopRef = useRef(0);
  const anchorsRef = useRef<Anchor[]>([]);
  const jumpRef = useRef<{ node: Element; until: number } | null>(null);
  const onScrollRef = useLatestRef(onScroll);
  const onWheelUpRef = useLatestRef(onWheelUp);

  const setPinned = useCallback((pinned: boolean) => {
    pinnedRef.current = pinned;
    setIsAtBottom(pinned);
  }, []);

  const captureAnchors = useCallback(() => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    if (!viewport || !content) return;

    const rows = content.children;
    const origin = content.getBoundingClientRect().top;
    const viewTop = viewport.getBoundingClientRect().top;
    const first = firstVisibleIndex(
      rows.length,
      (index) => rows[index].getBoundingClientRect(),
      viewTop,
    );

    const anchors: Anchor[] = [];
    let partial: Anchor | null = null;
    for (
      let index = first;
      index >= 0 && index < rows.length && anchors.length < ANCHOR_ROWS;
      index += 1
    ) {
      const node = rows[index];
      if (node.hasAttribute("data-no-anchor")) continue;
      const top = node.getBoundingClientRect().top;
      const anchor = { node, offset: top - origin };
      if (top < viewTop) partial = anchor;
      else anchors.push(anchor);
    }
    if (partial) anchors.push(partial);
    anchorsRef.current = anchors;
  }, []);

  const moveTo = useCallback((top: number) => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    viewport.scrollTop = top;
    lastTopRef.current = viewport.scrollTop;
  }, []);

  const activeJump = useCallback(() => {
    const jump = jumpRef.current;
    if (!jump) return null;
    if (Date.now() < jump.until && jump.node.isConnected) return jump;
    jumpRef.current = null;
    return null;
  }, []);

  const holdPosition = useCallback(
    (isClamped: boolean) => {
      const viewport = viewportRef.current;
      const content = contentRef.current;
      if (!viewport || !content) return;

      if (pinnedRef.current) {
        moveTo(viewport.scrollHeight);
        return;
      }

      const jump = activeJump();
      if (jump) {
        jump.node.scrollIntoView({ block: "center" });
        lastTopRef.current = viewport.scrollTop;
        return;
      }

      const anchor = anchorsRef.current.find((item) => item.node.isConnected);
      if (!anchor) return;

      const offset =
        anchor.node.getBoundingClientRect().top -
        content.getBoundingClientRect().top;
      const shift = offset - anchor.offset;
      const from = isClamped ? lastTopRef.current : viewport.scrollTop;
      if (Math.abs(shift) >= 1) moveTo(from + shift);
      else lastTopRef.current = viewport.scrollTop;
    },
    [activeJump, moveTo],
  );

  const setContent = useCallback(
    (content: HTMLDivElement | null) => {
      if (!content) return;
      const viewport = content.closest<HTMLDivElement>(
        '[data-slot="scroll-area-viewport"]',
      );
      if (!viewport) return;

      viewportRef.current = viewport;
      contentRef.current = content;
      anchorsRef.current = [];
      let knownHeight = viewport.scrollHeight;

      const isClamped = () =>
        wasClamped(lastTopRef.current, knownHeight, viewport);

      const settle = () => {
        const clamped = isClamped();
        knownHeight = viewport.scrollHeight;
        holdPosition(clamped);
        captureAnchors();
      };

      const handleScroll = () => {
        if (!isClamped()) {
          setPinned(
            nextPinned(pinnedRef.current, lastTopRef.current, viewport),
          );
          lastTopRef.current = viewport.scrollTop;
        }
        if (viewport.scrollHeight !== knownHeight) settle();
        else captureAnchors();
        onScrollRef.current?.(viewport);
      };

      const handleWheel = (event: WheelEvent) => {
        jumpRef.current = null;
        if (event.deltaY < 0) onWheelUpRef.current?.(viewport);
      };

      const observer = new ResizeObserver(settle);
      observer.observe(content);
      observer.observe(viewport);
      viewport.addEventListener("scroll", handleScroll, { passive: true });
      viewport.addEventListener("wheel", handleWheel, { passive: true });
      settle();

      return () => {
        observer.disconnect();
        viewport.removeEventListener("scroll", handleScroll);
        viewport.removeEventListener("wheel", handleWheel);
        viewportRef.current = null;
        contentRef.current = null;
        anchorsRef.current = [];
      };
    },
    [captureAnchors, holdPosition, onScrollRef, onWheelUpRef, setPinned],
  );

  const scrollToBottom = useCallback(
    (behavior: ScrollBehavior = "auto") => {
      const viewport = viewportRef.current;
      jumpRef.current = null;
      setPinned(true);
      if (!viewport) return;

      if (behavior === "smooth" && !isMotionReduced()) {
        viewport.scrollTo({ top: viewport.scrollHeight, behavior });
        return;
      }
      moveTo(viewport.scrollHeight);
    },
    [moveTo, setPinned],
  );

  const placeNode = useCallback(
    (node: Element, offset: number) => {
      const viewport = viewportRef.current;
      if (!viewport) return;

      const top =
        node.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
      moveTo(viewport.scrollTop + top - offset);
      setPinned(nextPinned(false, viewport.scrollTop, viewport));
      captureAnchors();
    },
    [captureAnchors, moveTo, setPinned],
  );

  const jumpToNode = useCallback(
    (node: Element) => {
      jumpRef.current = { node, until: Date.now() + JUMP_HOLD_MS };
      setPinned(false);
      node.scrollIntoView({
        block: "center",
        behavior: isMotionReduced() ? "auto" : "smooth",
      });
    },
    [setPinned],
  );

  const isJumping = useCallback(() => activeJump() !== null, [activeJump]);

  const isPinned = useCallback(() => pinnedRef.current, []);

  return useMemo(
    () => ({
      isAtBottom,
      setContent,
      scrollToBottom,
      placeNode,
      jumpToNode,
      isJumping,
      isPinned,
    }),
    [
      isAtBottom,
      setContent,
      scrollToBottom,
      placeNode,
      jumpToNode,
      isJumping,
      isPinned,
    ],
  );
}
