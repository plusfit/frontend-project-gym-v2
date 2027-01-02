import { financeGuard } from "@core/guards/finance.guard";
import { Routes } from "@angular/router";
import { DashboardLayoutComponent } from "@core/components/dashboard-layout/dashboard-layout.component";
import { adminOnlyGuard } from "@core/guards/admin-only.guard";
import { authGuard } from "@core/guards/auth.guards";
import { signInGuard } from "@core/guards/sign-in.guards";
import { AuthLayoutComponent } from "@features/auth/components/auth-layout/auth-layout.component";
import { LoginPageComponent } from "@features/auth/pages/login-page/login-page.component";
import { SchedulePageComponent } from "@features/schedule/pages/schedule-page/schedule-page.component";
import { ExerciseComponent } from "@features/exercises/pages/exercise/exercise.component";
import { AddEditRoutinePageComponent } from "@features/routines/pages/add-edit-page/add-edit-routine.page.component";
import { RoutinePageComponent } from "@features/routines/pages/routine/routine.component";
import { SettingsPagesComponent } from "@features/settings/pages/settings-pages/settings-pages.component";
import { PageNotFoundComponent } from "@shared/components/page-not-found/page-not-found.component";
import { WelcomeComponent } from "@core/components/welcome/welcome.component";
import { SubRoutinePageComponent } from "@features/sub-routines/pages/sub-routine-page/sub-routine-page.component";
import { AddEditSubRoutineComponent } from "@features/sub-routines/pages/add-edit-sub-routine/add-edit-sub-routine.component";
import { PlansPageComponent } from "@features/plans/pages/plans-page/plans-page.component";
import { AddEditPlanComponent } from "@features/plans/pages/add-edit-plan/add-edit-plan.component";
import { ForgotPasswordPageComponent } from "@features/auth/pages/forgot-password-page/forgot-password-page.component";
import { ClientPageComponent } from "@features/client/pages/client-page/client-page.component";
import { AddClientPageComponent } from "@features/client/pages/add-client-page/add-client-page.component";
import { AddEditClientPageComponent } from "@features/client/pages/add-edit-client-page/add-edit-client-page.component";
import { DetailClientComponent } from "@features/client/pages/detail-client/detail-client.component";
import { ScreenPagesComponent } from "@features/screenRoutine/pages/screen-pages/screen-pages.component";
import { SpecialAccessPageComponent } from "@features/special-access/pages/special-access-page/special-access-page.component";
import { GymAccessPageComponent } from "@features/gym-access/pages/gym-access-page/gym-access-page.component";
import { PaymentsPageComponent } from "@features/payments/pages/payments-page/payments-page.component";
import { NotificationPageComponent } from "@features/notifications/pages/notification-page/notification-page.component";
import { WhatsappBulkPageComponent } from "@features/notifications/pages/whatsapp-bulk-page/whatsapp-bulk-page.component";
import { whatsappBulkDraftGuard } from "@features/notifications/guards/whatsapp-bulk-draft.guard";
import { CampaignListPageComponent } from "@features/notifications/campaigns/pages/campaign-list-page/campaign-list-page.component";
import { CampaignCreatePageComponent } from "@features/notifications/campaigns/pages/campaign-create-page/campaign-create-page.component";
import { CampaignDetailPageComponent } from "@features/notifications/campaigns/pages/campaign-detail-page/campaign-detail-page.component";
import { FeedbackPageComponent } from "@features/feedback/pages/feedback-page/feedback-page.component";

export const routes: Routes = [
  {
    path: "",
    component: DashboardLayoutComponent,
    canActivate: [signInGuard],
    canActivateChild: [signInGuard],
    children: [
      {
        path: "",
        component: WelcomeComponent,
      },
      {
        path: "subrutinas",
        component: SubRoutinePageComponent,
      },
      {
        path: "subrutinas/:id",
        component: AddEditSubRoutineComponent,
      },
      {
        path: "subrutinas/crear",
        component: AddEditSubRoutineComponent,
      },
      {
        path: "ejercicios",
        component: ExerciseComponent,
      },
      {
        path: "rutinas/crear",
        component: AddEditRoutinePageComponent,
      },
      {
        path: "rutinas/:id",
        component: AddEditRoutinePageComponent,
      },
      {
        path: "configuracion",
        component: SettingsPagesComponent,
        canActivate: [adminOnlyGuard],
      },
      {
        path: "rutinas",
        component: RoutinePageComponent,
      },
      {
        path: "horarios",
        component: SchedulePageComponent,
      },
      {
        path: "clientes",
        component: ClientPageComponent,
      },
      {
        path: "clientes/crear",
        component: AddClientPageComponent,
      },
      {
        path: "clientes/:id",
        component: AddEditClientPageComponent,
      },
      {
        path: "clientes/detalle/:id",
        component: DetailClientComponent,
      },
      {
        path: "planes",
        component: PlansPageComponent,
      },
      {
        path: "planes/crear",
        canActivate: [financeGuard],
        component: AddEditPlanComponent,
      },
      {
        path: "planes/:id",
        component: AddEditPlanComponent,
      },
      {
        path: "historial-accesos",
        component: GymAccessPageComponent,
      },
      {
        path: "pagos",
        component: PaymentsPageComponent,
        canActivate: [adminOnlyGuard],
      },
      {
        path: "notificaciones",
        component: CampaignListPageComponent,
      },
      {
        path: "notificaciones/nueva",
        component: CampaignCreatePageComponent,
      },
      // Replaced by notification campaigns: no longer linked from the UI, kept
      // reachable by URL until the legacy flows are retired.
      {
        path: "notificaciones/sueltas",
        component: NotificationPageComponent,
        canActivate: [adminOnlyGuard],
      },
      {
        path: "notificaciones/envio-masivo",
        component: WhatsappBulkPageComponent,
        canActivate: [adminOnlyGuard],
        canDeactivate: [whatsappBulkDraftGuard], // 📝 Confirma antes de perder el borrador
      },
      {
        path: "notificaciones/:id",
        component: CampaignDetailPageComponent,
      },
      {
        path: "feedback",
        component: FeedbackPageComponent,
      },
      {
        path: "rewards",
        loadChildren: () => import('./features/rewards/rewards.module').then(m => m.RewardsModule)
      },
    ],
  },
  {
    path: "pantalla",
    component: ScreenPagesComponent,
    canActivate: [signInGuard], // 🔐 Protege la ruta con el guard
  },
  {
    path: "acceso-especial",
    component: SpecialAccessPageComponent,
    canActivate: [signInGuard], // 🔐 Protege la ruta con el guard
  },
  {
    path: "auth",
    component: AuthLayoutComponent,
    canActivate: [authGuard],
    children: [
      {
        path: "login",
        component: LoginPageComponent,
      },
      {
        path: "register",
        redirectTo: "login",
        pathMatch: "full",
      },
      {
        path: "forgot-password",
        component: ForgotPasswordPageComponent,
      },
    ],
  },
  {
    path: "**",
    component: PageNotFoundComponent,
    pathMatch: "full",
  },
];
