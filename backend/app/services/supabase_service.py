"""
Request-scoped Supabase client.

Every request gets a NEW client created with:
  * the publishable key (public, cannot bypass security), and
  * the logged-in user's access token in the Authorization header.

Supabase's database (PostgREST) reads that token, so inside Postgres
`auth.uid()` equals the user's id and the Row Level Security policies only
let this user see their own rows.

Why a new client per request? A shared client would keep one user's token
and could leak it into another user's request. Creating a client is cheap.

We deliberately do NOT use the secret / service-role key here: that key
bypasses Row Level Security and is never needed for normal user actions.
"""

from fastapi import Depends
from supabase import Client, ClientOptions, create_client

from app.config import Settings, get_settings
from app.security.auth import CurrentUser, get_current_user


def create_user_client(user: CurrentUser, settings: Settings) -> Client:
    options = ClientOptions(
        headers={"Authorization": f"Bearer {user.access_token}"},
        auto_refresh_token=False,  # The browser handles refreshing.
        persist_session=False,  # Never store sessions on the server.
    )
    return create_client(settings.supabase_url, settings.supabase_publishable_key, options)


def get_user_db(
    user: CurrentUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> Client:
    """FastAPI dependency: a Supabase client acting as the current user."""
    return create_user_client(user, settings)
