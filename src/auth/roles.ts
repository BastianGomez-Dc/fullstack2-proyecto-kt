// Roles de SyncPass: son los grupos de Cognito (claim `cognito:groups` del token).
// La interfaz los usa solo para mostrar u ocultar opciones; el backend vuelve a validar cada permiso.

export const ROLES = ["ADMINISTRADOR", "COORDINADOR", "VOLUNTARIO", "BENEFICIARIO"] as const;

export type Rol = (typeof ROLES)[number];

/** Gestionan cursos (crear, editar, desactivar) y envían notificaciones. */
export const ROLES_ADMINISTRACION: readonly Rol[] = ["ADMINISTRADOR"];

/** Crean y editan las sesiones de un curso (fecha, lugar y radio de asistencia). */
export const ROLES_GESTION_SESIONES: readonly Rol[] = ["ADMINISTRADOR", "COORDINADOR"];

/** true si el usuario pertenece a alguno de los roles indicados. */
export function tieneRol(usuario: { rol?: string } | null | undefined, roles: readonly string[]): boolean {
  return usuario?.rol !== undefined && roles.includes(usuario.rol);
}
