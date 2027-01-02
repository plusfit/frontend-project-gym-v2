import { ComponentFixture, TestBed } from "@angular/core/testing";
import { Router, provideRouter } from "@angular/router";
import { EClientRole } from "@core/enums/client-role.enum";
import { SnackBarService } from "@core/services/snackbar.service";
import { AuthState } from "@features/auth/state/auth.state";
import { NgxsModule } from "@ngxs/store";
import { Subject, of, throwError } from "rxjs";
import { ClientService } from "../../../../client/services/client.service";
import { CreateCampaignResponse } from "../../interface/campaign.interface";
import { CampaignService } from "../../services/campaign.service";
import { CampaignsState } from "../../state/campaigns.state";
import { AUTH_TEST_PROVIDERS, signInAs } from "../../testing/auth.testing";
import { campaignFixture } from "../../testing/campaign.fixtures";
import { CampaignCreatePageComponent } from "./campaign-create-page.component";

describe("CampaignCreatePageComponent", () => {
  let fixture: ComponentFixture<CampaignCreatePageComponent>;
  let component: CampaignCreatePageComponent;
  let service: jasmine.SpyObj<CampaignService>;
  let clientService: jasmine.SpyObj<ClientService>;
  let navigate: jasmine.Spy;

  beforeEach(async () => {
    service = jasmine.createSpyObj("CampaignService", ["create"]);
    clientService = jasmine.createSpyObj("ClientService", ["getClientsByName"]);
    clientService.getClientsByName.and.returnValue(
      of({
        data: {
          data: [
            { _id: "a", userInfo: { name: "Ana Pérez", phone: "099111111" } },
            { _id: "b", userInfo: { name: "Beto" } },
          ],
          total: 2,
        },
      }),
    );

    await TestBed.configureTestingModule({
      imports: [CampaignCreatePageComponent, NgxsModule.forRoot([CampaignsState, AuthState])],
      providers: [
        provideRouter([]),
        ...AUTH_TEST_PROVIDERS,
        { provide: CampaignService, useValue: service },
        { provide: ClientService, useValue: clientService },
        {
          provide: SnackBarService,
          useValue: jasmine.createSpyObj("SnackBarService", ["showError", "showSuccess"]),
        },
      ],
    }).compileComponents();

    navigate = spyOn(TestBed.inject(Router), "navigate").and.resolveTo(true);
    open(EClientRole.ADMIN);
  });

  function open(role: EClientRole): void {
    signInAs(role);
    fixture = TestBed.createComponent(CampaignCreatePageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  const el = (): HTMLElement => fixture.nativeElement;

  function fill(): void {
    component.title = "Pagos de diciembre";
    component.reason = "overdue_payment";
    component.message = "Hola {nombre}, te recordamos el pago";
    fixture.detectChanges();
  }

  it("counts missing and invalid phones in the filter hint, in singular", () => {
    const hint = el().querySelector("[data-testid='unreachable-hint']")!;
    expect(hint.textContent!.trim()).toBe("1 no tiene un teléfono válido y se va a omitir.");
  });

  it("counts invalid phones too and uses the plural", () => {
    clientService.getClientsByName.and.returnValue(
      of({
        data: {
          data: [
            { _id: "a", userInfo: { name: "Ana Pérez", phone: "099111111" } },
            { _id: "b", userInfo: { name: "Beto" } },
            { _id: "c", userInfo: { name: "Caro", phone: "12345" } },
          ],
          total: 3,
        },
      }),
    );
    el().querySelector<HTMLInputElement>(".filter-chip input[type='checkbox']")!.click();
    fixture.detectChanges();

    const hint = el().querySelector("[data-testid='unreachable-hint']")!;
    expect(hint.textContent!.trim()).toBe("2 no tienen un teléfono válido y se van a omitir.");
    expect(el().textContent).toContain("Teléfono inválido");
  });

  it("previews the message with {nombre} replaced", () => {
    component.message = "Hola {nombre}!";
    fixture.detectChanges();
    expect(el().querySelector("[data-testid='message-preview']")!.textContent).toContain(
      "Hola Ana!",
    );
  });

  it("cannot create without title, reason, message and recipients", () => {
    expect(component.canCreate).toBeFalse();
    fill();
    expect(component.recipientCount).toBe(2);
    expect(component.canCreate).toBeTrue();
    component.title = " ";
    expect(component.canCreate).toBeFalse();
  });

  it("sends the bulk-send filters in filter mode", () => {
    fill();
    el().querySelector<HTMLInputElement>(".filter-chip input[type='checkbox']")!.click();
    fixture.detectChanges();

    expect(clientService.getClientsByName).toHaveBeenCalledWith(
      1,
      1000,
      "",
      "",
      jasmine.anything(),
      "",
      true,
      false,
      false,
    );
    expect(component.buildRequest()).toEqual({
      title: "Pagos de diciembre",
      reason: "overdue_payment",
      messageTemplate: "Hola {nombre}, te recordamos el pago",
      filters: { searchQ: "", withoutPlan: true, disabled: false, overdue: false },
    });
  });

  it("sends exactly the picked client ids in manual mode", () => {
    fill();
    el().querySelector<HTMLInputElement>("[data-testid='mode-manual']")!.click();
    fixture.detectChanges();
    const rows = el().querySelectorAll<HTMLElement>(
      "[data-testid='picker-row'] input[type='checkbox']",
    );
    rows[0].click();
    rows[1].click();
    fixture.detectChanges();

    service.create.and.returnValue(
      of({
        campaign: campaignFixture({
          id: "c7",
          counts: { total: 1, sent: 0, pending: 1, removed: 0 },
        }),
        skipped: [{ clientId: "b", name: "Beto", reason: "no_phone" }],
      }),
    );
    el().querySelector<HTMLButtonElement>("[data-testid='create-button']")!.click();
    fixture.detectChanges();

    expect(service.create).toHaveBeenCalledWith({
      title: "Pagos de diciembre",
      reason: "overdue_payment",
      messageTemplate: "Hola {nombre}, te recordamos el pago",
      clientIds: ["a", "b"],
    });
  });

  const text = (testId: string): string =>
    el().querySelector(`[data-testid='${testId}']`)!.textContent!.replace(/\s+/g, " ").trim();

  it("names what is missing while the button is disabled, then the recipient count", () => {
    expect(text("create-status")).toBe("Falta completar: título, motivo, mensaje");
    fill();
    expect(text("create-status")).toBe(
      "2 clientes elegidos. 1 no tiene un teléfono válido y se va a omitir.",
    );
  });

  it("shows a field error only after leaving the field empty", () => {
    const input = el().querySelector<HTMLInputElement>("[data-testid='title-input']")!;
    expect(text("title-note")).toContain("Solo lo ve el equipo");
    input.dispatchEvent(new Event("blur"));
    fixture.detectChanges();
    expect(text("title-note")).toBe("Escribí un título.");
    expect(input.getAttribute("aria-invalid")).toBe("true");

    component.title = "Pagos";
    fixture.detectChanges();
    expect(input.getAttribute("aria-invalid")).toBe("false");
  });

  it("keeps the manual count visible from zero and warns about picks without a valid phone", () => {
    el().querySelector<HTMLInputElement>("[data-testid='mode-manual']")!.click();
    fixture.detectChanges();
    expect(text("selection-count")).toBe("Todavía no elegiste clientes.");

    el()
      .querySelectorAll<HTMLElement>("[data-testid='picker-row'] input[type='checkbox']")[1]
      .click();
    fixture.detectChanges();
    expect(text("selection-count")).toBe(
      "1 cliente elegido. 1 no tiene un teléfono válido y se va a omitir.",
    );
  });

  it("retries loading the clients with the same filters after an error", () => {
    clientService.getClientsByName.and.returnValue(throwError(() => new Error("offline")));
    el().querySelector<HTMLInputElement>(".filter-chip input[type='checkbox']")!.click();
    fixture.detectChanges();
    const failedArgs = clientService.getClientsByName.calls.mostRecent().args;

    clientService.getClientsByName.and.returnValue(of({ data: { data: [], total: 0 } }));
    el().querySelector<HTMLButtonElement>("[data-testid='retry-load']")!.click();
    fixture.detectChanges();

    expect(clientService.getClientsByName.calls.mostRecent().args).toEqual(failedArgs);
    expect(el().querySelector("[data-testid='retry-load']")).toBeNull();
  });

  const clickCreate = (): void => {
    el().querySelector<HTMLButtonElement>("[data-testid='create-button']")!.click();
    fixture.detectChanges();
  };

  it("replaces the form with the send list after creating, and cannot create twice", () => {
    fill();
    service.create.and.returnValue(of({ campaign: campaignFixture({ id: "c7" }), skipped: [] }));

    clickCreate();
    clickCreate();

    expect(service.create).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledOnceWith(["/notificaciones", "c7"], { replaceUrl: true });
  });

  it("stays on the form with its data when the creation fails", () => {
    fill();
    service.create.and.returnValue(throwError(() => new Error("offline")));

    clickCreate();

    expect(navigate).not.toHaveBeenCalled();
    expect(component.title).toBe("Pagos de diciembre");
    expect(component.message).toBe("Hola {nombre}, te recordamos el pago");
    expect(component.recipientCount).toBe(2);
    expect(component.canCreate).toBeTrue();
  });

  it("does not navigate when the person left the form before the creation finished", () => {
    fill();
    const response = new Subject<CreateCampaignResponse>();
    service.create.and.returnValue(response);
    clickCreate();

    fixture.destroy();
    response.next({ campaign: campaignFixture({ id: "c7" }), skipped: [] });
    response.complete();

    expect(navigate).not.toHaveBeenCalled();
  });

  it("offers the overdue reason and filter to an Admin only", () => {
    const options = () =>
      Array.from(el().querySelectorAll("[data-testid='reason-select'] option")).map((option) =>
        option.textContent!.trim(),
      );
    const chips = () => el().querySelector(".filter-chips")!.textContent;
    expect(options()).toContain("Pago atrasado");
    expect(chips()).toContain("Atrasados");

    open(EClientRole.TRAINER);
    expect(options()).toContain("Cumpleaños");
    expect(options()).not.toContain("Pago atrasado");
    expect(chips()).toContain("Sin plan");
    expect(chips()).not.toContain("Atrasados");
  });

  it("lets a Trainer create a notification", () => {
    open(EClientRole.TRAINER);
    component.title = "Cumpleaños";
    component.reason = "birthday";
    component.message = "Feliz cumple {nombre}";
    service.create.and.returnValue(of({ campaign: campaignFixture(), skipped: [] }));
    component.create();
    expect(service.create).toHaveBeenCalledTimes(1);
    expect(service.create.calls.mostRecent().args[0].filters?.overdue).toBeFalse();
  });
});
