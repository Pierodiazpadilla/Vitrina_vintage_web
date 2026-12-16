-- Tarifario oficial DHL Express Perú — DHL Emprende (diciembre 2026).
-- El envío ya no es un precio plano por país: depende del PESO total del paquete (tramos de 0.5 kg hasta 25 kg)
-- y de la ZONA del destino (1 Américas y Caribe, 2 Europa e Israel, 3 Asia Pacífico, 4 Resto del mundo).
-- Total = tarifa base USD × (1 + Fuel %) × (1 + IGV %), convertido a soles con store_settings.usd_exchange_rate.
-- Fórmula en src/shared/orderTotals.js (calculateDhlShipping): la usan el carrito, WhatsApp e izipay-create-payment.

-- ───────────── dhl_zone_rates: 50 tramos de peso × 4 zonas (USD) ─────────────
create table if not exists public.dhl_zone_rates (
  weight_kg numeric(4,1) primary key check (weight_kg >= 0.5 and weight_kg <= 25.0),
  zone_1_usd numeric(10,2) not null check (zone_1_usd >= 0),
  zone_2_usd numeric(10,2) not null check (zone_2_usd >= 0),
  zone_3_usd numeric(10,2) not null check (zone_3_usd >= 0),
  zone_4_usd numeric(10,2) not null check (zone_4_usd >= 0),
  updated_at timestamptz default now(),
  constraint dhl_zone_rates_half_kg check (weight_kg * 2 = trunc(weight_kg * 2))
);

drop trigger if exists dhl_zone_rates_set_updated_at on public.dhl_zone_rates;
create trigger dhl_zone_rates_set_updated_at
  before update on public.dhl_zone_rates
  for each row execute function public.set_updated_at();

alter table public.dhl_zone_rates enable row level security;

revoke all on public.dhl_zone_rates from anon, authenticated;
grant select on public.dhl_zone_rates to anon, authenticated;
grant insert, update, delete on public.dhl_zone_rates to authenticated;

drop policy if exists "dhl_zone_rates_public_read" on public.dhl_zone_rates;
create policy "dhl_zone_rates_public_read" on public.dhl_zone_rates
  for select to anon, authenticated
  using (true);

drop policy if exists "dhl_zone_rates_admin_insert" on public.dhl_zone_rates;
create policy "dhl_zone_rates_admin_insert" on public.dhl_zone_rates
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "dhl_zone_rates_admin_update" on public.dhl_zone_rates;
create policy "dhl_zone_rates_admin_update" on public.dhl_zone_rates
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "dhl_zone_rates_admin_delete" on public.dhl_zone_rates;
create policy "dhl_zone_rates_admin_delete" on public.dhl_zone_rates
  for delete to authenticated
  using (public.is_admin());

insert into public.dhl_zone_rates (weight_kg, zone_1_usd, zone_2_usd, zone_3_usd, zone_4_usd) values
  (0.5, 49.63, 58.20, 67.01, 76.60),
  (1.0, 49.88, 58.20, 67.01, 77.37),
  (1.5, 50.14, 58.20, 67.01, 78.13),
  (2.0, 50.39, 58.20, 67.01, 78.91),
  (2.5, 54.16, 61.73, 70.53, 83.20),
  (3.0, 54.42, 61.73, 70.53, 83.97),
  (3.5, 54.67, 61.73, 70.53, 84.73),
  (4.0, 58.46, 65.25, 74.06, 89.03),
  (4.5, 58.71, 65.25, 74.06, 89.79),
  (5.0, 58.95, 65.25, 74.06, 90.57),
  (5.5, 64.51, 70.53, 79.36, 96.61),
  (6.0, 70.06, 75.82, 84.65, 102.66),
  (6.5, 75.61, 81.10, 89.95, 108.71),
  (7.0, 81.16, 86.38, 95.25, 114.76),
  (7.5, 86.72, 91.66, 100.55, 120.81),
  (8.0, 92.26, 96.94, 105.85, 126.86),
  (8.5, 97.82, 102.22, 111.14, 132.91),
  (9.0, 103.37, 107.51, 116.44, 138.96),
  (9.5, 108.93, 112.78, 121.74, 145.00),
  (10.0, 114.47, 118.07, 127.04, 151.05),
  (10.5, 120.03, 123.35, 132.34, 157.11),
  (11.0, 125.58, 128.63, 137.65, 163.16),
  (11.5, 131.13, 133.91, 142.95, 169.21),
  (12.0, 136.68, 139.19, 148.24, 175.25),
  (12.5, 142.23, 144.48, 153.54, 181.30),
  (13.0, 147.78, 149.75, 158.84, 187.35),
  (13.5, 153.33, 155.04, 164.14, 193.40),
  (14.0, 158.89, 160.31, 169.44, 199.46),
  (14.5, 164.43, 165.60, 174.73, 205.50),
  (15.0, 169.99, 170.89, 180.03, 211.55),
  (15.5, 175.54, 176.16, 185.33, 217.60),
  (16.0, 181.09, 181.45, 190.63, 223.65),
  (16.5, 186.64, 186.72, 195.93, 229.69),
  (17.0, 192.20, 192.01, 201.23, 235.75),
  (17.5, 197.74, 197.30, 206.52, 241.80),
  (18.0, 203.30, 202.57, 211.82, 247.85),
  (18.5, 208.85, 207.86, 217.12, 253.89),
  (19.0, 214.41, 213.13, 222.42, 259.94),
  (19.5, 219.95, 218.42, 227.72, 265.99),
  (20.0, 225.51, 223.70, 233.01, 272.04),
  (20.5, 231.06, 228.98, 238.31, 278.10),
  (21.0, 236.60, 234.27, 243.61, 284.14),
  (21.5, 242.16, 239.54, 248.91, 290.19),
  (22.0, 247.71, 244.83, 254.21, 296.24),
  (22.5, 253.26, 250.10, 259.51, 302.29),
  (23.0, 258.81, 255.39, 264.80, 308.33),
  (23.5, 264.37, 260.67, 270.10, 314.39),
  (24.0, 269.91, 265.95, 275.40, 320.44),
  (24.5, 275.47, 271.23, 280.70, 326.49),
  (25.0, 281.02, 276.51, 286.00, 332.54)
on conflict (weight_kg) do update set
  zone_1_usd = excluded.zone_1_usd,
  zone_2_usd = excluded.zone_2_usd,
  zone_3_usd = excluded.zone_3_usd,
  zone_4_usd = excluded.zone_4_usd;

-- ───────────── dhl_shipping_rates: países con su zona DHL (1–4) ─────────────
-- La zona pasa de texto libre ("Sudamérica") a la zona oficial; price_pen (precio plano anterior) queda
-- opcional por compatibilidad y ya no se usa para cobrar.
do $$
begin
  if (select data_type from information_schema.columns
      where table_schema = 'public' and table_name = 'dhl_shipping_rates' and column_name = 'zone') <> 'integer' then
    alter table public.dhl_shipping_rates drop constraint if exists dhl_shipping_rates_zone_check;
    alter table public.dhl_shipping_rates alter column zone type integer using null;
  end if;
end $$;

alter table public.dhl_shipping_rates drop constraint if exists dhl_shipping_rates_zone_check;
alter table public.dhl_shipping_rates add constraint dhl_shipping_rates_zone_check check (zone in (1, 2, 3, 4));
alter table public.dhl_shipping_rates alter column price_pen drop not null;
alter table public.dhl_shipping_rates alter column price_pen set default 0;

insert into public.dhl_shipping_rates (country_code, country_name_es, country_name_en, zone, is_active) values
  ('AI', 'Anguila', 'Anguilla', 1, true),
  ('AG', 'Antigua', 'Antigua', 1, true),
  ('AR', 'Argentina', 'Argentina', 1, true),
  ('AW', 'Aruba', 'Aruba', 1, true),
  ('BS', 'Bahamas', 'Bahamas', 1, true),
  ('BB', 'Barbados', 'Barbados', 1, true),
  ('BZ', 'Belice', 'Belize', 1, true),
  ('BM', 'Bermuda', 'Bermuda', 1, true),
  ('BO', 'Bolivia', 'Bolivia', 1, true),
  ('XB', 'Bonaire', 'Bonaire', 1, true),
  ('BR', 'Brasil', 'Brazil', 1, true),
  ('CA', 'Canadá', 'Canada', 1, true),
  ('CL', 'Chile', 'Chile', 1, true),
  ('CO', 'Colombia', 'Colombia', 1, true),
  ('CR', 'Costa Rica', 'Costa Rica', 1, true),
  ('CU', 'Cuba', 'Cuba', 1, true),
  ('XC', 'Curazao', 'Curaçao', 1, true),
  ('DM', 'Dominica', 'Dominica', 1, true),
  ('EC', 'Ecuador', 'Ecuador', 1, true),
  ('SV', 'El Salvador', 'El Salvador', 1, true),
  ('US', 'Estados Unidos', 'United States', 1, true),
  ('GD', 'Granada', 'Grenada', 1, true),
  ('GP', 'Guadalupe', 'Guadeloupe', 1, true),
  ('GT', 'Guatemala', 'Guatemala', 1, true),
  ('GF', 'Guayana Francesa', 'French Guiana', 1, true),
  ('GY', 'Guyana', 'Guyana', 1, true),
  ('HT', 'Haití', 'Haiti', 1, true),
  ('HN', 'Honduras', 'Honduras', 1, true),
  ('FK', 'Islas Malvinas', 'Falkland Islands', 1, true),
  ('KY', 'Islas Caimán', 'Cayman Islands', 1, true),
  ('TC', 'Islas Turcas y Caicos', 'Turks and Caicos Islands', 1, true),
  ('VI', 'Islas Vírgenes (EE. UU.)', 'U.S. Virgin Islands', 1, true),
  ('VG', 'Islas Vírgenes Británicas', 'British Virgin Islands', 1, true),
  ('JM', 'Jamaica', 'Jamaica', 1, true),
  ('MQ', 'Martinica', 'Martinique', 1, true),
  ('MX', 'México', 'Mexico', 1, true),
  ('MS', 'Montserrat', 'Montserrat', 1, true),
  ('XN', 'Nevis', 'Nevis', 1, true),
  ('NI', 'Nicaragua', 'Nicaragua', 1, true),
  ('PA', 'Panamá', 'Panama', 1, true),
  ('PY', 'Paraguay', 'Paraguay', 1, true),
  ('PR', 'Puerto Rico', 'Puerto Rico', 1, true),
  ('DO', 'República Dominicana', 'Dominican Republic', 1, true),
  ('XY', 'San Bartolomé', 'Saint Barthélemy', 1, true),
  ('XE', 'San Eustaquio', 'Sint Eustatius', 1, true),
  ('VC', 'San Vicente', 'Saint Vincent', 1, true),
  ('LC', 'Santa Lucía', 'Saint Lucia', 1, true),
  ('KN', 'San Cristóbal (St. Kitts)', 'Saint Kitts', 1, true),
  ('XM', 'St. Maarten', 'Sint Maarten', 1, true),
  ('SR', 'Surinam', 'Suriname', 1, true),
  ('TT', 'Trinidad y Tobago', 'Trinidad and Tobago', 1, true),
  ('UY', 'Uruguay', 'Uruguay', 1, true),
  ('VE', 'Venezuela', 'Venezuela', 1, true),
  ('AL', 'Albania', 'Albania', 2, true),
  ('DE', 'Alemania', 'Germany', 2, true),
  ('AD', 'Andorra', 'Andorra', 2, true),
  ('AM', 'Armenia', 'Armenia', 2, true),
  ('AT', 'Austria', 'Austria', 2, true),
  ('BY', 'Bielorrusia', 'Belarus', 2, true),
  ('BA', 'Bosnia y Herzegovina', 'Bosnia and Herzegovina', 2, true),
  ('BG', 'Bulgaria', 'Bulgaria', 2, true),
  ('BE', 'Bélgica', 'Belgium', 2, true),
  ('CY', 'Chipre', 'Cyprus', 2, true),
  ('VA', 'Ciudad del Vaticano', 'Vatican City', 2, true),
  ('HR', 'Croacia', 'Croatia', 2, true),
  ('DK', 'Dinamarca', 'Denmark', 2, true),
  ('SK', 'Eslovaquia', 'Slovakia', 2, true),
  ('SI', 'Eslovenia', 'Slovenia', 2, true),
  ('ES', 'España', 'Spain', 2, true),
  ('EE', 'Estonia', 'Estonia', 2, true),
  ('FI', 'Finlandia', 'Finland', 2, true),
  ('FR', 'Francia', 'France', 2, true),
  ('GE', 'Georgia', 'Georgia', 2, true),
  ('GR', 'Grecia', 'Greece', 2, true),
  ('GL', 'Groenlandia', 'Greenland', 2, true),
  ('HU', 'Hungría', 'Hungary', 2, true),
  ('IE', 'Irlanda', 'Ireland', 2, true),
  ('IS', 'Islandia', 'Iceland', 2, true),
  ('IL', 'Israel', 'Israel', 2, true),
  ('IT', 'Italia', 'Italy', 2, true),
  ('KV', 'Kosovo', 'Kosovo', 2, true),
  ('LV', 'Letonia', 'Latvia', 2, true),
  ('LI', 'Liechtenstein', 'Liechtenstein', 2, true),
  ('LT', 'Lituania', 'Lithuania', 2, true),
  ('LU', 'Luxemburgo', 'Luxembourg', 2, true),
  ('MK', 'Macedonia del Norte', 'North Macedonia', 2, true),
  ('MT', 'Malta', 'Malta', 2, true),
  ('MD', 'Moldavia', 'Moldova', 2, true),
  ('ME', 'Montenegro', 'Montenegro', 2, true),
  ('MC', 'Mónaco', 'Monaco', 2, true),
  ('NO', 'Noruega', 'Norway', 2, true),
  ('NL', 'Países Bajos', 'Netherlands', 2, true),
  ('PL', 'Polonia', 'Poland', 2, true),
  ('PT', 'Portugal', 'Portugal', 2, true),
  ('GB', 'Reino Unido', 'United Kingdom', 2, true),
  ('CZ', 'República Checa', 'Czech Republic', 2, true),
  ('RO', 'Rumania', 'Romania', 2, true),
  ('RU', 'Rusia', 'Russia', 2, true),
  ('SM', 'San Marino', 'San Marino', 2, true),
  ('RS', 'Serbia', 'Serbia', 2, true),
  ('SE', 'Suecia', 'Sweden', 2, true),
  ('CH', 'Suiza', 'Switzerland', 2, true),
  ('TR', 'Turquía', 'Turkey', 2, true),
  ('UA', 'Ucrania', 'Ukraine', 2, true),
  ('BD', 'Bangladesh', 'Bangladesh', 3, true),
  ('KH', 'Camboya', 'Cambodia', 3, true),
  ('CN', 'China', 'China', 3, true),
  ('KP', 'Corea del Norte', 'North Korea', 3, true),
  ('KR', 'Corea del Sur', 'South Korea', 3, true),
  ('PH', 'Filipinas', 'Philippines', 3, true),
  ('HK', 'Hong Kong', 'Hong Kong', 3, true),
  ('IN', 'India', 'India', 3, true),
  ('ID', 'Indonesia', 'Indonesia', 3, true),
  ('JP', 'Japón', 'Japan', 3, true),
  ('LA', 'Laos', 'Laos', 3, true),
  ('SG', 'Singapur', 'Singapore', 3, true),
  ('LK', 'Sri Lanka', 'Sri Lanka', 3, true),
  ('TH', 'Tailandia', 'Thailand', 3, true),
  ('TW', 'Taiwán', 'Taiwan', 3, true),
  ('VN', 'Vietnam', 'Vietnam', 3, true),
  ('AF', 'Afganistán', 'Afghanistan', 4, true),
  ('AO', 'Angola', 'Angola', 4, true),
  ('SA', 'Arabia Saudita', 'Saudi Arabia', 4, true),
  ('DZ', 'Argelia', 'Algeria', 4, true),
  ('AU', 'Australia', 'Australia', 4, true),
  ('AZ', 'Azerbaiyán', 'Azerbaijan', 4, true),
  ('BH', 'Baréin', 'Bahrain', 4, true),
  ('BJ', 'Benín', 'Benin', 4, true),
  ('BW', 'Botsuana', 'Botswana', 4, true),
  ('BN', 'Brunéi', 'Brunei', 4, true),
  ('BF', 'Burkina Faso', 'Burkina Faso', 4, true),
  ('BI', 'Burundi', 'Burundi', 4, true),
  ('BT', 'Bután', 'Bhutan', 4, true),
  ('CV', 'Cabo Verde', 'Cape Verde', 4, true),
  ('CM', 'Camerún', 'Cameroon', 4, true),
  ('TD', 'Chad', 'Chad', 4, true),
  ('KM', 'Comoras', 'Comoros', 4, true),
  ('CD', 'Congo (Rep. Dem.)', 'Congo (Dem. Rep.)', 4, true),
  ('CG', 'Congo', 'Congo', 4, true),
  ('CI', 'Costa de Marfil', 'Ivory Coast', 4, true),
  ('EG', 'Egipto', 'Egypt', 4, true),
  ('AE', 'Emiratos Árabes Unidos', 'United Arab Emirates', 4, true),
  ('ER', 'Eritrea', 'Eritrea', 4, true),
  ('ET', 'Etiopía', 'Ethiopia', 4, true),
  ('FJ', 'Fiyi', 'Fiji', 4, true),
  ('GA', 'Gabón', 'Gabon', 4, true),
  ('GM', 'Gambia', 'Gambia', 4, true),
  ('GH', 'Ghana', 'Ghana', 4, true),
  ('GI', 'Gibraltar', 'Gibraltar', 4, true),
  ('GU', 'Guam', 'Guam', 4, true),
  ('GG', 'Guernsey', 'Guernsey', 4, true),
  ('GQ', 'Guinea Ecuatorial', 'Equatorial Guinea', 4, true),
  ('GW', 'Guinea-Bisáu', 'Guinea-Bissau', 4, true),
  ('IR', 'Irán', 'Iran', 4, true),
  ('IQ', 'Irak', 'Iraq', 4, true),
  ('RE', 'Isla de Reunión', 'Réunion', 4, true),
  ('IC', 'Islas Canarias', 'Canary Islands', 4, true),
  ('CK', 'Islas Cook', 'Cook Islands', 4, true),
  ('FO', 'Islas Feroe', 'Faroe Islands', 4, true),
  ('MH', 'Islas Marshall', 'Marshall Islands', 4, true),
  ('SB', 'Islas Salomón', 'Solomon Islands', 4, true),
  ('JE', 'Jersey', 'Jersey', 4, true),
  ('JO', 'Jordania', 'Jordan', 4, true),
  ('KZ', 'Kazajistán', 'Kazakhstan', 4, true),
  ('KE', 'Kenia', 'Kenya', 4, true),
  ('KG', 'Kirguistán', 'Kyrgyzstan', 4, true),
  ('KI', 'Kiribati', 'Kiribati', 4, true),
  ('KW', 'Kuwait', 'Kuwait', 4, true),
  ('LS', 'Lesoto', 'Lesotho', 4, true),
  ('LR', 'Liberia', 'Liberia', 4, true),
  ('LY', 'Libia', 'Libya', 4, true),
  ('LB', 'Líbano', 'Lebanon', 4, true),
  ('MO', 'Macao', 'Macau', 4, true),
  ('MG', 'Madagascar', 'Madagascar', 4, true),
  ('MY', 'Malasia', 'Malaysia', 4, true),
  ('MW', 'Malaui', 'Malawi', 4, true),
  ('MV', 'Maldivas', 'Maldives', 4, true),
  ('ML', 'Malí', 'Mali', 4, true),
  ('MA', 'Marruecos', 'Morocco', 4, true),
  ('MU', 'Mauricio', 'Mauritius', 4, true),
  ('MR', 'Mauritania', 'Mauritania', 4, true),
  ('YT', 'Mayotte', 'Mayotte', 4, true),
  ('FM', 'Micronesia', 'Micronesia', 4, true),
  ('MN', 'Mongolia', 'Mongolia', 4, true),
  ('MZ', 'Mozambique', 'Mozambique', 4, true),
  ('MM', 'Myanmar', 'Myanmar', 4, true),
  ('NA', 'Namibia', 'Namibia', 4, true),
  ('NP', 'Nepal', 'Nepal', 4, true),
  ('NE', 'Níger', 'Niger', 4, true),
  ('NG', 'Nigeria', 'Nigeria', 4, true),
  ('NU', 'Niue', 'Niue', 4, true),
  ('NC', 'Nueva Caledonia', 'New Caledonia', 4, true),
  ('NZ', 'Nueva Zelanda', 'New Zealand', 4, true),
  ('OM', 'Omán', 'Oman', 4, true),
  ('PK', 'Pakistán', 'Pakistan', 4, true),
  ('PW', 'Palaos', 'Palau', 4, true),
  ('PG', 'Papúa Nueva Guinea', 'Papua New Guinea', 4, true),
  ('QA', 'Catar', 'Qatar', 4, true),
  ('GN', 'Guinea', 'Guinea', 4, true),
  ('NR', 'Nauru', 'Nauru', 4, true),
  ('CF', 'República Centroafricana', 'Central African Republic', 4, true),
  ('RW', 'Ruanda', 'Rwanda', 4, true),
  ('MP', 'Saipán', 'Saipan', 4, true),
  ('WS', 'Samoa', 'Samoa', 4, true),
  ('AS', 'Samoa Americana', 'American Samoa', 4, true),
  ('SH', 'Santa Helena', 'Saint Helena', 4, true),
  ('ST', 'Santo Tomé y Príncipe', 'São Tomé and Príncipe', 4, true),
  ('SN', 'Senegal', 'Senegal', 4, true),
  ('SC', 'Seychelles', 'Seychelles', 4, true),
  ('SL', 'Sierra Leona', 'Sierra Leone', 4, true),
  ('SY', 'Siria', 'Syria', 4, true),
  ('SO', 'Somalia', 'Somalia', 4, true),
  ('XS', 'Somalilandia', 'Somaliland', 4, true),
  ('SZ', 'Suazilandia', 'Eswatini', 4, true),
  ('ZA', 'Sudáfrica', 'South Africa', 4, true),
  ('SD', 'Sudán', 'Sudan', 4, true),
  ('SS', 'Sudán del Sur', 'South Sudan', 4, true),
  ('PF', 'Tahití', 'Tahiti', 4, true),
  ('TZ', 'Tanzania', 'Tanzania', 4, true),
  ('TJ', 'Tayikistán', 'Tajikistan', 4, true),
  ('TL', 'Timor Oriental', 'East Timor', 4, true),
  ('TG', 'Togo', 'Togo', 4, true),
  ('TO', 'Tonga', 'Tonga', 4, true),
  ('TM', 'Turkmenistán', 'Turkmenistan', 4, true),
  ('TV', 'Tuvalu', 'Tuvalu', 4, true),
  ('TN', 'Túnez', 'Tunisia', 4, true),
  ('UG', 'Uganda', 'Uganda', 4, true),
  ('UZ', 'Uzbekistán', 'Uzbekistan', 4, true),
  ('VU', 'Vanuatu', 'Vanuatu', 4, true),
  ('YE', 'Yemen', 'Yemen', 4, true),
  ('DJ', 'Yibuti', 'Djibouti', 4, true),
  ('ZM', 'Zambia', 'Zambia', 4, true),
  ('ZW', 'Zimbabue', 'Zimbabwe', 4, true)
on conflict (country_code) do update set
  country_name_es = excluded.country_name_es,
  country_name_en = excluded.country_name_en,
  zone = excluded.zone,
  is_active = true;

-- ───────────── store_settings: parámetros editables del tarifario ─────────────
alter table public.store_settings add column if not exists dhl_fuel_surcharge_pct numeric(6,2) not null default 43.00;
alter table public.store_settings add column if not exists dhl_igv_pct numeric(6,2) not null default 18.00;
alter table public.store_settings add column if not exists dhl_default_item_weight_kg numeric(6,3) not null default 0.35;
alter table public.store_settings drop constraint if exists store_settings_dhl_params_check;
alter table public.store_settings add constraint store_settings_dhl_params_check check (
  dhl_fuel_surcharge_pct between 0 and 300
  and dhl_igv_pct between 0 and 100
  and dhl_default_item_weight_kg > 0 and dhl_default_item_weight_kg <= 25
);
