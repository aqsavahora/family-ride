import React, { useEffect, useState } from "react";
import ParentView from "./components/ParentView.jsx";
import ChildView from "./components/ChildView.jsx";
import DriverView from "./components/DriverView.jsx";
import TrustedView from "./components/TrustedView.jsx";
import LoginSignup from "./components/LoginSignup.jsx";
import NotificationBell from "./components/NotificationBell.jsx";
import { useAuth } from "./AuthContext.jsx";
import { api } from "./api.js";

const ROLE_LABEL = { parent: "Parent", child: "Child", driver: "Driver", trusted: "Trusted contact" };

export default function App() {
  const { session, loading, logout } = useAuth();
  const [drivers, setDrivers] = useState([]);

  useEffect(() => {
    if (session) api.listDrivers().then(setDrivers).catch(() => {});
  }, [session]);

  if (loading) {
    return (
      <div className="app">
        <p className="muted" style={{ marginTop: 40 }}>
          Loading…
        </p>
      </div>
    );
  }

  if (!session) {
    return <LoginSignup />;
  }

  const { user } = session;

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark">◉</span> Family Ride
        </div>
        <div className="session-info">
          <NotificationBell />
          <span className="muted">
            {ROLE_LABEL[user.role]} — {user.name}
          </span>
          <button className="logout-button" onClick={logout}>
            Log out
          </button>
        </div>
      </header>

      <main>
        {user.role === "parent" && <ParentView drivers={drivers} />}
        {user.role === "child" && <ChildView />}
        {user.role === "driver" && <DriverView />}
        {user.role === "trusted" && <TrustedView drivers={drivers} />}
      </main>

      <footer className="app-footer">
        You're logged in as a real, single account now — to test the other roles at
        the same time, open this URL in another browser (or an incognito window) and
        log in there instead.
      </footer>
    </div>
  );
}
