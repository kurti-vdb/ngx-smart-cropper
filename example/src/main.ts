import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { ImageCropperComponent } from 'ngx-smart-cropper';

@Component({
  selector: 'app-root',
  imports: [ImageCropperComponent],
  template: `
    <input type="file" accept="image/*" (change)="open($event)">

    <ngx-smart-cropper
      [imageSource]="photo()"
      [aspectRatio]="1"
      [cropX]="200"
      [cropY]="100"
      [cropWidth]="300"
      (imageCroppedEvent)="result.set($event)" />

    @if (result()) {
      <h2>Result</h2>
      <img [src]="result()" alt="Cropped photo" width="200">
    }
  `,
})
class App {
  photo = signal('photo.jpg');
  result = signal('');

  open(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    URL.revokeObjectURL(this.photo());
    this.photo.set(URL.createObjectURL(file));
    this.result.set('');
  }
}

bootstrapApplication(App, { providers: [provideZonelessChangeDetection()] });
