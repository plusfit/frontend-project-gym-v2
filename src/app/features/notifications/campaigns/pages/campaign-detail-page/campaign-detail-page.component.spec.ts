import { HttpErrorResponse } from "@angular/common/http";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ActivatedRoute, convertToParamMap, provideRouter } from "@angular/router";
import { SnackBarService } from "@core/services/snackbar.service";
import { NgxsModule } from "@ngxs/store";
import { of, throwError } from "rxjs";
import { ClientService } from "../../../../client/services/client.service";
import { CampaignDetail } from "../../interface/campaign.interface";
import { CampaignService } from "../../services/campaign.service";
import { CampaignsState } from "../../state/campaigns.state";
import { campaignFixture, recipientFixture } from "../../testing/campaign.fixtures";
import { CampaignDetailPageComponent } from "./campaign-detail-page.component";

describe("CampaignDetailPageComponent send queue", () => {
  let fixture: ComponentFixture<CampaignDetailPageComponent>;
  let component: CampaignDetailPageComponent;
  let service: jasmine.SpyObj<CampaignService>;
  let snackbar: jasmine.SpyObj<SnackBarService>;

  const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

  async function setup(detail: CampaignDetail): Promise<void> {
    service = jasmine.createSpyObj("CampaignService", [
      "get",
      "list",
      "markSent",
      "undoSent",
      "removeRecipient",
      "restoreRecipient",
      "addRecipients",
      "close",
      "reopen",
    ]);
    service.get.and.returnValue(of(detail));
    snackbar = jasmine.createSpyObj("SnackBarService", ["showError", "showSuccess"]);
    const clientService = jasmine.createSpyObj("ClientService", ["getClientsByName"]);
    clientService.getClientsByName.and.returnValue(
      of({
        data: {
          data: [
            { _id: "cl1", userInfo: { name: "Ana", phone: "099123456" } },
            { _id: "cl9", userInfo: { name: "Nuevo", phone: "099000000" } },
          ],
          total: 2,
        },
      }),
    );

    await TestBed.configureTestingModule({
      imports: [CampaignDetailPageComponent, NgxsModule.forRoot([CampaignsState])],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: "c1" })) } },
        { provide: CampaignService, useValue: service },
        { provide: SnackBarService, useValue: snackbar },
        { provide: ClientService, useValue: clientService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CampaignDetailPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  const el = (): HTMLElement => fixture.nativeElement;
  const items = () =>
    Array.from(el().querySelectorAll<HTMLElement>("[data-testid='recipient-item']"));
  const click = (root: ParentNode, testId: string) => {
    root.querySelector<HTMLButtonElement>(`[data-testid='${testId}']`)!.click();
    fixture.detectChanges();
  };

  it("loads the campaign from the route and shows its progress", async () => {
    await setup({
      campaign: campaignFixture(),
      recipients: [
        recipientFixture(),
        recipientFixture({ id: "r2", status: "sent", sentAt: daysAgo(1) }),
      ],
    });

    expect(service.get).toHaveBeenCalledWith("c1");
    expect(el().querySelector("[data-testid='detail-title']")!.textContent).toContain(
      "Pagos de diciembre",
    );
    expect(el().querySelector("[data-testid='detail-progress']")!.textContent).toContain(
      "1 de 2 enviados",
    );
    expect(items().length).toBe(2);
  });

  it("Enviar opens the recipient's waLink and records the send", async () => {
    await setup({ campaign: campaignFixture(), recipients: [recipientFixture()] });
    const open = spyOn(window, "open");
    service.markSent.and.returnValue(
      of({ id: "r1", status: "sent", sentAt: new Date().toISOString() }),
    );

    click(items()[0], "send-button");

    expect(open).toHaveBeenCalledWith("https://wa.me/59899123456?text=Hola%20Ana", "_blank");
    expect(service.markSent).toHaveBeenCalledWith("c1", "r1");
    expect(items()[0].querySelector("[data-testid='undo-button']")).not.toBeNull();
    expect(el().querySelector("[data-testid='detail-progress']")!.textContent).toContain(
      "1 de 1 enviados",
    );
  });

  it("does not open WhatsApp when the recipient has no link", async () => {
    await setup({ campaign: campaignFixture(), recipients: [recipientFixture({ waLink: "" })] });
    const open = spyOn(window, "open");

    click(items()[0], "send-button");

    expect(open).not.toHaveBeenCalled();
    expect(service.markSent).not.toHaveBeenCalled();
    expect(snackbar.showError).toHaveBeenCalled();
  });

  it("offers Deshacer only within 10 minutes and hides it after a 409", async () => {
    await setup({
      campaign: campaignFixture(),
      recipients: [
        recipientFixture({ status: "sent", sentAt: minutesAgo(2) }),
        recipientFixture({ id: "r2", clientId: "cl2", status: "sent", sentAt: minutesAgo(11) }),
      ],
    });
    expect(items()[0].querySelector("[data-testid='undo-button']")).not.toBeNull();
    expect(items()[1].querySelector("[data-testid='undo-button']")).toBeNull();

    service.undoSent.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    click(items()[0], "undo-button");

    expect(service.undoSent).toHaveBeenCalledWith("c1", "r1");
    expect(items()[0].querySelector("[data-testid='undo-button']")).toBeNull();
    expect(snackbar.showError).toHaveBeenCalledWith(
      "No se puede deshacer",
      "Pasaron más de 10 minutos desde el envío.",
    );
  });

  it("shows Ya pagó, Dado de baja and Contactado hace N días with a warning inside 7 days", async () => {
    await setup({
      campaign: campaignFixture(),
      recipients: [
        recipientFixture({
          flags: {
            hasPaid: true,
            disabled: true,
            lastContact: { sentAt: daysAgo(3.2), campaignTitle: "Cumpleaños", sentByName: "Luis" },
          },
        }),
        recipientFixture({
          id: "r2",
          clientId: "cl2",
          flags: {
            hasPaid: false,
            disabled: false,
            lastContact: { sentAt: daysAgo(20.5), campaignTitle: "Inactividad", sentByName: "Eva" },
          },
        }),
      ],
    });

    const [recent, old] = items();
    expect(recent.querySelector("[data-testid='badge-paid']")!.textContent).toContain("Ya pagó");
    expect(recent.querySelector("[data-testid='badge-disabled']")!.textContent).toContain(
      "Dado de baja",
    );
    expect(recent.querySelector("[data-testid='badge-contacted']")!.textContent).toContain(
      "Contactado hace 3 días",
    );
    expect(recent.querySelector("[data-testid='badge-contacted']")!.classList).toContain(
      "pill--warning",
    );
    expect(recent.querySelector("[data-testid='recent-contact-warning']")).not.toBeNull();

    expect(old.querySelector("[data-testid='badge-paid']")).toBeNull();
    expect(old.querySelector("[data-testid='badge-contacted']")!.textContent).toContain(
      "Contactado hace 20 días",
    );
    expect(old.querySelector("[data-testid='badge-contacted']")!.classList).not.toContain(
      "pill--warning",
    );
    expect(old.querySelector("[data-testid='recent-contact-warning']")).toBeNull();
  });

  it("Siguiente moves to the next pending recipient", async () => {
    await setup({
      campaign: campaignFixture(),
      recipients: [
        recipientFixture({ status: "sent", sentAt: daysAgo(1) }),
        recipientFixture({ id: "r2", clientId: "cl2" }),
        recipientFixture({ id: "r3", clientId: "cl3" }),
      ],
    });

    click(el(), "next-button");
    expect(component.activeId).toBe("r2");
    click(el(), "next-button");
    expect(component.activeId).toBe("r3");
    expect(items()[2].classList).toContain("queue-item--active");
  });

  it("removes and restores a recipient", async () => {
    await setup({ campaign: campaignFixture(), recipients: [recipientFixture()] });
    service.removeRecipient.and.returnValue(of({ id: "r1", status: "removed" }));
    service.restoreRecipient.and.returnValue(of({ id: "r1", status: "pending" }));

    click(items()[0], "remove-button");
    expect(service.removeRecipient).toHaveBeenCalledWith("c1", "r1");
    expect(items()[0].querySelector("[data-testid='send-button']")).toBeNull();

    click(items()[0], "restore-button");
    expect(service.restoreRecipient).toHaveBeenCalledWith("c1", "r1");
    expect(items()[0].querySelector("[data-testid='send-button']")).not.toBeNull();
  });

  it("closes and reopens the notification", async () => {
    await setup({ campaign: campaignFixture(), recipients: [] });
    service.close.and.returnValue(of(campaignFixture({ status: "closed" })));
    service.reopen.and.returnValue(of(campaignFixture({ status: "open" })));

    click(el(), "close-button");
    expect(service.close).toHaveBeenCalledWith("c1");
    expect(el().querySelector("[data-testid='detail-status']")!.textContent).toContain("Cerrada");
    expect(el().querySelector("[data-testid='close-button']")!.textContent).toContain("Reabrir");

    click(el(), "close-button");
    expect(service.reopen).toHaveBeenCalledWith("c1");
    expect(el().querySelector("[data-testid='detail-status']")!.textContent).toContain("Abierta");
  });

  it("adds only clients that are not already in the list", async () => {
    await setup({ campaign: campaignFixture(), recipients: [recipientFixture()] });
    service.addRecipients.and.returnValue(
      of({
        campaign: campaignFixture(),
        recipients: [
          recipientFixture(),
          recipientFixture({ id: "r9", clientId: "cl9", name: "Nuevo" }),
        ],
        skipped: [],
      }),
    );

    click(el(), "add-button");
    const rows = Array.from(el().querySelectorAll<HTMLElement>("[data-testid='picker-row']"));
    expect(rows[0].querySelector<HTMLInputElement>("input[type='checkbox']")!.disabled).toBeTrue();
    rows[1].querySelector<HTMLInputElement>("input[type='checkbox']")!.click();
    fixture.detectChanges();

    click(el(), "confirm-add");

    expect(service.addRecipients).toHaveBeenCalledWith("c1", ["cl9"]);
    expect(items().length).toBe(2);
    expect(el().querySelector("[data-testid='add-panel']")).toBeNull();
  });
  it("shows the clients that could not be added and lets the user dismiss it", async () => {
    await setup({ campaign: campaignFixture(), recipients: [recipientFixture()] });
    service.addRecipients.and.returnValue(
      of({
        campaign: campaignFixture(),
        recipients: [recipientFixture()],
        skipped: [{ clientId: "cl9", name: "Nuevo", reason: "no_phone" }],
      }),
    );

    click(el(), "add-button");
    const rows = Array.from(el().querySelectorAll<HTMLElement>("[data-testid='picker-row']"));
    rows[1].querySelector<HTMLInputElement>("input[type='checkbox']")!.click();
    fixture.detectChanges();
    click(el(), "confirm-add");

    const box = el().querySelector("[data-testid='add-skipped']")!;
    expect(box.textContent).toContain("1 cliente no se agregó");
    expect(box.textContent).toContain("Nuevo");
    expect(box.textContent).toContain("Sin teléfono registrado");

    box.querySelector<HTMLButtonElement>("button")!.click();
    fixture.detectChanges();
    expect(el().querySelector("[data-testid='add-skipped']")).toBeNull();
  });

  it("keeps the queue working when mark-sent answers 409 for a removed recipient", async () => {
    await setup({
      campaign: campaignFixture(),
      recipients: [
        recipientFixture(),
        recipientFixture({ id: "r2", clientId: "cl2", name: "Beto" }),
      ],
    });
    spyOn(window, "open");
    service.get.and.returnValue(
      of({
        campaign: campaignFixture(),
        recipients: [
          recipientFixture({ status: "removed" }),
          recipientFixture({ id: "r2", clientId: "cl2", name: "Beto" }),
        ],
      }),
    );
    service.markSent.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409 })));

    click(items()[0], "send-button");

    expect(snackbar.showError).toHaveBeenCalledWith(
      "No se puede registrar el envío",
      "Este cliente fue quitado de la lista. Restauralo para registrar el envío.",
    );
    expect(items()[0].querySelector("[data-testid='restore-button']")).not.toBeNull();
    expect(
      items()[1].querySelector<HTMLButtonElement>("[data-testid='send-button']")!.disabled,
    ).toBeFalse();

    click(el(), "next-button");
    expect(component.activeId).toBe("r2");
  });

  it("keeps the queue working when remove answers 409 for a sent recipient", async () => {
    await setup({ campaign: campaignFixture(), recipients: [recipientFixture()] });
    service.get.and.returnValue(
      of({
        campaign: campaignFixture(),
        recipients: [recipientFixture({ status: "sent", sentAt: new Date().toISOString() })],
      }),
    );
    service.removeRecipient.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 409 })),
    );

    click(items()[0], "remove-button");

    expect(snackbar.showError).toHaveBeenCalledWith(
      "No se puede quitar",
      "Ya se le envió el mensaje. Deshacé el envío antes de quitarlo de la lista.",
    );
    expect(items()[0].querySelector("[data-testid='undo-button']")).not.toBeNull();
  });
  it("disables Enviar, Deshacer, quitar/restaurar and agregar while closed, keeping the note and Reabrir", async () => {
    await setup({
      campaign: campaignFixture({ status: "closed" }),
      recipients: [
        recipientFixture(),
        recipientFixture({
          id: "r2",
          clientId: "cl2",
          status: "sent",
          sentAt: new Date().toISOString(),
        }),
        recipientFixture({ id: "r3", clientId: "cl3", status: "removed" }),
      ],
    });
    const open = spyOn(window, "open");
    const button = (root: ParentNode, testId: string) =>
      root.querySelector<HTMLButtonElement>(`[data-testid='${testId}']`)!;
    const [pending, sent, removed] = items();

    expect(button(pending, "send-button").disabled).toBeTrue();
    expect(button(pending, "remove-button").disabled).toBeTrue();
    expect(button(sent, "undo-button").disabled).toBeTrue();
    expect(button(removed, "restore-button").disabled).toBeTrue();
    expect(button(el(), "add-button").disabled).toBeTrue();
    expect(el().querySelector("[data-testid='closed-note']")!.textContent).toContain(
      "Podés reabrirla para seguir enviando",
    );
    expect(button(el(), "close-button").disabled).toBeFalse();
    expect(button(el(), "close-button").textContent).toContain("Reabrir");

    component.send(component.recipients[0]);
    component.openAdd();
    expect(open).not.toHaveBeenCalled();
    expect(service.markSent).not.toHaveBeenCalled();
    expect(component.addingOpen).toBeFalse();
  });

  it("enables the actions again after reopening", async () => {
    await setup({
      campaign: campaignFixture({ status: "closed" }),
      recipients: [recipientFixture()],
    });
    service.reopen.and.returnValue(of(campaignFixture({ status: "open" })));

    click(el(), "close-button");

    expect(
      items()[0].querySelector<HTMLButtonElement>("[data-testid='send-button']")!.disabled,
    ).toBeFalse();
    expect(
      el().querySelector<HTMLButtonElement>("[data-testid='add-button']")!.disabled,
    ).toBeFalse();
    expect(el().querySelector("[data-testid='closed-note']")).toBeNull();
  });

  it("keeps the picker checkbox compact and the client name visible despite the global input styles", async () => {
    await setup({ campaign: campaignFixture(), recipients: [recipientFixture()] });
    el().style.display = "block";
    el().style.width = "800px";

    click(el(), "add-button");

    const row = el().querySelector<HTMLElement>("[data-testid='picker-row']")!;
    const checkbox = row.querySelector<HTMLElement>("input[type='checkbox']")!;
    const name = row.querySelector<HTMLElement>(".recipient-name")!;
    expect(checkbox.getBoundingClientRect().width).toBeLessThan(24);
    expect(getComputedStyle(checkbox).boxShadow).toBe("none");
    expect(name.getBoundingClientRect().width).toBeGreaterThan(20);
  });
});
