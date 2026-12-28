import { useCallback, useEffect, useMemo, useState } from "react";
import PageMeta from "../../components/common/PageMeta";
import FullscreenLoader from "../../components/common/FullScreenLoader";
import { emitToast } from "../../services/toastBus";
import {
  getNotificationEmailSettings,
  setNotificationEmailOverride,
  setNotificationEmailRule,
} from "../../services/notificationEmailSettings.service";

const ruleKey = (roleId, category) => `${roleId}:${category}`;
const overrideKey = (userId, category) => `${userId}:${category}`;

function userLabel(u) {
  if (!u) return "-";
  const name = [u.prenom, u.nom].filter(Boolean).join(" ").trim();
  return name ? `${name} (${u.email})` : u.email || "-";
}

const OVERRIDE_CHOICES = [
  { value: "roles", label: "Selon ses rôles" },
  { value: "on", label: "Reçoit" },
  { value: "off", label: "Ne reçoit pas" },
];

export default function NotificationEmailSettingsAdmin() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [categories, setCategories] = useState([]);
  const [roles, setRoles] = useState([]);
  const [users, setUsers] = useState([]);
  const [overrideUsers, setOverrideUsers] = useState(new Map()); // comptes cites dans une exception (meme inactifs)
  const [rules, setRules] = useState(new Map()); // "roleId:category" -> boolean
  const [overrides, setOverrides] = useState(new Map()); // "userId:category" -> boolean
  const [pending, setPending] = useState(new Set());

  const [userSearch, setUserSearch] = useState("");
  const [selectedUserId, setSelectedUserId] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await getNotificationEmailSettings();
      if (!res?.success) throw new Error(res?.message || "Chargement impossible");
      const d = res.data || {};
      setCategories(d.categories || []);
      setRoles(d.roles || []);
      setUsers(d.users || []);
      setRules(new Map((d.rules || []).map((r) => [ruleKey(r.role_id, r.category), Boolean(r.enabled)])));
      setOverrides(new Map((d.overrides || []).map((o) => [overrideKey(o.user_id, o.category), Boolean(o.enabled)])));
      setOverrideUsers(new Map((d.overrides || []).filter((o) => o.user).map((o) => [String(o.user_id), { id: o.user_id, ...o.user }])));
    } catch (e) {
      setError(e?.response?.data?.message || e?.message || "Erreur");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const markPending = (key, on) =>
    setPending((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });

  const toggleRule = async (roleId, category) => {
    const key = ruleKey(roleId, category);
    if (pending.has(`r:${key}`)) return;
    const current = rules.has(key) ? rules.get(key) : true;
    const nextValue = !current;
    setRules((prev) => new Map(prev).set(key, nextValue));
    markPending(`r:${key}`, true);
    try {
      const res = await setNotificationEmailRule({ role_id: roleId, category, enabled: nextValue });
      if (!res?.success) throw new Error(res?.message || "Enregistrement impossible");
    } catch (e) {
      setRules((prev) => new Map(prev).set(key, current));
      emitToast({ variant: "error", message: e?.response?.data?.message || e?.message || "Enregistrement impossible" });
    } finally {
      markPending(`r:${key}`, false);
    }
  };

  const setOverride = async (userId, category, choice) => {
    const key = overrideKey(userId, category);
    if (pending.has(`o:${key}`)) return;
    const had = overrides.has(key);
    const previous = overrides.get(key);
    const enabled = choice === "on" ? true : choice === "off" ? false : null;

    setOverrides((prev) => {
      const next = new Map(prev);
      if (enabled === null) next.delete(key);
      else next.set(key, enabled);
      return next;
    });
    markPending(`o:${key}`, true);
    try {
      const res = await setNotificationEmailOverride({ user_id: userId, category, enabled });
      if (!res?.success) throw new Error(res?.message || "Enregistrement impossible");
    } catch (e) {
      setOverrides((prev) => {
        const next = new Map(prev);
        if (had) next.set(key, previous);
        else next.delete(key);
        return next;
      });
      emitToast({ variant: "error", message: e?.response?.data?.message || e?.message || "Enregistrement impossible" });
    } finally {
      markPending(`o:${key}`, false);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => userLabel(u).toLowerCase().includes(q));
  }, [users, userSearch]);

  const usersById = useMemo(
    () => new Map([...overrideUsers, ...users.map((u) => [String(u.id), u])]),
    [users, overrideUsers]
  );
  const categoryLabel = useMemo(() => new Map(categories.map((c) => [c.key, c.label])), [categories]);

  const existingOverrides = useMemo(
    () =>
      Array.from(overrides.entries())
        .map(([key, enabled]) => {
          const [userId, category] = key.split(":");
          return { userId, category, enabled };
        })
        .sort((a, b) => userLabel(usersById.get(a.userId)).localeCompare(userLabel(usersById.get(b.userId)))),
    [overrides, usersById]
  );

  const selectedUser = selectedUserId ? usersById.get(String(selectedUserId)) : null;

  return (
    <>
      <PageMeta title="Administration - Réglage des mails" description="Choisir qui reçoit quels mails" />
      <FullscreenLoader show={loading} label="Chargement..." />

      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-white/90">Réglage des mails</h1>
          <p className="mt-1 max-w-3xl text-sm text-gray-500 dark:text-gray-400">
            Choisissez qui reçoit chaque mail. Un mail coupé n'est pas perdu : la notification reste visible dans
            l'application (la cloche). Une personne qui a plusieurs rôles reçoit le mail si au moins un de ses rôles le
            reçoit ; pour une personne précise, utilisez les exceptions plus bas.
          </p>
        </div>

        {error ? (
          <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-200">{error}</div>
        ) : null}

        {/* Reglage par role */}
        <section className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
          <h2 className="text-base font-semibold text-gray-800 dark:text-white/90">Par rôle</h2>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Case cochée : les personnes de ce rôle reçoivent le mail.</p>

          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 min-w-[220px] border-b border-gray-200 bg-white px-3 py-2 text-left font-medium text-gray-700 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-200">
                    Mail
                  </th>
                  {roles.map((r) => (
                    <th
                      key={r.id}
                      className="whitespace-nowrap border-b border-gray-200 px-3 py-2 text-center font-medium text-gray-700 dark:border-gray-800 dark:text-gray-200"
                    >
                      {r.label || r.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.key} className="hover:bg-gray-50 dark:hover:bg-white/[0.03]">
                    <td className="sticky left-0 z-10 border-b border-gray-100 bg-white px-3 py-2 align-top dark:border-gray-800 dark:bg-gray-900">
                      <div className="font-medium text-gray-800 dark:text-white/90">{c.label}</div>
                      <div className="text-xs text-gray-500 dark:text-gray-400">{c.description}</div>
                    </td>
                    {roles.map((r) => {
                      const key = ruleKey(r.id, c.key);
                      const checked = rules.has(key) ? rules.get(key) : true;
                      return (
                        <td key={r.id} className="border-b border-gray-100 px-3 py-2 text-center dark:border-gray-800">
                          <input
                            type="checkbox"
                            className="h-4 w-4 cursor-pointer accent-brand-600 disabled:cursor-wait"
                            checked={checked}
                            disabled={pending.has(`r:${key}`)}
                            onChange={() => toggleRule(r.id, c.key)}
                            aria-label={`${c.label} — ${r.label || r.name}`}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Exceptions par personne */}
        <section className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
          <h2 className="text-base font-semibold text-gray-800 dark:text-white/90">Exceptions par personne</h2>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            Une exception l'emporte sur le réglage par rôle. Exemple : couper les mails « Documents » pour le DGA seulement.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <input
              type="search"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Rechercher une personne (nom, email)"
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none dark:border-gray-800 dark:bg-gray-950"
            />
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none dark:border-gray-800 dark:bg-gray-950"
            >
              <option value="">Choisir une personne…</option>
              {filteredUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {userLabel(u)}
                </option>
              ))}
            </select>
          </div>

          {selectedUser ? (
            <div className="mt-4 divide-y divide-gray-100 rounded-xl border border-gray-200 dark:divide-gray-800 dark:border-gray-800">
              {categories.map((c) => {
                const key = overrideKey(selectedUser.id, c.key);
                const current = overrides.has(key) ? (overrides.get(key) ? "on" : "off") : "roles";
                return (
                  <div key={c.key} className="flex flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="text-sm text-gray-800 dark:text-white/90">{c.label}</div>
                    <div className="inline-flex overflow-hidden rounded-lg border border-gray-200 text-xs dark:border-gray-800">
                      {OVERRIDE_CHOICES.map((choice) => (
                        <button
                          key={choice.value}
                          type="button"
                          disabled={pending.has(`o:${key}`)}
                          onClick={() => current !== choice.value && setOverride(selectedUser.id, c.key, choice.value)}
                          className={`px-3 py-1.5 disabled:cursor-wait ${
                            current === choice.value
                              ? choice.value === "off"
                                ? "bg-red-600 text-white"
                                : choice.value === "on"
                                  ? "bg-emerald-600 text-white"
                                  : "bg-gray-900 text-white dark:bg-white dark:text-gray-900"
                              : "text-gray-600 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-white/[0.05]"
                          }`}
                        >
                          {choice.label}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}

          <h3 className="mt-6 text-sm font-semibold text-gray-800 dark:text-white/90">Exceptions en place</h3>
          {existingOverrides.length ? (
            <ul className="mt-2 divide-y divide-gray-100 rounded-xl border border-gray-200 text-sm dark:divide-gray-800 dark:border-gray-800">
              {existingOverrides.map((o) => (
                <li key={`${o.userId}:${o.category}`} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                  <div>
                    <span className="font-medium text-gray-800 dark:text-white/90">{userLabel(usersById.get(o.userId))}</span>
                    <span className="text-gray-500 dark:text-gray-400"> — {categoryLabel.get(o.category) || o.category}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs ${
                        o.enabled
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-200"
                          : "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-200"
                      }`}
                    >
                      {o.enabled ? "Reçoit" : "Ne reçoit pas"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setOverride(Number(o.userId), o.category, "roles")}
                      disabled={pending.has(`o:${o.userId}:${o.category}`)}
                      className="rounded-lg border border-gray-200 px-2 py-1 text-xs text-gray-600 disabled:opacity-60 dark:border-gray-800 dark:text-gray-300"
                    >
                      Retirer
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">Aucune exception.</p>
          )}
        </section>
      </div>
    </>
  );
}
