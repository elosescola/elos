'use client'

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="btn-primary print:hidden">
      <i className="ti ti-printer" aria-hidden="true" />
      Imprimir
    </button>
  )
}
