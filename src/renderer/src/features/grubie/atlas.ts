import atlasUrl from "./engine/atlas.png";

let pending: Promise<HTMLImageElement> | null = null;
let ready: HTMLImageElement | null = null;

export function grubieAtlas(): HTMLImageElement | null {
  return ready;
}

export function loadGrubieAtlas(): Promise<HTMLImageElement> {
  pending ??= new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      ready = image;
      resolve(image);
    };
    image.onerror = () => {
      pending = null;
      reject(new Error("Grubie atlas failed to load"));
    };
    image.src = atlasUrl;
  });
  return pending;
}
