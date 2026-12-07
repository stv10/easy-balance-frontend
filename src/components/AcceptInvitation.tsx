import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useApi } from '@/context/useApi';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertCircle, Info, Loader2, Lock, Mail, User } from 'lucide-react';

const MIN_PASSWORD_LENGTH = 4;

type Validation =
  | { status: 'loading' }
  | { status: 'invalid'; message: string }
  | { status: 'valid'; email: string };

interface AcceptInvitationProps {
  token: string | null;
  // Leaves the invitation screen (the caller resets the URL and re-renders).
  onFinished: () => void;
}

export const AcceptInvitation: React.FC<AcceptInvitationProps> = ({ token, onFinished }) => {
  const { token: sessionToken, logout, validateInvitation, acceptInvitation } = useApi();
  const [validation, setValidation] = useState<Validation>(
    token ? { status: 'loading' } : { status: 'invalid', message: 'El link de invitación no es válido.' },
  );
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmInput, setConfirmInput] = useState('');
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) return;
    let ignore = false;
    validateInvitation(token)
      .then((data) => {
        if (!ignore) setValidation({ status: 'valid', email: data.email });
      })
      .catch((err: unknown) => {
        if (!ignore) {
          setValidation({
            status: 'invalid',
            message: err instanceof Error ? err.message : 'La invitación no es válida.',
          });
        }
      });
    return () => {
      ignore = true;
    };
  }, [token, validateInvitation]);

  const usernameError = !usernameInput.trim() ? 'Ingresa un nombre de usuario.' : null;
  const passwordError =
    passwordInput.length < MIN_PASSWORD_LENGTH
      ? `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`
      : null;
  const confirmError = confirmInput !== passwordInput ? 'Las contraseñas no coinciden.' : null;
  const hasErrors = Boolean(usernameError || passwordError || confirmError);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (hasErrors || !token) return;

    setError(null);
    setSubmitting(true);
    const result = await acceptInvitation(token, usernameInput.trim(), passwordInput);
    setSubmitting(false);
    if (result.ok) {
      toast.success('Cuenta creada. ¡Bienvenido!');
      onFinished();
    } else {
      setError(result.error);
    }
  };

  const renderBody = () => {
    if (sessionToken) {
      return (
        <>
          <CardHeader className="space-y-1">
            <CardTitle className="text-xl">Ya tienes una sesión abierta</CardTitle>
            <CardDescription>Para aceptar la invitación necesitas cerrar la sesión actual.</CardDescription>
          </CardHeader>
          <CardContent>
            <Alert>
              <Info className="h-4 w-4" />
              <AlertDescription className="text-xs">
                Si continúas, se cerrará la sesión de este navegador y podrás crear la nueva cuenta.
              </AlertDescription>
            </Alert>
          </CardContent>
          <CardFooter className="flex flex-col gap-2 sm:flex-row">
            <Button type="button" variant="outline" onClick={onFinished}>
              Volver a la app
            </Button>
            <Button type="button" className="font-semibold" onClick={logout}>
              Cerrar sesión y continuar
            </Button>
          </CardFooter>
        </>
      );
    }

    if (validation.status === 'loading') {
      return (
        <CardContent className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Validando invitación...
        </CardContent>
      );
    }

    if (validation.status === 'invalid') {
      return (
        <>
          <CardHeader className="space-y-1">
            <CardTitle className="text-xl">Invitación no disponible</CardTitle>
          </CardHeader>
          <CardContent>
            <Alert variant="destructive" className="bg-destructive/10 text-destructive border-destructive/20">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription className="text-xs">{validation.message}</AlertDescription>
            </Alert>
          </CardContent>
          <CardFooter>
            <Button type="button" className="w-full font-semibold" onClick={onFinished}>
              Ir al inicio de sesión
            </Button>
          </CardFooter>
        </>
      );
    }

    return (
      <form onSubmit={handleSubmit} noValidate>
        <CardHeader className="space-y-1">
          <CardTitle className="text-xl">Crear tu cuenta</CardTitle>
          <CardDescription>Elige tu usuario y contraseña para comenzar.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {error && (
            <Alert variant="destructive" className="bg-destructive/10 text-destructive border-destructive/20">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription className="text-xs">{error}</AlertDescription>
            </Alert>
          )}

          <div className="grid gap-2">
            <Label htmlFor="invite-email" className="text-xs font-semibold text-muted-foreground">
              Email
            </Label>
            <div className="relative">
              <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                id="invite-email"
                type="email"
                value={validation.email}
                readOnly
                className="pl-9 bg-muted/50 border-input"
              />
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="invite-username" className="text-xs font-semibold text-muted-foreground">
              Usuario
            </Label>
            <div className="relative">
              <User className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                id="invite-username"
                type="text"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                className="pl-9 bg-background/50 border-input"
                disabled={submitting}
                autoComplete="username"
                aria-invalid={touched && usernameError ? true : undefined}
              />
            </div>
            {touched && usernameError && <p className="text-xs text-destructive">{usernameError}</p>}
          </div>

          <div className="grid gap-2">
            <Label htmlFor="invite-password" className="text-xs font-semibold text-muted-foreground">
              Contraseña
            </Label>
            <div className="relative">
              <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                id="invite-password"
                type="password"
                placeholder="••••••••"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="pl-9 bg-background/50 border-input"
                disabled={submitting}
                autoComplete="new-password"
                aria-invalid={touched && passwordError ? true : undefined}
              />
            </div>
            {touched && passwordError && <p className="text-xs text-destructive">{passwordError}</p>}
          </div>

          <div className="grid gap-2">
            <Label htmlFor="invite-confirm" className="text-xs font-semibold text-muted-foreground">
              Confirmar contraseña
            </Label>
            <div className="relative">
              <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                id="invite-confirm"
                type="password"
                placeholder="••••••••"
                value={confirmInput}
                onChange={(e) => setConfirmInput(e.target.value)}
                className="pl-9 bg-background/50 border-input"
                disabled={submitting}
                autoComplete="new-password"
                aria-invalid={touched && confirmError ? true : undefined}
              />
            </div>
            {touched && confirmError && <p className="text-xs text-destructive">{confirmError}</p>}
          </div>
        </CardContent>
        <CardFooter className="pt-4">
          <Button type="submit" className="w-full font-semibold transition-all" disabled={submitting}>
            {submitting ? 'Creando cuenta...' : 'Crear cuenta'}
          </Button>
        </CardFooter>
      </form>
    );
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12 dark:bg-zinc-950">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center space-y-2 text-center">
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Easy Balance</h1>
          <p className="text-sm text-muted-foreground">Te invitaron a usar tu balance personal</p>
        </div>
        <Card className="border border-border bg-card/60 backdrop-blur-md">{renderBody()}</Card>
      </div>
    </div>
  );
};
