import { ComponentFixture, TestBed } from "@angular/core/testing";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { provideRouter } from "@angular/router";
import { SnackBarService } from "@core/services/snackbar.service";
import { NgxsModule } from "@ngxs/store";
import { of } from "rxjs";
import { CampaignService } from "../../services/campaign.service";
import { CampaignsState } from "../../state/campaigns.state";
import { campaignFixture } from "../../testing/campaign.fixtures";
import { dayEndIso, dayStartIso } from "../../utils/campaign.util";
import { CampaignListPageComponent } from "./campaign-list-page.component";

describe("CampaignListPageComponent", () => {
  let fixture: ComponentFixture<CampaignListPageComponent>;
  let component: CampaignListPageComponent;
  let service: jasmine.SpyObj<CampaignService>;

  beforeEach(async () => {
    service = jasmine.createSpyObj("CampaignService", ["list"]);
    service.list.and.returnValue(
      of([
        campaignFixture({ counts: { total: 5, sent: 2, pending: 2, removed: 1 } }),
        campaignFixture({
          id: "c2",
          title: "Cumpleaños 21/12",
          reason: "birthday",
          source: "automatic",
          status: "closed",
          createdAt: "2026-12-21T09:00:00.000Z",
        }),
      ]),
    );

    await TestBed.configureTestingModule({
      imports: [
        CampaignListPageComponent,
        NgxsModule.forRoot([CampaignsState]),
        NoopAnimationsModule,
      ],
      providers: [
        provideRouter([]),
        { provide: CampaignService, useValue: service },
        {
          provide: SnackBarService,
          useValue: jasmine.createSpyObj("SnackBarService", ["showError", "showSuccess"]),
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CampaignListPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  const cards = () =>
    Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll("[data-testid='campaign-card']"),
    );

  it("renders one card per notification, newest first, with source, status and progress", () => {
    const [first, second] = cards();
    expect(cards().length).toBe(2);
    expect(first.querySelector("[data-testid='campaign-title']")!.textContent).toContain(
      "Cumpleaños 21/12",
    );
    expect(first.querySelector("[data-testid='campaign-source']")!.textContent).toContain(
      "Automática",
    );
    expect(first.querySelector("[data-testid='campaign-status']")!.textContent).toContain(
      "Cerrada",
    );
    expect(first.textContent).toContain("Cumpleaños");
    expect(second.querySelector("[data-testid='campaign-source']")!.textContent).toContain(
      "Manual",
    );
    expect(second.querySelector("[data-testid='campaign-progress']")!.textContent).toContain(
      "2 de 4 enviados",
    );
    expect(second.getAttribute("href")).toBe("/notificaciones/c1");
  });

  it("reloads with status, reason, source and date filters", () => {
    component.filtersForm.patchValue({
      status: "open",
      reason: "overdue_payment",
      source: "manual",
      from: "2026-12-01",
      to: "2026-12-21",
    });

    expect(service.list).toHaveBeenCalledWith({
      status: "open",
      reason: "overdue_payment",
      source: "manual",
      from: dayStartIso("2026-12-01"),
      to: dayEndIso("2026-12-21"),
    });
  });

  it("shows an empty state", () => {
    service.list.and.returnValue(of([]));
    component.load();
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector("[data-testid='campaigns-empty']"),
    ).not.toBeNull();
  });
});
