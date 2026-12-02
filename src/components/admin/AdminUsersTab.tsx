import React, { useState } from 'react';
import { Check, Loader2, Shield, Trash2, UserPlus, X } from 'lucide-react';
import type { Moderator, ModeratorPermissions, StaffProfile } from '../../types/karaoke';
import { SUPER_ADMIN_EMAIL } from '../../firebase';
import { deleteModerator, upsertModerator } from '../../services/karaokeService';
import { formatRelativeTime } from '../../utils/text';

interface AdminUsersTabProps {
  moderators: Moderator[];
  staffProfiles: StaffProfile[];
  superAdminUid: string;
}

const PERMISSION_LABELS: { key: keyof ModeratorPermissions; label: string; desc: string }[] = [
  {
    key: 'manageQueue',
    label: 'Gestionar turnos',
    desc: 'Pasar a escenario, marcar interpretada y liberar canciones',
  },
  {
    key: 'manageSongs',
    label: 'Gestionar catálogo',
    desc: 'Agregar, editar, eliminar e importar canciones CSV',
  },
  {
    key: 'manageBranding',
    label: 'Personalizar marca',
    desc: 'Cambiar nombre, logo e imagen de fondo',
  },
  {
    key: 'viewStats',
    label: 'Ver estadísticas',
    desc: 'Consultar métricas y ranking en tiempo real',
  },
];

export const AdminUsersTab: React.FC<AdminUsersTabProps> = ({
  moderators,
  staffProfiles,
  superAdminUid,
}) => {
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<'moderator' | 'admin'>('moderator');
  const [permissions, setPermissions] = useState<ModeratorPermissions>({
    manageQueue: true,
    manageSongs: false,
    manageBranding: false,
    viewStats: true,
  });

  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleAddModerator = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail.includes('@')) {
      setFeedback({ type: 'err', text: 'Ingresa un correo de Google válido.' });
      return;
    }
    if (cleanEmail === SUPER_ADMIN_EMAIL.toLowerCase()) {
      setFeedback({
        type: 'err',
        text: `${SUPER_ADMIN_EMAIL} ya es la cuenta Super Administradora permanente.`,
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      await upsertModerator(
        {
          email: cleanEmail,
          displayName: displayName.trim() || cleanEmail.split('@')[0],
          role,
          active: true,
          permissions,
        },
        superAdminUid
      );
      setEmail('');
      setDisplayName('');
      setFeedback({
        type: 'ok',
        text: `Acceso SSO autorizado para ${cleanEmail}. Ya puede ingresar con Google sin contraseña.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo guardar el moderador.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (mod: Moderator) => {
    setBusyId(mod.id);
    setFeedback(null);
    try {
      await upsertModerator(
        {
          email: mod.email,
          displayName: mod.displayName,
          role: mod.role,
          active: !mod.active,
          permissions: mod.permissions,
        },
        superAdminUid
      );
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error al actualizar estado.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePermission = async (mod: Moderator, permKey: keyof ModeratorPermissions) => {
    setBusyId(`${mod.id}_${permKey}`);
    setFeedback(null);
    try {
      await upsertModerator(
        {
          email: mod.email,
          displayName: mod.displayName,
          role: mod.role,
          active: mod.active,
          permissions: {
            ...mod.permissions,
            [permKey]: !mod.permissions[permKey],
          },
        },
        superAdminUid
      );
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error al actualizar permiso.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (modId: string) => {
    setBusyId(modId);
    setFeedback(null);
    try {
      await deleteModerator(modId);
      setConfirmDeleteId(null);
      setFeedback({ type: 'ok', text: 'Moderador revocado y eliminado.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo eliminar el moderador.',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl text-xs font-medium border ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Super Admin Anchor Card */}
      <section className="bg-[#141418] border border-[#E5C92A]/35 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#E5C92A]/15 text-[#E5C92A] flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-white">Cuenta Super Administradora</p>
            <p className="text-xs text-[#A3A3A0]">
              {SUPER_ADMIN_EMAIL} · Acceso total mediante Google SSO (sin contraseñas)
            </p>
          </div>
        </div>
        <span className="text-xs font-semibold text-[#E5C92A]">Activa permanente</span>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Authorize Moderator Form */}
        <form
          onSubmit={handleAddModerator}
          className="lg:col-span-5 bg-[#141418] border border-white/10 rounded-2xl p-5 space-y-4"
        >
          <div className="space-y-1">
            <h3 className="font-display text-xl font-bold tracking-wide text-white">
              Autorizar moderador (Google SSO)
            </h3>
            <p className="text-xs text-[#A3A3A0]">
              Agrega el correo de Google del animador o DJ y elige exactamente qué secciones puede controlar.
            </p>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#A3A3A0]">Correo de Google</label>
              <input
                type="email"
                required
                maxLength={120}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="animador@gmail.com"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0B0E] border border-white/10 text-sm text-white placeholder-[#6E6E77] focus:border-[#E5C92A] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#A3A3A0]">Nombre visible</label>
                <input
                  type="text"
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="DJ Camilo"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0B0E] border border-white/10 text-sm text-white placeholder-[#6E6E77] focus:border-[#E5C92A] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#A3A3A0]">Rol</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as 'moderator' | 'admin')}
                  className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#0B0B0E] border border-white/10 text-sm text-white focus:border-[#E5C92A] focus:outline-none"
                >
                  <option value="moderator">Moderador</option>
                  <option value="admin">Administrador</option>
                </select>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <p className="text-xs font-semibold text-[#D1D1CC]">Permisos de acceso</p>
              {PERMISSION_LABELS.map((item) => (
                <label
                  key={item.key}
                  className="flex items-start gap-3 p-2.5 rounded-xl bg-[#0B0B0E] border border-white/8 cursor-pointer hover:border-white/15"
                >
                  <input
                    type="checkbox"
                    checked={permissions[item.key]}
                    onChange={(e) =>
                      setPermissions((prev) => ({ ...prev, [item.key]: e.target.checked }))
                    }
                    className="mt-0.5 w-4 h-4 accent-[#E5C92A] cursor-pointer"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white">{item.label}</p>
                    <p className="text-[11px] text-[#8C8C96]">{item.desc}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving || !email.trim()}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#E5C92A] hover:bg-[#F2DA44] disabled:opacity-45 text-[#0A0A0C] font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
            Autorizar acceso SSO
          </button>
        </form>

        {/* Moderators List & Active Staff Sessions */}
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-[#141418] border border-white/10 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between">
              <h3 className="font-display text-xl font-bold tracking-wide text-white">
                Moderadores autorizados ({moderators.length})
              </h3>
            </div>

            {moderators.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#8C8C96]">
                Aún no has agregado moderadores. Solo {SUPER_ADMIN_EMAIL} tiene acceso administrativo.
              </div>
            ) : (
              <ul className="divide-y divide-white/8">
                {moderators.map((mod) => {
                  const isConfirmDel = confirmDeleteId === mod.id;
                  return (
                    <li key={mod.id} className="p-5 space-y-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate">
                            {mod.displayName}
                          </p>
                          <p className="text-xs text-[#A3A3A0] truncate">
                            {mod.email} · {mod.role === 'admin' ? 'Administrador' : 'Moderador'}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busyId === mod.id}
                            onClick={() => handleToggleActive(mod)}
                            className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                              mod.active
                                ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                                : 'bg-white/8 text-[#A3A3A0] hover:bg-white/15'
                            }`}
                          >
                            {mod.active ? 'Activo' : 'Suspendido'}
                          </button>

                          {isConfirmDel ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={busyId === mod.id}
                                onClick={() => handleDelete(mod.id)}
                                className="px-2.5 py-1.5 min-h-[36px] rounded-lg bg-red-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Revocar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="w-9 h-9 rounded-lg bg-white/8 text-[#A3A3A0] flex items-center justify-center cursor-pointer"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(mod.id)}
                              aria-label={`Revocar acceso a ${mod.email}`}
                              className="w-9 h-9 rounded-lg bg-white/6 hover:bg-red-500/20 text-[#A3A3A0] hover:text-red-300 flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {PERMISSION_LABELS.map((perm) => {
                          const enabled = mod.permissions[perm.key];
                          const isToggling = busyId === `${mod.id}_${perm.key}`;
                          return (
                            <button
                              key={perm.key}
                              type="button"
                              disabled={isToggling}
                              onClick={() => handleTogglePermission(mod, perm.key)}
                              className={`px-3 py-2 min-h-[38px] rounded-xl text-left text-xs font-medium border transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                                enabled
                                  ? 'bg-[#E5C92A]/12 border-[#E5C92A]/35 text-[#F5F5F2]'
                                  : 'bg-[#0B0B0E] border-white/8 text-[#8C8C96]'
                              }`}
                            >
                              <span className="truncate">{perm.label}</span>
                              <span className="text-[11px] font-semibold shrink-0">
                                {enabled ? 'Sí' : 'No'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Recent SSO Login Activity */}
          {staffProfiles.length > 0 && (
            <section className="bg-[#141418] border border-white/10 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-white/8">
                <h4 className="font-display text-lg font-bold tracking-wide text-[#F5F5F2]">
                  Últimos accesos Google SSO
                </h4>
              </div>
              <ul className="divide-y divide-white/8">
                {staffProfiles.map((p) => (
                  <li key={p.uid} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-white truncate">
                        {p.displayName || p.email}
                      </p>
                      <p className="text-[#8C8C96] truncate">{p.email}</p>
                    </div>
                    <span className="text-[#A3A3A0] whitespace-nowrap shrink-0">
                      {formatRelativeTime(p.lastLoginAt?.toDate())}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
