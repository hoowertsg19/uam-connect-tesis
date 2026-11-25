"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type ElementType,
} from "react";
import { AlertCircle, ArrowLeft, ArrowRight, SearchX } from "lucide-react";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
  EmptyMedia,
} from "@/components/ui/empty";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectValue,
} from "@/components/ui/select";
import { readableText, number } from "@/lib/adminPresentation";

export function errorMessage(error: unknown, fallback: string): string {
  const value = (error as { error?: string })?.error;
  return value && !/Prisma|SQL|TypeError|ECONN|Invalid.*invocation/i.test(value)
    ? readableText(value)
    : fallback;
}
export function useAdminQuery<T>(loader: () => Promise<T>) {
  const [result, setResult] = useState<{
    owner: typeof loader;
    data: T | null;
    loading: boolean;
    error: string;
  }>({ owner: loader, data: null, loading: true, error: "" });
  const sequence = useRef(0);
  const run = useCallback(() => {
    const request = ++sequence.current;
    return loader()
      .then((data) => {
        if (request === sequence.current)
          setResult({ owner: loader, data, loading: false, error: "" });
      })
      .catch((error) => {
        if (request === sequence.current)
          setResult({
            owner: loader,
            data: null,
            loading: false,
            error: errorMessage(
              error,
              "No pudimos cargar esta sección. Vuelve a intentarlo.",
            ),
          });
      });
  }, [loader]);
  useEffect(() => {
    const tracker = sequence;
    void run();
    return () => {
      tracker.current++;
    };
  }, [run]);
  const refresh = useCallback(() => {
    setResult((previous) => ({
      owner: loader,
      data: previous.owner === loader ? previous.data : null,
      loading: true,
      error: "",
    }));
    return run();
  }, [loader, run]);
  const current = result.owner === loader;
  return {
    data: current ? result.data : null,
    loading: !current || result.loading,
    error: current ? result.error : "",
    refresh,
  };
}
export function AdminPageHeader({
  title,
  description,
  eyebrow = "Administración",
  icon: Icon,
  actions,
}: {
  title: string;
  description: string;
  eyebrow?: string;
  icon: ElementType;
  actions?: ReactNode;
}) {
  return (
    <div className="admin-page-heading">
      <div className="min-w-0">
        <div className="admin-eyebrow">
          <Icon className="size-4" aria-hidden="true" />
          {eyebrow}
        </div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  );
}
export function AdminError({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <Alert variant="destructive">
      <AlertCircle />
      <AlertTitle>No se pudo completar la consulta</AlertTitle>
      <AlertDescription>
        <p>{message}</p>
        {onRetry && (
          <Button variant="outline" onClick={onRetry}>
            Volver a intentar
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}
export function AdminEmpty({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <SearchX />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
export function AdminLoading({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-label="Cargando información" role="status" className="grid gap-4">
      <span className="sr-only">Cargando información…</span>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-24 w-full rounded-2xl" />
      ))}
    </div>
  );
}
export function AdminMetric({
  title,
  value,
  description,
  icon: Icon,
}: {
  title: string;
  value: number;
  description: string;
  icon: ElementType;
}) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <CardTitle>{title}</CardTitle>
          <Icon className="size-5 text-primary" aria-hidden="true" />
        </div>
      </CardHeader>
      <CardContent>
        <p className="admin-metric-value">{number(value)}</p>
        <CardDescription className="mt-2">{description}</CardDescription>
      </CardContent>
    </Card>
  );
}
export function SelectField({
  id,
  label,
  value,
  onChange,
  options,
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  disabled?: boolean;
}) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger id={id} className="w-full bg-white text-slate-800">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map((option) => (
              <SelectItem value={option.value} key={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  );
}
export function AdminPagination({
  page,
  pages,
  total,
  busy,
  onChange,
}: {
  page: number;
  pages: number;
  total: number;
  busy: boolean;
  onChange: (page: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-5">
      <p className="text-sm text-muted-foreground">
        {number(total)} {total === 1 ? "registro" : "registros"} · Página {page}{" "}
        de {Math.max(1, pages)}
      </p>
      <div className="flex gap-2">
        <Button
          variant="outline"
          disabled={busy || page <= 1}
          type="button"
          onClick={() => onChange(page - 1)}
        >
          <ArrowLeft data-icon="inline-start" />
          Anterior
        </Button>
        <Button
          variant="outline"
          disabled={busy || page >= pages}
          type="button"
          onClick={() => onChange(page + 1)}
        >
          Siguiente
          <ArrowRight data-icon="inline-end" />
        </Button>
      </div>
    </div>
  );
}
