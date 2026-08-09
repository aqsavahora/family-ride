const BASE = "http://localhost:4000/api";

function authHeaders() {
  const saved = localStorage.getItem("familyride_session");
  if (!saved) return {};
  const { token } = JSON.parse(saved);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...authHeaders() },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed: ${res.status}`);
  }
  return res.json();
}

export const api = {
  listRides: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/rides${qs ? `?${qs}` : ""}`);
  },
  getRide: (id) => request(`/rides/${id}`),
  // parentId no longer sent -- the backend reads it from the logged-in session
  bookRide: ({ childId, pickup, dropoff, scheduledTime }) =>
    request("/rides", {
      method: "POST",
      body: JSON.stringify({ childId, pickup, dropoff, scheduledTime }),
    }),
  childConfirm: (id) => request(`/rides/${id}/child-confirm`, { method: "POST" }),
  parentApprove: (id) => request(`/rides/${id}/parent-approve`, { method: "POST" }),
  // driverId no longer sent -- the backend reads it from the logged-in session
  assignDriver: (id) => request(`/rides/${id}/assign-driver`, { method: "POST" }),
  advance: (id) => request(`/rides/${id}/advance`, { method: "POST" }),
  updateLocation: (id, lat, lng) =>
    request(`/rides/${id}/location`, { method: "POST", body: JSON.stringify({ lat, lng }) }),
  listAvailableRides: () => request("/rides?scope=available"),
  listDrivers: () => request("/drivers"),
  // The backend infers the logged-in parent from the token now, so no
  // parentId is passed here — it lists whichever parent's token is sent.
  listMyChildren: () => request("/users/children"),
  addChild: (name) =>
    request("/users/children", { method: "POST", body: JSON.stringify({ name }) }),
  getMessages: (rideId, channel) => request(`/rides/${rideId}/messages?channel=${channel}`),
  sendMessage: (rideId, channel, body) =>
    request(`/rides/${rideId}/messages`, {
      method: "POST",
      body: JSON.stringify({ channel, body }),
    }),
  triggerEmergency: (rideId, notes) =>
    request(`/rides/${rideId}/emergency`, {
      method: "POST",
      body: JSON.stringify({ notes }),
    }),
  resolveEmergency: (rideId) =>
    request(`/rides/${rideId}/emergency/resolve`, { method: "POST" }),
  listNotifications: () => request("/notifications"),
  markNotificationRead: (id) => request(`/notifications/${id}/read`, { method: "POST" }),
  markAllNotificationsRead: () => request("/notifications/read-all", { method: "POST" }),
  listTrustedContacts: () => request("/trusted-contacts"),
  inviteTrustedContact: (name, relationship) =>
    request("/trusted-contacts", { method: "POST", body: JSON.stringify({ name, relationship }) }),
  removeTrustedContact: (id) => request(`/trusted-contacts/${id}`, { method: "DELETE" }),
  shareRide: (rideId, contactId) =>
    request(`/rides/${rideId}/share`, { method: "POST", body: JSON.stringify({ contactId }) }),
  unshareRide: (rideId, contactId) =>
    request(`/rides/${rideId}/unshare`, { method: "POST", body: JSON.stringify({ contactId }) }),
};
