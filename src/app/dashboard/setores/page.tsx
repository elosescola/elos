import { PageHeader } from '@/components/layout/page-header'
import { listarSetores } from '@/modules/setores/actions'
import { SetoresClient } from './SetoresClient'

export default async function SetoresPage() {
  const setores = await listarSetores()

  if (setores.length === 0) {
    return (
      <div>
        <PageHeader
          title="Setores"
          subtitle="Grupos permanentes de atendimento — pessoas mudam, o setor e seu histórico permanecem"
        />
        <div className="page-body">
          <div className="card text-center py-10 text-gray-400 text-sm">
            Nenhum setor encontrado. Verifique se a migration 004 foi aplicada e crie a escola pelo onboarding.
          </div>
        </div>
      </div>
    )
  }

  return <SetoresClient setores={setores as any} />
}
