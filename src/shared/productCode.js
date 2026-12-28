// Código de producto: la misma regla que el trigger products_assign_code. Se genera de 8 dígitos y se puede cambiar
// por uno propio: mayúsculas, números y guiones sueltos ("DB-0126"), de 3 a 32 caracteres.
const PRODUCT_CODE_RE = /^[A-Z0-9]+(-[A-Z0-9]+)*$/

export const PRODUCT_CODE_ERROR = 'El código admite de 3 a 32 letras, números o guiones, sin espacios ni símbolos.'

export const cleanProductCode = (v) => String(v ?? '').trim().toUpperCase()
export function isProductCode(v) {
  const code = cleanProductCode(v)
  return code.length >= 3 && code.length <= 32 && PRODUCT_CODE_RE.test(code)
}
