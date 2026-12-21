import { Feedback, FeedbackFilters } from "../interfaces/feedback.interface";

export class FeedbackStateModel {
  loading?: boolean;
  feedbacks?: Feedback[];
  total?: number;
  currentPage?: number;
  pageSize?: number;
  pageCount?: number;
  filters?: FeedbackFilters;
  updatingId?: string | null;
  error?: any;
  hasError?: boolean;
  errorMessage?: string;
}
