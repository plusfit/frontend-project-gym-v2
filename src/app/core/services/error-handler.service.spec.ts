import { HttpErrorResponse } from "@angular/common/http";
import { TestBed } from "@angular/core/testing";
import { MatSnackBar } from "@angular/material/snack-bar";

import { ErrorHandlerService } from "./error-handler.service";

describe("ErrorHandlerService", () => {
  const renameBlockedMessage =
    "No se puede cambiar el nombre del premio porque tiene canjes asociados. Deshabilítalo y crea un premio nuevo.";

  let service: ErrorHandlerService;
  let snackBar: jasmine.SpyObj<MatSnackBar>;

  // Same body the backend exception filter sends for a BadRequestException
  const badRequest = (message: string) =>
    new HttpErrorResponse({
      status: 400,
      error: { success: false, data: { message, error: "Bad Request", statusCode: 400 } },
    });

  const shownMessage = (message: string, operation: "update" | "delete" = "update"): string => {
    service.handleHttpError(badRequest(message), operation, "premio");
    const config = snackBar.openFromComponent.calls.mostRecent().args[1];
    return (config?.data as { message: string }).message;
  };

  beforeEach(() => {
    snackBar = jasmine.createSpyObj<MatSnackBar>("MatSnackBar", ["openFromComponent"]);
    TestBed.configureTestingModule({
      providers: [{ provide: MatSnackBar, useValue: snackBar }],
    });
    service = TestBed.inject(ErrorHandlerService);
  });

  it("shows the backend message when renaming a reward with exchanges is rejected", () => {
    expect(shownMessage(renameBlockedMessage)).toBe(renameBlockedMessage);
  });

  it("does not show the rename message for other reward errors", () => {
    expect(shownMessage("Premio no encontrado")).toBe("Error al actualizar el registro");
    expect(
      shownMessage(
        "No se puede eliminar el premio porque tiene canjes asociados. Considera deshabilitarlo en su lugar.",
        "delete",
      ),
    ).toBe("Error al eliminar el registro");
    expect(shownMessage("Reward not found")).toBe("Premio no encontrado");
  });
});
