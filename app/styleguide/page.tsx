import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireEmployee } from "@/auth";
import { Badge, Button, Card, Empty, Field, Logo, Notice, Stat, fieldClass, table } from "@/components/ui";

export const metadata: Metadata = { title: "BizRent vodič stila" };

const COLORS = [
  { name: "navy", hex: "#073c63", cls: "bg-navy", use: "Zaglavlje, naslovi" },
  { name: "panel-2", hex: "#123553", cls: "bg-panel-2", use: "Glavno dugme" },
  { name: "panel", hex: "#0e2c43", cls: "bg-panel", use: "Tamne površine" },
  { name: "ink", hex: "#102b3e", cls: "bg-ink", use: "Tekst" },
  { name: "ink-muted", hex: "#607180", cls: "bg-ink-muted", use: "Sporedni tekst" },
  { name: "green", hex: "#1dd1a1", cls: "bg-green", use: "Akcenat" },
  { name: "accent", hex: "#3dc799", cls: "bg-accent", use: "Akcenat, tamniji" },
  { name: "mint", hex: "#e8f7f1", cls: "bg-mint", use: "Istaknute kartice" },
  { name: "surface", hex: "#f3f5f7", cls: "bg-surface", use: "Pozadina" },
  { name: "line", hex: "#dce4e9", cls: "bg-line", use: "Ivice" },
  { name: "link", hex: "#2d62ff", cls: "bg-link", use: "Linkovi" },
];

const LEADS = [
  { name: "Marko Petrović", company: "Delta Logistika", car: "Škoda Octavia", status: "Nov", tone: "navy" as const },
  { name: "Ana Jovanović", company: "Studio Forma", car: "VW Passat", status: "Ponuda poslata", tone: "green" as const },
  { name: "Nikola Ilić", company: "Ilić Transport", car: "Toyota Corolla", status: "Čeka odgovor", tone: "warn" as const },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="mb-4 text-xl font-medium tracking-tight text-ink">{title}</h2>
      {children}
    </section>
  );
}

/** Internal reference page: every brand token and shared component in one place. */
export default async function StyleguidePage() {
  if (!(await requireEmployee())) redirect("/login");

  return (
    <div className="min-h-full bg-surface font-brand text-ink">
      <header className="flex items-center justify-between bg-navy px-6 py-4">
        <Logo onDark />
        <span className="text-sm text-panel-text">Vodič stila</span>
      </header>

      <main className="mx-auto max-w-5xl px-6 pb-20 pt-10">
        <h1 className="text-4xl font-medium tracking-tight">Vodič stila</h1>
        <p className="mt-3 max-w-2xl text-ink-muted">
          Boje, font i komponente preuzeti sa sajta bizrent.rs. Svaki ekran aplikacije gradi se samo od ovoga.
        </p>

        <Section title="Logo">
          <div className="grid gap-4 sm:grid-cols-2">
            <Card className="flex h-28 items-center justify-center">
              <Logo className="h-7" />
            </Card>
            <Card tone="navy" className="flex h-28 items-center justify-center">
              <Logo onDark className="h-7" />
            </Card>
          </div>
        </Section>

        <Section title="Boje">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {COLORS.map((c) => (
              <div key={c.name} className="overflow-hidden rounded-box border border-card-line bg-white">
                <div className={`h-16 ${c.cls}`} />
                <div className="p-3">
                  <div className="text-sm font-semibold">{c.name}</div>
                  <div className="text-xs text-ink-muted">{c.hex}</div>
                  <div className="mt-1 text-xs text-ink-muted">{c.use}</div>
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Tipografija">
          <Card className="space-y-4">
            <div className="text-5xl font-medium tracking-tight">Montserrat naslov</div>
            <div className="text-2xl font-medium tracking-tight">Podnaslov sekcije</div>
            <p className="max-w-2xl text-base">
              Osnovni tekst. Škoda Octavia na 36 meseci, sa servisom, gumama i osiguranjem u jednoj mesečnoj rati.
            </p>
            <p className="text-sm text-ink-muted">Sporedni tekst za napomene i opise polja.</p>
          </Card>
        </Section>

        <Section title="Dugmad">
          <Card className="flex flex-wrap items-center gap-3">
            <Button>Napravi ponudu</Button>
            <Button variant="accent">Pošalji ponudu</Button>
            <Button variant="secondary">Otkaži</Button>
            <Button variant="ghost">Detalji</Button>
            <Button variant="danger">Obriši</Button>
            <Button disabled>Onemogućeno</Button>
            <Button size="sm">Malo dugme</Button>
          </Card>
        </Section>

        <Section title="Polja">
          <Card className="grid gap-4 sm:grid-cols-2">
            <Field label="Ime i prezime">
              <input className={fieldClass} defaultValue="Marko Petrović" />
            </Field>
            <Field label="Period najma" hint="U mesecima">
              <select className={fieldClass} defaultValue="36">
                <option>12</option>
                <option>24</option>
                <option>36</option>
              </select>
            </Field>
            <Field label="Beleške" wide>
              <textarea className={fieldClass} rows={3} placeholder="Šta je klijent tražio" />
            </Field>
          </Card>
        </Section>

        <Section title="Kartice i brojke">
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat label="Novi leadovi" value="12" note="Ove nedelje" />
            <Stat label="Aktivni najmovi" value="48" note="3 ističu ovog meseca" />
            <Card tone="mint">
              <div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Mesečna rata</div>
              <div className="mt-2 text-3xl font-medium tracking-tight">489 €</div>
              <div className="mt-1 text-sm text-ink-muted">Bez PDV-a</div>
            </Card>
          </div>
        </Section>

        <Section title="Statusi i poruke">
          <Card className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge>Neutralno</Badge>
              <Badge tone="navy">Nov</Badge>
              <Badge tone="green">Ponuda poslata</Badge>
              <Badge tone="warn">Čeka odgovor</Badge>
              <Badge tone="danger">Rok istekao</Badge>
            </div>
            <Notice tone="green">Ponuda je poslata klijentu.</Notice>
            <Notice tone="warn">Registracija ističe za 14 dana.</Notice>
            <Notice>Čuvanje nije uspelo. Pokušajte ponovo.</Notice>
          </Card>
        </Section>

        <Section title="Tabela">
          <div className={table.wrap}>
            <table className="w-full">
              <thead>
                <tr>
                  <th className={table.th}>Lead</th>
                  <th className={table.th}>Firma</th>
                  <th className={table.th}>Vozilo</th>
                  <th className={table.th}>Status</th>
                </tr>
              </thead>
              <tbody>
                {LEADS.map((l) => (
                  <tr key={l.name} className={table.row}>
                    <td className={`${table.td} font-semibold`}>{l.name}</td>
                    <td className={table.td}>{l.company}</td>
                    <td className={table.td}>{l.car}</td>
                    <td className={table.td}>
                      <Badge tone={l.tone}>{l.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section title="Prazan prikaz">
          <Empty title="Još nema leadova">Novi leadovi iz lemlista pojaviće se ovde.</Empty>
        </Section>
      </main>
    </div>
  );
}
