import { adminOnlyGuard } from "@core/guards/admin-only.guard";
import { routes } from "./app.routes";

describe("routes by role", () => {
  const children = routes.flatMap((route) => route.children ?? []);
  const guards = (path: string) => children.find((route) => route.path === path)?.canActivate;

  it("keeps payments, settings and the legacy notification pages for Admin only", () => {
    for (const path of [
      "pagos",
      "configuracion",
      "notificaciones/sueltas",
      "notificaciones/envio-masivo",
    ]) {
      expect(guards(path)).withContext(path).toEqual([adminOnlyGuard]);
    }
  });

  it("opens notification campaigns to Trainers", () => {
    for (const path of ["notificaciones", "notificaciones/nueva", "notificaciones/:id"]) {
      expect(children.some((route) => route.path === path)).withContext(path).toBeTrue();
      expect(guards(path)).withContext(path).toBeUndefined();
    }
  });
});
