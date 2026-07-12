// Máscaras de entrada para campos brasileiros (CPF, telefone, CEP).
// Uso: onChange={e => { e.target.value = maskCpf(e.target.value) }}

export function normalizarCpf(v: string): string {
  return (v || '').replace(/\D/g, '').slice(0, 11)
}

export function validarCpf(v: string): boolean {
  const cpf = normalizarCpf(v)
  if (cpf.length !== 11 || /^(\d)\1+$/.test(cpf)) return false

  function calcularDigito(base: string, pesos: number[]): number {
    const soma = base.split('').reduce((acc, digit, index) => acc + Number(digit) * pesos[index], 0)
    const resto = soma % 11
    return resto < 2 ? 0 : 11 - resto
  }

  const digito1 = calcularDigito(cpf.slice(0, 9), [10, 9, 8, 7, 6, 5, 4, 3, 2])
  const digito2 = calcularDigito(cpf.slice(0, 10), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2])

  return cpf.slice(9) === `${digito1}${digito2}`
}

export function maskCpf(v: string): string {
  return v
    .replace(/\D/g, '')
    .slice(0, 11)
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
}

export function maskTelefone(v: string): string {
  const d = v.replace(/\D/g, '').slice(0, 11)
  if (d.length <= 10) {
    return d
      .replace(/(\d{2})(\d)/, '($1) $2')
      .replace(/(\d{4})(\d)/, '$1-$2')
  }
  return d
    .replace(/(\d{2})(\d)/, '($1) $2')
    .replace(/(\d{5})(\d)/, '$1-$2')
}

export function maskCep(v: string): string {
  return v
    .replace(/\D/g, '')
    .slice(0, 8)
    .replace(/(\d{5})(\d)/, '$1-$2')
}

// CNPJ alfanumérico (Nota Técnica RFB — vigente desde 2026): as 12 primeiras
// posições podem ser letras ou dígitos, os 2 dígitos verificadores continuam
// numéricos. Por isso a máscara agrupa por posição em vez de usar \d.
export function maskCnpj(v: string): string {
  const s = v.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 14)
  const partes = [s.slice(0, 2), s.slice(2, 5), s.slice(5, 8), s.slice(8, 12), s.slice(12, 14)]
  let out = partes[0]
  if (partes[1]) out += '.' + partes[1]
  if (partes[2]) out += '.' + partes[2]
  if (partes[3]) out += '/' + partes[3]
  if (partes[4]) out += '-' + partes[4]
  return out
}

/**
 * Valida CNPJ numérico (formato antigo) ou alfanumérico (novo formato RFB).
 * Valor de cada caractere = charCodeAt(0) - 48 — para dígitos '0'-'9' isso dá
 * 0-9 (compatível com o cálculo tradicional); para letras 'A'-'Z' dá 17-42.
 */
export function validarCnpj(v: string): boolean {
  const s = v.toUpperCase().replace(/[^0-9A-Z]/g, '')
  if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(s)) return false
  if (/^(.)\1{13}$/.test(s)) return false

  const valor = (c: string) => c.charCodeAt(0) - 48

  function digitoVerificador(base: string, pesos: number[]): number {
    const soma = base.split('').reduce((acc, c, i) => acc + valor(c) * pesos[i], 0)
    const resto = soma % 11
    return resto < 2 ? 0 : 11 - resto
  }

  const dv1 = digitoVerificador(s.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  const dv2 = digitoVerificador(s.slice(0, 12) + String(dv1), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])

  return s.slice(12) === `${dv1}${dv2}`
}
