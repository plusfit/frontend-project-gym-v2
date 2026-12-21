export type FeedbackStatus = "new" | "in_review" | "resolved";

export type FeedbackCategory =
  | "facilities"
  | "class_coach"
  | "routine"
  | "cleaning"
  | "environment"
  | "other";

export interface Feedback {
  id: string;
  clientId: string | null;
  clientName: string;
  category: FeedbackCategory;
  rating?: number | null;
  comment?: string;
  anonymous: boolean;
  status: FeedbackStatus;
  createdAt: string;
  updatedAt: string;
}

export interface FeedbackPagination {
  currentPage: number;
  totalPages: number;
  totalCount: number;
  limit: number;
}

// Backend response format (doble envoltorio, igual que canjes)
export interface FeedbackResponse {
  success: boolean;
  data: {
    success: boolean;
    data: Feedback[];
    pagination: FeedbackPagination;
  };
}

export interface FeedbackStatusUpdateResponse {
  success: boolean;
  data: {
    success: boolean;
    message: string;
    data: Feedback;
  };
}

export interface FeedbackFilters {
  page: number;
  limit: number;
  status?: FeedbackStatus;
  category?: FeedbackCategory;
  rating?: number;
  search?: string;
  dateFrom?: string; // ISO string
  dateTo?: string; // ISO string
}

export const FEEDBACK_CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  facilities: "Instalaciones",
  class_coach: "Clase / Coach",
  routine: "Rutina",
  cleaning: "Limpieza",
  environment: "Ambiente",
  other: "Otro",
};

export const FEEDBACK_STATUS_LABELS: Record<FeedbackStatus, string> = {
  new: "Nuevo",
  in_review: "En revisión",
  resolved: "Resuelto",
};

export const FEEDBACK_STATUS_BADGE_CLASSES: Record<FeedbackStatus, string> = {
  new: "bg-blue-100 text-blue-700 border-blue-200",
  in_review: "bg-amber-100 text-amber-700 border-amber-200",
  resolved: "bg-green-100 text-green-700 border-green-200",
};
