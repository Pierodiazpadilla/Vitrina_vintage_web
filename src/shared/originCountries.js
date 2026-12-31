// Procedencia del producto (products.origin_country): código ISO 3166-1 alfa-2. No es Edición (?orig=licenciado) ni la
// lista de destinos de envío (countries.js, sin Perú).
// Nombres escritos aquí, no con Intl.DisplayNames: cada navegador trae los suyos y algunos no los traen.
// Sin banderas: Windows no dibuja esos emojis y muestra letras sueltas ("PE").

/** Los que más se usan: van primero en el selector, en este orden. */
export const FREQUENT_ORIGINS = ['PE', 'JP', 'US', 'IT', 'BR', 'AR', 'CL', 'MX', 'ES', 'CN']

// código|español|inglés
const NAMES = `
AF|Afganistán|Afghanistan
AL|Albania|Albania
DE|Alemania|Germany
AD|Andorra|Andorra
AO|Angola|Angola
AI|Anguila|Anguilla
AQ|Antártida|Antarctica
AG|Antigua y Barbuda|Antigua & Barbuda
SA|Arabia Saudí|Saudi Arabia
DZ|Argelia|Algeria
AR|Argentina|Argentina
AM|Armenia|Armenia
AW|Aruba|Aruba
AU|Australia|Australia
AT|Austria|Austria
AZ|Azerbaiyán|Azerbaijan
BS|Bahamas|Bahamas
BD|Bangladés|Bangladesh
BB|Barbados|Barbados
BH|Baréin|Bahrain
BE|Bélgica|Belgium
BZ|Belice|Belize
BJ|Benín|Benin
BM|Bermudas|Bermuda
BY|Bielorrusia|Belarus
BO|Bolivia|Bolivia
BA|Bosnia y Herzegovina|Bosnia & Herzegovina
BW|Botsuana|Botswana
BR|Brasil|Brazil
BN|Brunéi|Brunei
BG|Bulgaria|Bulgaria
BF|Burkina Faso|Burkina Faso
BI|Burundi|Burundi
BT|Bután|Bhutan
CV|Cabo Verde|Cape Verde
KH|Camboya|Cambodia
CM|Camerún|Cameroon
CA|Canadá|Canada
BQ|Caribe neerlandés|Caribbean Netherlands
QA|Catar|Qatar
TD|Chad|Chad
CZ|Chequia|Czechia
CL|Chile|Chile
CN|China|China
CY|Chipre|Cyprus
VA|Ciudad del Vaticano|Vatican City
CO|Colombia|Colombia
KM|Comoras|Comoros
KP|Corea del Norte|North Korea
KR|Corea del Sur|South Korea
CI|Costa de Marfil|Côte d’Ivoire
CR|Costa Rica|Costa Rica
HR|Croacia|Croatia
CU|Cuba|Cuba
CW|Curazao|Curaçao
DK|Dinamarca|Denmark
DM|Dominica|Dominica
EC|Ecuador|Ecuador
EG|Egipto|Egypt
SV|El Salvador|El Salvador
AE|Emiratos Árabes Unidos|United Arab Emirates
ER|Eritrea|Eritrea
SK|Eslovaquia|Slovakia
SI|Eslovenia|Slovenia
ES|España|Spain
US|Estados Unidos|United States
EE|Estonia|Estonia
SZ|Esuatini|Eswatini
ET|Etiopía|Ethiopia
PH|Filipinas|Philippines
FI|Finlandia|Finland
FJ|Fiyi|Fiji
FR|Francia|France
GA|Gabón|Gabon
GM|Gambia|Gambia
GE|Georgia|Georgia
GH|Ghana|Ghana
GI|Gibraltar|Gibraltar
GD|Granada|Grenada
GR|Grecia|Greece
GL|Groenlandia|Greenland
GP|Guadalupe|Guadeloupe
GU|Guam|Guam
GT|Guatemala|Guatemala
GF|Guayana Francesa|French Guiana
GG|Guernesey|Guernsey
GN|Guinea|Guinea
GQ|Guinea Ecuatorial|Equatorial Guinea
GW|Guinea-Bisáu|Guinea-Bissau
GY|Guyana|Guyana
HT|Haití|Haiti
HN|Honduras|Honduras
HK|Hong Kong|Hong Kong
HU|Hungría|Hungary
IN|India|India
ID|Indonesia|Indonesia
IQ|Irak|Iraq
IR|Irán|Iran
IE|Irlanda|Ireland
BV|Isla Bouvet|Bouvet Island
IM|Isla de Man|Isle of Man
CX|Isla de Navidad|Christmas Island
NF|Isla Norfolk|Norfolk Island
IS|Islandia|Iceland
AX|Islas Aland|Åland Islands
KY|Islas Caimán|Cayman Islands
CC|Islas Cocos|Cocos (Keeling) Islands
CK|Islas Cook|Cook Islands
FO|Islas Feroe|Faroe Islands
GS|Islas Georgia del Sur y Sandwich del Sur|South Georgia & South Sandwich Islands
HM|Islas Heard y McDonald|Heard & McDonald Islands
FK|Islas Malvinas|Falkland Islands
MP|Islas Marianas del Norte|Northern Mariana Islands
MH|Islas Marshall|Marshall Islands
UM|Islas menores alejadas de EE. UU.|U.S. Outlying Islands
PN|Islas Pitcairn|Pitcairn Islands
SB|Islas Salomón|Solomon Islands
TC|Islas Turcas y Caicos|Turks & Caicos Islands
VG|Islas Vírgenes Británicas|British Virgin Islands
VI|Islas Vírgenes de EE. UU.|U.S. Virgin Islands
IL|Israel|Israel
IT|Italia|Italy
JM|Jamaica|Jamaica
JP|Japón|Japan
JE|Jersey|Jersey
JO|Jordania|Jordan
KZ|Kazajistán|Kazakhstan
KE|Kenia|Kenya
KG|Kirguistán|Kyrgyzstan
KI|Kiribati|Kiribati
KW|Kuwait|Kuwait
LA|Laos|Laos
LS|Lesoto|Lesotho
LV|Letonia|Latvia
LB|Líbano|Lebanon
LR|Liberia|Liberia
LY|Libia|Libya
LI|Liechtenstein|Liechtenstein
LT|Lituania|Lithuania
LU|Luxemburgo|Luxembourg
MO|Macao|Macao
MK|Macedonia del Norte|North Macedonia
MG|Madagascar|Madagascar
MY|Malasia|Malaysia
MW|Malaui|Malawi
MV|Maldivas|Maldives
ML|Mali|Mali
MT|Malta|Malta
MA|Marruecos|Morocco
MQ|Martinica|Martinique
MU|Mauricio|Mauritius
MR|Mauritania|Mauritania
YT|Mayotte|Mayotte
MX|México|Mexico
FM|Micronesia|Micronesia
MD|Moldavia|Moldova
MC|Mónaco|Monaco
MN|Mongolia|Mongolia
ME|Montenegro|Montenegro
MS|Montserrat|Montserrat
MZ|Mozambique|Mozambique
MM|Myanmar (Birmania)|Myanmar
NA|Namibia|Namibia
NR|Nauru|Nauru
NP|Nepal|Nepal
NI|Nicaragua|Nicaragua
NE|Níger|Niger
NG|Nigeria|Nigeria
NU|Niue|Niue
NO|Noruega|Norway
NC|Nueva Caledonia|New Caledonia
NZ|Nueva Zelanda|New Zealand
OM|Omán|Oman
NL|Países Bajos|Netherlands
PK|Pakistán|Pakistan
PW|Palaos|Palau
PS|Palestina|Palestine
PA|Panamá|Panama
PG|Papúa Nueva Guinea|Papua New Guinea
PY|Paraguay|Paraguay
PE|Perú|Peru
PF|Polinesia Francesa|French Polynesia
PL|Polonia|Poland
PT|Portugal|Portugal
PR|Puerto Rico|Puerto Rico
GB|Reino Unido|United Kingdom
CF|República Centroafricana|Central African Republic
CG|República del Congo|Republic of the Congo
CD|República Democrática del Congo|Democratic Republic of the Congo
DO|República Dominicana|Dominican Republic
RE|Reunión|Réunion
RW|Ruanda|Rwanda
RO|Rumanía|Romania
RU|Rusia|Russia
EH|Sáhara Occidental|Western Sahara
WS|Samoa|Samoa
AS|Samoa Americana|American Samoa
BL|San Bartolomé|St. Barthélemy
KN|San Cristóbal y Nieves|St. Kitts & Nevis
SM|San Marino|San Marino
MF|San Martín|St. Martin
PM|San Pedro y Miquelón|St. Pierre & Miquelon
VC|San Vicente y las Granadinas|St. Vincent & Grenadines
SH|Santa Elena|St. Helena
LC|Santa Lucía|St. Lucia
ST|Santo Tomé y Príncipe|São Tomé & Príncipe
SN|Senegal|Senegal
RS|Serbia|Serbia
SC|Seychelles|Seychelles
SL|Sierra Leona|Sierra Leone
SG|Singapur|Singapore
SX|Sint Maarten|Sint Maarten
SY|Siria|Syria
SO|Somalia|Somalia
LK|Sri Lanka|Sri Lanka
ZA|Sudáfrica|South Africa
SD|Sudán|Sudan
SS|Sudán del Sur|South Sudan
SE|Suecia|Sweden
CH|Suiza|Switzerland
SR|Surinam|Suriname
SJ|Svalbard y Jan Mayen|Svalbard & Jan Mayen
TH|Tailandia|Thailand
TW|Taiwán|Taiwan
TZ|Tanzania|Tanzania
TJ|Tayikistán|Tajikistan
IO|Territorio Británico del Océano Índico|British Indian Ocean Territory
TF|Territorios Australes Franceses|French Southern Territories
TL|Timor-Leste|Timor-Leste
TG|Togo|Togo
TK|Tokelau|Tokelau
TO|Tonga|Tonga
TT|Trinidad y Tobago|Trinidad & Tobago
TN|Túnez|Tunisia
TM|Turkmenistán|Turkmenistan
TR|Turquía|Türkiye
TV|Tuvalu|Tuvalu
UA|Ucrania|Ukraine
UG|Uganda|Uganda
UY|Uruguay|Uruguay
UZ|Uzbekistán|Uzbekistan
VU|Vanuatu|Vanuatu
VE|Venezuela|Venezuela
VN|Vietnam|Vietnam
WF|Wallis y Futuna|Wallis & Futuna
YE|Yemen|Yemen
DJ|Yibuti|Djibouti
ZM|Zambia|Zambia
ZW|Zimbabue|Zimbabwe
`

const BY_CODE = new Map(NAMES.trim().split('\n').map((line) => {
  const [code, es, en] = line.split('|')
  return [code, { es, en }]
}))

/** "pe" → "PE"; un código que no existe o vacío → null. */
export function originCode(value) {
  const code = String(value ?? '').trim().toUpperCase()
  return BY_CODE.has(code) ? code : null
}

/** Nombre del país en el idioma activo; '' sin país o con un código desconocido. */
export const originName = (value, lang = 'es') => BY_CODE.get(originCode(value))?.[lang === 'en' ? 'en' : 'es'] ?? ''

const lists = {}

/** Todos los países, en orden alfabético del idioma: [{ code, name }]. */
export function originCountries(lang = 'es') {
  const key = lang === 'en' ? 'en' : 'es'
  lists[key] ??= [...BY_CODE].map(([code, names]) => ({ code, name: names[key] })).sort((a, b) => a.name.localeCompare(b.name, key))
  return lists[key]
}
