import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useApi } from '@/context/useApi';
import type { UserProfile } from '@/types/api';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { KeyRound, UserCircle } from 'lucide-react';

const MIN_PASSWORD_LENGTH = 4;

export const MyAccountCard: React.FC = () => {
  const { getProfile, updateProfilePreferences, changePassword } = useApi();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isSavingPrefs, setIsSavingPrefs] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  useEffect(() => {
    let ignore = false;
    getProfile()
      .then((p) => {
        if (!ignore) setProfile(p);
      })
      .catch((err: unknown) => {
        if (!ignore) toast.error(err instanceof Error ? err.message : 'No se pudo cargar el perfil');
      });
    return () => {
      ignore = true;
    };
  }, [getProfile]);

  const hasEmail = Boolean(profile?.email);

  // Optimistic update: flip immediately and revert if the request fails.
  const handleToggleAlerts = async (enabled: boolean) => {
    if (!profile) return;
    const previous = profile.emailAlertsEnabled;
    setProfile({ ...profile, emailAlertsEnabled: enabled });
    setIsSavingPrefs(true);
    try {
      const updated = await updateProfilePreferences({ emailAlertsEnabled: enabled });
      setProfile(updated);
      toast.success(
        updated.emailAlertsEnabled
          ? 'Alertas por mail activadas'
          : 'Alertas por mail desactivadas'
      );
    } catch (err) {
      setProfile((p) => (p ? { ...p, emailAlertsEnabled: previous } : p));
      toast.error(err instanceof Error ? err.message : 'No se pudieron guardar las preferencias');
    } finally {
      setIsSavingPrefs(false);
    }
  };

  const newPasswordError =
    newPassword && newPassword.length < MIN_PASSWORD_LENGTH
      ? `Debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres`
      : null;
  const confirmError = confirmPassword && confirmPassword !== newPassword ? 'Las contraseñas no coinciden' : null;
  const canSubmitPassword =
    currentPassword.length > 0 &&
    newPassword.length >= MIN_PASSWORD_LENGTH &&
    confirmPassword === newPassword &&
    !isChangingPassword;

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmitPassword) return;
    setIsChangingPassword(true);
    try {
      await changePassword(currentPassword, newPassword);
      toast.success('Contraseña actualizada');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo cambiar la contraseña');
    } finally {
      setIsChangingPassword(false);
    }
  };

  return (
    <Card className="border-border shadow-sm">
      <CardHeader>
        <CardTitle className="text-lg font-bold flex items-center gap-2">
          <UserCircle className="h-5 w-5 text-primary" />
          Mi cuenta
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="account-username">Usuario</Label>
            <Input id="account-username" value={profile?.username ?? ''} readOnly className="bg-muted/50" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="account-email">Email</Label>
            <Input id="account-email" value={profile?.email ?? ''} readOnly className="bg-muted/50" />
          </div>
        </div>

        {/* The Switch is nested in the Label so clicking the text toggles it. */}
        <Label className="flex items-start justify-between gap-4 rounded-lg border border-border/80 bg-muted/20 p-4">
          <div className="flex flex-col gap-1">
            <span id="account-alerts-label">Recibir alertas de vencimientos por mail</span>
            <p className="text-xs font-normal text-muted-foreground">
              {hasEmail
                ? 'Te avisaremos por mail cuando haya gastos próximos a vencer.'
                : 'Tu cuenta no tiene un email asociado, por lo que no puedes recibir alertas.'}
            </p>
          </div>
          <Switch
            aria-labelledby="account-alerts-label"
            checked={profile?.emailAlertsEnabled ?? false}
            onCheckedChange={handleToggleAlerts}
            disabled={!profile || !hasEmail || isSavingPrefs}
          />
        </Label>

        <Separator />

        <form onSubmit={handleChangePassword} className="flex flex-col gap-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <KeyRound className="h-4 w-4 text-primary" />
            Cambiar contraseña
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="current-password">Contraseña actual</Label>
              <Input
                id="current-password"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                disabled={isChangingPassword}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="new-password">Nueva contraseña</Label>
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                disabled={isChangingPassword}
                aria-invalid={newPasswordError ? true : undefined}
              />
              {newPasswordError && <p className="text-xs text-destructive">{newPasswordError}</p>}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="confirm-password">Confirmar nueva contraseña</Label>
              <Input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={isChangingPassword}
                aria-invalid={confirmError ? true : undefined}
              />
              {confirmError && <p className="text-xs text-destructive">{confirmError}</p>}
            </div>
          </div>
          <div>
            <Button type="submit" disabled={!canSubmitPassword}>
              {isChangingPassword ? 'Guardando...' : 'Cambiar contraseña'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
};
