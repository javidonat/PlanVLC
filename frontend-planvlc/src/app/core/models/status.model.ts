// Estados del ciclo editorial. Plan y Session usan los mismos (backend: models/constants.js)
export type Status = 'draft' | 'published' | 'cancelled' | 'finished';

export const STATUSES: { value: Status; label: string }[] = [
  { value: 'draft', label: 'Borrador' },
  { value: 'published', label: 'Publicado' },
  { value: 'cancelled', label: 'Cancelado' },
  { value: 'finished', label: 'Finalizado' },
];

// Una sesión además puede estar "full" (completa): la pone el backend al venderse todo el aforo
export type SessionStatus = Status | 'full';

export const SESSION_STATUSES: { value: SessionStatus; label: string }[] = [...STATUSES, { value: 'full', label: 'Completa' }];

export function statusLabel(status: SessionStatus): string {
  return SESSION_STATUSES.find(s => s.value === status)?.label ?? status;
}

// Disponibilidad en los listados del panel (?state=active). null = todos
export type ListState = 'active' | 'inactive' | 'deleted';

export const LIST_STATES: { value: ListState; label: string }[] = [
  { value: 'active', label: 'Activos' },
  { value: 'inactive', label: 'Inactivos' },
  { value: 'deleted', label: 'Eliminados' },
];
