import { api } from "./api";

// Reglage des mails de notification (administration).
export async function getNotificationEmailSettings() {
  const res = await api.get("/notification-email-settings");
  return res.data; // { success, data: { categories, roles, rules, overrides, users } }
}

export async function setNotificationEmailRule({ role_id, category, enabled }) {
  const res = await api.put("/notification-email-settings/rules", { role_id, category, enabled });
  return res.data;
}

// enabled : true (recoit), false (ne recoit pas), null (suit ses roles)
export async function setNotificationEmailOverride({ user_id, category, enabled }) {
  const res = await api.put("/notification-email-settings/overrides", { user_id, category, enabled });
  return res.data;
}
