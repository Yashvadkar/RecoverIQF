import { supabase } from "../lib/supabase";

let refreshInFlight: Promise<string | null> | null = null;

export async function signIn(
  email: string,
  password: string
) {
  const { data, error } =
    await supabase.auth.signInWithPassword({
      email,
      password,
    });

  if (error) {
    throw error;
  }

  return data;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();

  if (error) {
    throw error;
  }
}

export async function getSession() {
  const { data, error } =
    await supabase.auth.getSession();

  if (error) {
    throw error;
  }

  return data.session;
}

export async function getAccessToken() {
  const session = await getSession();

  return session?.access_token ?? null;
}

export async function refreshAccessToken() {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  const refreshRequest = (async () => {
    const { data, error } = await supabase.auth.refreshSession();

    if (error) {
      if (error.status === 400 || error.status === 401) {
        return null;
      }
      throw error;
    }

    return data.session?.access_token ?? null;
  })();

  refreshInFlight = refreshRequest;
  try {
    return await refreshRequest;
  } finally {
    if (refreshInFlight === refreshRequest) {
      refreshInFlight = null;
    }
  }
}

export async function clearLocalSession() {
  const { error } = await supabase.auth.signOut({ scope: "local" });

  if (error) {
    throw error;
  }
}