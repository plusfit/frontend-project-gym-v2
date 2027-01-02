import { Component, EventEmitter, Input, OnDestroy, OnInit, Output } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { financeAccess } from "@core/guards/finance.guard";
import { BadgeComponent } from "@shared/components/badge/badge.component";
import { LoaderComponent } from "@shared/components/loader/loader.component";
import { EColorBadge } from "@shared/enums/badge-color.enum";
import { Subject, of } from "rxjs";
import { catchError, debounceTime, distinctUntilChanged, takeUntil, tap } from "rxjs/operators";
import { EClientRole } from "../../../../../core/enums/client-role.enum";
import { ClientService } from "../../../../client/services/client.service";
import { RecipientSelection, toRecipientCandidates } from "../../../models/recipient-selection";
import { CampaignFilters } from "../../interface/campaign.interface";
import { isReachablePhone, unreachableHint } from "../../utils/campaign.util";

export type RecipientPickerMode = "filters" | "manual";

/** What the parent needs to build the request. */
export interface RecipientPickerValue {
  mode: RecipientPickerMode;
  filters: CampaignFilters;
  clientIds: string[];
  /** Clients the current filter matches (filters mode) or the picks (manual mode). */
  count: number;
  /** Of those, how many have no phone and will be skipped by the backend. */
  withoutPhone: number;
}

interface ClientsPageResponse {
  data?: {
    data?: { _id: string; email?: string; userInfo?: { name?: string; phone?: string } }[];
    total?: number;
  };
}

/**
 * The bulk-send recipient step, reused: the same filters (search, sin plan,
 * atrasados, deshabilitados) and the same basket selection. In "filters" mode
 * the recipients are every client the filter matches, resolved by the backend;
 * in "manual" mode they are exactly the ticked clients.
 */
@Component({
  selector: "app-recipient-picker",
  standalone: true,
  imports: [FormsModule, BadgeComponent, LoaderComponent],
  templateUrl: "./recipient-picker.component.html",
  styleUrls: [
    "../../../components/bulk-send/bulk-send.component.css",
    "./recipient-picker.component.css",
  ],
})
export class RecipientPickerComponent implements OnInit, OnDestroy {
  /** Same cap the bulk-send screen loads in one request. */
  static readonly MAX_CLIENTS = 1000;
  private static readonly SEARCH_DEBOUNCE_MS = 400;

  /** Adding clients to an existing notification only makes sense one by one. */
  @Input() allowFilterMode = true;
  /** Client ids already in the notification: shown as "Ya está" and not selectable. */
  @Input() excludeIds: string[] = [];

  @Output() valueChange = new EventEmitter<RecipientPickerValue>();

  readonly EColorBadge = EColorBadge;
  readonly canViewFinances = financeAccess();

  mode: RecipientPickerMode = "filters";
  filters: CampaignFilters = { searchQ: "", withoutPlan: false, disabled: false, overdue: false };
  selection = new RecipientSelection([]);
  loading = false;
  loadError: string | null = null;
  matchTotal = 0;

  private readonly searchInput$ = new Subject<string>();
  private readonly destroy$ = new Subject<void>();

  constructor(private clientService: ClientService) {}

  ngOnInit(): void {
    if (!this.allowFilterMode) this.mode = "manual";

    this.searchInput$
      .pipe(
        debounceTime(RecipientPickerComponent.SEARCH_DEBOUNCE_MS),
        distinctUntilChanged(),
        takeUntil(this.destroy$),
      )
      .subscribe((searchQ) => this.applyFilters({ searchQ }));

    this.loadClients();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onSearchQueryChange(value: string): void {
    this.searchInput$.next(value);
  }

  setMode(mode: RecipientPickerMode): void {
    if (mode === "filters" && !this.allowFilterMode) return;
    this.mode = mode;
    this.emit();
  }

  applyFilters(patch: Partial<CampaignFilters>): void {
    this.filters = { ...this.filters, ...patch };
    this.loadClients();
  }

  retry(): void {
    this.loadClients();
  }

  isExcluded(id: string): boolean {
    return this.excludeIds.includes(id);
  }

  toggle(id: string): void {
    if (this.isExcluded(id)) return;
    this.selection.toggle(id);
    this.emit();
  }

  toggleAll(): void {
    if (this.selection.allSelected) {
      this.selection.clearVisible();
    } else {
      this.selection.selectAllVisible();
    }
    for (const id of this.excludeIds) {
      if (this.selection.isSelected(id)) this.selection.toggle(id);
    }
    this.emit();
  }

  clearSelection(): void {
    this.selection.clear();
    this.emit();
  }

  initials(name: string): string {
    return (
      name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word[0].toUpperCase())
        .join("") || "?"
    );
  }

  /** Matching clients the backend will skip: no phone or a phone it cannot convert. */
  get visibleWithoutPhone(): number {
    return this.selection.candidates.filter((candidate) => !isReachablePhone(candidate.phone))
      .length;
  }

  isReachable(phone: string | null): boolean {
    return isReachablePhone(phone);
  }

  readonly unreachableHint = unreachableHint;

  get value(): RecipientPickerValue {
    if (this.mode === "filters") {
      return {
        mode: "filters",
        filters: { ...this.filters },
        clientIds: [],
        count: this.matchTotal,
        withoutPhone: this.visibleWithoutPhone,
      };
    }
    return {
      mode: "manual",
      filters: { ...this.filters },
      clientIds: this.selection.selectedIds,
      count: this.selection.selectedCount,
      withoutPhone:
        this.selection.selectedWithoutPhone.length +
        this.selection.selectedReachable.filter((c) => !isReachablePhone(c.phone)).length,
    };
  }

  private emit(): void {
    this.valueChange.emit(this.value);
  }

  private loadClients(): void {
    this.loading = true;
    this.loadError = null;
    const { searchQ, withoutPlan, disabled, overdue } = this.filters;

    this.clientService
      .getClientsByName(
        1,
        RecipientPickerComponent.MAX_CLIENTS,
        searchQ,
        searchQ,
        EClientRole.CLIENT,
        searchQ,
        withoutPlan,
        disabled,
        overdue,
      )
      .pipe(
        tap((response: ClientsPageResponse) => {
          const clients = response?.data?.data ?? [];
          this.selection.setCandidates(toRecipientCandidates(clients));
          this.matchTotal = response?.data?.total ?? clients.length;
          this.loading = false;
          this.emit();
        }),
        catchError(() => {
          this.loadError = "No pudimos cargar los clientes. Intentá nuevamente.";
          this.loading = false;
          this.emit();
          return of(undefined);
        }),
        takeUntil(this.destroy$),
      )
      .subscribe();
  }
}
