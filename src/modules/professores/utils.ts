export function normalizarTurnosDisponibilidade(turnos?: string[] | null): string[] {
  if (!Array.isArray(turnos)) return []
  return turnos.filter((turno): turno is string => Boolean(turno))
}

export function normalizarSegmentosAtuacao(segmentos?: string[] | null): string[] {
  if (!Array.isArray(segmentos)) return []
  return segmentos.filter((segmento): segmento is string => Boolean(segmento))
}
