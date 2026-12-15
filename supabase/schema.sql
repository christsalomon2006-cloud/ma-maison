create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 4 and 60),
  type text not null check (type in (
    'Appartement', 'Maison', 'Studio', 'Colocation', 'Magasin',
    'Terrain', 'Bureau', 'Chambre meublée'
  )),
  city text not null check (char_length(city) between 2 and 40),
  district text not null check (char_length(district) between 2 and 50),
  price integer not null check (price >= 1000),
  area integer not null check (area between 5 and 100000),
  rooms integer not null check (rooms between 0 and 30),
  phone text not null check (phone ~ '^[0-9]{10,15}$'),
  tags text[] not null default array['Annonce récente']::text[],
  created_at timestamptz not null default now()
);

create index if not exists listings_created_at_idx on public.listings (created_at desc);
create index if not exists listings_city_type_idx on public.listings (city, type);
alter table public.listings enable row level security;

drop policy if exists "Anyone can view listings" on public.listings;
create policy "Anyone can view listings"
  on public.listings for select
  using (true);

drop policy if exists "Users can publish their own listings" on public.listings;
create policy "Users can publish their own listings"
  on public.listings for insert to authenticated
  with check (owner_id = (select auth.uid()));

drop policy if exists "Owners can update their listings" on public.listings;
create policy "Owners can update their listings"
  on public.listings for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists "Owners can delete their listings" on public.listings;
create policy "Owners can delete their listings"
  on public.listings for delete to authenticated
  using (owner_id = (select auth.uid()));

create table if not exists public.visits (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  requester_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60),
  email text not null check (char_length(email) <= 254),
  visit_date date not null check (visit_date >= current_date),
  created_at timestamptz not null default now()
);

create index if not exists visits_listing_id_idx on public.visits (listing_id, created_at desc);
alter table public.visits enable row level security;

drop policy if exists "Requesters and listing owners can view visits" on public.visits;
create policy "Requesters and listing owners can view visits"
  on public.visits for select to authenticated
  using (
    requester_id = (select auth.uid())
    or exists (
      select 1 from public.listings
      where listings.id = visits.listing_id
        and listings.owner_id = (select auth.uid())
    )
  );

drop policy if exists "Signed-in users can request visits" on public.visits;
create policy "Signed-in users can request visits"
  on public.visits for insert to authenticated
  with check (
    requester_id = (select auth.uid())
    and exists (
      select 1 from public.listings
      where listings.id = visits.listing_id
    )
  );
