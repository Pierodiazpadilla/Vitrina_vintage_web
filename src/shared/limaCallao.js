// Destino "Lima y Callao": provincias y distritos oficiales (INEI). Los usan el checkout, la libreta de
// direcciones y la Edge Function izipay-create-payment.
export const LIMA_PROVINCES = ['Lima', 'Callao']

export const DISTRICTS = {
  Lima: [
    'Ancón', 'Ate', 'Barranco', 'Breña', 'Carabayllo', 'Chaclacayo', 'Chorrillos', 'Cieneguilla', 'Comas', 'El Agustino',
    'Independencia', 'Jesús María', 'La Molina', 'La Victoria', 'Lima', 'Lince', 'Los Olivos', 'Lurigancho', 'Lurín',
    'Magdalena del Mar', 'Miraflores', 'Pachacámac', 'Pucusana', 'Pueblo Libre', 'Puente Piedra', 'Punta Hermosa',
    'Punta Negra', 'Rímac', 'San Bartolo', 'San Borja', 'San Isidro', 'San Juan de Lurigancho', 'San Juan de Miraflores',
    'San Luis', 'San Martín de Porres', 'San Miguel', 'Santa Anita', 'Santa María del Mar', 'Santa Rosa',
    'Santiago de Surco', 'Surquillo', 'Villa El Salvador', 'Villa María del Triunfo',
  ],
  Callao: ['Bellavista', 'Callao', 'Carmen de la Legua Reynoso', 'La Perla', 'La Punta', 'Mi Perú', 'Ventanilla'],
}

/** Cómo los escribe la gente: sirve para buscar y para reconocer direcciones antiguas. */
const ALIASES = {
  Ate: ['ate vitarte', 'vitarte'],
  Lima: ['cercado de lima', 'lima cercado', 'cercado', 'centro de lima'],
  Lurigancho: ['chosica', 'lurigancho chosica'],
  'Magdalena del Mar': ['magdalena'],
  'San Juan de Lurigancho': ['sjl'],
  'San Juan de Miraflores': ['sjm'],
  'San Martín de Porres': ['smp'],
  'Santiago de Surco': ['surco'],
  'Villa El Salvador': ['ves'],
  'Villa María del Triunfo': ['vmt'],
  'Carmen de la Legua Reynoso': ['carmen de la legua'],
}

const fold = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim()
const namesOf = (district) => [fold(district), ...(ALIASES[district] ?? [])]

export const districtsFor = (province) => DISTRICTS[province] ?? []

/** Distrito oficial de esa provincia (sin importar tildes, mayúsculas ni alias), o null. */
export const findDistrict = (province, name) => {
  const q = fold(name)
  return (q && districtsFor(province).find((d) => namesOf(d).includes(q))) || null
}

/** Provincia a la que pertenece un distrito (ningún nombre se repite entre Lima y Callao), o null. */
export const provinceOfDistrict = (name) => LIMA_PROVINCES.find((p) => findDistrict(p, name)) ?? null

/** Busca mientras se escribe: primero los que empiezan con el texto, luego los que lo contienen. */
export function searchDistricts(province, query) {
  const q = fold(query)
  const all = districtsFor(province)
  if (!q) return all
  const starts = all.filter((d) => namesOf(d).some((n) => n.startsWith(q)))
  return [...starts, ...all.filter((d) => !starts.includes(d) && namesOf(d).some((n) => n.includes(q)))]
}
