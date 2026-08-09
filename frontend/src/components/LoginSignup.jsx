import React, { useState } from "react";
import { useAuth } from "../AuthContext.jsx";

function ChildCodeForm() {
  const { childLogin } = useAuth();
  const [code, setCode] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await childLogin({ code: code.trim() });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      <label>
        Your access code
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="e.g. STAR42"
          maxLength={6}
          required
          style={{ letterSpacing: "0.15em", fontFamily: "var(--mono)" }}
        />
      </label>
      {error && <div className="error">{error}</div>}
      <button type="submit" disabled={busy}>
        {busy ? "Checking…" : "Continue"}
      </button>
      <p className="muted" style={{ marginTop: 8 }}>
        Ask your parent for your code — they see it when they add you. Demo code:{" "}
        <strong>STAR42</strong>
      </p>
    </form>
  );
}

function ParentDriverForm({ role }) {
  const { login, signup } = useAuth();
  const [mode, setMode] = useState("login"); // 'login' | 'signup'
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "login") {
        await login({ role, email, password });
      } else {
        await signup({ role, name, email, password });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form className="auth-form" onSubmit={submit}>
        {mode === "signup" && (
          <label>
            Name
            <input value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
        )}
        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
          />
        </label>

        {error && <div className="error">{error}</div>}

        <button type="submit" disabled={busy}>
          {busy ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}
        </button>
      </form>

      <button
        type="button"
        className="link-button"
        onClick={() => {
          setMode(mode === "login" ? "signup" : "login");
          setError(null);
        }}
      >
        {mode === "login" ? "Need an account? Sign up" : "Already have an account? Log in"}
      </button>

      {mode === "login" && (
        <p className="muted" style={{ marginTop: 18 }}>
          Demo account — {role === "parent" ? "sam@example.com" : "john@example.com"} /
          password123
        </p>
      )}
    </>
  );
}

function TrustedContactForm() {
  const { login, claimTrustedInvite } = useAuth();
  const [mode, setMode] = useState("login"); // 'login' | 'claim'
  const [inviteCode, setInviteCode] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "login") {
        await login({ role: "trusted", email, password });
      } else {
        await claimTrustedInvite({ inviteCode: inviteCode.trim(), email, password });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form className="auth-form" onSubmit={submit}>
        {mode === "claim" && (
          <label>
            Invite code
            <input
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              placeholder="From the parent who invited you"
              required
              style={{ letterSpacing: "0.1em", fontFamily: "var(--mono)" }}
            />
          </label>
        )}
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
          />
        </label>

        {error && <div className="error">{error}</div>}

        <button type="submit" disabled={busy}>
          {busy ? "Please wait…" : mode === "login" ? "Log in" : "Set up my account"}
        </button>
      </form>

      <button
        type="button"
        className="link-button"
        onClick={() => {
          setMode(mode === "login" ? "claim" : "login");
          setError(null);
        }}
      >
        {mode === "login" ? "Have an invite code? Set up your account" : "Already set up? Log in"}
      </button>
    </>
  );
}

export default function LoginSignup() {
  const [role, setRole] = useState("parent");

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="brand" style={{ marginBottom: 24 }}>
          <span className="brand-mark">◉</span> Family Ride
        </div>

        <div className="role-toggle">
          <button
            type="button"
            className={role === "parent" ? "role-active" : ""}
            onClick={() => setRole("parent")}
          >
            Parent
          </button>
          <button
            type="button"
            className={role === "child" ? "role-active" : ""}
            onClick={() => setRole("child")}
          >
            Child
          </button>
          <button
            type="button"
            className={role === "driver" ? "role-active" : ""}
            onClick={() => setRole("driver")}
          >
            Driver
          </button>
          <button
            type="button"
            className={role === "trusted" ? "role-active" : ""}
            onClick={() => setRole("trusted")}
          >
            Trusted
          </button>
        </div>

        {role === "child" && <ChildCodeForm />}
        {role === "trusted" && <TrustedContactForm />}
        {(role === "parent" || role === "driver") && <ParentDriverForm role={role} />}
      </div>
    </div>
  );
}
