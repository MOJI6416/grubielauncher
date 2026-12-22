import { useEffect, type RefObject } from "react";
import type { ConnectivityLinks } from "./connectivityModel";
import { flightFrame } from "./linkFlight";

function linkNodes(scene: SVGSVGElement): Map<string, SVGGElement> {
  return new Map(
    Array.from(
      scene.querySelectorAll<SVGGElement>("[data-link]"),
      (node): [string, SVGGElement] => [node.dataset.link ?? "", node],
    ),
  );
}

export function useLinkFlights(
  scene: RefObject<SVGSVGElement | null>,
  links: ConnectivityLinks,
  enabled: boolean,
): void {
  useEffect(() => {
    if (!scene.current) return;
    const nodes = linkNodes(scene.current);

    const ground = (node: SVGGElement) => {
      delete node.dataset.flight;
    };

    if (!enabled) {
      nodes.forEach(ground);
      return;
    }

    let frame = 0;
    let airborne = Object.entries(links);

    const draw = () => {
      const now = Date.now();
      airborne = airborne.filter(([id, link]) => {
        const node = nodes.get(id);
        if (!node) return false;

        const flight = flightFrame(link, now);
        if (!flight) {
          ground(node);
          return false;
        }

        node.dataset.flight = flight.heading;
        node.style.setProperty("--at", flight.at.toFixed(2));
        node.style.setProperty("--glow", flight.glow.toFixed(2));
        return true;
      });
      if (airborne.length > 0) frame = requestAnimationFrame(draw);
    };

    draw();
    return () => cancelAnimationFrame(frame);
  }, [scene, links, enabled]);
}
