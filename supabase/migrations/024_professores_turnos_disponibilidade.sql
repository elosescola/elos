-- Turnos de disponibilidade para professores
ALTER TABLE perfis
  ADD COLUMN IF NOT EXISTS turnos_disponibilidade JSONB NOT NULL DEFAULT '[]';

ALTER TABLE convites
  ADD COLUMN IF NOT EXISTS turnos_disponibilidade JSONB NOT NULL DEFAULT '[]';
