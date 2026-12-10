import manifest from "./imageManifest.json";

const widths = manifest as Record<string, number[]>;
// /images/<name>.webp or /images/<name>-sm.webp, as stored on products
const BUILT_IMAGE = /^\/images\/([a-z0-9-]+?)(?:-sm)?\.webp$/;

/**
 * Responsive <img> attributes for a product image. Images built by `npm run images`
 * get a srcset so the browser downloads the sharpest size it needs for its screen;
 * anything else (e.g. admin uploads) is returned unchanged.
 *
 * `sizes` is how wide the image is drawn, e.g. '(max-width: 640px) 45vw, 280px'.
 */
export function productImg(
  src: string | undefined,
  sizes: string,
): { src?: string; srcSet?: string; sizes?: string } {
  const name = src && BUILT_IMAGE.exec(src)?.[1];
  const list = name ? widths[name] : undefined;
  if (!list?.length) return { src };
  return {
    src: `/images/${name}-${list.find((w) => w >= 640) ?? list[list.length - 1]}.webp`,
    srcSet: list.map((w) => `/images/${name}-${w}.webp ${w}w`).join(", "),
    sizes,
  };
}
