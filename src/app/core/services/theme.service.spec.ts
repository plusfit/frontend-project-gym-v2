import { TestBed } from "@angular/core/testing";

import { ThemeService } from "./theme.service";

describe("ThemeService", () => {
  beforeEach(() => {
    localStorage.removeItem("gym-theme");
    document.documentElement.removeAttribute("data-theme");
    TestBed.configureTestingModule({ providers: [ThemeService] });
  });

  afterEach(() => {
    localStorage.removeItem("gym-theme");
    document.documentElement.removeAttribute("data-theme");
  });

  it("starts in light mode by default", () => {
    const service = TestBed.inject(ThemeService);

    expect(service.isDarkMode()).toBeFalse();
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  });

  it("toggles the theme and persists the selected value", () => {
    const service = TestBed.inject(ThemeService);

    service.toggle();

    expect(service.isDarkMode()).toBeTrue();
    expect(localStorage.getItem("gym-theme")).toBe("dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");

    service.toggle();

    expect(service.isDarkMode()).toBeFalse();
    expect(localStorage.getItem("gym-theme")).toBe("light");
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  });

  it("restores the saved theme", () => {
    localStorage.setItem("gym-theme", "dark");
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [ThemeService] });

    const service = TestBed.inject(ThemeService);

    expect(service.isDarkMode()).toBeTrue();
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  });
});
