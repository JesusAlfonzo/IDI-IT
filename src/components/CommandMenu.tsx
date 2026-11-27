"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Monitor,
  LifeBuoy,
  BookOpen,
  Building2,
  Users,
  Sun,
  Moon,
  ArrowRight,
  Loader2,
  type LucideIcon,
} from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Badge } from "@/components/ui/badge";

export interface NavCommandItem {
  href: string;
  label: string;
  section: string;
  icon: LucideIcon;
}

interface SearchResults {
  assets: Array<{
    id: number;
    assetCode: string;
    name: string;
    category: string;
    status: string;
    hostname: string | null;
  }>;
  tickets: Array<{
    id: number;
    ticketCode: string;
    title: string;
    status: string;
    priority: string;
  }>;
  kb: Array<{
    id: number;
    title: string;
    category: string;
  }>;
  suppliers: Array<{
    id: number;
    name: string;
    category: string | null;
  }>;
  employees: Array<{
    id: number;
    fullName: string;
    position: string | null;
    department: { name: string } | null;
  }>;
}

export function CommandMenu({
  open,
  onOpenChange,
  navItems,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  navItems: NavCommandItem[];
}) {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const [query, setQuery] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [results, setResults] = React.useState<SearchResults>({
    assets: [],
    tickets: [],
    kb: [],
    suppliers: [],
    employees: [],
  });

  React.useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, [open, onOpenChange]);

  React.useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
  }, [open]);

  React.useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults({
        assets: [],
        tickets: [],
        kb: [],
        suppliers: [],
        employees: [],
      });
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!cancelled && data) {
            setResults(data);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const runCommand = React.useCallback(
    (fn: () => void) => {
      onOpenChange(false);
      fn();
    },
    [onOpenChange]
  );

  const normalizedQuery = query.trim().toLowerCase();
  const filteredNav = React.useMemo(() => {
    if (!normalizedQuery) return navItems;
    return navItems.filter(
      (n) =>
        n.label.toLowerCase().includes(normalizedQuery) ||
        n.section.toLowerCase().includes(normalizedQuery)
    );
  }, [navItems, normalizedQuery]);

  const hasRemoteResults =
    results.assets.length > 0 ||
    results.tickets.length > 0 ||
    results.kb.length > 0 ||
    results.suppliers.length > 0 ||
    results.employees.length > 0;

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      shouldFilter={false}
    >
      <CommandInput
        placeholder="Buscar equipos, tickets, guías, proveedores o ir a una sección..."
        value={query}
        onValueChange={setQuery}
      />
      <CommandList>
        {loading && (
          <div className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" />
            Buscando en IDI-IT...
          </div>
        )}

        {!loading && normalizedQuery.length >= 2 && !hasRemoteResults && filteredNav.length === 0 && (
          <CommandEmpty>
            No se encontraron resultados para &ldquo;{query}&rdquo;.
          </CommandEmpty>
        )}

        {results.assets.length > 0 && (
          <CommandGroup heading="Equipos e Inventario">
            {results.assets.map((a) => (
              <CommandItem
                key={`asset-${a.id}`}
                value={`asset-${a.id}`}
                onSelect={() => runCommand(() => router.push(`/equipos/${a.id}`))}
              >
                <Monitor className="size-4 text-muted-foreground" />
                <div className="flex flex-1 items-center justify-between gap-2 min-w-0">
                  <div className="truncate">
                    <span className="font-mono text-[11px] text-muted-foreground mr-2">
                      {a.assetCode}
                    </span>
                    <span className="font-medium">{a.name}</span>
                    {a.hostname && (
                      <span className="ml-2 text-muted-foreground">
                        ({a.hostname})
                      </span>
                    )}
                  </div>
                  <Badge variant="outline" className="text-[10px]">
                    {a.status}
                  </Badge>
                </div>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {results.tickets.length > 0 && (
          <CommandGroup heading="Tickets de Soporte">
            {results.tickets.map((t) => (
              <CommandItem
                key={`ticket-${t.id}`}
                value={`ticket-${t.id}`}
                onSelect={() => runCommand(() => router.push(`/tickets/${t.id}`))}
              >
                <LifeBuoy className="size-4 text-muted-foreground" />
                <div className="flex flex-1 items-center justify-between gap-2 min-w-0">
                  <div className="truncate">
                    <span className="font-mono text-[11px] text-muted-foreground mr-2">
                      {t.ticketCode}
                    </span>
                    <span className="font-medium">{t.title}</span>
                  </div>
                  <Badge variant="outline" className="text-[10px]">
                    {t.status}
                  </Badge>
                </div>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {results.kb.length > 0 && (
          <CommandGroup heading="Base de Conocimiento">
            {results.kb.map((k) => (
              <CommandItem
                key={`kb-${k.id}`}
                value={`kb-${k.id}`}
                onSelect={() =>
                  runCommand(() => router.push(`/conocimiento/${k.id}`))
                }
              >
                <BookOpen className="size-4 text-muted-foreground" />
                <div className="flex flex-1 items-center justify-between gap-2 min-w-0">
                  <span className="truncate font-medium">{k.title}</span>
                  <span className="text-[11px] text-muted-foreground shrink-0">
                    {k.category}
                  </span>
                </div>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {results.suppliers.length > 0 && (
          <CommandGroup heading="Proveedores">
            {results.suppliers.map((s) => (
              <CommandItem
                key={`sup-${s.id}`}
                value={`sup-${s.id}`}
                onSelect={() =>
                  runCommand(() => router.push(`/proveedores/${s.id}`))
                }
              >
                <Building2 className="size-4 text-muted-foreground" />
                <div className="flex flex-1 items-center justify-between gap-2 min-w-0">
                  <span className="truncate font-medium">{s.name}</span>
                  {s.category && (
                    <span className="text-[11px] text-muted-foreground shrink-0">
                      {s.category}
                    </span>
                  )}
                </div>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {results.employees.length > 0 && (
          <CommandGroup heading="Personal">
            {results.employees.map((emp) => (
              <CommandItem
                key={`emp-${emp.id}`}
                value={`emp-${emp.id}`}
                onSelect={() => runCommand(() => router.push("/personal"))}
              >
                <Users className="size-4 text-muted-foreground" />
                <div className="flex flex-1 items-center justify-between gap-2 min-w-0">
                  <span className="truncate font-medium">{emp.fullName}</span>
                  <span className="text-[11px] text-muted-foreground shrink-0">
                    {emp.department?.name || emp.position || ""}
                  </span>
                </div>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {hasRemoteResults && filteredNav.length > 0 && <CommandSeparator />}

        {filteredNav.length > 0 && (
          <CommandGroup heading="Ir a sección">
            {filteredNav.map((item) => {
              const Icon = item.icon;
              return (
                <CommandItem
                  key={item.href}
                  value={item.href}
                  onSelect={() => runCommand(() => router.push(item.href))}
                >
                  <Icon className="size-4 text-muted-foreground" />
                  <span className="flex-1 truncate">{item.label}</span>
                  <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                    {item.section}
                    <ArrowRight className="size-3" />
                  </span>
                </CommandItem>
              );
            })}
          </CommandGroup>
        )}

        <CommandSeparator />
        <CommandGroup heading="Apariencia">
          <CommandItem
            value="toggle-theme"
            onSelect={() =>
              runCommand(() =>
                setTheme(resolvedTheme === "dark" ? "light" : "dark")
              )
            }
          >
            {resolvedTheme === "dark" ? (
              <Sun className="size-4 text-muted-foreground" />
            ) : (
              <Moon className="size-4 text-muted-foreground" />
            )}
            <span>
              Cambiar a modo {resolvedTheme === "dark" ? "claro" : "oscuro"}
            </span>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
