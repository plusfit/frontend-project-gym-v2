export enum EClientRole {
  ADMIN = "Admin",
  TRAINER = "Trainer",
  CLIENT = "User",
}

export const CLIENT_ROLE_LABELS: Record<EClientRole, string> = {
  [EClientRole.ADMIN]: "Administrador",
  [EClientRole.TRAINER]: "Entrenador",
  [EClientRole.CLIENT]: "Cliente",
};
