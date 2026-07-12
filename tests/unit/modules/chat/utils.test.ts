import { describe, it, expect } from 'vitest'
import { previewMsg, formatHora, CAT_COR, CAT_LABEL, iconeArquivo, formatarTamanho } from '@/modules/chat/utils'

describe('previewMsg', () => {
  it('retorna "Nenhuma mensagem" para null', () => {
    expect(previewMsg(null)).toBe('Nenhuma mensagem')
  })

  it('retorna o conteúdo para tipo texto', () => {
    expect(previewMsg({ tipo: 'texto', conteudo: 'Olá turma!' })).toBe('Olá turma!')
  })

  it('retorna "..." para texto sem conteúdo', () => {
    expect(previewMsg({ tipo: 'texto' })).toBe('...')
  })

  it('retorna label fixo para atividade', () => {
    expect(previewMsg({ tipo: 'atividade', conteudo: 'ignorado' })).toBe('📋 Atividade')
  })

  it('retorna label fixo para comunicado', () => {
    expect(previewMsg({ tipo: 'comunicado' })).toBe('📢 Comunicado')
  })

  it('retorna label fixo para arquivo', () => {
    expect(previewMsg({ tipo: 'arquivo' })).toBe('📎 Arquivo')
  })

  it('retorna label fixo para sistema', () => {
    expect(previewMsg({ tipo: 'sistema' })).toBe('Mensagem do sistema')
  })

  it('retorna label fixo para cardapio', () => {
    expect(previewMsg({ tipo: 'cardapio' })).toBe('🍽 Cardápio')
  })

  it('retorna conteúdo para tipo desconhecido com conteúdo', () => {
    expect(previewMsg({ tipo: 'outro', conteudo: 'Texto livre' })).toBe('Texto livre')
  })

  it('retorna "..." para tipo desconhecido sem conteúdo', () => {
    expect(previewMsg({ tipo: 'outro' })).toBe('...')
  })
})

describe('CAT_COR', () => {
  it('define cor coral para prova', () => {
    expect(CAT_COR.prova).toBe('#F0997B')
  })

  it('define cor azul para tarefa', () => {
    expect(CAT_COR.tarefa).toBe('#85B7EB')
  })

  it('define cor verde para trabalho', () => {
    expect(CAT_COR.trabalho).toBe('#1D9E75')
  })

  it('cobre todas as categorias definidas em CategoriaAtividade', () => {
    const categorias = ['prova', 'tarefa', 'trabalho', 'material']
    categorias.forEach(cat => expect(CAT_COR).toHaveProperty(cat))
  })
})

describe('CAT_LABEL', () => {
  it('retorna label legível para cada categoria', () => {
    expect(CAT_LABEL.prova).toBe('Prova')
    expect(CAT_LABEL.tarefa).toBe('Tarefa')
    expect(CAT_LABEL.trabalho).toBe('Trabalho')
    expect(CAT_LABEL.material).toBe('Material')
  })
})

describe('iconeArquivo', () => {
  it('retorna ícone de foto para MIME image/*', () => {
    expect(iconeArquivo('image/jpeg')).toBe('ti-photo')
    expect(iconeArquivo('image/png')).toBe('ti-photo')
  })

  it('retorna ícone de foto pela extensão quando MIME ausente', () => {
    expect(iconeArquivo(undefined, 'foto.jpg')).toBe('ti-photo')
    expect(iconeArquivo(undefined, 'foto.webp')).toBe('ti-photo')
  })

  it('retorna ícone de PDF', () => {
    expect(iconeArquivo('application/pdf')).toBe('ti-file-type-pdf')
    expect(iconeArquivo(undefined, 'relatorio.pdf')).toBe('ti-file-type-pdf')
  })

  it('retorna ícone de Word', () => {
    expect(iconeArquivo('application/msword')).toBe('ti-file-type-doc')
    expect(iconeArquivo(undefined, 'declaracao.docx')).toBe('ti-file-type-doc')
  })

  it('retorna ícone de Excel', () => {
    expect(iconeArquivo('application/vnd.ms-excel')).toBe('ti-file-type-xls')
    expect(iconeArquivo(undefined, 'notas.xlsx')).toBe('ti-file-type-xls')
  })

  it('retorna ícone de vídeo', () => {
    expect(iconeArquivo('video/mp4')).toBe('ti-video')
    expect(iconeArquivo(undefined, 'aula.mp4')).toBe('ti-video')
  })

  it('retorna clipe para tipo desconhecido', () => {
    expect(iconeArquivo()).toBe('ti-paperclip')
    expect(iconeArquivo('application/zip', 'arquivo.zip')).toBe('ti-paperclip')
  })
})

describe('formatarTamanho', () => {
  it('retorna string vazia para tamanho indefinido', () => {
    expect(formatarTamanho(undefined)).toBe('')
    expect(formatarTamanho(0)).toBe('')
  })

  it('formata KB corretamente para valores abaixo de 1 MB', () => {
    expect(formatarTamanho(512)).toBe('1 KB')       // 512 / 1024 ≈ 0.5 → "1 KB"
    expect(formatarTamanho(51200)).toBe('50 KB')
    expect(formatarTamanho(1023 * 1024)).toBe('1023 KB')
  })

  it('formata MB corretamente para valores acima de 1 MB', () => {
    expect(formatarTamanho(1024 * 1024)).toBe('1.0 MB')
    expect(formatarTamanho(5 * 1024 * 1024)).toBe('5.0 MB')
    expect(formatarTamanho(10.5 * 1024 * 1024)).toBe('10.5 MB')
  })
})

describe('formatHora', () => {
  it('retorna HH:MM para data de hoje', () => {
    const agora = new Date().toISOString()
    const resultado = formatHora(agora)
    // Formato HH:MM — dois dígitos separados por ":"
    expect(resultado).toMatch(/^\d{2}:\d{2}$/)
  })

  it('retorna DD/MM para data de ontem', () => {
    const ontem = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    const resultado = formatHora(ontem)
    // Formato DD/MM — dois grupos de dígitos separados por "/"
    expect(resultado).toMatch(/^\d{2}\/\d{2}$/)
  })
})
