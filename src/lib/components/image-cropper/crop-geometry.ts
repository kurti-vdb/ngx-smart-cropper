export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CropLimits {
  /** Displayed width of the image in px. */
  width: number;
  /** Displayed height of the image in px. */
  height: number;
  /** Minimum crop size in px. */
  minSize: number;
  /** Width / height, or null for free-form cropping. */
  ratio: number | null;
}

export type CropHandle =
  | 'top-left'
  | 'top-middle'
  | 'top-right'
  | 'middle-left'
  | 'middle-right'
  | 'bottom-left'
  | 'bottom-middle'
  | 'bottom-right';

/** Clamps a value. When the limits contradict each other, `max` wins. */
function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Smallest width for which both sides respect the minimum size. */
function minWidthFor(ratio: number, minSize: number): number {
  return Math.max(minSize, minSize * ratio);
}

/** Makes a crop area fit inside the image, keeping the aspect ratio when there is one. */
export function fitRect(rect: CropRect, limits: CropLimits): CropRect {
  const { ratio, minSize } = limits;
  let width: number;
  let height: number;

  if (ratio) {
    width = clamp(rect.width, minWidthFor(ratio, minSize), Math.min(limits.width, limits.height * ratio));
    height = width / ratio;
  } else {
    width = clamp(rect.width, minSize, limits.width);
    height = clamp(rect.height, minSize, limits.height);
  }

  return {
    x: clamp(rect.x, 0, Math.max(0, limits.width - width)),
    y: clamp(rect.y, 0, Math.max(0, limits.height - height)),
    width,
    height,
  };
}

/** Resizes a crop area from one of its handles. The opposite side or corner stays in place. */
export function resizeRect(start: CropRect, handle: CropHandle, dx: number, dy: number, limits: CropLimits): CropRect {
  const left = handle.endsWith('left');
  const right = handle.endsWith('right');
  const top = handle.startsWith('top');
  const bottom = handle.startsWith('bottom');
  const startRight = start.x + start.width;
  const startBottom = start.y + start.height;
  const { ratio, minSize } = limits;

  if (!ratio) {
    const minWidth = Math.min(minSize, limits.width);
    const minHeight = Math.min(minSize, limits.height);
    const x1 = left ? clamp(start.x + dx, 0, startRight - minWidth) : start.x;
    const y1 = top ? clamp(start.y + dy, 0, startBottom - minHeight) : start.y;
    const x2 = right ? clamp(startRight + dx, start.x + minWidth, limits.width) : startRight;
    const y2 = bottom ? clamp(startBottom + dy, start.y + minHeight, limits.height) : startBottom;
    return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
  }

  const centerX = start.x + start.width / 2;
  const centerY = start.y + start.height / 2;
  const widthFromX = start.width + (left ? -dx : dx);
  const widthFromY = (start.height + (top ? -dy : dy)) * ratio;

  let width: number;
  if (!left && !right) {
    width = widthFromY;
  } else if (!top && !bottom) {
    width = widthFromX;
  } else {
    // Corner: follow the direction in which the pointer moved the most.
    width = Math.abs(widthFromX - start.width) >= Math.abs(widthFromY - start.width) ? widthFromX : widthFromY;
  }

  const maxWidth = left ? startRight : right ? limits.width - start.x : 2 * Math.min(centerX, limits.width - centerX);
  const maxHeight = top ? startBottom : bottom ? limits.height - start.y : 2 * Math.min(centerY, limits.height - centerY);

  width = clamp(width, minWidthFor(ratio, minSize), Math.min(maxWidth, maxHeight * ratio));
  const height = width / ratio;

  return {
    x: left ? startRight - width : right ? start.x : centerX - width / 2,
    y: top ? startBottom - height : bottom ? start.y : centerY - height / 2,
    width,
    height,
  };
}
