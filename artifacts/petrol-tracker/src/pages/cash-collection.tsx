import { useState, useEffect } from "react";
import { format } from "date-fns";
import { Calendar as CalendarIcon, Plus, Trash2, Check, Loader2, IndianRupee, CreditCard, Banknote, AlertCircle } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const inr = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type Pump = { pumpId: number; pumpName: string };
type CreditEntry = { id?: number; customerName: string; amount: string; notes?: string };
type Collection = {
  id?: number;
  pumpId: number;
  pumpName: string;
  date: string;
  expectedRevenue: number;
  upiAmount: number;
  creditAmount: number;
  miscAmount: number;
  cashAmount: number;
  notes?: string;
  credits: (CreditEntry & { id: number; isPaid: boolean; paidAt?: string })[];
};

async function fetchPumps(date: string): Promise<Pump[]> {
  const res = await fetch(`${BASE}/api/cash-collections/pump-revenue?date=${date}`);
  const data = await res.json();
  return data.pumps ?? [];
}

async function fetchDailySummary(date: string) {
  const res = await fetch(`${BASE}/api/daily-summary?date=${date}`);
  return res.json();
}

async function fetchCollections(date: string): Promise<Collection[]> {
  const res = await fetch(`${BASE}/api/cash-collections?date=${date}`);
  return res.json();
}

async function saveCollection(body: object): Promise<Collection> {
  const res = await fetch(`${BASE}/api/cash-collections`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json();
}

type PumpFormState = {
  upiAmount: string;
  miscAmount: string;
  credits: CreditEntry[];
};

export default function CashCollection() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [date, setDate] = useState<Date>(new Date());
  const dateStr = format(date, "yyyy-MM-dd");

  const { data: pumps = [], isLoading: isPumpsLoading } = useQuery({
    queryKey: ["/api/cash-collections/pump-revenue", dateStr],
    queryFn: () => fetchPumps(dateStr),
  });

  const { data: dailySummary, isLoading: isSummaryLoading } = useQuery({
    queryKey: ["/api/daily-summary", { date: dateStr }],
    queryFn: () => fetchDailySummary(dateStr),
  });

  const { data: collections = [], isLoading: isCollectionsLoading } = useQuery({
    queryKey: ["/api/cash-collections", dateStr],
    queryFn: () => fetchCollections(dateStr),
  });

  // Per-pump form state
  const [forms, setForms] = useState<Record<number, PumpFormState>>({});

  // Initialise/reset form state when pumps or collections change
  useEffect(() => {
    setForms(prev => {
      const next: Record<number, PumpFormState> = {};
      for (const pump of pumps) {
        const saved = collections.find(c => c.pumpId === pump.pumpId);
        next[pump.pumpId] = prev[pump.pumpId] ?? {
          upiAmount: saved ? String(saved.upiAmount) : "",
          miscAmount: saved ? String(saved.miscAmount) : "",
          credits: saved?.credits?.filter(c => !c.isPaid).map(c => ({
            id: c.id,
            customerName: c.customerName,
            amount: String(c.amount),
            notes: c.notes,
          })) ?? [],
        };
      }
      return next;
    });
  }, [pumps, collections]);

  const saveMutation = useMutation({
    mutationFn: saveCollection,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/cash-collections", dateStr] });
      toast({ title: "Collection saved" });
    },
    onError: () => toast({ title: "Error", description: "Could not save collection.", variant: "destructive" }),
  });

  // Revenue per pump from the daily summary
  function getPumpRevenue(pumpId: number): number {
    if (!dailySummary?.nozzles) return 0;
    return (dailySummary.nozzles as { pumpId: number; revenue: number | null }[])
      .filter(n => n.pumpId === pumpId)
      .reduce((sum, n) => sum + (n.revenue ?? 0), 0);
  }

  function setField(pumpId: number, field: keyof PumpFormState, value: PumpFormState[keyof PumpFormState]) {
    setForms(f => ({ ...f, [pumpId]: { ...f[pumpId], [field]: value } }));
  }

  function addCredit(pumpId: number) {
    setForms(f => ({
      ...f,
      [pumpId]: { ...f[pumpId], credits: [...(f[pumpId]?.credits ?? []), { customerName: "", amount: "" }] },
    }));
  }

  function removeCredit(pumpId: number, idx: number) {
    setForms(f => ({
      ...f,
      [pumpId]: { ...f[pumpId], credits: f[pumpId].credits.filter((_, i) => i !== idx) },
    }));
  }

  function updateCredit(pumpId: number, idx: number, field: keyof CreditEntry, value: string) {
    setForms(f => ({
      ...f,
      [pumpId]: {
        ...f[pumpId],
        credits: f[pumpId].credits.map((c, i) => i === idx ? { ...c, [field]: value } : c),
      },
    }));
  }

  function handleSave(pump: Pump) {
    const form = forms[pump.pumpId];
    const expected = getPumpRevenue(pump.pumpId);
    const upi = parseFloat(form?.upiAmount || "0") || 0;
    const misc = parseFloat(form?.miscAmount || "0") || 0;
    const validCredits = (form?.credits ?? []).filter(c => c.customerName.trim() && parseFloat(c.amount) > 0);
    const creditTotal = validCredits.reduce((s, c) => s + (parseFloat(c.amount) || 0), 0);

    saveMutation.mutate({
      date: dateStr,
      pumpId: pump.pumpId,
      pumpName: pump.pumpName,
      expectedRevenue: expected,
      upiAmount: upi,
      creditAmount: creditTotal,
      miscAmount: misc,
      credits: validCredits,
    });
  }

  const isLoading = isPumpsLoading || isSummaryLoading || isCollectionsLoading;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Cash Collection</h1>
          <p className="text-muted-foreground">Record daily collections per pump — UPI, credit, and cash</p>
        </div>
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" className={cn("w-[220px] justify-start text-left font-normal bg-white", !date && "text-muted-foreground")}>
              <CalendarIcon className="mr-2 h-4 w-4" />
              {format(date, "PPP")}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="end">
            <Calendar mode="single" selected={date} onSelect={(d) => d && setDate(d)} initialFocus />
          </PopoverContent>
        </Popover>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {[1, 2].map(i => <Skeleton key={i} className="h-48 w-full" />)}
        </div>
      ) : pumps.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            No active pumps found. Configure pumps in the Configuration page.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {pumps.map(pump => {
            const form = forms[pump.pumpId] ?? { upiAmount: "", miscAmount: "", credits: [] };
            const expected = getPumpRevenue(pump.pumpId);
            const upi = parseFloat(form.upiAmount || "0") || 0;
            const misc = parseFloat(form.miscAmount || "0") || 0;
            const creditTotal = form.credits.reduce((s, c) => s + (parseFloat(c.amount) || 0), 0);
            const cash = Math.max(0, expected - upi - creditTotal - misc);
            const diff = upi + creditTotal + misc + cash - expected;
            const isBalanced = Math.abs(diff) < 0.01;
            const saved = collections.find(c => c.pumpId === pump.pumpId);

            return (
              <Card key={pump.pumpId} className={cn("border-t-4", saved ? "border-t-green-500" : "border-t-primary")}>
                <CardHeader className="pb-3 border-b">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded bg-primary text-primary-foreground flex items-center justify-center font-bold">
                        {pump.pumpId}
                      </div>
                      <div>
                        <CardTitle className="text-base">{pump.pumpName}</CardTitle>
                        <CardDescription className="text-xs">
                          Expected revenue for {format(date, "MMM d")}
                        </CardDescription>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-muted-foreground">Expected</div>
                      <div className="text-xl font-bold font-mono text-primary">₹{inr(expected)}</div>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="pt-4 space-y-5">
                  {/* UPI & Misc */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label className="flex items-center gap-1.5 text-sm font-medium">
                        <CreditCard className="h-3.5 w-3.5 text-blue-500" /> UPI / Paytm Received
                      </Label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">₹</span>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="0.00"
                          className="pl-7 font-mono"
                          value={form.upiAmount}
                          onChange={e => setField(pump.pumpId, "upiAmount", e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="flex items-center gap-1.5 text-sm font-medium">
                        <IndianRupee className="h-3.5 w-3.5 text-yellow-500" /> Miscellaneous
                        <span className="text-xs font-normal text-muted-foreground">(lunch, tea, etc.)</span>
                      </Label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">₹</span>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="0.00"
                          className="pl-7 font-mono"
                          value={form.miscAmount}
                          onChange={e => setField(pump.pumpId, "miscAmount", e.target.value)}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Credits */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="flex items-center gap-1.5 text-sm font-medium">
                        <AlertCircle className="h-3.5 w-3.5 text-orange-500" /> Credits
                        <span className="text-xs font-normal text-muted-foreground">(fuel taken, to pay later)</span>
                      </Label>
                      <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => addCredit(pump.pumpId)}>
                        <Plus className="h-3 w-3 mr-1" /> Add
                      </Button>
                    </div>
                    {form.credits.length > 0 ? (
                      <div className="space-y-2">
                        {form.credits.map((cr, idx) => (
                          <div key={idx} className="flex gap-2 items-center">
                            <Input
                              placeholder="Customer name"
                              value={cr.customerName}
                              onChange={e => updateCredit(pump.pumpId, idx, "customerName", e.target.value)}
                              className="flex-1"
                            />
                            <div className="relative w-32">
                              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">₹</span>
                              <Input
                                type="number"
                                min="0"
                                step="0.01"
                                placeholder="0.00"
                                value={cr.amount}
                                onChange={e => updateCredit(pump.pumpId, idx, "amount", e.target.value)}
                                className="pl-6 font-mono"
                              />
                            </div>
                            <Button size="icon" variant="ghost" className="h-9 w-9 text-destructive hover:text-destructive shrink-0" onClick={() => removeCredit(pump.pumpId, idx)}>
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground italic">No credits for this pump today</p>
                    )}
                  </div>

                  {/* Balance summary */}
                  <div className={cn(
                    "rounded-lg p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm",
                    isBalanced ? "bg-green-50 border border-green-200" : "bg-amber-50 border border-amber-200"
                  )}>
                    <div className="text-center">
                      <div className="text-xs text-muted-foreground mb-0.5">UPI</div>
                      <div className="font-mono font-semibold text-blue-700">₹{inr(upi)}</div>
                    </div>
                    <div className="text-center">
                      <div className="text-xs text-muted-foreground mb-0.5">Credits</div>
                      <div className="font-mono font-semibold text-orange-600">₹{inr(creditTotal)}</div>
                    </div>
                    <div className="text-center">
                      <div className="text-xs text-muted-foreground mb-0.5">Misc</div>
                      <div className="font-mono font-semibold text-yellow-700">₹{inr(misc)}</div>
                    </div>
                    <div className="text-center border-t sm:border-t-0 sm:border-l border-current/10 pt-2 sm:pt-0">
                      <div className="flex items-center justify-center gap-1 text-xs text-muted-foreground mb-0.5">
                        <Banknote className="h-3 w-3" /> Cash to collect
                      </div>
                      <div className={cn("font-mono font-bold text-base", isBalanced ? "text-green-700" : "text-amber-700")}>
                        ₹{inr(cash)}
                      </div>
                    </div>
                  </div>

                  {!isBalanced && (
                    <p className="text-xs text-amber-700 flex items-center gap-1">
                      <AlertCircle className="h-3.5 w-3.5" />
                      Difference of ₹{inr(Math.abs(diff))} — check your entries.
                    </p>
                  )}

                  <div className="flex items-center justify-between pt-1">
                    {saved && (
                      <Badge variant="outline" className="text-green-700 border-green-300 bg-green-50 text-xs">
                        <Check className="h-3 w-3 mr-1" /> Saved
                      </Badge>
                    )}
                    <Button
                      className="ml-auto"
                      onClick={() => handleSave(pump)}
                      disabled={saveMutation.isPending}
                    >
                      {saveMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
                      Save Collection
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
