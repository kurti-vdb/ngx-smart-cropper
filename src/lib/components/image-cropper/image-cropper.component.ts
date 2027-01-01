import {
  Component,
  ElementRef,
  NgZone,
  OnChanges,
  OnDestroy,
  OnInit,
  SimpleChanges,
  ViewChild,
  booleanAttribute,
  computed,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { CropHandle, CropLimits, CropRect, fitRect, resizeRect } from './crop-geometry';

let nextId = 0;

/** Turns a data URL into a file, without encoding the image a second time. */
function toBlob(dataUrl: string): Blob {
  const [header, data] = dataUrl.split(',');
  const bytes = Uint8Array.from(atob(data), char => char.charCodeAt(0));
  return new Blob([bytes], { type: header.slice(5, header.indexOf(';')) });
}

@Component({
  selector: 'ngx-smart-cropper',
  standalone: true,
  templateUrl: './image-cropper.component.html',
  styleUrls: ['./image-cropper.component.css']
})
export class ImageCropperComponent implements OnInit, OnChanges, OnDestroy {

  private zone = inject(NgZone);

  /** The drag or resize in progress, or null. */
  private gesture: {
    pointerId: number;
    handle: CropHandle | null;
    startX: number;
    startY: number;
    rect: CropRect;
  } | null = null;

  /** The crop area as configured by the parent, restored when the image is removed. */
  private initialRect: CropRect = { x: 50, y: 50, width: 150, height: 150 };
  private lastSetRect: CropRect | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private observedImage: HTMLImageElement | null = null;
  private displayedWidth = 0;
  private destroyed = false;
  private whitePercentage = signal(0);

  /** Unique per instance, so that several croppers can share a page. */
  readonly clipId = `ngx-smart-cropper-clip-${nextId++}`;

  showGrid = false;
  croppedImageSrc: string | null = null;

  cropX = model(50);
  cropY = model(50);
  cropWidth = model(150);
  cropHeight = model(150);
  imageSource = model<string | null>(null);
  theme = model<'light' | 'dark' | 'mixed' | 'auto'>('auto');

  minCropSize = input(50);
  imagePreviewWidth = input(800);
  whitePixelThreshold = input(20);
  aspectRatio = input<number | null>(null);
  imageType = input<'png' | 'jpeg' | 'avif' | 'webp'>('webp');

  /** Crops in a circle. Without an aspect ratio this is 1:1. The result stays rectangular. */
  rounded = input(false, { transform: booleanAttribute });
  /** Maximum height of the displayed photo in px. */
  imagePreviewHeight = input<number | null>(null);
  /** Larger results are scaled down to fit, in px. */
  maxOutputWidth = input<number | null>(null);
  maxOutputHeight = input<number | null>(null);
  /** From 0 to 1, for jpeg and webp. */
  quality = input<number | undefined>(undefined);

  showButtons = input(true, { transform: booleanAttribute });
  buttonsPosition = input<'top' | 'right' | 'bottom' | 'left'>('bottom');
  buttonsLocation = input<'inside' | 'outside'>('inside');
  cropLabel = input('Crop image');
  clearLabel = input('Remove image');

  imageCroppedEvent = output<string>();
  /** The same result as imageCroppedEvent, as a file to upload. */
  blobCroppedEvent = output<Blob>();
  /** 'load' when the photo can't be shown, 'crop' when the browser doesn't allow cropping it. */
  imageErrorEvent = output<'load' | 'crop'>();
  imageChangedEvent = input<Event | null>(null);

  /** The theme that is shown: 'auto' resolved to light or dark. */
  readonly activeTheme = computed(() => {
    const theme = this.theme();
    if (theme !== 'auto') return theme;
    return this.whitePercentage() > this.whitePixelThreshold() ? 'dark' : 'light';
  });

  private readonly ratio = computed(() => {
    const ratio = this.aspectRatio();
    if (ratio && ratio > 0) return ratio;
    return this.rounded() ? 1 : null;
  });

  readonly backgroundImage = computed(() => {
    const source = (this.imageSource() ?? '').replace(/["\\\n\r]/g, encodeURIComponent);
    return `url("${source}")`;
  });

  @ViewChild('cropRect') cropRect!: ElementRef;
  @ViewChild('image') imageElement!: ElementRef<HTMLImageElement>;

  ngOnInit(): void {
    this.initialRect = this.currentRect();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['imageSource']) {
      this.cancelGesture();
    }

    const affectsCropArea = ['aspectRatio', 'rounded', 'minCropSize', 'cropX', 'cropY', 'cropWidth', 'cropHeight']
      .some(name => changes[name] && !changes[name].firstChange);

    if (affectsCropArea) {
      // With two-way binding our own changes come back as inputs: those are not configuration.
      const rect = this.currentRect();
      const last = this.lastSetRect;
      if (!last || rect.x !== last.x || rect.y !== last.y || rect.width !== last.width || rect.height !== last.height) {
        this.initialRect = rect;
      }

      // Wait until change detection is done: the crop area can be bound two-way.
      queueMicrotask(() => this.enforceBounds());
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.resizeObserver?.disconnect();
  }

  onDragStart(event: PointerEvent): void {
    this.startGesture(event, null);
  }

  onResizeStart(event: PointerEvent, handle: CropHandle): void {
    this.startGesture(event, handle);
  }

  onPointerMove(event: PointerEvent): void {
    const gesture = this.gesture;
    const limits = this.limits();
    if (!gesture || !limits || event.pointerId !== gesture.pointerId) return;

    // Differs from 1 when an ancestor is scaled with a CSS transform.
    const image = this.imageElement.nativeElement;
    const zoom = image.getBoundingClientRect().width / image.clientWidth || 1;
    const dx = (event.clientX - gesture.startX) / zoom;
    const dy = (event.clientY - gesture.startY) / zoom;
    const { rect, handle } = gesture;

    this.showGrid = true;
    this.setRect(handle
      ? resizeRect(rect, handle, dx, dy, limits)
      : fitRect({ ...rect, x: rect.x + dx, y: rect.y + dy }, limits));
  }

  onPointerEnd(event: PointerEvent): void {
    if (event.pointerId === this.gesture?.pointerId) this.cancelGesture();
  }

  onImageLoad(): void {
    const image = this.imageElement.nativeElement;
    // The maximum height needs the shape of the photo. Set it before measuring.
    image.parentElement!.style.setProperty('--ratio', `${image.naturalWidth / image.naturalHeight}`);
    this.displayedWidth = image.clientWidth;
    this.observeSize(image);
    this.enforceBounds();
    this.measureWhitePixels(image);
  }

  enforceBounds(): void {
    const limits = this.limits();
    if (limits && !this.destroyed) {
      this.setRect(fitRect(this.currentRect(), limits));
    }
  }

  setDefaultCropArea() {
    this.setRect(this.initialRect);
  }

  cropImage(): void {
    const image = this.imageElement?.nativeElement;
    if (!image?.naturalWidth || !image.clientWidth) return;

    const scaleX = image.naturalWidth / image.clientWidth;
    const scaleY = image.naturalHeight / image.clientHeight;
    const width = this.cropWidth() * scaleX;
    const height = this.cropHeight() * scaleY;
    const shrink = Math.min(1, (this.maxOutputWidth() || Infinity) / width, (this.maxOutputHeight() || Infinity) / height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * shrink));
    // Displayed sizes are rounded, so derive the height from the ratio: 1:1 has to be exactly square.
    const ratio = this.ratio();
    canvas.height = Math.max(1, Math.round(ratio ? canvas.width / ratio : height * shrink));
    const ctx = canvas.getContext('2d')!;

    ctx.imageSmoothingQuality = 'high';

    if (this.imageType() === 'jpeg') {
      // JPEG has no transparency: without this, transparent pixels turn black.
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    ctx.drawImage(
      image,
      this.cropX() * scaleX,
      this.cropY() * scaleY,
      width,
      height,
      0,
      0,
      canvas.width,
      canvas.height
    );

    let result: string;
    try {
      result = canvas.toDataURL('image/' + this.imageType(), this.quality());
    } catch (error) {
      // Photo from another domain without CORS: the browser shows it, but won't hand over its pixels.
      console.error('ngx-smart-cropper: the browser does not allow cropping this photo.', error);
      this.imageErrorEvent.emit('crop');
      return;
    }

    this.croppedImageSrc = result;
    this.imageCroppedEvent.emit(result);
    this.blobCroppedEvent.emit(toBlob(result));
  }

  clearImage() {
    this.cancelGesture();
    this.imageSource.set('');
    this.croppedImageSrc = '';
    this.setDefaultCropArea();
    this.imageCroppedEvent.emit(this.croppedImageSrc);
  }

  private startGesture(event: PointerEvent, handle: CropHandle | null): void {
    if (this.gesture || event.button !== 0) return;
    event.preventDefault();
    // Keeps sending us the events when the pointer leaves the image or the window.
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    this.gesture = {
      pointerId: event.pointerId,
      handle,
      startX: event.clientX,
      startY: event.clientY,
      rect: this.currentRect(),
    };
  }

  private cancelGesture(): void {
    this.gesture = null;
    this.showGrid = false;
  }

  private currentRect(): CropRect {
    return { x: this.cropX(), y: this.cropY(), width: this.cropWidth(), height: this.cropHeight() };
  }

  private setRect(rect: CropRect): void {
    this.lastSetRect = rect;
    this.cropX.set(rect.x);
    this.cropY.set(rect.y);
    this.cropWidth.set(rect.width);
    this.cropHeight.set(rect.height);
  }

  /** The limits for the crop area, or null while the image has no size yet. */
  private limits(): CropLimits | null {
    const image = this.imageElement?.nativeElement;
    if (!image?.naturalWidth || !image.clientWidth || !image.clientHeight) return null;

    return {
      width: image.clientWidth,
      height: image.clientHeight,
      minSize: this.minCropSize(),
      ratio: this.ratio(),
    };
  }

  /** Keeps the same part of the image selected when the image is displayed larger or smaller. */
  private observeSize(image: HTMLImageElement): void {
    if (image === this.observedImage || typeof ResizeObserver === 'undefined') return;

    this.resizeObserver?.disconnect();
    this.observedImage = image;
    this.resizeObserver = new ResizeObserver(() => this.zone.run(() => {
      const width = image.clientWidth;
      if (!width || width === this.displayedWidth || this.destroyed) return;

      const factor = this.displayedWidth ? width / this.displayedWidth : 1;
      const rect = this.currentRect();
      this.displayedWidth = width;
      this.cancelGesture();
      this.setRect({
        x: rect.x * factor,
        y: rect.y * factor,
        width: rect.width * factor,
        height: rect.height * factor,
      });
      this.enforceBounds();
    }));
    this.resizeObserver.observe(image);
  }

  private measureWhitePixels(image: HTMLImageElement): void {
    // A small copy is enough, and much faster than reading every pixel of a photo.
    const scale = Math.min(1, 200 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

    let pixels: Uint8ClampedArray;
    try {
      pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    } catch {
      // Image from another domain without CORS: its pixels can't be read.
      this.whitePercentage.set(0);
      return;
    }

    const threshold = 200;
    let whitePixelCount = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] > threshold && pixels[i + 1] > threshold && pixels[i + 2] > threshold) {
        whitePixelCount++;
      }
    }
    this.whitePercentage.set((whitePixelCount / (pixels.length / 4)) * 100);
  }
}
