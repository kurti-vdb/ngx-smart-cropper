# ngx-smart-cropper

An image cropper for Angular that looks finished out of the box. Your users drag, resize and crop a photo with mouse or touch, and you get the result back as an image.

[![npm](https://img.shields.io/npm/v/ngx-smart-cropper)](https://www.npmjs.com/package/ngx-smart-cropper)
[![license](https://img.shields.io/npm/l/ngx-smart-cropper)](LICENSE)

**[Live demo](https://ngx-smart-cropper.upsights.be)** | **[Try it on StackBlitz](https://stackblitz.com/github/kurti-vdb/ngx-smart-cropper/tree/master/example)**

![Dragging, resizing and cropping a photo with ngx-smart-cropper](https://raw.githubusercontent.com/kurti-vdb/ngx-smart-cropper/master/docs/demo.gif)

## Features

- Drag and resize with mouse, touch or pen
- Free or fixed aspect ratio, and a round crop for profile pictures
- PNG, JPEG or WebP as a data URL and as a `Blob`, ready to upload
- Keeps the original resolution, or scales down to the size you need
- Use the built-in buttons, move them around, or bring your own
- Adapts to its container, from phone to desktop
- Light and dark handles, chosen automatically from the photo if you like
- Standalone component, works with and without Zone.js
- No dependencies besides Angular

## Installation

```bash
npm install ngx-smart-cropper
```

| ngx-smart-cropper | Angular |
| --- | --- |
| 1.4.0 and later | 19 and later |
| 1.3.0 | 19 to 22 |
| 1.2.0 | 20 |
| 1.1.9 | 19 |

## Usage

```typescript
import { Component, signal } from '@angular/core';
import { ImageCropperComponent } from 'ngx-smart-cropper';

@Component({
  selector: 'app-profile-picture',
  imports: [ImageCropperComponent],
  template: `
    <input type="file" accept="image/*" (change)="open($event)">

    <ngx-smart-cropper
      [imageSource]="photo()"
      [aspectRatio]="1"
      (imageCroppedEvent)="result.set($event)" />

    @if (result()) {
      <img [src]="result()" alt="Cropped photo">
    }
  `,
})
export class ProfilePicture {
  photo = signal<string | null>(null);
  result = signal('');

  open(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (file) this.photo.set(URL.createObjectURL(file));
  }
}
```

### Upload the result

`blobCroppedEvent` gives you a file that you can send straight to your server:

```html
<ngx-smart-cropper
  [imageSource]="photo()"
  [maxOutputWidth]="1200"
  [quality]="0.85"
  (blobCroppedEvent)="upload($event)" />
```

```typescript
async upload(photo: Blob) {
  const body = new FormData();
  body.append('photo', photo, 'photo.webp');
  await fetch('/api/photo', { method: 'POST', body });
}
```

### Round profile picture

```html
<ngx-smart-cropper [imageSource]="photo()" rounded (blobCroppedEvent)="upload($event)" />
```

People crop in a circle. The result itself stays square, so that it works in every file type. Show it with `border-radius: 50%`.

### Your own buttons

```html
<ngx-smart-cropper #cropper [imageSource]="photo()" [showButtons]="false" (blobCroppedEvent)="upload($event)" />

<button type="button" (click)="cropper.cropImage()">Save</button>
<button type="button" (click)="cropper.clearImage()">Remove</button>
```

## Inputs

| Input | Type | Default | Description |
| --- | --- | --- | --- |
| `imageSource` | `string \| null` | `null` | The photo: a URL, data URL or object URL. |
| `aspectRatio` | `number \| null` | `null` | Width divided by height, such as `1` or `16 / 9`. `null` is free. |
| `rounded` | `boolean` | `false` | Crops in a circle. Without an `aspectRatio` this is 1:1. |
| `imageType` | `'png' \| 'jpeg' \| 'webp' \| 'avif'` | `'webp'` | File type of the result. Browsers that can't write the type return a PNG. That is the case for `avif` in most browsers. |
| `quality` | `number` | browser default | From `0` to `1`, for `jpeg` and `webp`. |
| `maxOutputWidth`, `maxOutputHeight` | `number \| null` | `null` | Scales larger results down to fit, in px. Smaller results are never enlarged. |
| `cropX`, `cropY` | `number` | `50` | Position of the crop area in px, as displayed. Supports two-way binding. |
| `cropWidth`, `cropHeight` | `number` | `150` | Size of the crop area in px, as displayed. Supports two-way binding. |
| `minCropSize` | `number` | `50` | Smallest width and height of the crop area in px. |
| `imagePreviewWidth` | `number` | `800` | Maximum width of the cropper in px. Smaller photos are shown at their own size, with a minimum of 200 px. |
| `imagePreviewHeight` | `number \| null` | `null` | Maximum height of the displayed photo in px. Keeps portrait photos on the screen. |
| `showButtons` | `boolean` | `true` | Shows the remove and crop buttons. |
| `buttonsPosition` | `'top' \| 'right' \| 'bottom' \| 'left'` | `'bottom'` | Side of the photo where the buttons are. |
| `buttonsLocation` | `'inside' \| 'outside'` | `'inside'` | On the photo or next to it. |
| `cropLabel`, `clearLabel` | `string` | `'Crop image'`, `'Remove image'` | Tooltip and screen reader text of the buttons. |
| `theme` | `'light' \| 'dark' \| 'mixed' \| 'auto'` | `'auto'` | Color of the handles. `auto` picks light or dark from the photo. |
| `whitePixelThreshold` | `number` | `20` | Percentage of light pixels above which `auto` picks dark handles. |

## Outputs

| Output | Type | Description |
| --- | --- | --- |
| `imageCroppedEvent` | `string` | The cropped photo as a data URL. An empty string when the photo is removed. |
| `blobCroppedEvent` | `Blob` | The same photo as a file. |
| `imageErrorEvent` | `'load' \| 'crop'` | The photo can't be shown, or the browser doesn't allow cropping it. |

## Good to know

- **Photos from another domain** are shown, but the browser only allows cropping them when they are loaded from your own domain or as a file. Otherwise `imageErrorEvent` gives `'crop'`. Download the photo first and pass an object URL.
- **Large photos** give large results, because the original resolution is kept. Use `maxOutputWidth` or `maxOutputHeight` to limit that.

## Contributing

Found a bug or missing something? [Open an issue](https://github.com/kurti-vdb/ngx-smart-cropper/issues). If the cropper is useful to you, a star helps others find it.

## License

[MIT](LICENSE). Icons by [Tabler Icons](https://tabler.io/icons).
