import { useEffect, useState } from 'react';
import { User, KeyRound, Store, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import apiClient from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function SettingsPage() {
  const { user, updateUser } = useAuth();

  const [profile, setProfile] = useState({
    fullName: user?.fullName || '',
    email: user?.email || '',
    phone: user?.phone || ''
  });
  const [profileStatus, setProfileStatus] = useState({ type: '', text: '' });
  const [savingProfile, setSavingProfile] = useState(false);

  const [passwords, setPasswords] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [passwordStatus, setPasswordStatus] = useState({ type: '', text: '' });
  const [savingPassword, setSavingPassword] = useState(false);

  const [storeInfo, setStoreInfo] = useState(null);
  const [storeStatus, setStoreStatus] = useState({ type: '', text: '' });
  const [savingStore, setSavingStore] = useState(false);

  useEffect(() => {
    apiClient
      .get('/api/owner/settings')
      .then((res) => {
        if (res.data?.data) setStoreInfo(res.data.data);
      })
      .catch(() => {});
  }, []);

  async function handleProfileSave(e) {
    e.preventDefault();
    setProfileStatus({ type: '', text: '' });
    if (profile.fullName.trim().length < 2) {
      setProfileStatus({ type: 'error', text: 'Full name must be at least 2 characters.' });
      return;
    }
    setSavingProfile(true);
    try {
      const res = await apiClient.put('/api/v1/auth/profile', {
        fullName: profile.fullName.trim(),
        email: profile.email.trim(),
        phone: profile.phone.trim() || null
      });
      updateUser(res.data.data.user);
      setProfileStatus({ type: 'success', text: 'Owner profile updated successfully.' });
    } catch (err) {
      setProfileStatus({
        type: 'error',
        text: err?.response?.data?.message || 'Could not update profile.'
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePasswordSave(e) {
    e.preventDefault();
    setPasswordStatus({ type: '', text: '' });
    if (passwords.newPassword.length < 6) {
      setPasswordStatus({ type: 'error', text: 'New password must be at least 6 characters.' });
      return;
    }
    if (passwords.newPassword !== passwords.confirmPassword) {
      setPasswordStatus({ type: 'error', text: 'New password and confirmation do not match.' });
      return;
    }

    setSavingPassword(true);
    try {
      await apiClient.put('/api/v1/auth/password', {
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword
      });
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordStatus({ type: 'success', text: 'Password updated successfully.' });
    } catch (err) {
      setPasswordStatus({
        type: 'error',
        text: err?.response?.data?.message || 'Could not update password.'
      });
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleStoreSave(e) {
    e.preventDefault();
    if (!storeInfo) return;
    setStoreStatus({ type: '', text: '' });
    setSavingStore(true);
    try {
      const res = await apiClient.put('/api/owner/settings', {
        storeName: storeInfo.storeName,
        storeAddress: storeInfo.storeAddress,
        storePhone: storeInfo.storePhone,
        storeEmail: storeInfo.storeEmail || null,
        taxNumber: storeInfo.taxNumber,
        currencySymbol: storeInfo.currencySymbol,
        defaultTaxRate: Number(storeInfo.defaultTaxRate)
      });
      setStoreInfo(res.data.data);
      setStoreStatus({ type: 'success', text: 'Store settings saved.' });
    } catch (err) {
      setStoreStatus({
        type: 'error',
        text: err?.response?.data?.message || 'Could not save store settings.'
      });
    } finally {
      setSavingStore(false);
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900">Owner Settings</h2>
        <p className="text-sm text-slate-600">Manage your owner profile, password, and shared store information.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Owner Profile */}
        <form onSubmit={handleProfileSave} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <User className="w-4 h-4 text-brand-600" />
            <span>Owner Profile</span>
          </div>

          {profileStatus.text && (
            <div
              className={`text-xs rounded-lg px-3 py-2 flex items-center gap-2 ${
                profileStatus.type === 'success'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border border-rose-200'
              }`}
            >
              {profileStatus.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{profileStatus.text}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              value={profile.fullName}
              onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              value={profile.email}
              onChange={(e) => setProfile({ ...profile, email: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
            <input
              type="text"
              value={profile.phone}
              onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
            />
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium disabled:opacity-60"
          >
            {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Save Profile</span>
          </button>
        </form>

        {/* Password Update */}
        <form onSubmit={handlePasswordSave} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <KeyRound className="w-4 h-4 text-brand-600" />
            <span>Update Password</span>
          </div>

          {passwordStatus.text && (
            <div
              className={`text-xs rounded-lg px-3 py-2 flex items-center gap-2 ${
                passwordStatus.type === 'success'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border border-rose-200'
              }`}
            >
              {passwordStatus.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{passwordStatus.text}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Current Password</label>
            <input
              type="password"
              value={passwords.currentPassword}
              onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">New Password</label>
            <input
              type="password"
              value={passwords.newPassword}
              onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Confirm New Password</label>
            <input
              type="password"
              value={passwords.confirmPassword}
              onChange={(e) => setPasswords({ ...passwords, confirmPassword: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              required
            />
          </div>

          <button
            type="submit"
            disabled={savingPassword}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-sm font-medium disabled:opacity-60"
          >
            {savingPassword && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Change Password</span>
          </button>
        </form>
      </div>

      {/* Store Settings */}
      {storeInfo && (
        <form onSubmit={handleStoreSave} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Store className="w-4 h-4 text-brand-600" />
            <span>Store Information (Shared with Website 1)</span>
          </div>

          {storeStatus.text && (
            <div
              className={`text-xs rounded-lg px-3 py-2 flex items-center gap-2 ${
                storeStatus.type === 'success'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border border-rose-200'
              }`}
            >
              {storeStatus.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{storeStatus.text}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Store Name</label>
              <input
                type="text"
                value={storeInfo.storeName || ''}
                onChange={(e) => setStoreInfo({ ...storeInfo, storeName: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tax / GST Number</label>
              <input
                type="text"
                value={storeInfo.taxNumber || ''}
                onChange={(e) => setStoreInfo({ ...storeInfo, taxNumber: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Store Phone</label>
              <input
                type="text"
                value={storeInfo.storePhone || ''}
                onChange={(e) => setStoreInfo({ ...storeInfo, storePhone: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Default Tax Rate (%)</label>
              <input
                type="number"
                step="0.01"
                value={storeInfo.defaultTaxRate ?? 5}
                onChange={(e) => setStoreInfo({ ...storeInfo, defaultTaxRate: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingStore}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium disabled:opacity-60"
          >
            {savingStore && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Save Store Info</span>
          </button>
        </form>
      )}
    </div>
  );
}
