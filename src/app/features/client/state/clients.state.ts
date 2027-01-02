import { environment } from '../../../../environments/environment';
import { Injectable } from '@angular/core';
import { SnackBarService } from '@core/services/snackbar.service';
import { FirebaseRegisterResponse } from '@features/auth/interfaces/auth';
import { AuthService } from '@features/auth/services/auth.service';
import { ExerciseService } from '@features/exercises/services/exercise.service';
import { PlansService } from '@features/plans/services/plan.service';
import { RoutineService } from '@features/routines/services/routine.service';
import { Action, Selector, State, StateContext, Store } from '@ngxs/store';
import {
  catchError,
  exhaustMap,
  forkJoin,
  map,
  Observable,
  of,
  switchMap,
  tap,
  throwError,
} from 'rxjs';
import {
  Client,
  ClientApiResponse,
  CreateClientResponse,
  RegisterResponse,
  UserPasswordResponse,
} from '../interface/clients.interface';
import {
  SECTION_ACCESS_DENIED_MESSAGE,
  SECTION_ACCESS_DENIED_TITLE,
} from '@core/utilities/jwt-role.helper';
import { AuthState } from '@features/auth/state/auth.state';
import { EClientRole } from '../../../core/enums/client-role.enum';
import { ClientService } from '../services/client.service';
import {
  AddAvailableDays,
  CreateClient,
  DeleteClient,
  GetActiveClientsCount,
  GetClientById,
  GetClients,
  GetUserPassword,
  ClearUserPassword,
  SendForgotPassword,
  PlanClient,
  RegisterClient,
  RoutineClient,
  ToggleDisabledClient,
  UpdateAvailableDays,
  UpdateClient,
  ValidateCI,
} from './clients.actions';
import { ClientsStateModel } from './clients.model';

@State<ClientsStateModel>({
  name: 'clients',
  defaults: {
    clients: [],
    selectedClient: undefined,
    selectedClientRoutine: undefined,
    selectedClientPlan: undefined,
    registerClient: null,
    userPassword: null,
    passwordLoading: false,
    passwordError: null,
    forgotPasswordLoading: false,
    forgotPasswordSuccess: false,
    forgotPasswordError: null,
    ciValidation: null,
    total: 0,
    activeClientsCount: 0,
    loading: false,
    error: null,
    currentPage: 0,
    pageSize: 0,
    pageCount: 0,
  },
})
@Injectable({
  providedIn: 'root',
})
export class ClientsState {
  @Selector()
  static getClients(state: ClientsStateModel): Client[] {
    return state.clients ?? [];
  }

  @Selector()
  static getTotal(state: ClientsStateModel) {
    return state.total ?? 0;
  }

  @Selector()
  static getActiveClientsCount(state: ClientsStateModel) {
    return state.activeClientsCount ?? 0;
  }

  @Selector()
  static isLoading(state: ClientsStateModel) {
    return state.loading ?? false;
  }

  @Selector()
  static getRegisterClient(state: ClientsStateModel) {
    return state.registerClient ?? {};
  }

  @Selector()
  static getSelectedRoutine(state: ClientsStateModel) {
    return state.selectedClientRoutine ?? {};
  }

  @Selector()
  static getSelectedClient(state: ClientsStateModel) {
    return state.selectedClient ?? {};
  }

  @Selector()
  static getSelectedClientPlan(state: ClientsStateModel) {
    return state.selectedClientPlan ?? {};
  }

  @Selector()
  static getUserPassword(state: ClientsStateModel) {
    return state.userPassword ?? null;
  }

  @Selector()
  static isPasswordLoading(state: ClientsStateModel) {
    return state.passwordLoading ?? false;
  }

  @Selector()
  static getPasswordError(state: ClientsStateModel) {
    return state.passwordError ?? null;
  }

  @Selector()
  static isForgotPasswordLoading(state: ClientsStateModel) {
    return state.forgotPasswordLoading ?? false;
  }

  @Selector()
  static getForgotPasswordSuccess(state: ClientsStateModel) {
    return state.forgotPasswordSuccess ?? false;
  }

  @Selector()
  static getForgotPasswordError(state: ClientsStateModel) {
    return state.forgotPasswordError ?? null;
  }

  @Selector()
  static getCIValidation(state: ClientsStateModel) {
    return state.ciValidation;
  }

  constructor(
    private clientService: ClientService,
    private authService: AuthService,
    private routineService: RoutineService,
    private exerciseService: ExerciseService,
    private planService: PlansService,
    private snackBarService: SnackBarService,
    private store: Store,
  ) {}

  @Action(GetClients, { cancelUncompleted: true })
  getClients(
    ctx: StateContext<ClientsStateModel>,
    { payload }: GetClients,
  ): Observable<ClientApiResponse> {
    ctx.patchState({ loading: true, clients: [], error: null });

    const { page, pageSize, searchQ, withoutPlan, disabled, overdue, role: payloadRole } = payload;

    const nameFilter = searchQ ?? '';
    const emailFilter = searchQ ?? '';
    const isAdmin = Boolean(this.store.selectSnapshot(AuthState.isAdmin));
    const role =
      isAdmin && payloadRole === EClientRole.TRAINER
        ? EClientRole.TRAINER
        : EClientRole.CLIENT;
    const CIFilter = searchQ ?? '';
    const withoutPlanFilter = withoutPlan ?? false;
    const disabledFilter =
      role === EClientRole.TRAINER ? disabled : (disabled ?? false);
    const overdueFilter = overdue ?? false;

    const getClientsObservable = this.clientService.getClientsByName(
      page,
      pageSize,
      nameFilter,
      emailFilter,
      role,
      CIFilter,
      withoutPlanFilter,
      disabledFilter,
      overdueFilter,
    );

    return getClientsObservable.pipe(
      tap((response: any) => {
        const clients = response.data.data.map((client: any) => ({
          ...client,
        }));

        const total = response.data.total;
        const pageCount = Math.ceil(total / pageSize);

        ctx.patchState({
          clients,
          total,
          currentPage: page,
          pageSize,
          pageCount,
          loading: false,
        });
      }),
      catchError((error) => {
        ctx.patchState({ error, loading: false });
        return throwError(() => error);
      }),
    );
  }

  @Action(GetActiveClientsCount, { cancelUncompleted: true })
  getActiveClientsCount(
    ctx: StateContext<ClientsStateModel>,
  ): Observable<{ success: boolean; data: number }> {
    ctx.patchState({ loading: true, error: null });

    return this.clientService.getActiveClientsCount().pipe(
      tap((response: { success: boolean; data: number }) => {
        ctx.patchState({
          activeClientsCount: response.data,
          loading: false,
        });
      }),
      catchError((error) => {
        ctx.patchState({ error, loading: false });
        return throwError(() => error);
      }),
    );
  }

  @Action(GetClientById, { cancelUncompleted: true })
  getClientById(
    ctx: StateContext<ClientsStateModel>,
    action: GetClientById,
  ): Observable<ClientApiResponse> {
    ctx.patchState({ loading: true, error: null });
    return this.clientService.getClientById(action.id).pipe(
      tap((response: any) => {
        const selectedClient = {
          _id: response.data._id,
          role: response.data.role,
          name: response.data.userInfo?.name,
          identifier: response.data.email,
          password: response.data.userInfo?.password,
          phone: response.data.userInfo?.phone,
          address: response.data.userInfo?.address,
          dateBirthday: response.data.userInfo?.dateBirthday,
          surgicalHistory: response.data.userInfo?.surgicalHistory,
          historyofPathologicalLesions:
            response.data.userInfo?.historyofPathologicalLesions,
          medicalSociety: response.data.userInfo?.medicalSociety,
          sex: response.data.userInfo?.sex,
          cardiacHistory: response.data.userInfo?.cardiacHistory,
          cardiacHistoryInput: response.data.userInfo?.cardiacHistoryInput,
          bloodPressure: response.data.userInfo?.bloodPressure,
          respiratoryHistory: response.data.userInfo?.respiratoryHistory,
          respiratoryHistoryInput:
            response.data.userInfo?.respiratoryHistoryInput,
          CI: response.data.userInfo?.CI,
          planId: response.data.planId,
          routineId: response.data.routineId,
          lastAccess: response.data.lastAccess,
          totalAccesses: response.data.totalAccesses,
          availableDays: response.data.availableDays,
          schedules: response.data.schedules,
          avatarUrl: response.data.userInfo?.avatarUrl,
        };
        ctx.patchState({ selectedClient: selectedClient, loading: false });
      }),
      catchError((error) => {
        ctx.patchState({ error, loading: false });
        return throwError(error);
      }),
    );
  }

  @Action(RegisterClient, { cancelUncompleted: true })
  register(
    ctx: StateContext<ClientsStateModel>,
    action: RegisterClient,
  ): Observable<CreateClientResponse> {
    ctx.patchState({ loading: true });
    const { identifier, password } = action.payload;
    return this.authService.registerFirebase(identifier, password).pipe(
      exhaustMap((firebaseResponse: FirebaseRegisterResponse) => {
        return this.clientService
          .createClientWithEmail(firebaseResponse.user.email, password)
          .pipe(
            tap((res: CreateClientResponse) => {
              ctx.patchState({
                registerClient: {
                  _id: res.data._id,
                  identifier: res.data.email,
                  role: res.data.role,
                },
              });
            }),
          );
      }),
      tap(() => {
        ctx.patchState({ loading: false });
      }),
      catchError((err: any) => {
        ctx.patchState({ loading: false });
        this.snackBarService.showError(
          'Error al crear Cliente',
          this.getFriendlyErrorMessage(err),
        );
        return throwError(() => err);
      }),
    );
  }

  @Action(CreateClient, { cancelUncompleted: true })
  createClient(
    ctx: StateContext<ClientsStateModel>,
    { payload }: CreateClient,
  ): Observable<ClientApiResponse> {
    ctx.patchState({ loading: true, error: null });
    return this.clientService.createClient(payload).pipe(
      tap((response: ClientApiResponse) => {
        const clients = ctx.getState().clients || [];
        const mappedClient: Client = {
          _id: response.data._id,
          name: response.data.name,
          phone: response.data.phone,
          address: response.data.address,
          dateBirthday: response.data.dateBirthday,
          medicalSociety: response.data.medicalSociety,
          sex: response.data.sex,
          cardiacHistory: response.data.cardiacHistory,
          cardiacHistoryInput: response.data.cardiacHistoryInput,
          bloodPressure: response.data.bloodPressure,
          respiratoryHistory: response.data.respiratoryHistory,
          respiratoryHistoryInput: response.data.respiratoryHistoryInput,
          CI: response.data.CI,
          planId: response.data.planId,
          surgicalHistory: response.data.surgicalHistory,
          historyofPathologicalLesions:
            response.data.historyofPathologicalLesions,
        };
        ctx.patchState({
          clients: [...clients, mappedClient],
          loading: false,
        });
      }),
      catchError((error) => {
        ctx.patchState({ error, loading: false });
        return throwError(error);
      }),
    );
  }

  @Action(UpdateClient, { cancelUncompleted: true })
  updateClient(
    ctx: StateContext<ClientsStateModel>,
    action: UpdateClient,
  ): Observable<ClientApiResponse> {
    const { id, payload, role } = action;
    ctx.patchState({ loading: true, error: null });
    return this.clientService.updateClient(id, payload, role).pipe(
      tap((response: ClientApiResponse) => {
        const state = ctx.getState();
        const clients = state.clients || [];
        const mappedClient: Client = {
          _id: response.data._id,
          role: response.data.role,
          name: response.data.name,
          phone: response.data.phone,
          address: response.data.address,
          dateBirthday: response.data.dateBirthday,
          medicalSociety: response.data.medicalSociety,
          sex: response.data.sex,
          cardiacHistory: response.data.cardiacHistory,
          cardiacHistoryInput: response.data.cardiacHistoryInput,
          bloodPressure: response.data.bloodPressure,
          respiratoryHistory: response.data.respiratoryHistory,
          respiratoryHistoryInput: response.data.respiratoryHistoryInput,
          CI: response.data.CI,
          planId: response.data.planId,
          surgicalHistory: response.data.surgicalHistory,
          historyofPathologicalLesions:
            response.data.historyofPathologicalLesions,
        };
        const updatedClients = clients.map((client) =>
          client._id === id ? { ...client, ...mappedClient } : client,
        );
        const updatedSelectedClient =
          state.selectedClient?._id === id
            ? { ...state.selectedClient, role: response.data.role ?? state.selectedClient.role }
            : state.selectedClient;
        ctx.patchState({
          clients: updatedClients,
          selectedClient: updatedSelectedClient,
          loading: false,
        });
      }),
      catchError((error) => {
        ctx.patchState({ error, loading: false });
        return throwError(() => error);
      }),
    );
  }

  @Action(DeleteClient, { cancelUncompleted: true })
  deleteClient(
    ctx: StateContext<ClientsStateModel>,
    { id }: DeleteClient,
  ): Observable<any> {
    ctx.patchState({ loading: true, error: null });

    // Primero obtener los datos del cliente para tener email
    return this.clientService.deleteClientFromMongoDB(id).pipe(
      tap(() => {
        const state = ctx.getState();
        const clients =
          state.clients?.filter((client) => client._id !== id) ?? [];
        const total = Math.max((state.total ?? 0) - 1, 0);
        ctx.patchState({ clients, total, loading: false });
      }),
      catchError((error) => {
        ctx.patchState({ error, loading: false });
        this.snackBarService.showError(
          'Error',
          'No se pudo borrar el cliente. Intenta nuevamente.',
        );
        return throwError(() => error);
      }),
    );
  }

  @Action(RoutineClient, { cancelUncompleted: true })
  routineClient(ctx: StateContext<ClientsStateModel>): Observable<any> {
    ctx.patchState({ loading: true, error: null });
    const state = ctx.getState();
    const routineId = state.selectedClient?.routineId;

    if (routineId) {
      return this.routineService.getRoutineById(routineId).pipe(
        switchMap((response: any) => {
          const subroutines = response.data.subRoutines;

          if (!subroutines || subroutines.length === 0) {
            return of(response); // Si no hay subrutinas, devolvemos la respuesta tal cual.
          }

          // Creamos un array de observables para obtener los ejercicios
          const subroutineRequests = subroutines.map((subroutine: any) => {
            return forkJoin(
              subroutine.exercises.map((exercise: any) =>
                this.exerciseService
                  .getExerciseById(exercise._id)
                  .pipe(map((exercise) => exercise.data)),
              ),
            ).pipe(
              map((exercises) => ({
                ...subroutine,
                exercises, // Ahora exercises es un array con la información de cada ejercicio
              })),
            );
          });

          return forkJoin(subroutineRequests).pipe(
            map((updatedSubroutines) => ({
              ...response,
              data: {
                ...response.data,
                subRoutines: updatedSubroutines, // Actualizamos con la información completa
              },
            })),
          );
        }),
        tap((updatedResponse) => {
          ctx.patchState({
            selectedClientRoutine: updatedResponse.data,
            loading: false,
          });
        }),
        catchError((error) => {
          console.error('Error obteniendo la rutina:', error);
          ctx.patchState({ error, loading: false });
          return throwError(() => error);
        }),
      );
    }

    return of(null); // Retornar un observable vacío si no hay `routineId`
  }

  @Action(ToggleDisabledClient, { cancelUncompleted: true })
  toggleDisabledClient(
    ctx: StateContext<ClientsStateModel>,
    { id, disabled }: ToggleDisabledClient,
  ): Observable<any> {
    ctx.patchState({ loading: true, error: null });

    return this.clientService.toggleDisabledClient(id, disabled).pipe(
      tap(() => {
        const currentClients = ctx.getState().clients ?? [];
        const targetClient = currentClients.find((client) => client._id === id);
        const clients =
          targetClient?.role === EClientRole.TRAINER
            ? currentClients.map((client) =>
                client._id === id ? { ...client, disabled } : client,
              )
            : currentClients.filter((client) => client._id !== id);
        ctx.patchState({ clients, loading: false });
        this.snackBarService.showSuccess(
          'Éxito',
          disabled
            ? 'Cliente desactivado correctamente'
            : 'Cliente habilitado correctamente',
        );
      }),
      catchError((error) => {
        ctx.patchState({ error, loading: false });
        return throwError(() => error);
      }),
    );
  }

  @Action(AddAvailableDays, { cancelUncompleted: true })
  addAvailableDays(
    ctx: StateContext<ClientsStateModel>,
    { clientId, daysToAdd }: AddAvailableDays,
  ): Observable<any> {
    ctx.patchState({ loading: true, error: null });

    return this.clientService.addAvailableDays(clientId, daysToAdd).pipe(
      tap((response: any) => {
        ctx.patchState({ loading: false });
        this.snackBarService.showSuccess(
          'Pago Registrado',
          `Se agregaron ${daysToAdd} días disponibles correctamente`,
        );
      }),
      catchError((error) => {
        ctx.patchState({ error, loading: false });
        this.snackBarService.showError('Error', 'Error al procesar el pago');
        return throwError(() => error);
      }),
    );
  }

  @Action(UpdateAvailableDays, { cancelUncompleted: true })
  updateAvailableDays(
    ctx: StateContext<ClientsStateModel>,
    { clientId, availableDays }: UpdateAvailableDays,
  ): Observable<any> {
    ctx.patchState({ loading: true, error: null });

    return this.clientService.updateAvailableDays(clientId, availableDays).pipe(
      tap((response: any) => {
        // Actualizar el selectedClient con los nuevos días disponibles
        const state = ctx.getState();
        const updatedClient = {
          ...state.selectedClient,
          availableDays: availableDays,
        };

        ctx.patchState({
          selectedClient: updatedClient,
          loading: false,
        });

        this.snackBarService.showSuccess(
          'Días Actualizados',
          `Días disponibles actualizados a ${availableDays} correctamente`,
        );
      }),
      catchError((error) => {
        ctx.patchState({ error, loading: false });
        this.snackBarService.showError(
          'Error',
          'Error al actualizar los días disponibles',
        );
        return throwError(() => error);
      }),
    );
  }

  @Action(PlanClient, { cancelUncompleted: true })
  planClient(ctx: StateContext<ClientsStateModel>): Observable<any> {
    ctx.patchState({ loading: true, error: null });
    const state = ctx.getState();
    const planId = state.selectedClient?.planId;

    if (planId) {
      return this.planService.getPlan(planId).pipe(
        tap((response: any) => {
          ctx.patchState({
            selectedClientPlan: response.data,
            loading: false,
          });
        }),
        catchError((error) => {
          console.error('Error obteniendo el plan:', error);
          ctx.patchState({ error, loading: false });
          return throwError(() => error);
        }),
      );
    }

    return of(null); // Retornar un observable vacío si no hay `planId`
  }

  @Action(GetUserPassword, { cancelUncompleted: true })
  getUserPassword(
    ctx: StateContext<ClientsStateModel>,
    { clientId, adminCode }: GetUserPassword,
  ): Observable<UserPasswordResponse> {
    if (!this.store.selectSnapshot(AuthState.isAdmin)) {
      ctx.patchState({
        passwordError: 'forbidden',
        passwordLoading: false,
        userPassword: null,
      });
      this.snackBarService.showError(
        SECTION_ACCESS_DENIED_TITLE,
        SECTION_ACCESS_DENIED_MESSAGE,
      );
      return throwError(() => new Error(SECTION_ACCESS_DENIED_MESSAGE));
    }

    ctx.patchState({
      passwordLoading: true,
      passwordError: null,
      userPassword: null,
    });

    if (adminCode !== environment.adminPasswordCode) {
      ctx.patchState({
        passwordError: 'invalid_code',
        passwordLoading: false,
        userPassword: null,
      });
      this.snackBarService.showError(
        'Error',
        'Código de administrador incorrecto',
      );
      return throwError(() => new Error('Código de administrador incorrecto'));
    }

    return this.clientService.getUserPassword(clientId, adminCode).pipe(
      tap((response: UserPasswordResponse) => {
        ctx.patchState({
          userPassword: response.data.password,
          passwordLoading: false,
        });
        if (!response.data.password) {
          this.snackBarService.showError(
            'Error',
            'No esta seteada la contraseña para este usuario o el código de administrador es incorrecto',
          );
        }
      }),
      catchError((error) => {
        ctx.patchState({
          passwordError: error,
          passwordLoading: false,
          userPassword: null,
        });
        this.snackBarService.showError(
          'Error',
          'Código de administrador incorrecto o error en el servidor',
        );
        return throwError(() => error);
      }),
    );
  }

  @Action(ClearUserPassword)
  clearUserPassword(ctx: StateContext<ClientsStateModel>): void {
    ctx.patchState({
      userPassword: null,
      passwordError: null,
      passwordLoading: false,
    });
  }

  @Action(SendForgotPassword, { cancelUncompleted: true })
  sendForgotPassword(
    ctx: StateContext<ClientsStateModel>,
    { clientId }: SendForgotPassword,
  ): Observable<{ success: boolean; message: string }> {
    ctx.patchState({
      forgotPasswordLoading: true,
      forgotPasswordError: null,
      forgotPasswordSuccess: false,
    });

    return this.clientService.sendForgotPasswordEmail(clientId).pipe(
      tap((response) => {
        ctx.patchState({
          forgotPasswordSuccess: true,
          forgotPasswordLoading: false,
        });
        this.snackBarService.showSuccess(
          'Éxito',
          response.message ||
            'Se ha enviado el email de recuperación de contraseña',
        );
      }),
      catchError((error) => {
        ctx.patchState({
          forgotPasswordError: error,
          forgotPasswordLoading: false,
          forgotPasswordSuccess: false,
        });
        this.snackBarService.showError(
          'Error',
          'No se pudo enviar el email de recuperación. Intenta nuevamente',
        );
        return throwError(() => error);
      }),
    );
  }

  private mapFirebaseError(errorCode: string): string {
    switch (errorCode) {
      case 'auth/email-already-in-use':
        return 'El email ya existe';
      case 'auth/operation-not-allowed':
        return 'La operación no está permitida';
      case 'auth/invalid-email':
        return 'El email no es válido';
      case 'auth/invalid-api-key':
        return 'API Key inválida o restringida';
      case 'auth/network-request-failed':
        return 'Fallo de red. Verifica tu conexión';
      case 'auth/weak-password':
        return 'La contraseña es demasiado débil (mínimo 6 caracteres)';
      case 'auth/too-many-requests':
        return 'Demasiados intentos. Inténtalo más tarde';
      case 'auth/invalid-password':
        return 'Contraseña inválida';
      case 'auth/user-disabled':
        return 'El usuario está deshabilitado';
      default:
        return 'Ha ocurrido un error. Por favor, inténtalo de nuevo';
    }
  }

  @Action(ValidateCI)
  validateCI(
    ctx: StateContext<ClientsStateModel>,
    action: ValidateCI,
  ): Observable<{ success: boolean; data: boolean }> {
    // Limpiar validación anterior
    ctx.patchState({ ciValidation: null });

    return this.clientService.validateCI(action.ci).pipe(
      tap((response) => {
        if (response?.success) {
          ctx.patchState({
            ciValidation: {
              exists: response.data,
              ci: action.ci,
            },
          });
        }
      }),
      catchError((error) => {
        ctx.patchState({ ciValidation: null });
        return throwError(() => error);
      }),
    );
  }

  private getFriendlyErrorMessage(err: any): string {
    const code = this.normalizeFirebaseErrorCode(err);
    if (code) return this.mapFirebaseError(code);
    return 'Ha ocurrido un error inesperado. Por favor, inténtalo de nuevo';
  }

  private normalizeFirebaseErrorCode(err: any): string | null {
    // AngularFire FirebaseError: { code: 'auth/...' }
    if (err?.code && typeof err.code === 'string') return err.code;
    // REST response via fetch/XHR: { error: { message: 'EMAIL_EXISTS' | 'OPERATION_NOT_ALLOWED' | 'INVALID_EMAIL' | 'WEAK_PASSWORD' | 'INVALID_API_KEY' } }
    const msg = err?.error?.error?.message || err?.message;
    if (!msg || typeof msg !== 'string') return null;
    const m = msg.toUpperCase();
    switch (m) {
      case 'EMAIL_EXISTS':
        return 'auth/email-already-in-use';
      case 'OPERATION_NOT_ALLOWED':
        return 'auth/operation-not-allowed';
      case 'INVALID_EMAIL':
        return 'auth/invalid-email';
      case 'WEAK_PASSWORD':
      case 'PASSWORD_LOGIN_DISABLED':
        return 'auth/weak-password';
      case 'INVALID_API_KEY':
        return 'auth/invalid-api-key';
      case 'NETWORK_REQUEST_FAILED':
        return 'auth/network-request-failed';
      default:
        return null;
    }
  }
}
