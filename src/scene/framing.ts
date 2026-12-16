/**
 * How the authored frame sits in the window. The plate, the live camera and pointer picking all take their
 * crop from here, so they can't drift apart when the window changes shape.
 */
export interface Framing {
  /** The picture's size and place in the window, in CSS pixels. Smaller than the window only when letterboxed. */
  left: number
  top: number
  width: number
  height: number
  /** The part of the authored frame on show, 0 to 1 from its top left corner. */
  crop: { x: number; y: number; w: number; h: number }
}

export interface FrameSpec {
  /** Width over height of the authored frame. */
  aspect: number
  /** The least of the frame's width and height that must stay in view before bars appear. */
  keep: { w: number; h: number }
}

export function frame(windowW: number, windowH: number, { aspect, keep }: FrameSpec): Framing {
  const windowAspect = windowW / windowH
  const w = Math.max(Math.min(windowAspect / aspect, 1), keep.w)
  const h = Math.max(Math.min(aspect / windowAspect, 1), keep.h)
  const shown = (w * aspect) / h
  const width = Math.min(windowW, windowH * shown)
  const height = width / shown
  return {
    left: (windowW - width) / 2,
    top: (windowH - height) / 2,
    width,
    height,
    crop: { x: (1 - w) / 2, y: (1 - h) / 2, w, h },
  }
}
