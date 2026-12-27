import { bootstrapApplication } from '@angular/platform-browser';
import { provideAlexeyevskayaMapPack } from '@map-pack-alekseevskaya';
import { AppComponent } from './app/app.component';

bootstrapApplication(AppComponent, {
  providers: [provideAlexeyevskayaMapPack()],
}).catch((err) => console.error(err));
