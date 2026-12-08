import { zodResolver } from "@hookform/resolvers/zod";
import { AuthShell } from "../components/ui/AuthShell";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { z } from "zod";
import { useAuth } from "../lib/auth";

const LoginSchema = z.object({
  email: z.string().email("email inválido"),
  password: z.string().min(1, "requerido"),
});
type LoginForm = z.infer<typeof LoginSchema>;

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(LoginSchema) });

  if (user) return <Navigate to="/" replace />;

  const onSubmit = async (data: LoginForm) => {
    setServerError(null);
    try {
      await login(data.email, data.password);
      const from = (location.state as { from?: { pathname: string } } | null)?.from?.pathname ?? "/";
      navigate(from, { replace: true });
    } catch {
      setServerError("Credenciales inválidas");
    }
  };

  return (
    <AuthShell subtitle="Tus finanzas y las de tu hogar, en un solo lugar.">
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="card w-full space-y-4 p-6"
      >
        <h1 className="text-xl font-semibold text-white">Ingresar</h1>
        <Field label="Email" error={errors.email?.message}>
          <input type="email" {...register("email")} className={inputCls} autoComplete="email" />
        </Field>
        <Field label="Contraseña" error={errors.password?.message}>
          <input
            type="password"
            {...register("password")}
            className={inputCls}
            autoComplete="current-password"
          />
        </Field>
        {serverError && <p className="text-sm text-red-400">{serverError}</p>}
        <button
          type="submit"
          disabled={isSubmitting}
          className="btn-primary w-full rounded-xl px-3 py-2 font-medium disabled:opacity-50"
        >
          {isSubmitting ? "Ingresando…" : "Ingresar"}
        </button>
        <p className="text-center text-sm text-slate-400">
          ¿Sin cuenta?{" "}
          <Link to="/register" className="text-brand-500 hover:underline">
            Crear una
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}

const inputCls =
  "field w-full px-3 py-2 text-sm";

const Field = ({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) => (
  <label className="block space-y-1">
    <span className="text-xs uppercase tracking-wide text-slate-400">{label}</span>
    {children}
    {error && <span className="text-xs text-red-400">{error}</span>}
  </label>
);
