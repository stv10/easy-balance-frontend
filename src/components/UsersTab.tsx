import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useApi } from '@/context/useApi';
import type { AdminUser, Invitation } from '@/types/api';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Copy, Loader2, MailPlus, RefreshCw, Trash2, UserPlus, Users, X } from 'lucide-react';

const formatDate = (iso: string) => new Date(iso).toLocaleDateString('es-AR');

const errorMessage = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

export const UsersTab: React.FC = () => {
  const {
    username,
    getAdminUsers,
    updateUserStatus,
    deleteUser,
    getAdminInvitations,
    createInvitation,
    resendInvitation,
    deleteInvitation,
  } = useApi();

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [emailInput, setEmailInput] = useState('');
  const [isInviting, setIsInviting] = useState(false);
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set());
  // The selected item and the dialog's open flag are separate so the displayed name
  // stays stable while the close animation plays.
  const [userToDelete, setUserToDelete] = useState<AdminUser | null>(null);
  const [isDeleteUserOpen, setIsDeleteUserOpen] = useState(false);
  const [invitationToCancel, setInvitationToCancel] = useState<Invitation | null>(null);
  const [isCancelInvitationOpen, setIsCancelInvitationOpen] = useState(false);
  const [manualLink, setManualLink] = useState('');
  const [isManualLinkOpen, setIsManualLinkOpen] = useState(false);

  const setBusy = (id: string, busy: boolean) =>
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });

  const reloadInvitations = useCallback(async () => {
    setInvitations(await getAdminInvitations());
  }, [getAdminInvitations]);

  useEffect(() => {
    let ignore = false;
    Promise.all([getAdminUsers(), getAdminInvitations()])
      .then(([u, i]) => {
        if (ignore) return;
        setUsers(u);
        setInvitations(i);
      })
      .catch((err: unknown) => {
        if (!ignore) toast.error(errorMessage(err, 'No se pudieron cargar los datos'));
      })
      .finally(() => {
        if (!ignore) setIsLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [getAdminUsers, getAdminInvitations]);

  const reportInvitationResult = (inv: Invitation, sentMessage: string) => {
    if (inv.emailSent) {
      toast.success(sentMessage);
    } else {
      toast.warning('La invitación se guardó, pero no se pudo enviar el mail. Copia el link para compartirlo.');
    }
  };

  // Runs separately from the action that triggered it so a refresh failure is not
  // reported as a failed create/resend.
  const refreshInvitations = async () => {
    try {
      await reloadInvitations();
    } catch {
      toast.error('No se pudo actualizar la lista');
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = emailInput.trim();
    if (!email) return;
    setIsInviting(true);
    let created: Invitation;
    try {
      created = await createInvitation(email);
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudo crear la invitación'));
      setIsInviting(false);
      return;
    }
    setEmailInput('');
    reportInvitationResult(created, `Invitación enviada a ${created.email}`);
    setIsInviting(false);
    await refreshInvitations();
  };

  const handleCopy = async (inv: Invitation) => {
    // navigator.clipboard is undefined on plain-http origins.
    try {
      if (!navigator.clipboard) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(inv.inviteUrl);
      toast.success('Link copiado');
    } catch {
      setManualLink(inv.inviteUrl);
      setIsManualLinkOpen(true);
    }
  };

  const handleResend = async (inv: Invitation) => {
    setBusy(inv.id, true);
    let updated: Invitation;
    try {
      updated = await resendInvitation(inv.id);
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudo reenviar la invitación'));
      setBusy(inv.id, false);
      return;
    }
    reportInvitationResult(updated, `Invitación reenviada a ${updated.email}`);
    setBusy(inv.id, false);
    await refreshInvitations();
  };

  const handleCancelInvitation = async () => {
    const inv = invitationToCancel;
    if (!inv) return;
    setIsCancelInvitationOpen(false);
    setBusy(inv.id, true);
    try {
      await deleteInvitation(inv.id);
      setInvitations((prev) => prev.filter((i) => i.id !== inv.id));
      toast.success('Invitación cancelada');
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudo cancelar la invitación'));
    } finally {
      setBusy(inv.id, false);
    }
  };

  const handleToggleEnabled = async (user: AdminUser, enabled: boolean) => {
    setBusy(user.id, true);
    try {
      const updated = await updateUserStatus(user.id, enabled);
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      toast.success(enabled ? `${user.username} fue activado` : `${user.username} fue desactivado`);
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudo actualizar el usuario'));
    } finally {
      setBusy(user.id, false);
    }
  };

  const handleDeleteUser = async () => {
    const user = userToDelete;
    if (!user) return;
    setIsDeleteUserOpen(false);
    setBusy(user.id, true);
    try {
      await deleteUser(user.id);
      setUsers((prev) => prev.filter((u) => u.id !== user.id));
      toast.success(`Usuario ${user.username} eliminado`);
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudo eliminar el usuario'));
    } finally {
      setBusy(user.id, false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Invite */}
      <Card className="border-border shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg font-bold flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-primary" />
            Invitar nuevo usuario
          </CardTitle>
          <CardDescription>
            Se enviará un mail con un link para que la persona cree su cuenta.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleInvite} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex flex-col gap-1.5 flex-1 max-w-md">
              <Label htmlFor="invite-email-input">Email</Label>
              <Input
                id="invite-email-input"
                type="email"
                placeholder="persona@ejemplo.com"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                disabled={isInviting}
                required
              />
            </div>
            <Button type="submit" disabled={isInviting || !emailInput.trim()} className="h-9">
              <MailPlus className="h-4 w-4 mr-1.5" />
              {isInviting ? 'Enviando...' : 'Enviar invitación'}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Pending invitations */}
      <Card className="border-border shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg font-bold flex items-center gap-2">
            <MailPlus className="h-5 w-5 text-primary" />
            Invitaciones pendientes
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border border-border overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Email</TableHead>
                  <TableHead className="w-48">Vence</TableHead>
                  <TableHead className="w-36 text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={3} className="h-20 text-center text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin inline-block mr-2" />
                      Cargando...
                    </TableCell>
                  </TableRow>
                ) : invitations.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="h-20 text-center text-sm text-muted-foreground">
                      No hay invitaciones pendientes
                    </TableCell>
                  </TableRow>
                ) : (
                  invitations.map((inv) => (
                    <TableRow key={inv.id}>
                      <TableCell className="text-sm font-medium">
                        <div className="flex flex-wrap items-center gap-2">
                          {inv.email}
                          {!inv.emailSent && (
                            <Badge variant="outline" className="text-[10px] font-normal border-amber-500/40 text-amber-600 dark:text-amber-400">
                              Mail no enviado
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        <div className="flex flex-wrap items-center gap-2">
                          {formatDate(inv.expiresAt)}
                          {inv.expired && (
                            <Badge variant="destructive" className="text-[10px] font-normal">
                              Vencida
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            type="button"
                            className="h-8 w-8 text-muted-foreground/75 hover:text-primary"
                            onClick={() => handleCopy(inv)}
                            title="Copiar link"
                          >
                            <Copy className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            type="button"
                            className="h-8 w-8 text-muted-foreground/75 hover:text-primary"
                            onClick={() => handleResend(inv)}
                            disabled={busyIds.has(inv.id)}
                            title="Reenviar invitación"
                          >
                            <RefreshCw className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            type="button"
                            className="h-8 w-8 text-muted-foreground/75 hover:text-destructive"
                            onClick={() => {
                              setInvitationToCancel(inv);
                              setIsCancelInvitationOpen(true);
                            }}
                            disabled={busyIds.has(inv.id)}
                            title="Cancelar invitación"
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Registered users */}
      <Card className="border-border shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg font-bold flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            Usuarios registrados
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border border-border overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Usuario</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead className="w-24">Rol</TableHead>
                  <TableHead className="w-24">Estado</TableHead>
                  <TableHead className="w-32">Alta</TableHead>
                  <TableHead className="w-16 text-right"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-20 text-center text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin inline-block mr-2" />
                      Cargando...
                    </TableCell>
                  </TableRow>
                ) : users.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-20 text-center text-sm text-muted-foreground">
                      No hay usuarios registrados
                    </TableCell>
                  </TableRow>
                ) : (
                  users.map((user) => {
                    const isSelf = user.username === username;
                    const isProtected = isSelf || user.role === 'ADMIN';
                    return (
                      <TableRow key={user.id}>
                        <TableCell className="text-sm font-medium">
                          {user.username}
                          {isSelf && <span className="ml-2 text-xs text-muted-foreground">(tú)</span>}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">{user.email ?? '-'}</TableCell>
                        <TableCell>
                          <Badge variant={user.role === 'ADMIN' ? 'default' : 'secondary'} className="text-[10px] font-normal">
                            {user.role === 'ADMIN' ? 'Admin' : 'Usuario'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Switch
                            checked={user.enabled}
                            onCheckedChange={(checked) => handleToggleEnabled(user, checked)}
                            disabled={isProtected || busyIds.has(user.id)}
                            aria-label={`Activar o desactivar a ${user.username}`}
                          />
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">{formatDate(user.createdAt)}</TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end">
                            {!isProtected && (
                              <Button
                                variant="ghost"
                                size="icon"
                                type="button"
                                className="h-8 w-8 text-muted-foreground/75 hover:text-destructive"
                                onClick={() => {
                                  setUserToDelete(user);
                                  setIsDeleteUserOpen(true);
                                }}
                                disabled={busyIds.has(user.id)}
                                title="Eliminar usuario"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Confirm user deletion */}
      <AlertDialog open={isDeleteUserOpen} onOpenChange={setIsDeleteUserOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminar usuario</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará a {userToDelete?.username} junto con todos sus datos (cuentas, gastos, etiquetas y
              configuración). Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={handleDeleteUser}>
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirm invitation cancel */}
      <AlertDialog open={isCancelInvitationOpen} onOpenChange={setIsCancelInvitationOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar invitación</AlertDialogTitle>
            <AlertDialogDescription>
              El link enviado a {invitationToCancel?.email} dejará de funcionar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Volver</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={handleCancelInvitation}>
              Cancelar invitación
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Manual copy fallback when the clipboard API is unavailable */}
      <Dialog open={isManualLinkOpen} onOpenChange={setIsManualLinkOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Link de invitación</DialogTitle>
            <DialogDescription>Copia este link manualmente</DialogDescription>
          </DialogHeader>
          <Input readOnly value={manualLink} onFocus={(e) => e.currentTarget.select()} aria-label="Link de invitación" />
        </DialogContent>
      </Dialog>
    </div>
  );
};
