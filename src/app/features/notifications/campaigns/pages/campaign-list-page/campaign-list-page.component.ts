import { DatePipe } from "@angular/common";
import { Component, OnDestroy, OnInit } from "@angular/core";
import { FormControl, FormGroup, ReactiveFormsModule } from "@angular/forms";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { MatSelectModule } from "@angular/material/select";
import { Router, RouterLink } from "@angular/router";
import { financeAccess } from "@core/guards/finance.guard";
import { Store } from "@ngxs/store";
import { Subject, takeUntil } from "rxjs";
import {
  Campaign,
  CampaignListQuery,
  CampaignReason,
  CampaignSource,
  CampaignStatus,
} from "../../interface/campaign.interface";
import { LoadCampaigns } from "../../state/campaigns.actions";
import { CampaignsState } from "../../state/campaigns.state";
import {
  dayEndIso,
  dayStartIso,
  progressLabel,
  progressPercent,
  reasonLabel,
  sourceLabel,
  statusLabel,
  visibleReasons,
} from "../../utils/campaign.util";

interface SelectOption {
  value: string;
  label: string;
}

/** Entry point of the notifications section: every notification, manual or automatic. */
@Component({
  selector: "app-campaign-list-page",
  standalone: true,
  imports: [
    DatePipe,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    RouterLink,
  ],
  templateUrl: "./campaign-list-page.component.html",
  styleUrls: ["../campaign-shared.css", "./campaign-list-page.component.css"],
})
export class CampaignListPageComponent implements OnInit, OnDestroy {
  readonly canViewFinances = financeAccess();

  readonly statusOptions: SelectOption[] = [
    { value: "", label: "Todos los estados" },
    { value: "open", label: statusLabel("open") },
    { value: "closed", label: statusLabel("closed") },
  ];

  readonly reasonOptions: SelectOption[] = [
    { value: "", label: "Todos los motivos" },
    ...visibleReasons(this.canViewFinances()).map((reason) => ({ value: reason, label: reasonLabel(reason) })),
  ];

  readonly sourceOptions: SelectOption[] = [
    { value: "", label: "Todos los orígenes" },
    { value: "automatic", label: sourceLabel("automatic") },
    { value: "manual", label: sourceLabel("manual") },
  ];

  readonly filtersForm = new FormGroup({
    status: new FormControl<string>("", { nonNullable: true }),
    reason: new FormControl<string>("", { nonNullable: true }),
    source: new FormControl<string>("", { nonNullable: true }),
    from: new FormControl<string>("", { nonNullable: true }),
    to: new FormControl<string>("", { nonNullable: true }),
  });

  items: Campaign[] = [];
  loading = false;
  error: string | null = null;

  private readonly destroy$ = new Subject<void>();

  constructor(
    private store: Store,
    private router: Router,
  ) {}

  ngOnInit(): void {
    this.store
      .select(CampaignsState.items)
      .pipe(takeUntil(this.destroy$))
      .subscribe((items) => {
        this.items = items ?? [];
      });
    this.store
      .select(CampaignsState.listLoading)
      .pipe(takeUntil(this.destroy$))
      .subscribe((loading) => {
        this.loading = !!loading;
      });
    this.store
      .select(CampaignsState.listError)
      .pipe(takeUntil(this.destroy$))
      .subscribe((error) => {
        this.error = error;
      });

    this.filtersForm.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => this.load());
    this.load();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /** Builds the query from the form; empty values are not sent. */
  get query(): CampaignListQuery {
    const { status, reason, source, from, to } = this.filtersForm.getRawValue();
    return {
      status: status as CampaignStatus | "",
      reason: reason as CampaignReason | "",
      source: source as CampaignSource | "",
      from: from ? dayStartIso(from) : undefined,
      to: to ? dayEndIso(to) : undefined,
    };
  }

  load(): void {
    this.store.dispatch(new LoadCampaigns(this.query));
  }

  clearFilters(): void {
    this.filtersForm.reset();
  }

  create(): void {
    this.router.navigate(["/notificaciones/nueva"]);
  }

  reasonLabel = reasonLabel;
  sourceLabel = sourceLabel;
  statusLabel = statusLabel;
  progressLabel = progressLabel;
  progressPercent = progressPercent;
}
