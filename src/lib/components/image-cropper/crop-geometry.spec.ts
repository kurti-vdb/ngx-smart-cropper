import { CropHandle, CropLimits, CropRect, fitRect, resizeRect } from './crop-geometry';

const free: CropLimits = { width: 800, height: 500, minSize: 50, ratio: null };
const square: CropLimits = { ...free, ratio: 1 };
const start: CropRect = { x: 300, y: 200, width: 200, height: 200 };
const handles: CropHandle[] = [
  'top-left', 'top-middle', 'top-right', 'middle-left', 'middle-right', 'bottom-left', 'bottom-middle', 'bottom-right',
];

describe('fitRect', () => {
  it('leaves a crop area that fits alone', () => {
    expect(fitRect(start, free)).toEqual(start);
  });

  it('moves the crop area back inside the image', () => {
    expect(fitRect({ ...start, x: -20, y: 900 }, free)).toEqual({ ...start, x: 0, y: 300 });
  });

  it('keeps the ratio when the crop area is too large', () => {
    expect(fitRect({ x: 0, y: 0, width: 900, height: 900 }, square)).toEqual({ x: 0, y: 0, width: 500, height: 500 });
  });

  it('never gets larger than an image that is smaller than the minimum size', () => {
    expect(fitRect(start, { ...free, width: 40, height: 30 })).toEqual({ x: 0, y: 0, width: 40, height: 30 });
  });
});

describe('resizeRect', () => {
  it('keeps the opposite side in place at the minimum size', () => {
    expect(resizeRect(start, 'middle-left', 400, 0, free)).toEqual({ x: 450, y: 200, width: 50, height: 200 });
  });

  it('keeps the opposite side in place at the edge of the image', () => {
    expect(resizeRect(start, 'middle-left', -900, 0, free)).toEqual({ x: 0, y: 200, width: 500, height: 200 });
  });

  it('resizes from the bottom handle with a fixed ratio', () => {
    expect(resizeRect(start, 'bottom-middle', 0, 80, square)).toEqual({ x: 260, y: 200, width: 280, height: 280 });
  });

  for (const handle of handles) {
    for (const ratio of [null, 1, 16 / 9, 2 / 3]) {
      it(`stays inside the image: ${handle}, ratio ${ratio}`, () => {
        const limits = { ...free, ratio };
        const from = fitRect(start, limits);
        for (const dx of [-1000, -60, 0, 60, 1000]) {
          for (const dy of [-1000, -60, 0, 60, 1000]) {
            const rect = resizeRect(from, handle, dx, dy, limits);
            expect(rect.x).toBeGreaterThanOrEqual(-0.001);
            expect(rect.y).toBeGreaterThanOrEqual(-0.001);
            expect(rect.x + rect.width).toBeLessThanOrEqual(800.001);
            expect(rect.y + rect.height).toBeLessThanOrEqual(500.001);
            expect(Math.min(rect.width, rect.height)).toBeGreaterThanOrEqual(49.999);
            if (ratio) expect(rect.width / rect.height).toBeCloseTo(ratio, 5);
          }
        }
      });
    }
  }
});
