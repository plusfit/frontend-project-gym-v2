import { FeedbackFilters, FeedbackStatus } from "../interfaces/feedback.interface";

export class GetFeedbacks {
  static readonly type = "[Feedback] Get Feedbacks";
  constructor(public readonly filters?: FeedbackFilters) { }
}

export class SetFeedbackFilters {
  static readonly type = "[Feedback] Set Filters";
  constructor(public readonly filters: Partial<FeedbackFilters>) { }
}

export class SetFeedbackPage {
  static readonly type = "[Feedback] Set Page";
  constructor(
    public readonly page: number,
    public readonly limit?: number
  ) { }
}

export class UpdateFeedbackStatus {
  static readonly type = "[Feedback] Update Status";
  constructor(
    public readonly feedbackId: string,
    public readonly status: FeedbackStatus
  ) { }
}
