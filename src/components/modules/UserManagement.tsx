import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  X,
  Camera,
  UserPlus,
  ShieldPlus,
  Pencil,
  Trash2,
  KeyRound,
  Eye,
  EyeOff,
  Search,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Lock,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import {
  useBPMS,
  DEFAULT_ROLE_PERMISSIONS,
  DISABLED_MODULES,
} from '../../context/BPMSContext.tsx';
import { PhotoCaptureModal } from '../common/PhotoCaptureModal.tsx';
import { RoleDefinition, UserAccount, UserRole } from '../../types/bpms.ts';

const ALL_MODULES: { id: string; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'residents', label: 'Resident Profiling (RBI)' },
  { id: 'households', label: 'Household & Census' },
  { id: 'frontline', label: 'Frontline Services' },
  { id: 'businesses', label: 'Business Permits' },
  { id: 'blotter', label: 'Blotter & Incidents' },
  { id: 'lupon', label: 'Lupon / KP Cases' },
  { id: 'tanod', label: 'Peace & Order / Tanod' },
  { id: 'drrm', label: 'Disaster DRRM' },
  { id: 'legislation', label: 'Sanggunian & Legislative' },
  { id: 'budget', label: 'Plans & Budget (AIP)' },
  { id: 'procurement', label: 'Procurement & BAC' },
  { id: 'treasury', label: 'Treasury & Accounting' },
  { id: 'projects', label: 'Projects & Infra' },
  { id: 'health', label: 'Health & Community' },
  { id: 'ayuda', label: 'Ayuda & Social Assistance' },
  { id: 'calendar', label: 'Calendar & Scheduling' },
  { id: 'documents', label: 'Records & Documents' },
  { id: 'reports', label: 'Reports & Analytics' },
  { id: 'users', label: 'User Roles & Access' },
  { id: 'settings', label: 'Barangay Settings' },
  { id: 'audit', label: 'Audit Trail & Compliance' },
];

const ENABLED_MODULES = ALL_MODULES.filter((m) => !DISABLED_MODULES.includes(m.id));

export const UserManagement: React.FC = () => {
  const {
    allUsers,
    currentUser,
    updateUserAvatar,
    addUserAccount,
    updateUserAccount,
    setUserPassword,
    deleteUserAccount,
    roleDefinitions,
    rolePermissions,
    toggleRoleModulePermission,
    addUserRole,
    updateUserRole,
    deleteUserRole,
    resetRolePermissionsToDefault,
    canAddRecords,
    canDeleteRecords,
    canEditSettings,
  } = useBPMS();

  const isAdminOfficial =
    currentUser.role === 'punong_barangay' || currentUser.role === 'system_admin';
  const canManageAccounts = canEditSettings && isAdminOfficial;
  const canAddAccounts = canAddRecords && isAdminOfficial;
  const canDeleteAccounts = canDeleteRecords && isAdminOfficial;

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [editingPhotoUser, setEditingPhotoUser] = useState<UserAccount | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Add / Edit User Modal state
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userDesignation, setUserDesignation] = useState('');
  const [userCommittee, setUserCommittee] = useState('');
  const [userRole, setUserRole] = useState<UserRole>('desk_officer');
  const [userPassword, setUserPasswordInput] = useState('');
  const [userConfirmPassword, setUserConfirmPassword] = useState('');
  const [showUserPassword, setShowUserPassword] = useState(false);
  const [userModalError, setUserModalError] = useState<string | null>(null);
  const [isSavingUser, setIsSavingUser] = useState(false);

  // Dedicated Set / Change Password Modal state
  const [passwordTargetUser, setPasswordTargetUser] = useState<UserAccount | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmNewPasswordInput, setConfirmNewPasswordInput] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordModalError, setPasswordModalError] = useState<string | null>(null);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  // Add / Edit Role Modal state
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleDefinition | null>(null);
  const [roleTitle, setRoleTitle] = useState('');
  const [roleShortLabel, setRoleShortLabel] = useState('');
  const [roleDescription, setRoleDescription] = useState('');
  const [roleSelectedModules, setRoleSelectedModules] = useState<string[]>(['dashboard']);
  const [roleModalError, setRoleModalError] = useState<string | null>(null);

  // Delete Confirmation Modal state
  const [confirmAction, setConfirmAction] = useState<
    | { kind: 'delete_user'; user: UserAccount }
    | { kind: 'delete_role'; roleDef: RoleDefinition }
    | { kind: 'reset_matrix' }
    | null
  >(null);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allUsers.filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (q) {
        const hay = `${u.name} ${u.email} ${u.designation} ${u.committee || ''} ${u.role}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allUsers, searchQuery, roleFilter]);

  const roleTitleMap = useMemo(() => {
    const map = new Map<string, RoleDefinition>();
    roleDefinitions.forEach((d) => map.set(d.role, d));
    return map;
  }, [roleDefinitions]);

  const openAddUserModal = () => {
    if (!canAddAccounts) return;
    setEditingUser(null);
    setUserName('');
    setUserEmail('');
    setUserDesignation('');
    setUserCommittee('');
    setUserRole(roleDefinitions[1]?.role || 'desk_officer');
    setUserPasswordInput('');
    setUserConfirmPassword('');
    setShowUserPassword(false);
    setUserModalError(null);
    setUserModalOpen(true);
  };

  const openEditUserModal = (user: UserAccount) => {
    if (!canManageAccounts) return;
    setEditingUser(user);
    setUserName(user.name);
    setUserEmail(user.email);
    setUserDesignation(user.designation);
    setUserCommittee(user.committee || '');
    setUserRole(user.role);
    setUserPasswordInput('');
    setUserConfirmPassword('');
    setShowUserPassword(false);
    setUserModalError(null);
    setUserModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserModalError(null);

    if (userPassword || userConfirmPassword) {
      if (userPassword.length < 8) {
        setUserModalError('Password must be at least 8 characters long.');
        return;
      }
      if (userPassword !== userConfirmPassword) {
        setUserModalError('Password and Confirm Password do not match.');
        return;
      }
    }

    setIsSavingUser(true);
    try {
      if (editingUser) {
        const res = await updateUserAccount(
          editingUser.id,
          {
            name: userName,
            email: userEmail,
            designation: userDesignation,
            committee: userCommittee,
            role: userRole,
          },
          userPassword || undefined
        );
        if (res.error) {
          setUserModalError(res.error);
          return;
        }
        setUserModalOpen(false);
        setToast({
          type: 'success',
          message: `Updated official account for ${userName.trim()}${userPassword ? ' and saved new password.' : '.'}`,
        });
      } else {
        const res = await addUserAccount(
          {
            name: userName,
            email: userEmail,
            designation: userDesignation,
            committee: userCommittee || undefined,
            role: userRole,
          },
          userPassword || undefined
        );
        if (res.error) {
          setUserModalError(res.error);
          return;
        }
        setUserModalOpen(false);
        setToast({
          type: 'success',
          message: `Added official account ${userName.trim()}${userPassword ? ' with login password configured.' : '.'}`,
        });
      }
    } finally {
      setIsSavingUser(false);
    }
  };

  const openPasswordModal = (user: UserAccount) => {
    if (!canManageAccounts && !(canEditSettings && user.id === currentUser.id)) return;
    setPasswordTargetUser(user);
    setNewPasswordInput('');
    setConfirmNewPasswordInput('');
    setShowNewPassword(false);
    setPasswordModalError(null);
  };

  const handleSavePasswordOnly = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordTargetUser) return;
    setPasswordModalError(null);

    if (newPasswordInput.length < 8) {
      setPasswordModalError('Password must be at least 8 characters long.');
      return;
    }
    if (newPasswordInput !== confirmNewPasswordInput) {
      setPasswordModalError('Password and Confirm Password do not match.');
      return;
    }

    setIsSavingPassword(true);
    try {
      const res = await setUserPassword(passwordTargetUser.id, newPasswordInput);
      if (res.error) {
        setPasswordModalError(res.error);
        return;
      }
      setToast({
        type: 'success',
        message: `Password saved for ${passwordTargetUser.name} (${passwordTargetUser.email}). They can now sign in via Official Barangay Sign In.`,
      });
      setPasswordTargetUser(null);
    } finally {
      setIsSavingPassword(false);
    }
  };

  const openAddRoleModal = () => {
    if (!canManageAccounts) return;
    setEditingRole(null);
    setRoleTitle('');
    setRoleShortLabel('');
    setRoleDescription('');
    setRoleSelectedModules(['dashboard', 'residents', 'calendar']);
    setRoleModalError(null);
    setRoleModalOpen(true);
  };

  const openEditRoleModal = (roleDef: RoleDefinition) => {
    if (!canManageAccounts) return;
    setEditingRole(roleDef);
    setRoleTitle(roleDef.title);
    setRoleShortLabel(roleDef.shortLabel);
    setRoleDescription(roleDef.description || '');
    const currentMods =
      roleDef.role === 'punong_barangay'
        ? ENABLED_MODULES.map((m) => m.id)
        : rolePermissions[roleDef.role] || DEFAULT_ROLE_PERMISSIONS[roleDef.role] || ['dashboard'];
    setRoleSelectedModules(currentMods);
    setRoleModalError(null);
    setRoleModalOpen(true);
  };

  const toggleRoleModalModule = (moduleId: string) => {
    if (moduleId === 'dashboard') return;
    setRoleSelectedModules((prev) =>
      prev.includes(moduleId) ? prev.filter((id) => id !== moduleId) : [...prev, moduleId]
    );
  };

  const handleSaveRole = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageAccounts) return;
    setRoleModalError(null);

    if (!roleTitle.trim() || !roleShortLabel.trim()) {
      setRoleModalError('Role Title and Short Column Label are required.');
      return;
    }

    if (editingRole) {
      updateUserRole(editingRole.role, {
        title: roleTitle,
        shortLabel: roleShortLabel,
        description: roleDescription,
        modules: editingRole.role === 'punong_barangay' ? undefined : roleSelectedModules,
      });
      setRoleModalOpen(false);
      setToast({
        type: 'success',
        message: `Updated role "${roleTitle.trim()}" and synced access permissions.`,
      });
    } else {
      const res = addUserRole({
        title: roleTitle,
        shortLabel: roleShortLabel,
        description: roleDescription,
        modules: roleSelectedModules,
      });
      if (res.error) {
        setRoleModalError(res.error);
        return;
      }
      setRoleModalOpen(false);
      setToast({
        type: 'success',
        message: `Created custom role "${roleTitle.trim()}" and added it to the permission matrix.`,
      });
    }
  };

  const handleExecuteConfirm = async () => {
    if (!confirmAction) return;

    if (confirmAction.kind === 'delete_user') {
      const res = await deleteUserAccount(confirmAction.user.id);
      if (res.error) {
        setToast({ type: 'error', message: res.error });
      } else {
        setToast({
          type: 'success',
          message: `Removed official account ${confirmAction.user.name}.`,
        });
      }
    } else if (confirmAction.kind === 'delete_role') {
      const res = deleteUserRole(confirmAction.roleDef.role);
      if (res.error) {
        setToast({ type: 'error', message: res.error });
      } else {
        setToast({
          type: 'success',
          message: `Deleted user role "${confirmAction.roleDef.title}".`,
        });
      }
    } else if (confirmAction.kind === 'reset_matrix') {
      resetRolePermissionsToDefault();
      setToast({
        type: 'success',
        message: 'Restored default statutory roles and module permissions.',
      });
    }

    setConfirmAction(null);
  };

  return (
    <div className="space-y-5 pb-20 md:pb-6">
      {/* Header & Action Buttons */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500">
                Security, Accounts &amp; Separation of Duties
              </span>
            </div>
            <h2 className="text-lg lg:text-xl font-extrabold text-[#233B63] mt-0.5">
              User Roles &amp; Access Management
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Add, edit, or remove official accounts, configure sign-in passwords, and customize role permissions.
            </p>
          </div>

          {(canAddAccounts || canManageAccounts) && (
            <div className="flex flex-wrap items-center gap-2">
              {canAddAccounts && (
                <button
                  type="button"
                  onClick={openAddUserModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#233B63] hover:bg-[#1a2d4c] text-white text-xs font-bold shadow-xs transition cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Add Official Account
                </button>
              )}
              {canManageAccounts && (
                <button
                  type="button"
                  onClick={() => setConfirmAction({ kind: 'reset_matrix' })}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Default Matrix
                </button>
              )}
            </div>
          )}
        </div>

        {toast && (
          <div
            className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-xs font-semibold ${
              toast.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {toast.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="p-1 rounded-lg hover:bg-black/5 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Section 1: Designated Barangay Officials & System Accounts */}
      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="p-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="font-bold text-xs text-[#233B63]">
            Designated Barangay Officials &amp; System Accounts ({filteredUsers.length})
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search official or email..."
                className="w-full sm:w-56 pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-blue-400"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-blue-400"
            >
              <option value="ALL">All Roles</option>
              {roleDefinitions.map((r) => (
                <option key={r.role} value={r.role}>
                  {r.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="p-3.5">Official Name</th>
                <th className="p-3.5">Email &amp; Sign-In</th>
                <th className="p-3.5">Designation / Office</th>
                <th className="p-3.5">Assigned Role</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.map((u) => {
                const roleMeta = roleTitleMap.get(u.role);
                const isActive = u.id === currentUser.id;
                const isLastCaptain =
                  u.role === 'punong_barangay' &&
                  allUsers.filter((x) => x.role === 'punong_barangay').length <= 1;
                const canEditThisPhoto = canManageAccounts || (canEditSettings && isActive);
                const canChangeThisPassword = canManageAccounts || (canEditSettings && isActive);

                return (
                  <tr key={u.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-3.5">
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          disabled={!canEditThisPhoto}
                          onClick={() => canEditThisPhoto && setEditingPhotoUser(u)}
                          className={`relative group shrink-0 ${canEditThisPhoto ? 'cursor-pointer' : 'cursor-default'}`}
                          title={canEditThisPhoto ? 'Upload or take photo' : u.name}
                        >
                          {u.avatar ? (
                            <img
                              src={u.avatar}
                              alt={u.name}
                              className="w-8 h-8 rounded-full object-cover border border-slate-200 shadow-2xs"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-[#E5EFFB] border border-[#C7DCF8] flex items-center justify-center text-[#233B63] font-bold text-xs">
                              {u.name.charAt(u.name.indexOf(' ') + 1) || u.name.charAt(0) || 'U'}
                            </div>
                          )}
                          {canEditThisPhoto && (
                            <div className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#233B63] group-hover:bg-blue-600 text-white flex items-center justify-center shadow-xs">
                              <Camera className="w-2.5 h-2.5" />
                            </div>
                          )}
                        </button>
                        <div>
                          <span className="font-bold text-[#233B63] block">{u.name}</span>
                          <span className="text-[10px] text-slate-400">ID: {u.id}</span>
                        </div>
                      </div>
                    </td>
                    <td className="p-3.5">
                      <div className="text-slate-600 font-mono text-[11px]">{u.email}</div>
                      <div className="mt-1">
                        {u.hasPassword ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                            <Lock className="w-2.5 h-2.5" />
                            Password Set
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                            No Password Yet
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="p-3.5">
                      <div className="text-slate-700 font-medium">{u.designation}</div>
                      {u.committee && (
                        <div className="text-[10px] text-slate-400 mt-0.5">{u.committee}</div>
                      )}
                    </td>
                    <td className="p-3.5">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-50 text-blue-900 border border-blue-200">
                        {roleMeta?.title || u.role}
                      </span>
                    </td>
                    <td className="p-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5 justify-end">
                        {canChangeThisPassword && (
                          <button
                            type="button"
                            onClick={() => openPasswordModal(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-bold transition cursor-pointer"
                            title={u.hasPassword ? 'Change Password' : 'Add Password'}
                          >
                            <KeyRound className="w-3 h-3" />
                            {u.hasPassword ? 'Change Password' : 'Set Password'}
                          </button>
                        )}
                        {canManageAccounts && (
                          <button
                            type="button"
                            onClick={() => openEditUserModal(u)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-blue-700 border border-slate-200 transition cursor-pointer"
                            title="Edit Official Account & Role"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDeleteAccounts && (
                          <button
                            type="button"
                            disabled={isActive || isLastCaptain}
                            onClick={() => setConfirmAction({ kind: 'delete_user', user: u })}
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 disabled:opacity-40 disabled:cursor-not-allowed text-rose-600 border border-rose-200 transition cursor-pointer"
                            title={
                              isActive
                                ? 'Cannot delete active session'
                                : isLastCaptain
                                  ? 'Cannot delete last Punong Barangay'
                                  : 'Delete Official Account'
                            }
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {!canChangeThisPassword && !canManageAccounts && !canDeleteAccounts && (
                          <span className="text-[11px] text-slate-400 font-medium">View only</span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Card Layout */}
        <div className="md:hidden divide-y divide-slate-100">
          {filteredUsers.map((u) => {
            const roleMeta = roleTitleMap.get(u.role);
            const isActive = u.id === currentUser.id;
            const isLastCaptain =
              u.role === 'punong_barangay' &&
              allUsers.filter((x) => x.role === 'punong_barangay').length <= 1;
            const canChangeThisPassword = canManageAccounts || (canEditSettings && isActive);

            return (
              <div key={u.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-[#233B63] truncate">{u.name}</div>
                    <div className="text-[11px] font-mono text-slate-500 truncate">{u.email}</div>
                    <div className="text-xs text-slate-600 mt-0.5">{u.designation}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-900 border border-blue-200 shrink-0">
                    {roleMeta?.shortLabel || u.role}
                  </span>
                </div>

                {(canChangeThisPassword || canManageAccounts || canDeleteAccounts) && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {canChangeThisPassword && (
                      <button
                        type="button"
                        onClick={() => openPasswordModal(u)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 text-[11px] font-bold cursor-pointer"
                      >
                        <KeyRound className="w-3 h-3" />
                        {u.hasPassword ? 'Change Password' : 'Set Password'}
                      </button>
                    )}
                    {canManageAccounts && (
                      <button
                        type="button"
                        onClick={() => openEditUserModal(u)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        Edit
                      </button>
                    )}
                    {canDeleteAccounts && !isActive && !isLastCaptain && (
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ kind: 'delete_user', user: u })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Delete
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Section 2: Role Definitions & Permission Matrix */}
      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="p-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="font-bold text-xs text-[#233B63]">
              User Roles Directory &amp; Module Access Matrix ({roleDefinitions.length} Roles)
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {canManageAccounts
                ? 'Edit or remove roles below, or click any checkmark in the matrix to toggle module access instantly.'
                : !canEditSettings
                  ? 'Role definitions and module access settings are view-only on mobile devices.'
                  : 'Only the Punong Barangay or System Administrator can modify roles and module permissions.'}
            </p>
          </div>
          {canManageAccounts && (
            <button
              type="button"
              onClick={openAddRoleModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EAF3FF] hover:bg-blue-100 text-[#233B63] border border-[#C7DCF8] text-xs font-bold transition cursor-pointer shrink-0 self-start sm:self-auto"
            >
              <ShieldPlus className="w-3.5 h-3.5" />
              New Role
            </button>
          )}
        </div>

        {/* Role Cards Strip (Add / Edit / Delete Roles) */}
        <div className="p-3.5 bg-[#F8FAFC] border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {roleDefinitions.map((rc) => {
            const assignedCount = allUsers.filter((u) => u.role === rc.role).length;
            const moduleCount =
              rc.role === 'punong_barangay'
                ? ENABLED_MODULES.length
                : (rolePermissions[rc.role] || DEFAULT_ROLE_PERMISSIONS[rc.role] || []).filter(
                    (m) => !DISABLED_MODULES.includes(m)
                  ).length;
            const isCaptain = rc.role === 'punong_barangay';

            return (
              <div
                key={rc.role}
                className="bg-white rounded-xl border border-slate-200 p-3 flex items-start justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-extrabold text-[#233B63] truncate">
                      {rc.title}
                    </span>
                    {!rc.isBuiltIn && (
                      <span className="px-1.5 py-0.5 rounded bg-violet-50 text-violet-800 border border-violet-200 text-[9px] font-bold uppercase">
                        Custom
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                    {rc.role} · {assignedCount} official(s) · {moduleCount} module(s)
                  </div>
                  {rc.description && (
                    <p className="text-[11px] text-slate-500 mt-1 line-clamp-1">
                      {rc.description}
                    </p>
                  )}
                </div>

                {canManageAccounts && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditRoleModal(rc)}
                      className="p-1.5 rounded-lg bg-slate-50 hover:bg-blue-50 text-slate-600 hover:text-blue-700 border border-slate-200 transition cursor-pointer"
                      title="Edit Role Name & Permissions"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={isCaptain}
                      onClick={() => setConfirmAction({ kind: 'delete_role', roleDef: rc })}
                      className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 disabled:opacity-35 disabled:cursor-not-allowed text-rose-600 border border-rose-200 transition cursor-pointer"
                      title={isCaptain ? 'Statutory role cannot be deleted' : 'Delete Role'}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Interactive Permission Matrix */}
        <div className="overflow-x-auto">
          <table className="w-full text-center text-xs">
            <thead className="bg-[#F4F7FB] text-slate-500 uppercase text-[10px] border-b border-slate-200">
              <tr>
                <th className="p-3 text-left sticky left-0 bg-[#F4F7FB] z-10">
                  Functional Module
                </th>
                {roleDefinitions.map((rc) => (
                  <th key={rc.role} className="p-3 whitespace-nowrap" title={rc.title}>
                    {rc.shortLabel}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ENABLED_MODULES.map((mod) => (
                <tr key={mod.id} className="hover:bg-slate-50/50">
                  <td className="p-3 text-left font-semibold text-slate-800 sticky left-0 bg-white">
                    {mod.label}
                  </td>
                  {roleDefinitions.map((rc) => {
                    const isAllowed =
                      rc.role === 'punong_barangay' ||
                      (rolePermissions[rc.role] || DEFAULT_ROLE_PERMISSIONS[rc.role] || []).includes(
                        mod.id
                      );
                    const isCaptain = rc.role === 'punong_barangay';

                    return (
                      <td key={rc.role} className="p-3">
                        <button
                          type="button"
                          disabled={isCaptain || !canManageAccounts}
                          onClick={() => {
                            if (canManageAccounts) {
                              toggleRoleModulePermission(rc.role, mod.id);
                            }
                          }}
                          className={`mx-auto w-7 h-7 rounded-lg flex items-center justify-center transition ${
                            isCaptain || !canManageAccounts
                              ? 'cursor-default'
                              : isAllowed
                                ? 'hover:bg-emerald-50 cursor-pointer'
                                : 'hover:bg-slate-100 cursor-pointer'
                          }`}
                          title={
                            isCaptain
                              ? 'Punong Barangay always has full access'
                              : !canEditSettings
                                ? 'Role access settings are view-only on mobile devices'
                                : !isAdminOfficial
                                  ? 'Only Punong Barangay or System Administrator can modify permissions'
                                  : `Toggle ${mod.label} for ${rc.title}`
                          }
                        >
                          {isAllowed ? (
                            <Check className="w-4 h-4 text-emerald-600 mx-auto" />
                          ) : (
                            <X className="w-4 h-4 text-slate-300 mx-auto" />
                          )}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ================================================================ */}
      {/* MODAL 1: ADD / EDIT OFFICIAL ACCOUNT (WITH PASSWORD INPUT)       */}
      {/* ================================================================ */}
      {userModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setUserModalOpen(false)}
            className="fixed inset-0 z-[100] bg-slate-900/45 backdrop-blur-md flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden"
            >
              <div className="px-5 py-4 bg-[#F8FAFC] border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-extrabold text-[#233B63]">
                    {editingUser ? 'Edit Official Account & Role' : 'Add New Official Account'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Assign a barangay position role and configure official sign-in password
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  aria-label="Close account editor"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 md:p-1.5 bg-white md:bg-transparent border border-slate-200 md:border-transparent rounded-xl md:rounded-lg hover:bg-slate-200/70 text-slate-700 md:text-slate-500 text-xs font-bold shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  <span className="md:hidden">Close</span>
                </button>
              </div>

              <form onSubmit={handleSaveUser} className="overflow-y-auto p-5 space-y-3.5">
                {userModalError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
                    {userModalError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-[#233B63] mb-1">
                      Official Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={userName}
                      onChange={(e) => setUserName(e.target.value)}
                      placeholder="e.g., Hon. Elena M. Bautista"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-blue-400"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-[#233B63] mb-1">
                      Official Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={userEmail}
                      onChange={(e) => setUserEmail(e.target.value)}
                      placeholder="official@barangay.gov.ph"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-blue-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#233B63] mb-1">
                      Designation / Office *
                    </label>
                    <input
                      type="text"
                      required
                      value={userDesignation}
                      onChange={(e) => setUserDesignation(e.target.value)}
                      placeholder="e.g., SK Chairperson"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-blue-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#233B63] mb-1">
                      Assigned System Role *
                    </label>
                    <select
                      value={userRole}
                      onChange={(e) => setUserRole(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-blue-400"
                    >
                      {roleDefinitions.map((r) => (
                        <option key={r.role} value={r.role}>
                          {r.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-[#233B63] mb-1">
                      Committee / Unit (Optional)
                    </label>
                    <input
                      type="text"
                      value={userCommittee}
                      onChange={(e) => setUserCommittee(e.target.value)}
                      placeholder="e.g., Committee on Youth & Sports Development"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-blue-400"
                    />
                  </div>
                </div>

                {/* Password Setup Section */}
                <div className="rounded-xl bg-[#F4F7FB] border border-slate-200 p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#233B63]">
                      <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                      <span>
                        {editingUser
                          ? 'Update Sign-In Password (Optional)'
                          : 'Set Official Sign-In Password'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowUserPassword((v) => !v)}
                      className="text-[11px] font-semibold text-blue-700 hover:text-blue-900 inline-flex items-center gap-1 cursor-pointer"
                    >
                      {showUserPassword ? (
                        <>
                          <EyeOff className="w-3 h-3" /> Hide
                        </>
                      ) : (
                        <>
                          <Eye className="w-3 h-3" /> Show
                        </>
                      )}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        {editingUser ? 'New Password' : 'Password (min. 8 chars)'}
                      </label>
                      <input
                        type={showUserPassword ? 'text' : 'password'}
                        value={userPassword}
                        onChange={(e) => setUserPasswordInput(e.target.value)}
                        placeholder={editingUser ? 'Leave blank to keep current' : 'Minimum 8 characters'}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-blue-400"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Confirm Password
                      </label>
                      <input
                        type={showUserPassword ? 'text' : 'password'}
                        value={userConfirmPassword}
                        onChange={(e) => setUserConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-blue-400"
                      />
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Passwords are hashed on the server before storage and can be used immediately in the Official Barangay Sign-In window.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setUserModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingUser}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#233B63] hover:bg-[#1a2d4c] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                  >
                    {isSavingUser ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {editingUser ? 'Save Changes' : 'Create Official Account'}
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* ================================================================ */}
      {/* MODAL 2: SET / CHANGE PASSWORD FOR AN OFFICIAL                   */}
      {/* ================================================================ */}
      {passwordTargetUser &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setPasswordTargetUser(null)}
            className="fixed inset-0 z-[100] bg-slate-900/45 backdrop-blur-md flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden"
            >
              <div className="px-5 py-4 bg-gradient-to-r from-[#FFF6E5] via-[#F8FAFC] to-[#EAF3FF] border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-white border border-amber-200 flex items-center justify-center text-amber-700">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-[#233B63]">
                      {passwordTargetUser.hasPassword ? 'Change Official Password' : 'Set Official Password'}
                    </h3>
                    <p className="text-[11px] text-slate-600">{passwordTargetUser.name}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPasswordTargetUser(null)}
                  aria-label="Close password dialog"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 md:p-1.5 bg-white md:bg-transparent border border-slate-200 md:border-transparent rounded-xl md:rounded-lg hover:bg-white/80 text-slate-700 md:text-slate-500 text-xs font-bold shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  <span className="md:hidden">Close</span>
                </button>
              </div>

              <form onSubmit={handleSavePasswordOnly} className="p-5 space-y-4">
                <div className="px-3 py-2 rounded-xl bg-[#F4F7FB] border border-slate-200 text-xs text-slate-600">
                  Sign-In Email:{' '}
                  <strong className="font-mono text-[#233B63]">{passwordTargetUser.email}</strong>
                </div>

                {passwordModalError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
                    {passwordModalError}
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-[#233B63]">
                      New Password (min. 8 characters) *
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      className="text-[11px] font-semibold text-blue-700 hover:text-blue-900 inline-flex items-center gap-1 cursor-pointer"
                    >
                      {showNewPassword ? (
                        <>
                          <EyeOff className="w-3 h-3" /> Hide
                        </>
                      ) : (
                        <>
                          <Eye className="w-3 h-3" /> Show
                        </>
                      )}
                    </button>
                  </div>
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={newPasswordInput}
                    onChange={(e) => setNewPasswordInput(e.target.value)}
                    placeholder="Enter a strong password"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-blue-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#233B63] mb-1">
                    Confirm Password *
                  </label>
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={confirmNewPasswordInput}
                    onChange={(e) => setConfirmNewPasswordInput(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-blue-400"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setPasswordTargetUser(null)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingPassword}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#233B63] hover:bg-[#1a2d4c] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                  >
                    {isSavingPassword ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving...
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-3.5 h-3.5" /> Save Password
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* ================================================================ */}
      {/* MODAL 3: ADD / EDIT USER ROLE & PERMISSIONS                      */}
      {/* ================================================================ */}
      {roleModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setRoleModalOpen(false)}
            className="fixed inset-0 z-[100] bg-slate-900/45 backdrop-blur-md flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden"
            >
              <div className="px-5 py-4 bg-[#F8FAFC] border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-extrabold text-[#233B63]">
                    {editingRole ? `Edit Role: ${editingRole.title}` : 'Create Custom User Role'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Define the role title and select which BPMS modules this role can access
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRoleModalOpen(false)}
                  aria-label="Close role editor"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 md:p-1.5 bg-white md:bg-transparent border border-slate-200 md:border-transparent rounded-xl md:rounded-lg hover:bg-slate-200/70 text-slate-700 md:text-slate-500 text-xs font-bold shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  <span className="md:hidden">Close</span>
                </button>
              </div>

              <form onSubmit={handleSaveRole} className="overflow-y-auto p-5 space-y-4">
                {roleModalError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
                    {roleModalError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#233B63] mb-1">
                      Role Title *
                    </label>
                    <input
                      type="text"
                      required
                      value={roleTitle}
                      onChange={(e) => {
                        setRoleTitle(e.target.value);
                        if (!editingRole && !roleShortLabel) {
                          setRoleShortLabel(e.target.value.slice(0, 14));
                        }
                      }}
                      placeholder="e.g., SK Chairperson"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-blue-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#233B63] mb-1">
                      Short Column Label *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={18}
                      value={roleShortLabel}
                      onChange={(e) => setRoleShortLabel(e.target.value)}
                      placeholder="e.g., SK Chair"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-blue-400"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-[#233B63] mb-1">
                      Description (Optional)
                    </label>
                    <input
                      type="text"
                      value={roleDescription}
                      onChange={(e) => setRoleDescription(e.target.value)}
                      placeholder="e.g., Youth governance, community events, and Ayuda coordination"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-blue-400"
                    />
                  </div>
                </div>

                {/* Module Access Checkboxes */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-[#233B63]">
                      Permitted Modules
                    </label>
                    {editingRole?.role !== 'punong_barangay' && (
                      <div className="flex items-center gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() =>
                            setRoleSelectedModules(ENABLED_MODULES.map((m) => m.id))
                          }
                          className="font-semibold text-blue-700 hover:underline cursor-pointer"
                        >
                          Select All
                        </button>
                        <span className="text-slate-300">|</span>
                        <button
                          type="button"
                          onClick={() => setRoleSelectedModules(['dashboard'])}
                          className="font-semibold text-slate-500 hover:underline cursor-pointer"
                        >
                          Dashboard Only
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 rounded-xl bg-[#F8FAFC] border border-slate-200 max-h-56 overflow-y-auto">
                    {ENABLED_MODULES.map((mod) => {
                      const locked =
                        mod.id === 'dashboard' || editingRole?.role === 'punong_barangay';
                      const checked =
                        editingRole?.role === 'punong_barangay' ||
                        roleSelectedModules.includes(mod.id);
                      return (
                        <label
                          key={mod.id}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs border transition ${
                            checked
                              ? 'bg-white border-blue-200 text-[#233B63] font-semibold'
                              : 'bg-transparent border-transparent text-slate-600'
                          } ${locked ? 'opacity-75 cursor-default' : 'cursor-pointer hover:bg-white'}`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={locked}
                            onChange={() => toggleRoleModalModule(mod.id)}
                            className="rounded border-slate-300 text-[#233B63] focus:ring-blue-500"
                          />
                          <span className="truncate">{mod.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setRoleModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#233B63] hover:bg-[#1a2d4c] text-white text-xs font-bold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {editingRole ? 'Save Role Changes' : 'Create User Role'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* ================================================================ */}
      {/* MODAL 4: CONFIRM DELETE USER / ROLE / RESET MATRIX               */}
      {/* ================================================================ */}
      {confirmAction &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setConfirmAction(null)}
            className="fixed inset-0 z-[100] bg-slate-900/45 backdrop-blur-md flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden"
            >
              <div className="px-5 py-4 bg-rose-50/70 border-b border-rose-200/70 flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-rose-900">
                  {confirmAction.kind === 'delete_user'
                    ? 'Delete Official Account?'
                    : confirmAction.kind === 'delete_role'
                      ? 'Delete User Role?'
                      : 'Reset Default Permission Matrix?'}
                </h3>
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  aria-label="Close confirmation dialog"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 md:p-1.5 bg-white md:bg-transparent border border-rose-200 md:border-transparent rounded-xl md:rounded-lg hover:bg-rose-100 text-rose-700 text-xs font-bold shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  <span className="md:hidden">Close</span>
                </button>
              </div>
              <div className="p-5 space-y-4">
                <p className="text-xs text-slate-600 leading-relaxed">
                  {confirmAction.kind === 'delete_user' ? (
                    <>
                      This will permanently remove{' '}
                      <strong className="text-slate-900">{confirmAction.user.name}</strong> (
                      <span className="font-mono">{confirmAction.user.email}</span>) and revoke
                      their login credentials.
                    </>
                  ) : confirmAction.kind === 'delete_role' ? (
                    <>
                      This will permanently remove the{' '}
                      <strong className="text-slate-900">{confirmAction.roleDef.title}</strong>{' '}
                      role from the permission matrix. Any officials currently assigned to it must
                      be reassigned first.
                    </>
                  ) : (
                    <>
                      This will restore the default statutory RA 7160 role definitions and module
                      access matrix.
                    </>
                  )}
                </p>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmAction(null)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExecuteConfirm()}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Confirm
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {editingPhotoUser && (
        <PhotoCaptureModal
          isOpen={true}
          onClose={() => setEditingPhotoUser(null)}
          onSave={(photoUrl) => {
            updateUserAvatar(editingPhotoUser.id, photoUrl);
            setEditingPhotoUser(null);
          }}
          onRemove={() => {
            updateUserAvatar(editingPhotoUser.id, '');
            setEditingPhotoUser(null);
          }}
          currentPhoto={editingPhotoUser.avatar}
          title={`Profile Photo - ${editingPhotoUser.name}`}
          subtitle="Upload an image file or take a live photo with camera"
        />
      )}
    </div>
  );
};
