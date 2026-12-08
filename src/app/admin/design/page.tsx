/**
 * Component gallery — admin only.
 * Shows every shadcn/ui component in both languages, both themes, and all states.
 * URL: /admin/design
 */
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import {
  Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Package } from "lucide-react";
import { ErrorStateDemo } from "./ErrorStateDemo";

/** Client wrapper needed for the onRetry callback demo */


function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold border-b border-border pb-2">{title}</h2>
      <div className="flex flex-wrap gap-3 items-center">{children}</div>
    </section>
  );
}

export default function DesignPage() {
  return (
    <div className="container max-w-5xl py-10 space-y-12" dir="ltr">
      <div>
        <h1 className="text-3xl font-bold">Component Gallery</h1>
        <p className="text-muted-foreground mt-1">Every component in every state. Admin only.</p>
      </div>

      {/* Typography */}
      <Section title="Typography">
        <div className="w-full space-y-2">
          <h1 className="text-4xl font-bold">Heading 1 — العنوان الأول</h1>
          <h2 className="text-3xl font-bold">Heading 2 — العنوان الثاني</h2>
          <h3 className="text-2xl font-semibold">Heading 3 — العنوان الثالث</h3>
          <p className="text-base text-foreground">Body text. جسم النص.</p>
          <p className="text-sm text-muted-foreground">Small / muted. صغير.</p>
          <p className="text-xs text-muted-foreground">Extra small. أصغر.</p>
          <p className="font-mono text-sm bg-muted px-1 rounded">Mono code</p>
        </div>
      </Section>

      {/* Colors */}
      <Section title="Colors">
        {[
          ["bg-brand",      "Brand"],
          ["bg-foreground", "Foreground"],
          ["bg-muted",      "Muted"],
          ["bg-destructive","Destructive"],
          ["bg-border",     "Border"],
        ].map(([cls, label]) => (
          <div key={cls} className="flex flex-col items-center gap-1">
            <div className={`h-12 w-12 rounded-lg border border-border ${cls}`} />
            <span className="text-xs text-muted-foreground">{label}</span>
          </div>
        ))}
      </Section>

      {/* Buttons */}
      <Section title="Buttons">
        <Button>Default</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="outline">Outline</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="destructive">Destructive</Button>
        <Button variant="link">Link</Button>
        <Button disabled>Disabled</Button>
        <Button size="sm">Small</Button>
        <Button size="lg">Large</Button>
        <Button size="icon" aria-label="icon">◆</Button>
      </Section>

      {/* Badges */}
      <Section title="Badges">
        <Badge>Default</Badge>
        <Badge variant="secondary">Secondary</Badge>
        <Badge variant="outline">Outline</Badge>
        <Badge variant="destructive">Destructive</Badge>
      </Section>

      {/* Forms */}
      <Section title="Form elements">
        <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <Label htmlFor="demo-input">Label</Label>
            <Input id="demo-input" placeholder="Placeholder text" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="demo-textarea">Textarea</Label>
            <Textarea id="demo-textarea" placeholder="Multi-line input" rows={3} />
          </div>
          <div className="flex items-center gap-2">
            <Checkbox id="demo-cb" defaultChecked />
            <Label htmlFor="demo-cb">Checkbox — checked</Label>
          </div>
          <div className="flex items-center gap-2">
            <Switch id="demo-sw" defaultChecked aria-label="Toggle" />
            <Label htmlFor="demo-sw">Switch — on</Label>
          </div>
        </div>
      </Section>

      {/* Cards */}
      <Section title="Cards">
        <Card className="w-64">
          <CardHeader>
            <CardTitle>Card Title</CardTitle>
            <CardDescription>Card description goes here.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm">Card content. Any content goes here.</p>
          </CardContent>
          <CardFooter>
            <Button size="sm">Action</Button>
          </CardFooter>
        </Card>
      </Section>

      {/* Progress */}
      <Section title="Progress">
        <div className="w-full space-y-3">
          <Progress value={25} aria-label="25%" />
          <Progress value={60} aria-label="60%" />
          <Progress value={100} aria-label="100%" />
        </div>
      </Section>

      {/* Skeletons */}
      <Section title="Skeletons">
        <div className="w-full space-y-3">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <div className="flex gap-3">
            <Skeleton className="h-12 w-12 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          </div>
        </div>
      </Section>

      {/* Empty states */}
      <Section title="Empty States">
        <EmptyState
          icon={Package}
          title="No orders yet"
          description="When you join a campaign, your orders will appear here."
          action={{ label: "Browse campaigns", href: "/" }}
        />
      </Section>

      {/* Error states */}
      <Section title="Error States">
        <ErrorStateDemo />
      </Section>

      {/* Arabic / RTL preview */}
      <Section title="Arabic RTL preview">
        <div dir="rtl" className="w-full space-y-4 p-4 border border-border rounded-lg">
          <h3 className="text-xl font-bold">معرض المكوّنات العربي</h3>
          <div className="flex gap-3">
            <Button>اشترِ الآن</Button>
            <Button variant="outline">تعرف أكثر</Button>
          </div>
          <Input placeholder="البحث في المنتجات..." />
          <Progress value={70} aria-label="70%" />
          <div className="flex gap-2">
            <Badge>مفتوح</Badge>
            <Badge variant="secondary">ممول</Badge>
            <Badge variant="destructive">فشل</Badge>
          </div>
          <Skeleton className="h-4 w-full" />
        </div>
      </Section>
    </div>
  );
}
