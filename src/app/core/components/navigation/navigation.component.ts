import { AsyncPipe, NgClass } from "@angular/common";
import { Component, InputSignal, input } from "@angular/core";
import { RouterLink } from "@angular/router";
import { AuthState } from "@features/auth/state/auth.state";
import { Store } from "@ngxs/store";
import { Observable } from "rxjs";

@Component({
  selector: "app-navigation",
  standalone: true,
  imports: [RouterLink, NgClass, AsyncPipe],
  templateUrl: "./navigation.component.html",
  styleUrl: "./navigation.component.css",
})
export class NavigationComponent {
  isMenuOpen: InputSignal<boolean> = input<boolean>(false);

  appName = "+Fit";
  isAdmin$: Observable<boolean> = this.store.select(AuthState.isAdmin);

  // Estado de submenús
  submenuStates = {
    acceso: false,
    rewards: false,
  };

  constructor(private store: Store) {}

  toggleSubmenu(menu: keyof typeof this.submenuStates) {
    this.submenuStates[menu] = !this.submenuStates[menu];
  }
}
