import { NgClass } from "@angular/common";
import { Component, HostListener, inject } from "@angular/core";
import { RouterOutlet } from "@angular/router";
import { ThemeService } from "../../services/theme.service";
import { NavigationComponent } from "../navigation/navigation.component";
import { UserAreaComponent } from "../user-area/user-area.component";

@Component({
  selector: "app-dashboard-layout",
  standalone: true,
  imports: [NavigationComponent, RouterOutlet, UserAreaComponent, NgClass],
  templateUrl: "./dashboard-layout.component.html",
  styleUrl: "./dashboard-layout.component.css",
})
export class DashboardLayoutComponent {
  isMenuOpen = typeof window !== "undefined" && window.innerWidth < 768;
  private mobile = this.isMenuOpen;

  @HostListener("window:resize")
  updateMenu(): void {
    const mobile = window.innerWidth < 768;
    if (mobile !== this.mobile) {
      this.mobile = mobile;
      this.isMenuOpen = mobile;
    }
  }

  collapseAfterNavigation(event: MouseEvent): void {
    if (this.mobile && event.target instanceof Element && event.target.closest("a")) {
      this.isMenuOpen = true;
    }
  }
  readonly theme = inject(ThemeService);
}
