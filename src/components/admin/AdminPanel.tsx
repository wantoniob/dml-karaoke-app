import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  ListMusic,
  Loader2,
  LogOut,
  Mic2,
  Palette,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useKaraoke } from '../../context/KaraokeContext';
import { SUPER_ADMIN_EMAIL } from '../../firebase';
import { AdminQueueTab } from './AdminQueueTab';
import { AdminSongsTab } from './AdminSongsTab';
import { AdminBrandingTab } from './AdminBrandingTab';
import { AdminStatsTab } from './AdminStatsTab';
import { AdminUsersTab } from './AdminUsersTab';

type AdminTabId = 'queue' | 'songs' | 'branding' | 'stats' | 'users';

export const AdminPanel: React.FC = () => {
  const {
    user,
    authReady,
    access,
    authError,
    signInWithGoogle,
    signOutUser,
    songs,
    queue,
    settings,
    blockSummaries,
    moderators,
    staffProfiles,
    isCatalogEmptyInDb,
    isSeeding,
    seedCatalogNow,
  } = useKaraoke();

  const availableTabs = useMemo(() => {
    const tabs: { id: AdminTabId; label: string; icon: React.ReactNode }[] = [];
    if (access.permissions.manageQueue) {
      tabs.push({ id: 'queue', label: 'Turnos', icon: <Mic2 className="w-4 h-4" /> });
    }
    if (access.permissions.manageSongs) {
      tabs.push({ id: 'songs', label: 'Catálogo', icon: <ListMusic className="w-4 h-4" /> });
    }
    if (access.permissions.manageBranding) {
      tabs.push({ id: 'branding', label: 'Configuración', icon: <Palette className="w-4 h-4" /> });
    }
    if (access.permissions.viewStats) {
      tabs.push({ id: 'stats', label: 'Estadísticas', icon: <BarChart3 className="w-4 h-4" /> });
    }
    if (access.permissions.manageUsers) {
      tabs.push({ id: 'users', label: 'Usuarios', icon: <Users className="w-4 h-4" /> });
    }
    return tabs;
  }, [access.permissions]);

  const [activeTab, setActiveTab] = useState<AdminTabId>('queue');

  useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.some((t) => t.id === activeTab)) {
      setActiveTab(availableTabs[0].id);
    }
  }, [availableTabs, activeTab]);

  if (!authReady) {
    return (
      <div className="bg-[#141418]/92 border border-white/10 rounded-2xl p-12 flex flex-col items-center justify-center gap-3 text-center">
        <Loader2 className="w-6 h-6 text-[#E5C92A] animate-spin" />
        <p className="text-xs text-[#A3A3A0]">Verificando sesión de Google...</p>
      </div>
    );
  }

  // 1. Not Signed In -> Google SSO Login Card
  if (!user) {
    return (
      <div className="max-w-md mx-auto bg-[#141418]/95 backdrop-blur-md border border-white/10 rounded-3xl p-6 sm:p-8 text-center space-y-6">
        <div className="w-14 h-14 rounded-2xl bg-[#E5C92A]/15 text-[#E5C92A] flex items-center justify-center mx-auto">
          <ShieldCheck className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <h2 className="font-display text-3xl font-bold tracking-wide text-white">
            Panel de Administración
          </h2>
          <p className="text-sm text-[#A3A3A0] leading-relaxed">
            Inicia sesión con tu cuenta de Google autorizada. No manejamos contraseñas; el acceso se valida directamente mediante Google SSO.
          </p>
        </div>

        {authError && (
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 text-left">
            {authError}
          </div>
        )}

        <button
          type="button"
          onClick={signInWithGoogle}
          className="w-full min-h-[50px] px-5 py-3 rounded-xl bg-[#E5C92A] hover:bg-[#F2DA44] text-[#0A0A0C] font-bold text-sm flex items-center justify-center gap-3 transition-colors cursor-pointer"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="currentColor"
              d="M21.35 11.1h-9.18v2.92h5.27c-.23 1.48-1.71 4.35-5.27 4.35-3.17 0-5.76-2.63-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.1 14.69 3.2 12.17 3.2 7.21 3.2 3.2 7.21 3.2 12.17s4.01 8.97 8.97 8.97c5.18 0 8.61-3.64 8.61-8.77 0-.59-.07-1.04-.15-1.27z"
            />
          </svg>
          Continuar con Google
        </button>

        <p className="text-xs text-[#8C8C96]">
          Super Administrador configurado: <span className="text-[#D1D1CC]">{SUPER_ADMIN_EMAIL}</span>
        </p>
      </div>
    );
  }

  // 2. Signed in, but NOT Super Admin and NOT an active authorized Moderator
  if (!access.isAuthorizedStaff) {
    return (
      <div className="max-w-md mx-auto bg-[#141418]/95 backdrop-blur-md border border-white/10 rounded-3xl p-6 sm:p-8 text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-red-500/15 text-red-400 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <h2 className="font-display text-2xl font-bold tracking-wide text-white">
            Cuenta sin permisos administrativos
          </h2>
          <p className="text-sm text-[#A3A3A0] leading-relaxed">
            Iniciaste sesión como <strong className="text-white">{user.email}</strong>, pero este correo no está autorizado como moderador en {settings.appName}.
          </p>
          <p className="text-xs text-[#8C8C96]">
            Solicita al Super Administrador ({SUPER_ADMIN_EMAIL}) que agregue tu correo en la sección de Usuarios.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={signInWithGoogle}
            className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-[#E5C92A] text-[#0A0A0C] font-bold text-xs hover:bg-[#F2DA44] transition-colors cursor-pointer"
          >
            Cambiar cuenta Google
          </button>
          <button
            type="button"
            onClick={signOutUser}
            className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-white/8 text-white font-semibold text-xs hover:bg-white/14 transition-colors cursor-pointer"
          >
            Cerrar sesión
          </button>
        </div>
      </div>
    );
  }

  // 3. Authorized Admin / Moderator Dashboard
  return (
    <div className="space-y-6">
      {/* Staff Identity & Tabs Bar */}
      <div className="bg-[#141418]/92 backdrop-blur-md border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Administrador'}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-full object-cover border border-white/15 shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-[#E5C92A] text-[#0A0A0C] font-bold flex items-center justify-center shrink-0">
                {(user.email || 'A').charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">
                {user.displayName || user.email}
              </p>
              <p className="text-xs text-[#A3A3A0] truncate">
                {access.roleLabel} · {user.email}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={signOutUser}
            className="self-start sm:self-auto px-3.5 py-2 min-h-[40px] rounded-xl bg-white/6 hover:bg-white/12 text-xs font-semibold text-[#D1D1CC] inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Salir
          </button>
        </div>

        {isSeeding && (
          <div className="px-4 py-2.5 rounded-xl bg-[#E5C92A]/12 border border-[#E5C92A]/30 text-xs text-[#E5C92A] flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            Cargando las 86 canciones iniciales de K-RAOKE DML en Firestore...
          </div>
        )}

        {/* Section Tabs */}
        <div
          className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
          role="tablist"
          aria-label="Secciones administrativas"
        >
          {availableTabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2.5 min-h-[42px] rounded-xl text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#E5C92A] text-[#0A0A0C]'
                    : 'bg-[#0B0B0E] text-[#A3A3A0] hover:text-white border border-white/8'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Admin Section */}
      {activeTab === 'queue' && access.permissions.manageQueue && (
        <AdminQueueTab
          queue={queue}
          settings={settings}
          blockSummaries={blockSummaries}
          staffUid={user.uid}
          isSuperAdmin={access.isSuperAdmin}
        />
      )}

      {activeTab === 'songs' && access.permissions.manageSongs && (
        <AdminSongsTab
          songs={songs}
          staffUid={user.uid}
          isCatalogEmptyInDb={isCatalogEmptyInDb}
          onSeedCatalog={seedCatalogNow}
        />
      )}

      {activeTab === 'branding' && access.permissions.manageBranding && (
        <AdminBrandingTab
          settings={settings}
          blockSummaries={blockSummaries}
          staffUid={user.uid}
        />
      )}

      {activeTab === 'stats' && access.permissions.viewStats && (
        <AdminStatsTab songs={songs} queue={queue} />
      )}

      {activeTab === 'users' && access.permissions.manageUsers && (
        <AdminUsersTab
          moderators={moderators}
          staffProfiles={staffProfiles}
          superAdminUid={user.uid}
        />
      )}
    </div>
  );
};
