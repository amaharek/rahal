#!/bin/sh
# Runs once, when the database is first created: a separate role and schema for sign-in.
set -eu
psql -v ON_ERROR_STOP=1 -v pw="$AUTH_DB_PASSWORD" -U postgres -d "$POSTGRES_DB" <<'SQL'
create role supabase_auth_admin login createrole noinherit password :'pw';
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth authorization supabase_auth_admin;
grant create on database rahal to supabase_auth_admin;
alter role supabase_auth_admin set search_path = auth;
SQL
