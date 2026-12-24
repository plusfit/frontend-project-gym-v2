import { AsyncPipe, NgClass } from "@angular/common";
import { Component, InputSignal, OnDestroy, input } from "@angular/core";
import { Router } from "@angular/router";
import { getRoleLabel } from "@core/utilities/jwt-role.helper";
import { Logout } from "@features/auth/state/auth.actions";
import { AuthState } from "@features/auth/state/auth.state";
import { Actions, Store } from "@ngxs/store";
import { Observable, Subject, map } from "rxjs";

/**
 * A component that displays the user area and allows the user to log out.
 */
@Component({
  selector: "app-user-area",
  imports: [NgClass, AsyncPipe],
  templateUrl: "./user-area.component.html",
  styleUrls: ["./user-area.component.css"],
  standalone: true,
})
export class UserAreaComponent implements OnDestroy {
  isMenuOpen: InputSignal<boolean> = input<boolean>(false);

  roleLabel$: Observable<string> = this.store
    .select(AuthState.userRole)
    .pipe(map((role) => getRoleLabel(role)));

  private destroy = new Subject<void>();
  /**
   * The user data observable.
   */

  /**
   * Creates an instance of UserAreaComponent.
   * @param {Store} store - The Ngxs store.
   * @param {Actions} actions - The Ngxs actions.
   * @param {Router} router - The Angular router.
   */
  constructor(
    private store: Store,
    private actions: Actions,
    private router: Router,
  ) {}

  /**
   * Logs the user out and navigates to the authentication page.
   */
  logOut(): void {
    this.store.dispatch(new Logout());
    // this.actions
    //   .pipe(ofActionSuccessful(Logout), takeUntil(this.destroy))
    //   .subscribe(() => {
    //   });
    this.router.navigate(["auth/login"]); //no hace falta el subscribe, ya que no es un observable lo que devuelve
  }

  ngOnDestroy(): void {
    this.destroy.next();
    this.destroy.complete();
  }
}
