'use server'

// Ações da tela gerencial de usuários. Nenhuma regra vive aqui: cada função
// delega para a ação canônica da tela de cadastro correspondente (setores,
// professores, alunos) e apenas revalida esta rota, já que os módulos
// revalidam somente as suas próprias telas.

import { revalidatePath } from 'next/cache'
import {
  convidarMembroSetorForm,
  removerMembroSetorForm,
  ativarMembroSetorForm,
} from '@/modules/setores/actions'
import {
  convidarProfessorForm,
  desativarProfessorForm,
  ativarProfessorForm,
} from '@/modules/professores/actions'
import { convidarAluno, convidarResponsavel } from '@/modules/alunos/actions'

const revalidar = () => revalidatePath('/dashboard/usuarios')

// ── Membros de setor ──────────────────────────────────────────────────────────

export async function convidarMembroSetor(fd: FormData) {
  await convidarMembroSetorForm(fd)
  revalidar()
}

export async function desativarMembroSetor(fd: FormData) {
  await removerMembroSetorForm(fd)
  revalidar()
}

export async function ativarMembroSetor(fd: FormData) {
  await ativarMembroSetorForm(fd)
  revalidar()
}

// ── Professores ───────────────────────────────────────────────────────────────

export async function convidarProfessor(fd: FormData) {
  await convidarProfessorForm(fd)
  revalidar()
}

export async function desativarProfessor(fd: FormData) {
  await desativarProfessorForm(fd)
  revalidar()
}

export async function ativarProfessor(fd: FormData) {
  await ativarProfessorForm(fd)
  revalidar()
}

// ── Alunos e responsáveis ─────────────────────────────────────────────────────

export async function convidarAlunoForm(fd: FormData) {
  const alunoId = fd.get('aluno_id') as string
  if (!alunoId) return
  await convidarAluno(alunoId)
  revalidar()
}

export async function convidarResponsavelForm(fd: FormData) {
  const responsavelId = fd.get('responsavel_id') as string
  const alunoId       = fd.get('aluno_id') as string
  if (!responsavelId || !alunoId) return
  await convidarResponsavel(responsavelId, alunoId)
  revalidar()
}
