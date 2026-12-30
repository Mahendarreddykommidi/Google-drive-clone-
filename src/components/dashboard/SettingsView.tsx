import { useState } from 'react';
import { Check, Moon, Sun, Monitor } from 'lucide-react';
import { toast } from 'sonner';
import { profileUpdateSchema } from '../../schemas/drive';
import { cn, formatBytes } from '../../lib/utils';
import type { Profile, ThemeMode, ViewMode } from '../../types/drive';

interface SettingsViewProps {
  profile: Profile;
  theme: ThemeMode;
  viewMode: ViewMode;
  compactDensity: boolean;
  emailNotifications: boolean;
  onUpdateProfile: (fullName: string) => Promise<void>;
  onChangeTheme: (theme: ThemeMode) => void;
  onChangeView: (view: ViewMode) => void;
  onChangeDensity: (compact: boolean) => void;
  onChangeNotifications: (enabled: boolean) => void;
}

export function SettingsView({
  profile,
  theme,
  viewMode,
  compactDensity,
  emailNotifications,
  onUpdateProfile,
  onChangeTheme,
  onChangeView,
  onChangeDensity,
  onChangeNotifications,
}: SettingsViewProps) {
  const [name, setName] = useState(profile.fullName);
  const [saving, setSaving] = useState(false);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = profileUpdateSchema.safeParse({ fullName: name });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || 'Invalid name.');
      return;
    }
    setSaving(true);
    try {
      await onUpdateProfile(parsed.data.fullName);
      toast.success('Profile updated.');
    } catch {
      toast.error('Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 pt-3 pb-12 sm:px-6">
      <div className="mx-auto max-w-2xl">
        <h1 className="font-display text-2xl font-normal text-[#1F1F1F] dark:text-[#E3E3E3]">
          Settings
        </h1>
        <p className="mt-1 text-xs text-[#5F6368] dark:text-[#A8ACB3]">
          Manage your account profile, appearance, and workspace preferences.
        </p>

        <div className="mt-6 space-y-5">
          {/* Account */}
          <section className="rounded-3xl border border-[#E0E3E7] bg-white p-6 dark:border-[#3C4043] dark:bg-[#1E1F20]">
            <h2 className="font-display text-sm font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]">
              Profile
            </h2>
            <form onSubmit={handleSaveName} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#5F6368] dark:text-[#A8ACB3]">
                  Display name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={120}
                  className="w-full rounded-xl border border-[#DADCE0] bg-white px-3.5 py-2.5 text-sm text-[#1F1F1F] outline-none focus:border-[#0B57D0] dark:border-[#4A4D51] dark:bg-[#131314] dark:text-[#E3E3E3]"
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="text-xs font-medium text-[#5F6368] dark:text-[#A8ACB3]">
                    Email address
                  </div>
                  <div className="mt-1 text-sm text-[#1F1F1F] dark:text-[#E3E3E3]">
                    {profile.email}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium text-[#5F6368] dark:text-[#A8ACB3]">
                    Storage plan
                  </div>
                  <div className="mt-1 text-sm text-[#1F1F1F] tabular-nums dark:text-[#E3E3E3]">
                    {formatBytes(profile.storageQuotaBytes, 0)} quota
                  </div>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving || name.trim() === profile.fullName}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0B57D0] px-5 py-2 text-xs font-medium text-white hover:bg-[#0842A0] disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  {saving ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          </section>

          {/* Appearance */}
          <section className="rounded-3xl border border-[#E0E3E7] bg-white p-6 dark:border-[#3C4043] dark:bg-[#1E1F20]">
            <h2 className="font-display text-sm font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]">
              Appearance
            </h2>
            <div className="mt-4 grid grid-cols-3 gap-3">
              {[
                { id: 'light' as ThemeMode, label: 'Light', icon: Sun },
                { id: 'dark' as ThemeMode, label: 'Dark', icon: Moon },
                { id: 'system' as ThemeMode, label: 'System', icon: Monitor },
              ].map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChangeTheme(id)}
                  className={cn(
                    'flex items-center justify-center gap-2 rounded-2xl border py-3 text-sm font-medium transition-colors',
                    theme === id
                      ? 'border-[#0B57D0] bg-[#C2E7FF]/70 text-[#001D35] dark:border-[#A8C7FA] dark:bg-[#004A77]/60 dark:text-[#E3E3E3]'
                      : 'border-[#DADCE0] text-[#444746] hover:bg-[#F0F4F9] dark:border-[#3C4043] dark:text-[#C4C7C5] dark:hover:bg-[#282A2C]'
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              ))}
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-[#F0F4F9] pt-4 dark:border-[#282A2C]">
              <div>
                <div className="text-sm font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
                  Default layout
                </div>
                <div className="text-xs text-[#5F6368] dark:text-[#A8ACB3]">
                  Choose how folders and files appear by default.
                </div>
              </div>
              <div className="flex rounded-full border border-[#DADCE0] p-0.5 dark:border-[#3C4043]">
                {(['grid', 'list'] as ViewMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onChangeView(m)}
                    className={cn(
                      'rounded-full px-3.5 py-1 text-xs font-medium capitalize',
                      viewMode === m
                        ? 'bg-[#C2E7FF] text-[#001D35] dark:bg-[#004A77] dark:text-[#E3E3E3]'
                        : 'text-[#5F6368]'
                    )}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[#F0F4F9] pt-4 dark:border-[#282A2C]">
              <div>
                <div className="text-sm font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
                  Compact table rows
                </div>
                <div className="text-xs text-[#5F6368] dark:text-[#A8ACB3]">
                  Tighter row spacing in list view.
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={compactDensity}
                onClick={() => onChangeDensity(!compactDensity)}
                className={cn(
                  'relative h-6 w-11 rounded-full transition-colors',
                  compactDensity ? 'bg-[#0B57D0]' : 'bg-[#DADCE0] dark:bg-[#3C4043]'
                )}
              >
                <span
                  className={cn(
                    'block h-4.5 w-4.5 translate-y-0.5 rounded-full bg-white shadow transition-transform',
                    compactDensity ? 'translate-x-5.5' : 'translate-x-1'
                  )}
                />
              </button>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[#F0F4F9] pt-4 dark:border-[#282A2C]">
              <div>
                <div className="text-sm font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
                  Activity notifications
                </div>
                <div className="text-xs text-[#5F6368] dark:text-[#A8ACB3]">
                  Alert when items are shared or uploads complete.
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={emailNotifications}
                onClick={() => onChangeNotifications(!emailNotifications)}
                className={cn(
                  'relative h-6 w-11 rounded-full transition-colors',
                  emailNotifications ? 'bg-[#0B57D0]' : 'bg-[#DADCE0] dark:bg-[#3C4043]'
                )}
              >
                <span
                  className={cn(
                    'block h-4.5 w-4.5 translate-y-0.5 rounded-full bg-white shadow transition-transform',
                    emailNotifications ? 'translate-x-5.5' : 'translate-x-1'
                  )}
                />
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
