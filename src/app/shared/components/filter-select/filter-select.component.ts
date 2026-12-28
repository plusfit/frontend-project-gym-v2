import { Component, Input, Output, EventEmitter } from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { EClientRole } from '@core/enums/client-role.enum';

interface ValueSelect {
  value: string;
  viewValue: string;
}

@Component({
  selector: 'app-filter-select',
  standalone: true,
  imports: [
    MatFormFieldModule,
    MatSelectModule,
    MatInputModule,
    FormsModule,
    ReactiveFormsModule,
  ],
  templateUrl: './filter-select.component.html',
})
export class FilterSelectComponent {
  @Input() control!: FormControl;
  @Input() options!: any[];
  @Input() placeholder!: string;
  @Input() value!: string;
  @Input() showOverdue = true;
  @Input() showTrainers = false;

  @Output() filterChange = new EventEmitter<{
    withoutPlan: boolean;
    disabled?: boolean;
    overdue: boolean;
    role: EClientRole;
  }>();

  private readonly allFilters: ValueSelect[] = [
    { value: 'all', viewValue: 'Todos' },
    { value: 'withoutPlan', viewValue: 'Sin Plan' },
    { value: 'disabled', viewValue: 'Deshabilitados' },
    { value: 'overdue', viewValue: 'Atrasados' },
    { value: 'trainers', viewValue: 'Entrenadores' },
  ];

  get filters(): ValueSelect[] {
    return this.allFilters.filter((filter) => {
      if (filter.value === 'overdue' && !this.showOverdue) {
        return false;
      }
      if (filter.value === 'trainers' && !this.showTrainers) {
        return false;
      }
      return true;
    });
  }

  onFilterChange(event: any): void {
    const selected = event.value;
    let withoutPlan = false;
    let disabled: boolean | undefined = false;
    let overdue = false;
    let role = EClientRole.CLIENT;

    if (selected === 'disabled') {
      disabled = true;
    } else if (selected === 'withoutPlan') {
      withoutPlan = true;
    } else if (selected === 'overdue' && this.showOverdue) {
      overdue = true;
    } else if (selected === 'trainers' && this.showTrainers) {
      role = EClientRole.TRAINER;
      disabled = undefined;
    }

    this.filterChange.emit({ withoutPlan, disabled, overdue, role });
  }
}
