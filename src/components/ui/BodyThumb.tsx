import type { Body } from "@/lib/bodies";

/**
 * Planet disc: the real texture clipped to a circle, with a terminator shadow scaled to the disc so
 * it reads as a sphere at any size. `animated` eases size changes (comparison view).
 */
export function BodyThumb({ body, size = 28, animated = false }: { body: Pick<Body, "id" | "texture" | "tint">; size?: number; animated?: boolean }) {
  const isSun = body.id === "sun";
  const s = Math.max(size, 1);
  const motion = animated ? "transition-[width,height,box-shadow] duration-700 ease-out-quart" : "";
  return (
    <span
      aria-hidden
      className={`relative inline-block shrink-0 rounded-full ${motion}`}
      style={{
        width: s,
        height: s,
        backgroundImage: `url(${body.texture})`,
        backgroundSize: "200% 100%",
        backgroundPosition: "30% 50%",
        backgroundColor: body.tint,
        boxShadow: isSun
          ? `0 0 ${s * 0.35}px ${s * 0.04}px #f6b44355, inset ${-s * 0.08}px ${-s * 0.08}px ${s * 0.25}px #b3501855`
          : `inset ${-s * 0.2}px ${-s * 0.12}px ${s * 0.32}px ${s * 0.02}px #000000c8, inset ${s * 0.06}px ${s * 0.06}px ${s * 0.2}px #ffffff12`,
      }}
    >
      {body.id === "saturn" && (
        <span
          className={`absolute left-1/2 top-1/2 block rounded-[50%] border border-[#d8c08a99] ${motion}`}
          style={{ width: s * 2.27, height: s * 0.5, transform: "translate(-50%,-50%) rotate(-18deg)" }}
        />
      )}
    </span>
  );
}
