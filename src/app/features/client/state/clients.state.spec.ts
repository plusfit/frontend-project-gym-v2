import { HttpClientTestingModule, HttpTestingController } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { EClientRole } from "@core/enums/client-role.enum";
import { SnackBarService } from "@core/services/snackbar.service";
import { UtilsService } from "@core/services/utils.service";
import { AuthService } from "@features/auth/services/auth.service";
import { AuthState } from "@features/auth/state/auth.state";
import { ExerciseService } from "@features/exercises/services/exercise.service";
import { PlansService } from "@features/plans/services/plan.service";
import { RoutineService } from "@features/routines/services/routine.service";
import { NgxsModule, Store } from "@ngxs/store";
import { firstValueFrom } from "rxjs";
import { environment } from "../../../../environments/environment";
import { ClientService } from "../services/client.service";
import { GetClients, UpdateClient } from "./clients.actions";
import { ClientsState } from "./clients.state";

function createTestJwt(payload: Record<string, unknown>): string {
  const encode = (obj: Record<string, unknown>): string =>
    btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ exp, ...payload })}.test-signature`;
}

describe("ClientsState & ClientService role filtering and role updates", () => {
  let store: Store;
  let httpMock: HttpTestingController;

  const adminToken = createTestJwt({ _id: "admin-1", role: EClientRole.ADMIN });
  const trainerToken = createTestJwt({ _id: "trainer-self", role: EClientRole.TRAINER });

  beforeEach(() => {
    const authServiceSpy = jasmine.createSpyObj<AuthService>("AuthService", ["logoutFirebase"]);
    authServiceSpy.logoutFirebase.and.returnValue(Promise.resolve());
    const utilsSpy = jasmine.createSpyObj<UtilsService>("UtilsService", ["cleanStorage"], {
      isBrowser: true,
    });
    const snackbarSpy = jasmine.createSpyObj<SnackBarService>("SnackBarService", [
      "showError",
      "showSuccess",
    ]);

    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, NgxsModule.forRoot([AuthState, ClientsState])],
      providers: [
        ClientService,
        { provide: AuthService, useValue: authServiceSpy },
        { provide: UtilsService, useValue: utilsSpy },
        { provide: SnackBarService, useValue: snackbarSpy },
        { provide: RoutineService, useValue: {} },
        { provide: ExerciseService, useValue: {} },
        { provide: PlansService, useValue: {} },
      ],
    });

    store = TestBed.inject(Store);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  function setActor(token: string) {
    store.reset({
      auth: {
        auth: { accessToken: token, refreshToken: token },
        loading: false,
        preferences: null,
      },
      clients: {
        clients: [],
        total: 0,
        loading: false,
      },
    });
  }

  it("requests role=Trainer when Admin dispatches GetClients with role=Trainer and defaults to User otherwise", async () => {
    setActor(adminToken);

    const trainerPromise = firstValueFrom(
      store.dispatch(
        new GetClients({
          page: 1,
          pageSize: 10,
          role: EClientRole.TRAINER,
        }),
      ),
    );

    const trainerReq = httpMock.expectOne((req) => req.url === `${environment.api}/clients`);
    expect(trainerReq.request.params.get("role")).toBe(EClientRole.TRAINER);
    trainerReq.flush({ data: { data: [], total: 0 } });
    await trainerPromise;

    const defaultPromise = firstValueFrom(
      store.dispatch(
        new GetClients({
          page: 1,
          pageSize: 10,
        }),
      ),
    );
    const defaultReq = httpMock.expectOne((req) => req.url === `${environment.api}/clients`);
    expect(defaultReq.request.params.get("role")).toBe(EClientRole.CLIENT);
    defaultReq.flush({ data: { data: [], total: 0 } });
    await defaultPromise;
  });

  it("forces role=User even if a Trainer dispatches GetClients with role=Trainer", async () => {
    setActor(trainerToken);

    const reqPromise = firstValueFrom(
      store.dispatch(
        new GetClients({
          page: 1,
          pageSize: 10,
          role: EClientRole.TRAINER,
        }),
      ),
    );

    const req = httpMock.expectOne((r) => r.url === `${environment.api}/clients`);
    expect(req.request.params.get("role")).toBe(EClientRole.CLIENT);
    req.flush({ data: { data: [], total: 0 } });
    await reqPromise;
  });

  it("omits role from PATCH /clients/:id when role is not passed and includes role when provided", async () => {
    setActor(adminToken);

    const withoutRolePromise = firstValueFrom(
      store.dispatch(new UpdateClient("user-1", { name: "Juan" } as any)),
    );
    const reqWithoutRole = httpMock.expectOne(`${environment.api}/clients/user-1`);
    expect(reqWithoutRole.request.method).toBe("PATCH");
    expect(reqWithoutRole.request.body).toEqual({ userInfo: { name: "Juan" } });
    expect("role" in reqWithoutRole.request.body).toBeFalse();
    reqWithoutRole.flush({ data: { _id: "user-1", role: EClientRole.CLIENT, name: "Juan" } });
    await withoutRolePromise;

    const withRolePromise = firstValueFrom(
      store.dispatch(new UpdateClient("user-1", { name: "Juan" }, EClientRole.TRAINER)),
    );
    const reqWithRole = httpMock.expectOne(`${environment.api}/clients/user-1`);
    expect(reqWithRole.request.method).toBe("PATCH");
    expect(reqWithRole.request.body).toEqual({
      userInfo: { name: "Juan" },
      role: EClientRole.TRAINER,
    });
    reqWithRole.flush({ data: { _id: "user-1", role: EClientRole.TRAINER, name: "Juan" } });
    await withRolePromise;
  });
});
