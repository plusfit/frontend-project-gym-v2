import { Component, Inject } from "@angular/core";
import { DatePipe } from "@angular/common";
import {
  MAT_DIALOG_DATA,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from "@angular/material/dialog";
import { BtnDirective } from "@shared/directives/btn/btn.directive";

import {
  Feedback,
  FEEDBACK_CATEGORY_LABELS,
} from "../../interfaces/feedback.interface";

@Component({
  selector: "app-feedback-comment-dialog",
  standalone: true,
  imports: [DatePipe, MatDialogTitle, MatDialogContent, MatDialogClose, BtnDirective],
  templateUrl: "./feedback-comment-dialog.component.html",
})
export class FeedbackCommentDialogComponent {
  readonly categoryLabels = FEEDBACK_CATEGORY_LABELS;

  constructor(@Inject(MAT_DIALOG_DATA) public data: { feedback: Feedback }) { }
}
