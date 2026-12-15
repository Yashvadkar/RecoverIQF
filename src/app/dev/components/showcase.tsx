"use client";

import * as React from "react";
import { Inbox, IndianRupee, MapPin } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { CountUp, FadeIn, Stagger } from "@/components/motion/primitives";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DemoDataBadge } from "@/components/ui/demo-badge";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { InputField } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { SelectField } from "@/components/ui/select";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { EmptyState, ErrorState, SkeletonBlock } from "@/components/ui/states";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TextareaField } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { formatDateTimeIST, formatINR } from "@/lib/format";

export function DevComponentsShowcase() {
  const { toast } = useToast();
  const [page, setPage] = React.useState(1);
  const [bucket, setBucket] = React.useState("31-60");

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-8 p-4 md:p-8">
      <PageHeader
        title="Component & Token Showcase"
        description="Development-only review surface for RecoverIQ Phase 1 foundation (404 in production)."
        badge={<DemoDataBadge label="Dev only" />}
      />

      {/* Typography & Formatting */}
      <FadeIn>
        <Card>
          <CardHeader>
            <CardTitle>Typography &amp; Formatting</CardTitle>
            <CardDescription>
              Public Sans + Geist Mono, tabular numerals, en-IN INR, IST dates.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="text-kpi tabular-nums">{formatINR(123456)}</p>
            <p className="text-page-heading">Page heading (28px)</p>
            <p className="text-title">Section title (22px)</p>
            <p className="text-lead">Lead text (18px)</p>
            <p className="text-base">Body text (16px)</p>
            <p className="text-body-sm text-muted-foreground">Body small (14px)</p>
            <p className="text-caption text-muted-foreground">
              Caption (12px) · {formatDateTimeIST("2027-01-05T11:00:00Z")}
            </p>
            <p className="font-mono text-sm">ACCT-XXXX-4821</p>
          </CardContent>
        </Card>
      </FadeIn>

      {/* Motion & StatCards */}
      <Stagger className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Sample CountUp"
          icon={IndianRupee}
          value={<CountUp value={145000} format="inr" />}
          hint="Always ends on exact value"
        />
        <StatCard label="Tap target min" value="44 px" hint="48 px for primary field actions" />
        <StatCard label="Page size" value="25" hint="Server-side .range() pagination" />
      </Stagger>

      {/* Badges & Buttons */}
      <Card>
        <CardHeader>
          <CardTitle>Status Badges &amp; Buttons</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            <StatusBadge tone="risk-low" label="Low risk" />
            <StatusBadge tone="risk-medium" label="Medium risk" />
            <StatusBadge tone="risk-high" label="High risk" />
            <StatusBadge tone="risk-critical" label="Critical risk" />
            <StatusBadge tone="info" label="In progress" />
            <StatusBadge tone="paid" label="Paid" />
            <DemoDataBadge />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="default">Primary</Button>
            <Button variant="default" size="field">
              <MapPin className="size-5" strokeWidth={1.75} aria-hidden="true" />
              <span>Field action (48px)</span>
            </Button>
            <Button variant="outline">Outline</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="destructive">Destructive</Button>
          </div>
        </CardContent>
      </Card>

      {/* Form Controls */}
      <Card>
        <CardHeader>
          <CardTitle>Form Controls</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <InputField label="Work email" placeholder="name@recoveriq.demo" required />
          <InputField
            label="With validation error"
            defaultValue="invalid"
            error="Please enter a valid amount."
          />
          <SelectField
            label="DPD bucket"
            value={bucket}
            onValueChange={setBucket}
            options={[
              { value: "0-30", label: "0–30 days" },
              { value: "31-60", label: "31–60 days" },
              { value: "61-90", label: "61–90 days" },
              { value: "90+", label: "90+ days" },
            ]}
          />
          <TextareaField
            label="Resolution note"
            hint="Required when resolving or rejecting a dispute."
            placeholder="Enter factual summary..."
          />
        </CardContent>
      </Card>

      {/* Dialog, Sheet, Toast */}
      <Card>
        <CardHeader>
          <CardTitle>Overlays &amp; Notifications</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="outline">Open Dialog</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Confirm action</DialogTitle>
                <DialogDescription>
                  Accessible Radix dialog with keyboard focus management.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline">Cancel</Button>
                </DialogClose>
                <DialogClose asChild>
                  <Button>Confirm</Button>
                </DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline">Open Mobile Sheet</Button>
            </SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Field action sheet</SheetTitle>
                <SheetDescription>
                  Slides from bottom on mobile, right drawer on desktop.
                </SheetDescription>
              </SheetHeader>
              <SheetFooter>
                <SheetClose asChild>
                  <Button variant="outline">Close</Button>
                </SheetClose>
              </SheetFooter>
            </SheetContent>
          </Sheet>

          <Button
            variant="secondary"
            onClick={() =>
              toast({
                title: "Saved",
                description: "Activity recorded in the queue.",
                tone: "success",
              })
            }
          >
            Trigger Success Toast
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              toast({
                title: "Action blocked",
                description: "Contact is not permitted between 19:00 and 08:00 (Asia/Kolkata).",
                tone: "error",
              })
            }
          >
            Trigger Error Toast
          </Button>
        </CardContent>
      </Card>

      {/* Tabs, Table, Pagination */}
      <Card>
        <CardHeader>
          <CardTitle>Tabs, Table &amp; Pagination</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Tabs defaultValue="table">
            <TabsList>
              <TabsTrigger value="table">Table</TabsTrigger>
              <TabsTrigger value="states">States</TabsTrigger>
            </TabsList>
            <TabsContent value="table" className="flex flex-col gap-3">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Account</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead numeric>Overdue</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell className="font-mono">XXXX-1001</TableCell>
                    <TableCell>
                      <StatusBadge tone="risk-high" label="High risk" />
                    </TableCell>
                    <TableCell numeric>{formatINR(48500)}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-mono">XXXX-1002</TableCell>
                    <TableCell>
                      <StatusBadge tone="paid" label="Paid" />
                    </TableCell>
                    <TableCell numeric>{formatINR(0)}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
              <Pagination
                page={page}
                pageSize={25}
                totalCount={64}
                onPageChange={setPage}
              />
            </TabsContent>
            <TabsContent value="states" className="grid gap-4 md:grid-cols-3">
              <SkeletonBlock className="h-36 w-full" />
              <EmptyState icon={Inbox} message="No records match the current filters." />
              <ErrorState
                message="Unable to load data right now."
                onRetry={() =>
                  toast({ title: "Retrying...", tone: "info" })
                }
              />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
