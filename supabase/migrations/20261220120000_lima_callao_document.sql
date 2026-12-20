-- Documento del comprador (opcional, se autocompleta en envíos al extranjero) y dirección desglosada en la libreta
-- ("Lima y Callao": provincia y distrito ya tenían columna; address guarda la calle). Idempotente.
-- Mismas reglas que src/shared/document.js y src/shared/checkoutRules.js.

-- ───────────── customer_profiles: tipo y número de documento ─────────────
alter table public.customer_profiles
  add column if not exists document_type text,
  add column if not exists document_type_other text,
  add column if not exists document_number text;

-- Completo o nada; el nombre del documento solo va con 'other'.
alter table public.customer_profiles drop constraint if exists customer_profiles_document_check;
alter table public.customer_profiles add constraint customer_profiles_document_check check (
  (document_type is null and document_type_other is null and document_number is null)
  or (
    document_type is not null
    and document_type in ('identity', 'passport', 'foreigner_card', 'other')
    and document_number is not null
    and document_number ~ '^[A-Z0-9]{4,20}$'
    and (document_type = 'other') = (document_type_other is not null)
    and (document_type_other is null or char_length(btrim(document_type_other)) between 1 and 60)
  )
);

-- La RLS ya limita cada cliente a su fila; anon sigue sin permisos.
grant update (document_type, document_type_other, document_number) on public.customer_profiles to authenticated;

-- ───────────── customer_addresses: número e interior aparte de la calle ─────────────
alter table public.customer_addresses
  add column if not exists address_number text check (char_length(address_number) <= 40),
  add column if not exists address_unit text check (char_length(address_unit) <= 60);
