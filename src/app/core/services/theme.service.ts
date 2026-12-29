import { DOCUMENT, isPlatformBrowser } from "@angular/common";
import { Injectable, PLATFORM_ID, inject, signal } from "@angular/core";

const THEME_STORAGE_KEY = "gym-theme";

@Injectable({ providedIn: "root" })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly isDarkMode = signal(false);

  constructor() {
    const storedTheme = this.isBrowser ? window.localStorage.getItem(THEME_STORAGE_KEY) : null;

    this.isDarkMode.set(storedTheme === "dark");
    this.applyTheme();
  }

  toggle(): void {
    this.isDarkMode.update((isDark) => !isDark);
    this.applyTheme();

    if (this.isBrowser) {
      window.localStorage.setItem(THEME_STORAGE_KEY, this.isDarkMode() ? "dark" : "light");
    }
  }

  private applyTheme(): void {
    this.document.documentElement.setAttribute("data-theme", this.isDarkMode() ? "dark" : "light");
  }
}
