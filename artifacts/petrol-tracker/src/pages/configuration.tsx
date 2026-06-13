import { useState } from "react";
import { Plus, Pencil, Trash2, Loader2, Check, X, AlertCircle, CheckCircle2 } from "lucide-react";
import { format } from "date-fns";
import { useQueryClient, useQuery, useMutation } from "@tanstack/react-query";

import {
  useListNozzleConfig,
  useCreateNozzleConfig,
  useUpdateNozzleConfig,
  useDeleteNozzleConfig,
  getListNozzleConfigQueryKey,
} from "@workspace/api-client-react";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const inr = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type EditState = {
  id: number;
  pumpName: string;
  fuelType: "petrol" | "diesel";
};

type CreditEntry = {
  id: number;
  date: string;
  pumpId: number;
  customerName: string;
  amount: number;
  isPaid: boolean;
  paidAt?: string;
  notes?: string;
  cashCollectionId: number;
};

async function fetchAllCredits(): Promise<CreditEntry[]> {
  const res = await fetch(`${BASE}/api/credits/all`);
  return res.json();
}

async function markCreditPaid(id: number): Promise<void> {
  await fetch(`${BASE}/api/credits/${id}/mark-paid`, { method: "POST" });
}

export default function Configuration() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: getListNozzleConfigQueryKey() });

  const { data: nozzles, isLoading } = useListNozzleConfig();
  const { data: allCredits = [], isLoading: isCreditsLoading } = useQuery({
    queryKey: ["/api/credits/all"],
    queryFn: fetchAllCredits,
  });

  const createMutation = useCreateNozzleConfig();
  const updateMutation = useUpdateNozzleConfig();
  const deleteMutation = useDeleteNozzleConfig();

  const markPaidMutation = useMutation({
    mutationFn: markCreditPaid,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/credits/all"] });
      toast({ title: "Credit marked as paid" });
    },
    onError: () => toast({ title: "Error", description: "Could not update credit.", variant: "destructive" }),
  });

  const [editing, setEditing] = useState<EditState | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const [newPumpId, setNewPumpId] = useState<string>("");
  const [newPumpName, setNewPumpName] = useState("");
  const [newNozzleId, setNewNozzleId] = useState<string>("");
  const [newFuelType, setNewFuelType] = useState<"petrol" | "diesel">("petrol");

  const handleAdd = async () => {
    const pumpId = parseInt(newPumpId, 10);
    const nozzleId = parseInt(newNozzleId, 10);
    if (!newPumpName.trim() || isNaN(pumpId) || isNaN(nozzleId)) {
      toast({ title: "Missing fields", description: "Fill in all fields before adding.", variant: "destructive" });
      return;
    }
    try {
      await createMutation.mutateAsync({
        data: { pumpId, pumpName: newPumpName.trim(), nozzleId, fuelType: newFuelType, isActive: true },
      });
      invalidate();
      setShowAddForm(false);
      setNewPumpId(""); setNewPumpName(""); setNewNozzleId(""); setNewFuelType("petrol");
      toast({ title: "Nozzle added" });
    } catch {
      toast({ title: "Error", description: "Could not add nozzle.", variant: "destructive" });
    }
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    try {
      await updateMutation.mutateAsync({ id: editing.id, data: { pumpName: editing.pumpName, fuelType: editing.fuelType } });
      invalidate(); setEditing(null);
      toast({ title: "Nozzle updated" });
    } catch {
      toast({ title: "Error", description: "Could not update nozzle.", variant: "destructive" });
    }
  };

  const handleToggleActive = async (id: number, current: boolean) => {
    try {
      await updateMutation.mutateAsync({ id, data: { isActive: !current } });
      invalidate();
    } catch {
      toast({ title: "Error", description: "Could not toggle nozzle.", variant: "destructive" });
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteMutation.mutateAsync({ id });
      invalidate(); toast({ title: "Nozzle removed" });
    } catch {
      toast({ title: "Error", description: "Could not delete nozzle.", variant: "destructive" });
    }
  };

  const pumps = nozzles
    ? Array.from(new Set(nozzles.map(n => n.pumpId))).sort((a, b) => a - b)
    : [];

  // Group credits by pump for display
  const unpaidCredits = allCredits.filter(c => !c.isPaid);
  const paidCredits = allCredits.filter(c => c.isPaid);
  const totalOutstanding = unpaidCredits.reduce((s, c) => s + c.amount, 0);

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Configuration</h1>
        <p className="text-muted-foreground">Manage pumps, nozzles, and outstanding credits.</p>
      </div>

      <Tabs defaultValue="pumps">
        <TabsList className="mb-4">
          <TabsTrigger value="pumps">Pumps & Nozzles</TabsTrigger>
          <TabsTrigger value="credits" className="flex items-center gap-1.5">
            Credits
            {unpaidCredits.length > 0 && (
              <Badge className="h-5 px-1.5 text-xs bg-orange-500 text-white">{unpaidCredits.length}</Badge>
            )}
          </TabsTrigger>
        </TabsList>

        {/* ── Pumps & Nozzles tab ── */}
        <TabsContent value="pumps">
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button onClick={() => setShowAddForm(v => !v)} variant={showAddForm ? "outline" : "default"}>
                <Plus className="mr-2 h-4 w-4" /> Add Nozzle
              </Button>
            </div>

            {showAddForm && (
              <Card className="border-primary/30 bg-primary/5">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">New Nozzle</CardTitle>
                  <CardDescription>Define which pump and nozzle number this is, and what fuel it dispenses.</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Pump Number</Label>
                      <Input type="number" min="1" placeholder="e.g. 3" value={newPumpId}
                        onChange={e => { setNewPumpId(e.target.value); if (!newPumpName || newPumpName.startsWith("Pump ")) setNewPumpName(`Pump ${e.target.value}`); }} />
                    </div>
                    <div className="space-y-1 sm:col-span-1">
                      <Label className="text-xs">Pump Name</Label>
                      <Input placeholder="e.g. Pump 3" value={newPumpName} onChange={e => setNewPumpName(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Nozzle Number</Label>
                      <Input type="number" min="1" placeholder="e.g. 1" value={newNozzleId} onChange={e => setNewNozzleId(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Fuel Type</Label>
                      <Select value={newFuelType} onValueChange={v => setNewFuelType(v as "petrol" | "diesel")}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="petrol">Petrol</SelectItem>
                          <SelectItem value="diesel">Diesel</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="flex gap-2 mt-4">
                    <Button onClick={handleAdd} disabled={createMutation.isPending} size="sm">
                      {createMutation.isPending ? <Loader2 className="mr-2 h-3 w-3 animate-spin" /> : <Check className="mr-2 h-3 w-3" />}
                      Add Nozzle
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setShowAddForm(false)}>Cancel</Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {isLoading ? (
              <div className="py-12 flex justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
            ) : pumps.length === 0 ? (
              <Card><CardContent className="py-12 text-center text-muted-foreground">No pumps configured. Click "Add Nozzle" to get started.</CardContent></Card>
            ) : (
              <div className="space-y-4">
                {pumps.map(pumpId => {
                  const pumpNozzles = (nozzles ?? []).filter(n => n.pumpId === pumpId).sort((a, b) => a.nozzleId - b.nozzleId);
                  const pumpName = pumpNozzles[0]?.pumpName ?? `Pump ${pumpId}`;
                  return (
                    <Card key={pumpId}>
                      <CardHeader className="pb-3 border-b">
                        <div className="flex items-center gap-3">
                          <div className="h-7 w-7 rounded bg-primary text-primary-foreground flex items-center justify-center font-bold text-sm">{pumpId}</div>
                          <div>
                            <CardTitle className="text-base">{pumpName}</CardTitle>
                            <CardDescription className="text-xs">{pumpNozzles.length} nozzle{pumpNozzles.length !== 1 ? "s" : ""}</CardDescription>
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent className="p-0">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b bg-muted/40">
                              <th className="text-left px-4 py-2 font-medium text-muted-foreground text-xs">Nozzle</th>
                              <th className="text-left px-4 py-2 font-medium text-muted-foreground text-xs">Fuel</th>
                              <th className="text-left px-4 py-2 font-medium text-muted-foreground text-xs">Pump Name</th>
                              <th className="text-center px-4 py-2 font-medium text-muted-foreground text-xs">Active</th>
                              <th className="px-4 py-2" />
                            </tr>
                          </thead>
                          <tbody>
                            {pumpNozzles.map(nozzle => {
                              const isEditing = editing?.id === nozzle.id;
                              return (
                                <tr key={nozzle.id} className={cn("border-b last:border-0", !nozzle.isActive && "opacity-50")}>
                                  <td className="px-4 py-3 font-mono font-medium">#{nozzle.nozzleId}</td>
                                  <td className="px-4 py-3">
                                    {isEditing ? (
                                      <Select value={editing.fuelType} onValueChange={v => setEditing(e => e ? { ...e, fuelType: v as "petrol" | "diesel" } : e)}>
                                        <SelectTrigger className="h-8 w-28"><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                          <SelectItem value="petrol">Petrol</SelectItem>
                                          <SelectItem value="diesel">Diesel</SelectItem>
                                        </SelectContent>
                                      </Select>
                                    ) : (
                                      <Badge variant="outline" className={cn(nozzle.fuelType === "petrol" ? "border-orange-300 text-orange-700 bg-orange-50" : "border-slate-300 text-slate-700 bg-slate-50")}>
                                        {nozzle.fuelType.toUpperCase()}
                                      </Badge>
                                    )}
                                  </td>
                                  <td className="px-4 py-3">
                                    {isEditing ? (
                                      <Input value={editing.pumpName} onChange={e => setEditing(ed => ed ? { ...ed, pumpName: e.target.value } : ed)} className="h-8 w-36" />
                                    ) : (
                                      <span className="text-muted-foreground">{nozzle.pumpName}</span>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 text-center">
                                    <Switch checked={nozzle.isActive} onCheckedChange={() => handleToggleActive(nozzle.id, nozzle.isActive)} disabled={updateMutation.isPending} />
                                  </td>
                                  <td className="px-4 py-3">
                                    <div className="flex items-center gap-1 justify-end">
                                      {isEditing ? (
                                        <>
                                          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={handleSaveEdit} disabled={updateMutation.isPending}><Check className="h-3.5 w-3.5 text-green-600" /></Button>
                                          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setEditing(null)}><X className="h-3.5 w-3.5 text-muted-foreground" /></Button>
                                        </>
                                      ) : (
                                        <>
                                          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setEditing({ id: nozzle.id, pumpName: nozzle.pumpName, fuelType: nozzle.fuelType as "petrol" | "diesel" })}><Pencil className="h-3.5 w-3.5" /></Button>
                                          <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => handleDelete(nozzle.id)} disabled={deleteMutation.isPending}><Trash2 className="h-3.5 w-3.5" /></Button>
                                        </>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </TabsContent>

        {/* ── Credits tab ── */}
        <TabsContent value="credits">
          <div className="space-y-4">
            {/* Outstanding summary */}
            {unpaidCredits.length > 0 && (
              <Card className="border-orange-200 bg-orange-50">
                <CardContent className="py-4 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-orange-800">
                    <AlertCircle className="h-5 w-5" />
                    <span className="font-semibold">{unpaidCredits.length} outstanding credit{unpaidCredits.length !== 1 ? "s" : ""}</span>
                  </div>
                  <div className="font-mono font-bold text-orange-900 text-lg">₹{inr(totalOutstanding)}</div>
                </CardContent>
              </Card>
            )}

            {isCreditsLoading ? (
              <div className="py-12 flex justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
            ) : allCredits.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center text-muted-foreground">
                  No credits recorded yet. Credits are added via the Cash Collection page.
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {/* Unpaid */}
                {unpaidCredits.length > 0 && (
                  <Card>
                    <CardHeader className="pb-3 border-b">
                      <CardTitle className="text-base text-orange-700">Outstanding</CardTitle>
                    </CardHeader>
                    <CardContent className="p-0">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b bg-muted/40">
                            <th className="text-left px-4 py-2 text-xs font-medium text-muted-foreground">Date</th>
                            <th className="text-left px-4 py-2 text-xs font-medium text-muted-foreground">Pump</th>
                            <th className="text-left px-4 py-2 text-xs font-medium text-muted-foreground">Customer</th>
                            <th className="text-right px-4 py-2 text-xs font-medium text-muted-foreground">Amount</th>
                            <th className="px-4 py-2" />
                          </tr>
                        </thead>
                        <tbody>
                          {unpaidCredits.map(cr => (
                            <tr key={cr.id} className="border-b last:border-0 hover:bg-muted/20">
                              <td className="px-4 py-3 text-muted-foreground text-xs">{format(new Date(cr.date), "MMM d, yyyy")}</td>
                              <td className="px-4 py-3 text-xs">Pump {cr.pumpId}</td>
                              <td className="px-4 py-3 font-medium">{cr.customerName}</td>
                              <td className="px-4 py-3 text-right font-mono font-semibold text-orange-700">₹{inr(cr.amount)}</td>
                              <td className="px-4 py-3 text-right">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 text-xs border-green-300 text-green-700 hover:bg-green-50"
                                  onClick={() => markPaidMutation.mutate(cr.id)}
                                  disabled={markPaidMutation.isPending}
                                >
                                  {markPaidMutation.isPending ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <CheckCircle2 className="h-3 w-3 mr-1" />}
                                  Mark Paid
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </CardContent>
                  </Card>
                )}

                {/* Paid history */}
                {paidCredits.length > 0 && (
                  <Card className="opacity-70">
                    <CardHeader className="pb-3 border-b">
                      <CardTitle className="text-base text-muted-foreground">Paid / Settled</CardTitle>
                    </CardHeader>
                    <CardContent className="p-0">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b bg-muted/40">
                            <th className="text-left px-4 py-2 text-xs font-medium text-muted-foreground">Date</th>
                            <th className="text-left px-4 py-2 text-xs font-medium text-muted-foreground">Pump</th>
                            <th className="text-left px-4 py-2 text-xs font-medium text-muted-foreground">Customer</th>
                            <th className="text-right px-4 py-2 text-xs font-medium text-muted-foreground">Amount</th>
                            <th className="text-right px-4 py-2 text-xs font-medium text-muted-foreground">Paid on</th>
                          </tr>
                        </thead>
                        <tbody>
                          {paidCredits.map(cr => (
                            <tr key={cr.id} className="border-b last:border-0">
                              <td className="px-4 py-3 text-muted-foreground text-xs">{format(new Date(cr.date), "MMM d, yyyy")}</td>
                              <td className="px-4 py-3 text-xs">Pump {cr.pumpId}</td>
                              <td className="px-4 py-3 text-muted-foreground">{cr.customerName}</td>
                              <td className="px-4 py-3 text-right font-mono text-muted-foreground">₹{inr(cr.amount)}</td>
                              <td className="px-4 py-3 text-right text-xs text-muted-foreground">
                                {cr.paidAt ? format(new Date(cr.paidAt), "MMM d, yyyy") : "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </CardContent>
                  </Card>
                )}
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
