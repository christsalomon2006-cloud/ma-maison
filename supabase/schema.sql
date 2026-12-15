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
  latitude double precision,
  longitude double precision,
  is_available boolean not null default true,
  tags text[] not null default array['Annonce récente']::text[],
  media jsonb not null default '[]'::jsonb check (jsonb_typeof(media) = 'array'),
  created_at timestamptz not null default now()
);

alter table public.listings
  add column if not exists media jsonb not null default '[]'::jsonb;
alter table public.listings
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;
alter table public.listings
  add column if not exists is_available boolean not null default true;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.listings'::regclass
      and conname = 'listings_media_array_check'
  ) then
    alter table public.listings
      add constraint listings_media_array_check
      check (jsonb_typeof(media) = 'array');
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.listings'::regclass
      and conname = 'listings_media_count_check'
  ) then
    alter table public.listings
      add constraint listings_media_count_check
      check (
        jsonb_array_length(media) <= 6
        and jsonb_array_length(jsonb_path_query_array(media, '$[*] ? (@.type == "image")')) <= 5
        and jsonb_array_length(jsonb_path_query_array(media, '$[*] ? (@.type == "video")')) <= 1
      );
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.listings'::regclass
      and conname = 'listings_coordinates_check'
  ) then
    alter table public.listings
      add constraint listings_coordinates_check
      check (
        (latitude is null and longitude is null)
        or (
          latitude is not null
          and longitude is not null
          and
          latitude between 4.2 and 10.8
          and longitude between -8.7 and -2.4
        )
      );
  end if;
end
$$;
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

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'listing-media',
  'listing-media',
  true,
  104857600,
  array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Anyone can view listing media" on storage.objects;
create policy "Anyone can view listing media"
  on storage.objects for select
  using (bucket_id = 'listing-media');

drop policy if exists "Users can upload their own listing media" on storage.objects;
create policy "Users can upload their own listing media"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'listing-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Owners can delete their own listing media" on storage.objects;
create policy "Owners can delete their own listing media"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'listing-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '' check (char_length(name) <= 40),
  phone text not null default '' check (char_length(phone) <= 30),
  avatar_url text,
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Profiles are publicly readable" on public.profiles;
create policy "Profiles are publicly readable"
  on public.profiles for select
  using (true);

drop policy if exists "Users can insert their profile" on public.profiles;
create policy "Users can insert their profile"
  on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));

drop policy if exists "Users can update their profile" on public.profiles;
create policy "Users can update their profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-photos',
  'profile-photos',
  true,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Profile photos are publicly readable" on storage.objects;
create policy "Profile photos are publicly readable"
  on storage.objects for select
  using (bucket_id = 'profile-photos');

drop policy if exists "Users can upload their own profile photo" on storage.objects;
create policy "Users can upload their own profile photo"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'profile-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users can replace their own profile photo" on storage.objects;
create policy "Users can replace their own profile photo"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'profile-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'profile-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users can delete their own profile photo" on storage.objects;
create policy "Users can delete their own profile photo"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'profile-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
