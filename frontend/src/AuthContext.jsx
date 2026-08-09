import React, { createContext, useContext, useEffect, useState } from "react";

const BASE = "http://localhost:4000/api";
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null); // { token, user: { id, name, email, role } }
  const [loading, setLoading] = useState(true);

  // Restore session from localStorage on load, and confirm the token
  // still works before trusting it.
  useEffect(() => {
    const saved = localStorage.getItem("familyride_session");
    if (!saved) {
      setLoading(false);
      return;
    }
    const parsed = JSON.parse(saved);
    fetch(`${BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${parsed.token}` },
    })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then(() => setSession(parsed))
      .catch(() => localStorage.removeItem("familyride_session"))
      .finally(() => setLoading(false));
  }, []);

  async function signup({ role, name, email, password }) {
    const res = await fetch(`${BASE}/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role, name, email, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Signup failed");
    persist(data);
  }

  async function login({ role, email, password }) {
    const res = await fetch(`${BASE}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role, email, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Login failed");
    persist(data);
  }

  // Children log in with the short access code their parent gave them —
  // no email/password. See db.js addChild / routes/auth.js child/login.
  async function childLogin({ code }) {
    const res = await fetch(`${BASE}/auth/child/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Login failed");
    persist(data);
  }

  // A trusted contact's one-time invite redemption — after this they log
  // in normally with the email/password they set here.
  async function claimTrustedInvite({ inviteCode, email, password }) {
    const res = await fetch(`${BASE}/auth/trusted/claim`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inviteCode, email, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not claim invite");
    persist(data);
  }

  function persist(data) {
    localStorage.setItem("familyride_session", JSON.stringify(data));
    setSession(data);
  }

  function logout() {
    localStorage.removeItem("familyride_session");
    setSession(null);
  }

  return (
    <AuthContext.Provider
      value={{ session, loading, signup, login, childLogin, claimTrustedInvite, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
